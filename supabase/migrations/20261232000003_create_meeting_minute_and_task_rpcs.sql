-- Incremento 5 — E1: RPCs de limites e ciclo de vida de atas e de tarefas.
-- Todas SECURITY DEFINER, SET search_path = '', referências qualificadas.
-- ADR-018 / ADR-019 / plano técnico §4.5 e §5.3.

-- ---------------------------------------------------------------------------
-- ATAS — limites e consumo (5/h/usuário e 50/mês/org por padrão; D-47)
-- ---------------------------------------------------------------------------
create or replace function public.reserve_meeting_minute_generation(
  p_condominium_id uuid,
  p_user_hour_limit integer default 5,
  p_org_month_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_user_used integer;
  v_org_used integer;
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 5), 1), 10000);
  v_month_limit integer := least(greatest(coalesce(p_org_month_limit, 50), 1), 100000);
  v_usage_id uuid;
  v_oldest timestamptz;
  v_retry integer := 0;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select c.organization_id into v_org
  from public.condominiums c
  where c.id = p_condominium_id;

  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_org::text)::bigint);

  select count(*) into v_user_used
  from public.ai_usage u
  where u.user_id = v_uid
    and u.kind = 'meeting_minute_generation'
    and u.created_at >= now() - interval '1 hour';

  if v_user_used >= v_hour_limit then
    select min(u.created_at) into v_oldest
    from public.ai_usage u
    where u.user_id = v_uid
      and u.kind = 'meeting_minute_generation'
      and u.created_at >= now() - interval '1 hour';

    v_retry := greatest(
      1,
      ceil(extract(epoch from ((coalesce(v_oldest, now()) + interval '1 hour') - now())))::integer
    );

    return jsonb_build_object(
      'allowed', false,
      'scope', 'user_hour',
      'limit', v_hour_limit,
      'used', v_user_used,
      'retry_after_seconds', v_retry
    );
  end if;

  select count(*) into v_org_used
  from public.ai_usage u
  where u.organization_id = v_org
    and u.kind = 'meeting_minute_generation'
    and u.created_at >= date_trunc('month', now());

  if v_org_used >= v_month_limit then
    return jsonb_build_object(
      'allowed', false,
      'scope', 'org_month',
      'limit', v_month_limit,
      'used', v_org_used,
      'retry_after_seconds', null
    );
  end if;

  insert into public.ai_usage (organization_id, condominium_id, user_id, kind, status)
  values (v_org, p_condominium_id, v_uid, 'meeting_minute_generation', 'accepted')
  returning id into v_usage_id;

  return jsonb_build_object(
    'allowed', true,
    'usage_id', v_usage_id,
    'user_used_hour', v_user_used + 1,
    'user_limit_hour', v_hour_limit,
    'org_used_month', v_org_used + 1,
    'org_limit_month', v_month_limit
  );
end;
$$;

