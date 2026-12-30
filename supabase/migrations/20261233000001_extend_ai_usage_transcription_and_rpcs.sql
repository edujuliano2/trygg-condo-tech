-- Incremento 6 — E1: extensão aditiva de ai_usage para transcrições e RPCs de limites.
-- ADR-020 / plano técnico §4. Aplicada via MCP supabase-condo. Sem novas tabelas/colunas.

alter table public.ai_usage
  drop constraint ai_usage_kind_check;

alter table public.ai_usage
  add constraint ai_usage_kind_check
  check (
    kind in (
      'question',
      'embedding',
      'chat',
      'announcement_generation',
      'meeting_minute_generation',
      'transcription'
    )
  );

alter table public.ai_usage
  drop constraint ai_usage_kind_status_check;

alter table public.ai_usage
  add constraint ai_usage_kind_status_check check (
    (kind = 'question' and status in ('accepted', 'success', 'abstained', 'error', 'timeout'))
    or (kind in ('embedding', 'chat') and status in ('success', 'error', 'timeout'))
    or (
      kind in ('announcement_generation', 'meeting_minute_generation')
      and status in ('accepted', 'success', 'error', 'timeout')
    )
    or (
      kind = 'transcription'
      and status in ('accepted', 'success', 'error', 'timeout')
    )
  );

create index ai_usage_user_transcription_idx
  on public.ai_usage (user_id, created_at desc)
  where kind = 'transcription';

create index ai_usage_org_transcription_idx
  on public.ai_usage (organization_id, created_at desc)
  where kind = 'transcription';

-- Reserva de transcrição (20/h/usuário e 300 min/mês/org por padrão; D-66)
create or replace function public.reserve_transcription(
  p_condominium_id uuid,
  p_audio_duration_ms integer,
  p_user_hour_limit integer default 20,
  p_org_month_minutes integer default 300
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
  v_org_used_ms bigint;
  v_org_used_minutes integer;
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 20), 1), 10000);
  v_month_minutes integer := least(greatest(coalesce(p_org_month_minutes, 300), 1), 1000000);
  v_limit_ms bigint;
  v_usage_id uuid;
  v_oldest timestamptz;
  v_retry integer := 0;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if p_audio_duration_ms is null
     or p_audio_duration_ms < 500
     or p_audio_duration_ms > 120000 then
    raise exception using errcode = '22023', message = 'invalid_duration';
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
    and u.kind = 'transcription'
    and u.created_at >= now() - interval '1 hour';

  if v_user_used >= v_hour_limit then
    select min(u.created_at) into v_oldest
    from public.ai_usage u
    where u.user_id = v_uid
      and u.kind = 'transcription'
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

  select coalesce(sum(u.duration_ms), 0)::bigint into v_org_used_ms
  from public.ai_usage u
  where u.organization_id = v_org
    and u.kind = 'transcription'
    and u.created_at >= date_trunc('month', now());

  v_limit_ms := v_month_minutes::bigint * 60000;

  if v_org_used_ms + p_audio_duration_ms > v_limit_ms then
    v_org_used_minutes := ceil(v_org_used_ms / 60000.0)::integer;
    return jsonb_build_object(
      'allowed', false,
      'scope', 'org_month',
      'limit', v_month_minutes,
      'used', v_org_used_minutes,
      'retry_after_seconds', null
    );
  end if;

  insert into public.ai_usage (
    organization_id, condominium_id, user_id, kind, status, duration_ms
  ) values (
    v_org, p_condominium_id, v_uid, 'transcription', 'accepted', p_audio_duration_ms
  )
  returning id into v_usage_id;

  return jsonb_build_object(
    'allowed', true,
    'usage_id', v_usage_id,
    'user_used_hour', v_user_used + 1,
    'user_limit_hour', v_hour_limit,
    'org_used_minutes', ceil((v_org_used_ms + p_audio_duration_ms) / 60000.0)::integer,
    'org_limit_minutes', v_month_minutes
  );
end;
$$;

create or replace function public.finalize_transcription(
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

  if p_duration_ms is not null
     and (p_duration_ms < 500 or p_duration_ms > 120000) then
    raise exception using errcode = '22023', message = 'invalid_duration';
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
         duration_ms = coalesce(p_duration_ms, duration_ms)
   where id = p_usage_id
     and user_id = v_uid
     and kind = 'transcription'
     and status = 'accepted';

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception using errcode = 'P0002', message = 'usage_not_found';
  end if;

  return true;
end;
$$;

create or replace function public.get_transcription_usage_summary(
  p_condominium_id uuid,
  p_user_hour_limit integer default 20,
  p_org_month_minutes integer default 300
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
  v_org_used_ms bigint;
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 20), 1), 10000);
  v_month_minutes integer := least(greatest(coalesce(p_org_month_minutes, 300), 1), 1000000);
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
    and u.kind = 'transcription'
    and u.created_at >= now() - interval '1 hour';

  select coalesce(sum(u.duration_ms), 0)::bigint into v_org_used_ms
  from public.ai_usage u
  where u.organization_id = v_org
    and u.kind = 'transcription'
    and u.created_at >= date_trunc('month', now());

  return jsonb_build_object(
    'user_used_hour', v_user_used,
    'user_limit_hour', v_hour_limit,
    'org_used_minutes', ceil(v_org_used_ms / 60000.0)::integer,
    'org_limit_minutes', v_month_minutes
  );
end;
$$;

revoke all on function public.reserve_transcription(uuid, integer, integer, integer) from public, anon;
grant execute on function public.reserve_transcription(uuid, integer, integer, integer) to authenticated, service_role;

revoke all on function public.finalize_transcription(uuid, text, text, text, text, integer, integer, integer) from public, anon;
grant execute on function public.finalize_transcription(uuid, text, text, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.get_transcription_usage_summary(uuid, integer, integer) from public, anon;
grant execute on function public.get_transcription_usage_summary(uuid, integer, integer) to authenticated, service_role;
