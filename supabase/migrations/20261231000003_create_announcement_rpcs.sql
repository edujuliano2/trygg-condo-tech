-- Incremento 4 — E1: RPCs de limites e ciclo de vida de comunicados.
-- Todas SECURITY DEFINER, SET search_path = '', referências qualificadas.
-- ADR-016/ADR-017 / plano técnico §4.4 e §6.

-- Reserva atômica de geração (limites 10/h/usuário e 100/mês/org por padrão)
create or replace function public.reserve_announcement_generation(
  p_condominium_id uuid,
  p_user_hour_limit integer default 10,
  p_org_month_limit integer default 100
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
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 10), 1), 10000);
  v_month_limit integer := least(greatest(coalesce(p_org_month_limit, 100), 1), 100000);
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
    and u.kind = 'announcement_generation'
    and u.created_at >= now() - interval '1 hour';

  if v_user_used >= v_hour_limit then
    select min(u.created_at) into v_oldest
    from public.ai_usage u
    where u.user_id = v_uid
      and u.kind = 'announcement_generation'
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
    and u.kind = 'announcement_generation'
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
  values (v_org, p_condominium_id, v_uid, 'announcement_generation', 'accepted')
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

-- Finaliza a reserva de geração (tokens/duração/status; sem conteúdo)
create or replace function public.finalize_announcement_generation(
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
     and kind = 'announcement_generation'
     and status = 'accepted';

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'usage_not_found';
  end if;

  return true;
end;
$$;

-- Resumo de uso de gerações de comunicados para a UI
create or replace function public.get_announcement_usage_summary(
  p_condominium_id uuid,
  p_user_hour_limit integer default 10,
  p_org_month_limit integer default 100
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
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 10), 1), 10000);
  v_month_limit integer := least(greatest(coalesce(p_org_month_limit, 100), 1), 100000);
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
    and u.kind = 'announcement_generation'
    and u.created_at >= now() - interval '1 hour';

  select count(*) into v_org_used
  from public.ai_usage u
  where u.organization_id = v_org
    and u.kind = 'announcement_generation'
    and u.created_at >= date_trunc('month', now());

  return jsonb_build_object(
    'user_used_hour', v_user_used,
    'user_limit_hour', v_hour_limit,
    'org_used_month', v_org_used,
    'org_limit_month', v_month_limit
  );
end;
$$;