create or replace function public.finalize_meeting_minute_generation(
  p_usage_id uuid,
  p_status text,
  p_error_code text,
  p_provider text,
  p_model text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_duration_ms integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if p_status not in ('success', 'error', 'timeout') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;

  update public.ai_usage
     set status = p_status,
         error_code = left(nullif(btrim(coalesce(p_error_code, '')), ''), 100),
         provider = left(nullif(btrim(coalesce(p_provider, '')), ''), 50),
         model = left(nullif(btrim(coalesce(p_model, '')), ''), 100),
         input_tokens = case
           when p_input_tokens is null or p_input_tokens < 0 then null else p_input_tokens
         end,
         output_tokens = case
           when p_output_tokens is null or p_output_tokens < 0 then null else p_output_tokens
         end,
         duration_ms = case
           when p_duration_ms is null or p_duration_ms < 0 then null else p_duration_ms
         end
   where id = p_usage_id
     and user_id = v_uid
     and kind = 'meeting_minute_generation'
     and status = 'accepted';

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'usage_not_found';
  end if;

  return true;
end;
$$;

create or replace function public.get_meeting_minute_usage_summary(
  p_condominium_id uuid,
  p_user_hour_limit integer default 5,
  p_org_month_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_user_used integer;
  v_org_used integer;
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 5), 1), 10000);
  v_month_limit integer := least(greatest(coalesce(p_org_month_limit, 50), 1), 100000);
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select c.organization_id into v_org
  from public.condominiums c
  where c.id = p_condominium_id;

  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  select count(*) into v_user_used
  from public.ai_usage u
  where u.user_id = v_uid
    and u.kind = 'meeting_minute_generation'
    and u.created_at >= now() - interval '1 hour';

  select count(*) into v_org_used
  from public.ai_usage u
  where u.organization_id = v_org
    and u.kind = 'meeting_minute_generation'
    and u.created_at >= date_trunc('month', now());

  return jsonb_build_object(
    'user_used_hour', v_user_used,
    'user_limit_hour', v_hour_limit,
    'org_used_month', v_org_used,
    'org_limit_month', v_month_limit
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- ATAS — rascunho v1, nova versão, revisão, edição, aprovação e exclusão
-- ---------------------------------------------------------------------------
create or replace function public.create_meeting_minute_draft(
  p_condominium_id uuid,
  p_title text,
  p_body text,
  p_meeting_type text,
  p_meeting_type_other text,
  p_meeting_date date,
  p_meeting_time time without time zone,
  p_location text,
  p_participants jsonb,
  p_agenda_items jsonb,
  p_deliberations text,
  p_notes text,
  p_sections jsonb,
  p_gaps jsonb,
  p_flags jsonb,
  p_provider text,
  p_model text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_duration_ms integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_name text;
  v_type text := nullif(btrim(coalesce(p_meeting_type, '')), '');
  v_type_other text := nullif(btrim(coalesce(p_meeting_type_other, '')), '');
  v_location text := nullif(btrim(coalesce(p_location, '')), '');
  v_deliberations text := nullif(btrim(coalesce(p_deliberations, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_participants jsonb := coalesce(p_participants, '[]'::jsonb);
  v_agenda jsonb := coalesce(p_agenda_items, '[]'::jsonb);
  v_sections jsonb := coalesce(p_sections, '{}'::jsonb);
  v_gaps jsonb := coalesce(p_gaps, '[]'::jsonb);
  v_flags jsonb := coalesce(p_flags, '{}'::jsonb);
  v_snapshot jsonb;
  v_minute_id uuid;
  v_version_id uuid;
  v_lock integer;
  v_elem jsonb;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select c.organization_id into v_org
  from public.condominiums c
  where c.id = p_condominium_id;

  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 20000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  if v_type is null or v_type not in ('ago', 'age', 'conselho', 'administrativa', 'outro') then
    raise exception using errcode = '22023', message = 'invalid_meeting_type';
  end if;
  if v_type = 'outro' then
    if v_type_other is null or char_length(v_type_other) > 80 then
      raise exception using errcode = '22023', message = 'invalid_meeting_type_other';
    end if;
  elsif v_type_other is not null then
    raise exception using errcode = '22023', message = 'invalid_meeting_type_other';
  end if;
  if p_meeting_date is null then
    raise exception using errcode = '22023', message = 'invalid_meeting_date';
  end if;
  if v_location is not null and char_length(v_location) > 200 then
    raise exception using errcode = '22023', message = 'invalid_location';
  end if;
  if v_deliberations is not null and char_length(v_deliberations) > 8000 then
    raise exception using errcode = '22023', message = 'invalid_deliberations';
  end if;
  if v_notes is not null and char_length(v_notes) > 8000 then
    raise exception using errcode = '22023', message = 'invalid_notes';
  end if;

  if jsonb_typeof(v_participants) <> 'array' or jsonb_array_length(v_participants) > 100 then
    raise exception using errcode = '22023', message = 'invalid_participants';
  end if;
  for v_elem in select value from jsonb_array_elements(v_participants) loop
    if jsonb_typeof(v_elem) <> 'object'
       or not (v_elem ? 'name')
       or jsonb_typeof(v_elem -> 'name') <> 'string'
       or char_length(btrim(v_elem ->> 'name')) not between 1 and 120
       or (v_elem - 'name' - 'role') <> '{}'::jsonb
       or (
         v_elem ? 'role'
         and jsonb_typeof(v_elem -> 'role') <> 'null'
         and (
           jsonb_typeof(v_elem -> 'role') <> 'string'
           or char_length(btrim(v_elem ->> 'role')) not between 1 and 80
         )
       ) then
      raise exception using errcode = '22023', message = 'invalid_participants';
    end if;
  end loop;

  if jsonb_typeof(v_agenda) <> 'array' or jsonb_array_length(v_agenda) not between 1 and 50 then
    raise exception using errcode = '22023', message = 'invalid_agenda_items';
  end if;
  for v_elem in select value from jsonb_array_elements(v_agenda) loop
    if jsonb_typeof(v_elem) <> 'string'
       or char_length(btrim(v_elem #>> '{}')) not between 1 and 200 then
      raise exception using errcode = '22023', message = 'invalid_agenda_items';
    end if;
  end loop;

  if jsonb_typeof(v_sections) <> 'object'
     or not (
       v_sections ?& array['header', 'participants', 'agenda', 'deliberations', 'decisions', 'closing']
     )
     or jsonb_typeof(v_sections -> 'header') <> 'string'
     or jsonb_typeof(v_sections -> 'participants') <> 'array'
     or jsonb_typeof(v_sections -> 'agenda') <> 'array'
     or jsonb_typeof(v_sections -> 'deliberations') <> 'string'
     or jsonb_typeof(v_sections -> 'decisions') <> 'array'
     or jsonb_typeof(v_sections -> 'closing') <> 'string' then
    raise exception using errcode = '22023', message = 'invalid_sections';
  end if;

  if jsonb_typeof(v_gaps) <> 'array' or jsonb_array_length(v_gaps) > 20 then
    raise exception using errcode = '22023', message = 'invalid_gaps';
  end if;
  for v_elem in select value from jsonb_array_elements(v_gaps) loop
    if jsonb_typeof(v_elem) <> 'string'
       or char_length(btrim(v_elem #>> '{}')) not between 1 and 200 then
      raise exception using errcode = '22023', message = 'invalid_gaps';
    end if;
  end loop;

  if jsonb_typeof(v_flags) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_flags';
  end if;

  v_snapshot := jsonb_build_object(
    'meeting_type', v_type,
    'meeting_type_other', v_type_other,
    'meeting_date', to_char(p_meeting_date, 'YYYY-MM-DD'),
    'meeting_time', case
      when p_meeting_time is null then null
      else to_char(p_meeting_time, 'HH24:MI')
    end,
    'location', v_location,
    'participants', v_participants,
    'agenda_items', v_agenda,
    'deliberations', v_deliberations,
    'notes', v_notes
  );

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  insert into public.meeting_minutes (
    organization_id, condominium_id, title, body, meeting_type, meeting_type_other,
    meeting_date, meeting_time, location, participants, agenda_items, deliberations, notes,
    status, current_version, lock_version, created_by, created_by_name
  ) values (
    v_org, p_condominium_id, btrim(p_title), btrim(p_body), v_type, v_type_other,
    p_meeting_date, p_meeting_time, v_location, v_participants, v_agenda, v_deliberations, v_notes,
    'draft', 1, 1, v_uid, v_name
  )
  returning id, lock_version into v_minute_id, v_lock;

  insert into public.meeting_minute_versions (
    minute_id, condominium_id, organization_id, version_number, title, body, status, origin,
    sections, input_snapshot, gaps, flags, provider, model, input_tokens, output_tokens,
    duration_ms, author_id, author_name
  ) values (
    v_minute_id, p_condominium_id, v_org, 1, btrim(p_title), btrim(p_body), 'draft', 'ai_generation',
    v_sections, v_snapshot, v_gaps, v_flags,
    left(nullif(btrim(coalesce(p_provider, '')), ''), 50),
    left(nullif(btrim(coalesce(p_model, '')), ''), 100),
    case when p_input_tokens is null or p_input_tokens < 0 then null else p_input_tokens end,
    case when p_output_tokens is null or p_output_tokens < 0 then null else p_output_tokens end,
    case when p_duration_ms is null or p_duration_ms < 0 then null else p_duration_ms end,
    v_uid, v_name
  )
  returning id into v_version_id;

  return jsonb_build_object(
    'ok', true,
    'minute_id', v_minute_id,
    'version_id', v_version_id,
    'version_number', 1,
    'lock_version', v_lock
  );
end;
$$;

create or replace function public.create_meeting_minute_version(
  p_minute_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer,
  p_title text,
  p_body text,
  p_meeting_type text,
  p_meeting_type_other text,
  p_meeting_date date,
  p_meeting_time time without time zone,
  p_location text,
  p_participants jsonb,
  p_agenda_items jsonb,
  p_deliberations text,
  p_notes text,
  p_sections jsonb,
  p_gaps jsonb,
  p_flags jsonb,
  p_provider text,
  p_model text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_duration_ms integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_m record;
  v_type text := nullif(btrim(coalesce(p_meeting_type, '')), '');
  v_type_other text := nullif(btrim(coalesce(p_meeting_type_other, '')), '');
  v_location text := nullif(btrim(coalesce(p_location, '')), '');
  v_deliberations text := nullif(btrim(coalesce(p_deliberations, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_participants jsonb := coalesce(p_participants, '[]'::jsonb);
  v_agenda jsonb := coalesce(p_agenda_items, '[]'::jsonb);
  v_sections jsonb := coalesce(p_sections, '{}'::jsonb);
  v_gaps jsonb := coalesce(p_gaps, '[]'::jsonb);
  v_flags jsonb := coalesce(p_flags, '{}'::jsonb);
  v_snapshot jsonb;
  v_new_version integer;
  v_version_id uuid;
  v_lock integer;
  v_elem jsonb;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select m.id, m.organization_id, m.current_version, m.lock_version, m.updated_at
    into v_m
  from public.meeting_minutes m
  where m.id = p_minute_id
    and m.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'minute_not_found';
  end if;

  if v_m.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_m.lock_version,
      'updated_at', v_m.updated_at
    );
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 20000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  if v_type is null or v_type not in ('ago', 'age', 'conselho', 'administrativa', 'outro') then
    raise exception using errcode = '22023', message = 'invalid_meeting_type';
  end if;
  if v_type = 'outro' then
    if v_type_other is null or char_length(v_type_other) > 80 then
      raise exception using errcode = '22023', message = 'invalid_meeting_type_other';
    end if;
  elsif v_type_other is not null then
    raise exception using errcode = '22023', message = 'invalid_meeting_type_other';
  end if;
  if p_meeting_date is null then
    raise exception using errcode = '22023', message = 'invalid_meeting_date';
  end if;
  if v_location is not null and char_length(v_location) > 200 then
    raise exception using errcode = '22023', message = 'invalid_location';
  end if;
  if v_deliberations is not null and char_length(v_deliberations) > 8000 then
    raise exception using errcode = '22023', message = 'invalid_deliberations';
  end if;
  if v_notes is not null and char_length(v_notes) > 8000 then
    raise exception using errcode = '22023', message = 'invalid_notes';
  end if;

  if jsonb_typeof(v_participants) <> 'array' or jsonb_array_length(v_participants) > 100 then
    raise exception using errcode = '22023', message = 'invalid_participants';
  end if;
  for v_elem in select value from jsonb_array_elements(v_participants) loop
    if jsonb_typeof(v_elem) <> 'object'
       or not (v_elem ? 'name')
       or jsonb_typeof(v_elem -> 'name') <> 'string'
       or char_length(btrim(v_elem ->> 'name')) not between 1 and 120
       or (v_elem - 'name' - 'role') <> '{}'::jsonb
       or (
         v_elem ? 'role'
         and jsonb_typeof(v_elem -> 'role') <> 'null'
         and (
           jsonb_typeof(v_elem -> 'role') <> 'string'
           or char_length(btrim(v_elem ->> 'role')) not between 1 and 80
         )
       ) then
      raise exception using errcode = '22023', message = 'invalid_participants';
    end if;
  end loop;

  if jsonb_typeof(v_agenda) <> 'array' or jsonb_array_length(v_agenda) not between 1 and 50 then
    raise exception using errcode = '22023', message = 'invalid_agenda_items';
  end if;
  for v_elem in select value from jsonb_array_elements(v_agenda) loop
    if jsonb_typeof(v_elem) <> 'string'
       or char_length(btrim(v_elem #>> '{}')) not between 1 and 200 then
      raise exception using errcode = '22023', message = 'invalid_agenda_items';
    end if;
  end loop;

  if jsonb_typeof(v_sections) <> 'object'
     or not (
       v_sections ?& array['header', 'participants', 'agenda', 'deliberations', 'decisions', 'closing']
     )
     or jsonb_typeof(v_sections -> 'header') <> 'string'
     or jsonb_typeof(v_sections -> 'participants') <> 'array'
     or jsonb_typeof(v_sections -> 'agenda') <> 'array'
     or jsonb_typeof(v_sections -> 'deliberations') <> 'string'
     or jsonb_typeof(v_sections -> 'decisions') <> 'array'
     or jsonb_typeof(v_sections -> 'closing') <> 'string' then
    raise exception using errcode = '22023', message = 'invalid_sections';
  end if;

  if jsonb_typeof(v_gaps) <> 'array' or jsonb_array_length(v_gaps) > 20 then
    raise exception using errcode = '22023', message = 'invalid_gaps';
  end if;
  for v_elem in select value from jsonb_array_elements(v_gaps) loop
    if jsonb_typeof(v_elem) <> 'string'
       or char_length(btrim(v_elem #>> '{}')) not between 1 and 200 then
      raise exception using errcode = '22023', message = 'invalid_gaps';
    end if;
  end loop;

  if jsonb_typeof(v_flags) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_flags';
  end if;

  v_snapshot := jsonb_build_object(
    'meeting_type', v_type,
    'meeting_type_other', v_type_other,
    'meeting_date', to_char(p_meeting_date, 'YYYY-MM-DD'),
    'meeting_time', case
      when p_meeting_time is null then null
      else to_char(p_meeting_time, 'HH24:MI')
    end,
    'location', v_location,
    'participants', v_participants,
    'agenda_items', v_agenda,
    'deliberations', v_deliberations,
    'notes', v_notes
  );

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  v_new_version := v_m.current_version + 1;

  update public.meeting_minutes
     set title = btrim(p_title),
         body = btrim(p_body),
         meeting_type = v_type,
         meeting_type_other = v_type_other,
         meeting_date = p_meeting_date,
         meeting_time = p_meeting_time,
         location = v_location,
         participants = v_participants,
         agenda_items = v_agenda,
         deliberations = v_deliberations,
         notes = v_notes,
         current_version = v_new_version,
         status = 'draft',
         approved_by = null,
         approved_by_name = null,
         approved_at = null,
         approved_version = null,
         lock_version = lock_version + 1
   where id = p_minute_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  insert into public.meeting_minute_versions (
    minute_id, condominium_id, organization_id, version_number, title, body, status, origin,
    sections, input_snapshot, gaps, flags, provider, model, input_tokens, output_tokens,
    duration_ms, author_id, author_name
  ) values (
    p_minute_id, p_condominium_id, v_m.organization_id, v_new_version,
    btrim(p_title), btrim(p_body), 'draft', 'ai_generation',
    v_sections, v_snapshot, v_gaps, v_flags,
    left(nullif(btrim(coalesce(p_provider, '')), ''), 50),
    left(nullif(btrim(coalesce(p_model, '')), ''), 100),
    case when p_input_tokens is null or p_input_tokens < 0 then null else p_input_tokens end,
    case when p_output_tokens is null or p_output_tokens < 0 then null else p_output_tokens end,
    case when p_duration_ms is null or p_duration_ms < 0 then null else p_duration_ms end,
    v_uid, v_name
  )
  returning id into v_version_id;

  return jsonb_build_object(
    'ok', true,
    'minute_id', p_minute_id,
    'version_id', v_version_id,
    'version_number', v_new_version,
    'lock_version', v_lock,
    'status', 'draft'
  );
end;
$$;

create or replace function public.start_meeting_minute_revision(
  p_minute_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_m record;
  v_cur record;
  v_new_version integer;
  v_version_id uuid;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select m.id, m.organization_id, m.current_version, m.lock_version, m.status, m.updated_at
    into v_m
  from public.meeting_minutes m
  where m.id = p_minute_id
    and m.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'minute_not_found';
  end if;

  if v_m.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_m.lock_version,
      'updated_at', v_m.updated_at
    );
  end if;

  if v_m.status <> 'approved' then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;

  select v.title, v.body, v.sections, v.input_snapshot, v.gaps, v.flags, v.provider, v.model
    into v_cur
  from public.meeting_minute_versions v
  where v.minute_id = p_minute_id
    and v.version_number = v_m.current_version;

  if not found then
    raise exception using errcode = 'P0002', message = 'version_not_found';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  v_new_version := v_m.current_version + 1;

  update public.meeting_minutes
     set current_version = v_new_version,
         status = 'draft',
         approved_by = null,
         approved_by_name = null,
         approved_at = null,
         approved_version = null,
         lock_version = lock_version + 1
   where id = p_minute_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  insert into public.meeting_minute_versions (
    minute_id, condominium_id, organization_id, version_number, title, body, status, origin,
    sections, input_snapshot, gaps, flags, provider, model, author_id, author_name
  ) values (
    p_minute_id, p_condominium_id, v_m.organization_id, v_new_version,
    v_cur.title, v_cur.body, 'draft', 'manual_edit',
    v_cur.sections, v_cur.input_snapshot, v_cur.gaps, v_cur.flags, v_cur.provider, v_cur.model,
    v_uid, v_name
  )
  returning id into v_version_id;

  return jsonb_build_object(
    'ok', true,
    'minute_id', p_minute_id,
    'version_id', v_version_id,
    'version_number', v_new_version,
    'lock_version', v_lock,
    'status', 'draft'
  );
end;
$$;

create or replace function public.update_meeting_minute_draft(
  p_minute_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer,
  p_title text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_m record;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select m.id, m.current_version, m.lock_version, m.status, m.updated_at
    into v_m
  from public.meeting_minutes m
  where m.id = p_minute_id
    and m.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'minute_not_found';
  end if;

  if v_m.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_m.lock_version,
      'updated_at', v_m.updated_at
    );
  end if;

  if v_m.status <> 'draft' then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 20000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  update public.meeting_minutes
     set title = btrim(p_title),
         body = btrim(p_body),
         lock_version = lock_version + 1
   where id = p_minute_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  update public.meeting_minute_versions
     set title = btrim(p_title),
         body = btrim(p_body),
         origin = 'manual_edit',
         updated_by = v_uid,
         updated_by_name = v_name
   where minute_id = p_minute_id
     and version_number = v_m.current_version;

  return jsonb_build_object(
    'ok', true,
    'minute_id', p_minute_id,
    'version_number', v_m.current_version,
    'lock_version', v_lock,
    'status', 'draft'
  );
end;
$$;

create or replace function public.approve_meeting_minute(
  p_minute_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_m record;
  v_lock integer;
  v_approved_at timestamptz;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select m.id, m.current_version, m.lock_version, m.status, m.updated_at
    into v_m
  from public.meeting_minutes m
  where m.id = p_minute_id
    and m.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'minute_not_found';
  end if;

  if v_m.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_m.lock_version,
      'updated_at', v_m.updated_at
    );
  end if;

  if v_m.status <> 'draft' then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  update public.meeting_minutes
     set status = 'approved',
         approved_by = v_uid,
         approved_by_name = v_name,
         approved_at = now(),
         approved_version = v_m.current_version,
         lock_version = lock_version + 1
   where id = p_minute_id
     and condominium_id = p_condominium_id
  returning lock_version, approved_at into v_lock, v_approved_at;

  update public.meeting_minute_versions
     set status = 'approved'
   where minute_id = p_minute_id
     and condominium_id = p_condominium_id
     and version_number = v_m.current_version;

  return jsonb_build_object(
    'ok', true,
    'minute_id', p_minute_id,
    'status', 'approved',
    'approved_version', v_m.current_version,
    'approved_by', v_uid,
    'approved_by_name', v_name,
    'approved_at', v_approved_at,
    'lock_version', v_lock
  );
end;
$$;

create or replace function public.delete_meeting_minute(
  p_minute_id uuid,
  p_condominium_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  delete from public.meeting_minutes m
   where m.id = p_minute_id
     and m.condominium_id = p_condominium_id;

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'minute_not_found';
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- TAREFAS — CRUD e status (manuais, sem IA; D-48 a D-52/D-58)
-- ---------------------------------------------------------------------------
create or replace function public.create_task(
  p_condominium_id uuid,
  p_title text,
  p_description text,
  p_due_date date,
  p_priority text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_name text;
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_priority_text text := coalesce(nullif(btrim(coalesce(p_priority, '')), ''), 'medium');
  v_priority public.task_priority;
  v_task_id uuid;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select c.organization_id into v_org
  from public.condominiums c
  where c.id = p_condominium_id;

  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if v_description is not null and char_length(v_description) > 2000 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;
  if v_priority_text not in ('low', 'medium', 'high') then
    raise exception using errcode = '22023', message = 'invalid_priority';
  end if;
  v_priority := v_priority_text::public.task_priority;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  insert into public.tasks (
    organization_id, condominium_id, title, description, due_date, priority, status,
    lock_version, created_by, created_by_name
  ) values (
    v_org, p_condominium_id, btrim(p_title), v_description, p_due_date, v_priority, 'pending',
    1, v_uid, v_name
  )
  returning id into v_task_id;

  return jsonb_build_object(
    'ok', true,
    'task_id', v_task_id,
    'status', 'pending',
    'priority', v_priority_text,
    'lock_version', 1
  );
end;
$$;

create or replace function public.update_task(
  p_task_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer,
  p_title text,
  p_description text,
  p_due_date date,
  p_priority text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t record;
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_priority_text text := nullif(btrim(coalesce(p_priority, '')), '');
  v_priority public.task_priority;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select t.id, t.lock_version, t.status, t.priority, t.updated_at
    into v_t
  from public.tasks t
  where t.id = p_task_id
    and t.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'task_not_found';
  end if;

  if v_t.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_t.lock_version,
      'updated_at', v_t.updated_at
    );
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if v_description is not null and char_length(v_description) > 2000 then
    raise exception using errcode = '22023', message = 'invalid_description';
  end if;
  if v_priority_text is null or v_priority_text not in ('low', 'medium', 'high') then
    raise exception using errcode = '22023', message = 'invalid_priority';
  end if;
  v_priority := v_priority_text::public.task_priority;

  update public.tasks
     set title = btrim(p_title),
         description = v_description,
         due_date = p_due_date,
         priority = v_priority,
         lock_version = lock_version + 1
   where id = p_task_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  return jsonb_build_object(
    'ok', true,
    'task_id', p_task_id,
    'status', v_t.status::text,
    'lock_version', v_lock
  );
end;
$$;

create or replace function public.update_task_status(
  p_task_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t record;
  v_status_text text := nullif(btrim(coalesce(p_status, '')), '');
  v_status public.task_status;
  v_completed_at timestamptz;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select t.id, t.lock_version, t.status, t.updated_at
    into v_t
  from public.tasks t
  where t.id = p_task_id
    and t.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'task_not_found';
  end if;

  if v_t.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_t.lock_version,
      'updated_at', v_t.updated_at
    );
  end if;

  if v_status_text is null or v_status_text not in ('pending', 'in_progress', 'done') then
    raise exception using errcode = '22023', message = 'invalid_status';
  end if;
  v_status := v_status_text::public.task_status;

  v_completed_at := case when v_status = 'done' then now() else null end;

  update public.tasks
     set status = v_status,
         completed_at = v_completed_at,
         lock_version = lock_version + 1
   where id = p_task_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  return jsonb_build_object(
    'ok', true,
    'task_id', p_task_id,
    'status', v_status_text,
    'completed_at', v_completed_at,
    'lock_version', v_lock
  );
end;
$$;

create or replace function public.delete_task(
  p_task_id uuid,
  p_condominium_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  delete from public.tasks t
   where t.id = p_task_id
     and t.condominium_id = p_condominium_id;

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'task_not_found';
  end if;

  return true;
end;
$$;