-- Cria comunicado (rascunho v1) e versão 1 a partir da geração IA
create or replace function public.create_announcement_draft(
  p_condominium_id uuid,
  p_title text,
  p_subject text,
  p_body text,
  p_solicitation text,
  p_sources jsonb,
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
  v_sources jsonb := coalesce(p_sources, '[]'::jsonb);
  v_gaps jsonb := coalesce(p_gaps, '[]'::jsonb);
  v_flags jsonb := coalesce(p_flags, '{}'::jsonb);
  v_announcement_id uuid;
  v_version_id uuid;
  v_lock integer;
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
  if p_subject is null or char_length(btrim(p_subject)) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'invalid_subject';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  if p_solicitation is null or char_length(btrim(p_solicitation)) not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'invalid_solicitation';
  end if;
  if jsonb_typeof(v_sources) <> 'array' or jsonb_array_length(v_sources) > 50 then
    raise exception using errcode = '22023', message = 'invalid_sources';
  end if;
  if jsonb_typeof(v_gaps) <> 'array' or jsonb_array_length(v_gaps) > 50 then
    raise exception using errcode = '22023', message = 'invalid_gaps';
  end if;
  if jsonb_typeof(v_flags) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_flags';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;

  v_name := coalesce(v_name, 'Síndico');

  insert into public.announcements (
    organization_id, condominium_id, title, subject, body, status,
    current_version, lock_version, created_by, created_by_name
  ) values (
    v_org, p_condominium_id, btrim(p_title), btrim(p_subject), btrim(p_body), 'draft',
    1, 1, v_uid, v_name
  )
  returning id, lock_version into v_announcement_id, v_lock;

  insert into public.announcement_versions (
    announcement_id, condominium_id, organization_id, version_number,
    title, subject, body, status, origin, solicitation, sources, gaps, flags,
    provider, model, input_tokens, output_tokens, duration_ms, author_id, author_name
  ) values (
    v_announcement_id, p_condominium_id, v_org, 1,
    btrim(p_title), btrim(p_subject), btrim(p_body), 'draft', 'ai_generation',
    btrim(p_solicitation), v_sources, v_gaps, v_flags,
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
    'announcement_id', v_announcement_id,
    'version_id', v_version_id,
    'version_number', 1,
    'lock_version', v_lock
  );
end;
$$;

-- Gera nova versão por IA para comunicado existente (lock otimista)
create or replace function public.create_announcement_version(
  p_announcement_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer,
  p_title text,
  p_subject text,
  p_body text,
  p_solicitation text,
  p_sources jsonb,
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
  v_a record;
  v_sources jsonb := coalesce(p_sources, '[]'::jsonb);
  v_gaps jsonb := coalesce(p_gaps, '[]'::jsonb);
  v_flags jsonb := coalesce(p_flags, '{}'::jsonb);
  v_new_version integer;
  v_version_id uuid;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select a.id, a.organization_id, a.current_version, a.lock_version, a.updated_at
    into v_a
  from public.announcements a
  where a.id = p_announcement_id
    and a.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'announcement_not_found';
  end if;

  if v_a.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_a.lock_version,
      'updated_at', v_a.updated_at
    );
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_subject is null or char_length(btrim(p_subject)) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'invalid_subject';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;
  if p_solicitation is null or char_length(btrim(p_solicitation)) not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'invalid_solicitation';
  end if;
  if jsonb_typeof(v_sources) <> 'array' or jsonb_array_length(v_sources) > 50 then
    raise exception using errcode = '22023', message = 'invalid_sources';
  end if;
  if jsonb_typeof(v_gaps) <> 'array' or jsonb_array_length(v_gaps) > 50 then
    raise exception using errcode = '22023', message = 'invalid_gaps';
  end if;
  if jsonb_typeof(v_flags) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_flags';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  v_new_version := v_a.current_version + 1;

  update public.announcements
     set title = btrim(p_title),
         subject = btrim(p_subject),
         body = btrim(p_body),
         current_version = v_new_version,
         status = 'draft',
         approved_by = null,
         approved_by_name = null,
         approved_at = null,
         approved_version = null,
         lock_version = lock_version + 1
   where id = p_announcement_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  insert into public.announcement_versions (
    announcement_id, condominium_id, organization_id, version_number,
    title, subject, body, status, origin, solicitation, sources, gaps, flags,
    provider, model, input_tokens, output_tokens, duration_ms, author_id, author_name
  ) values (
    p_announcement_id, p_condominium_id, v_a.organization_id, v_new_version,
    btrim(p_title), btrim(p_subject), btrim(p_body), 'draft', 'ai_generation',
    btrim(p_solicitation), v_sources, v_gaps, v_flags,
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
    'announcement_id', p_announcement_id,
    'version_id', v_version_id,
    'version_number', v_new_version,
    'lock_version', v_lock,
    'status', 'draft'
  );
end;
$$;

-- Inicia revisão de comunicado aprovado: cria nova versão em rascunho
create or replace function public.start_announcement_revision(
  p_announcement_id uuid,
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
  v_a record;
  v_cur record;
  v_new_version integer;
  v_version_id uuid;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select a.id, a.organization_id, a.current_version, a.lock_version, a.status, a.updated_at
    into v_a
  from public.announcements a
  where a.id = p_announcement_id
    and a.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'announcement_not_found';
  end if;

  if v_a.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_a.lock_version,
      'updated_at', v_a.updated_at
    );
  end if;

  if v_a.status <> 'approved' then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;

  select v.title, v.subject, v.body, v.solicitation, v.sources, v.gaps, v.flags
    into v_cur
  from public.announcement_versions v
  where v.announcement_id = p_announcement_id
    and v.version_number = v_a.current_version;

  if not found then
    raise exception using errcode = 'P0002', message = 'version_not_found';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  v_new_version := v_a.current_version + 1;

  update public.announcements
     set current_version = v_new_version,
         status = 'draft',
         approved_by = null,
         approved_by_name = null,
         approved_at = null,
         approved_version = null,
         lock_version = lock_version + 1
   where id = p_announcement_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  insert into public.announcement_versions (
    announcement_id, condominium_id, organization_id, version_number,
    title, subject, body, status, origin, solicitation, sources, gaps, flags,
    author_id, author_name
  ) values (
    p_announcement_id, p_condominium_id, v_a.organization_id, v_new_version,
    v_cur.title, v_cur.subject, v_cur.body, 'draft', 'manual_edit',
    v_cur.solicitation, v_cur.sources, v_cur.gaps, v_cur.flags,
    v_uid, v_name
  )
  returning id into v_version_id;

  return jsonb_build_object(
    'ok', true,
    'announcement_id', p_announcement_id,
    'version_id', v_version_id,
    'version_number', v_new_version,
    'lock_version', v_lock,
    'status', 'draft'
  );
end;
$$;

-- Edição manual do rascunho (versão atual)
create or replace function public.update_announcement_draft(
  p_announcement_id uuid,
  p_condominium_id uuid,
  p_expected_lock_version integer,
  p_title text,
  p_subject text,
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
  v_a record;
  v_lock integer;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select a.id, a.current_version, a.lock_version, a.status, a.updated_at
    into v_a
  from public.announcements a
  where a.id = p_announcement_id
    and a.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'announcement_not_found';
  end if;

  if v_a.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_a.lock_version,
      'updated_at', v_a.updated_at
    );
  end if;

  if v_a.status <> 'draft' then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then
    raise exception using errcode = '22023', message = 'invalid_title';
  end if;
  if p_subject is null or char_length(btrim(p_subject)) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'invalid_subject';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'invalid_body';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  update public.announcements
     set title = btrim(p_title),
         subject = btrim(p_subject),
         body = btrim(p_body),
         lock_version = lock_version + 1
   where id = p_announcement_id
     and condominium_id = p_condominium_id
  returning lock_version into v_lock;

  update public.announcement_versions
     set title = btrim(p_title),
         subject = btrim(p_subject),
         body = btrim(p_body),
         origin = 'manual_edit',
         updated_by = v_uid,
         updated_by_name = v_name
   where announcement_id = p_announcement_id
     and version_number = v_a.current_version;

  return jsonb_build_object(
    'ok', true,
    'announcement_id', p_announcement_id,
    'version_number', v_a.current_version,
    'lock_version', v_lock,
    'status', 'draft'
  );
end;
$$;

-- Aprovação explícita pelo síndico (somente rascunho; registra autor/data/versão)
create or replace function public.approve_announcement(
  p_announcement_id uuid,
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
  v_a record;
  v_lock integer;
  v_approved_at timestamptz;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select a.id, a.current_version, a.lock_version, a.status, a.updated_at
    into v_a
  from public.announcements a
  where a.id = p_announcement_id
    and a.condominium_id = p_condominium_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'announcement_not_found';
  end if;

  if v_a.lock_version is distinct from p_expected_lock_version then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'current_lock_version', v_a.lock_version,
      'updated_at', v_a.updated_at
    );
  end if;

  if v_a.status <> 'draft' then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), 'Síndico')
    into v_name
  from public.users u
  where u.id = v_uid;
  v_name := coalesce(v_name, 'Síndico');

  update public.announcements
     set status = 'approved',
         approved_by = v_uid,
         approved_by_name = v_name,
         approved_at = now(),
         approved_version = v_a.current_version,
         lock_version = lock_version + 1
   where id = p_announcement_id
     and condominium_id = p_condominium_id
  returning lock_version, approved_at into v_lock, v_approved_at;

  update public.announcement_versions
     set status = 'approved'
   where announcement_id = p_announcement_id
     and condominium_id = p_condominium_id
     and version_number = v_a.current_version;

  return jsonb_build_object(
    'ok', true,
    'announcement_id', p_announcement_id,
    'status', 'approved',
    'approved_version', v_a.current_version,
    'approved_by', v_uid,
    'approved_by_name', v_name,
    'approved_at', v_approved_at,
    'lock_version', v_lock
  );
end;
$$;

-- Exclusão do comunicado e versões (cascata; trigger audita)
create or replace function public.delete_announcement(
  p_announcement_id uuid,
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

  delete from public.announcements a
   where a.id = p_announcement_id
     and a.condominium_id = p_condominium_id;

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'announcement_not_found';
  end if;

  return true;
end;
$$;
