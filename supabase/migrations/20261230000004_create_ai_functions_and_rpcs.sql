-- Incremento 3 — E1: RPCs de busca vetorial, indexação e consumo/limites de IA.
-- Todas as funções usam SET search_path = '' e referências qualificadas.
-- ADR-012 / ADR-013 / plano técnico §4.5.

-- Busca vetorial filtrada por condomínio/organização (RLS aplicada via SECURITY INVOKER)
create or replace function public.match_document_chunks(
  p_condominium_id uuid,
  p_query_embedding text,
  p_match_count integer default 8,
  p_min_similarity double precision default 0.30
)
returns table (
  chunk_id uuid,
  document_id uuid,
  document_title text,
  content text,
  page_number integer,
  chunk_index integer,
  similarity double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    dc.id as chunk_id,
    dc.document_id,
    d.title as document_title,
    dc.content,
    dc.page_number,
    dc.chunk_index,
    (1 - (dc.embedding operator(extensions.<=>) (p_query_embedding::extensions.vector(1536))))::double precision as similarity
  from public.document_chunks dc
  join public.condominium_documents d
    on d.id = dc.document_id
   and d.condominium_id = dc.condominium_id
  where dc.condominium_id = p_condominium_id
    and public.is_condominium_member(p_condominium_id)
    and d.indexing_status = 'indexed'
    and (1 - (dc.embedding operator(extensions.<=>) (p_query_embedding::extensions.vector(1536)))) >= coalesce(p_min_similarity, 0.30)
  order by dc.embedding operator(extensions.<=>) (p_query_embedding::extensions.vector(1536))
  limit least(greatest(coalesce(p_match_count, 8), 1), 20);
$$;

-- Claim atômico para indexação (evita execução concorrente/duplicada)
create or replace function public.claim_document_for_indexing(
  p_condominium_id uuid,
  p_document_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc record;
begin
  if auth.uid() is null or not public.is_condominium_member(p_condominium_id) then
    return null;
  end if;

  select d.id, d.storage_bucket, d.storage_path, d.mime_type, d.title
    into v_doc
  from public.condominium_documents d
  where d.id = p_document_id
    and d.condominium_id = p_condominium_id
    and d.mime_type in (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    )
    and (
      d.indexing_status in ('pending', 'failed')
      or (
        d.indexing_status = 'indexing'
        and (d.indexing_started_at is null or d.indexing_started_at < now() - interval '10 minutes')
      )
    )
  for update;

  if not found then
    return null;
  end if;

  update public.condominium_documents
     set indexing_status = 'indexing',
         indexing_started_at = now(),
         indexing_error = null
   where id = p_document_id
     and condominium_id = p_condominium_id;

  return jsonb_build_object(
    'document_id', v_doc.id,
    'storage_bucket', v_doc.storage_bucket,
    'storage_path', v_doc.storage_path,
    'mime_type', v_doc.mime_type,
    'title', v_doc.title
  );
end;
$$;

-- Remove chunks de um documento (reindexação/limpeza em falha)
create or replace function public.delete_document_chunks(
  p_condominium_id uuid,
  p_document_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if not exists (
    select 1
    from public.condominium_documents d
    where d.id = p_document_id
      and d.condominium_id = p_condominium_id
  ) then
    return null;
  end if;

  delete from public.document_chunks dc
   where dc.document_id = p_document_id
     and dc.condominium_id = p_condominium_id;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Grava um lote de chunks (≤64) com embedding (texto/vetor) convertido no servidor
create or replace function public.insert_document_chunks(
  p_condominium_id uuid,
  p_document_id uuid,
  p_chunks jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if not exists (
    select 1
    from public.condominium_documents d
    where d.id = p_document_id
      and d.condominium_id = p_condominium_id
  ) then
    raise exception using errcode = 'P0002', message = 'document_not_found';
  end if;

  if p_chunks is null
     or jsonb_typeof(p_chunks) <> 'array'
     or jsonb_array_length(p_chunks) < 1
     or jsonb_array_length(p_chunks) > 64 then
    raise exception using errcode = '22023', message = 'invalid_chunks_payload';
  end if;

  insert into public.document_chunks (
    document_id,
    condominium_id,
    chunk_index,
    page_number,
    content,
    embedding
  )
  select
    p_document_id,
    p_condominium_id,
    (t.elem ->> 'chunk_index')::integer,
    nullif(t.elem ->> 'page_number', '')::integer,
    t.elem ->> 'content',
    (
      case
        when jsonb_typeof(t.elem -> 'embedding') = 'array' then (
          select '[' || string_agg(item.value, ',') || ']'
          from jsonb_array_elements_text(t.elem -> 'embedding') as item(value)
        )
        else t.elem ->> 'embedding'
      end
    )::extensions.vector(1536)
  from jsonb_array_elements(p_chunks) as t(elem);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Finaliza a indexação (indexed|failed); trigger audit_document_change registra o evento
create or replace function public.finish_document_indexing(
  p_condominium_id uuid,
  p_document_id uuid,
  p_status text,
  p_error_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text;
begin
  if auth.uid() is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if p_status not in ('indexed', 'failed') then
    raise exception using errcode = '22023', message = 'invalid_indexing_status';
  end if;

  if p_status = 'failed' then
    v_error := left(coalesce(nullif(btrim(p_error_code), ''), 'unknown'), 100);
  else
    v_error := null;
  end if;

  update public.condominium_documents d
     set indexing_status = p_status,
         indexing_error = v_error,
         indexed_at = case when p_status = 'indexed' then now() else null end,
         indexing_started_at = null
   where d.id = p_document_id
     and d.condominium_id = p_condominium_id
     and d.indexing_status = 'indexing';

  return found;
end;
$$;

-- Reserva atômica de pergunta (limites D-20) em ai_usage
create or replace function public.reserve_ai_question(
  p_condominium_id uuid,
  p_user_hour_limit integer,
  p_org_month_limit integer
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
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 20), 1), 10000);
  v_month_limit integer := least(greatest(coalesce(p_org_month_limit, 300), 1), 100000);
  v_usage_id uuid;
  v_oldest timestamptz;
  v_retry integer := 0;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select c.organization_id into v_org from public.condominiums c where c.id = p_condominium_id;
  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_org::text)::bigint);

  select count(*) into v_user_used
  from public.ai_usage u
  where u.user_id = v_uid
    and u.kind = 'question'
    and u.created_at >= now() - interval '1 hour';

  if v_user_used >= v_hour_limit then
    select min(u.created_at) into v_oldest
    from public.ai_usage u
    where u.user_id = v_uid
      and u.kind = 'question'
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
    and u.kind = 'question'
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
  values (v_org, p_condominium_id, v_uid, 'question', 'accepted')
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

-- Registro de metadados por chamada ao provedor (sem conteúdo — D-22)
create or replace function public.log_ai_usage_call(
  p_condominium_id uuid,
  p_conversation_id uuid,
  p_kind text,
  p_provider text,
  p_model text,
  p_status text,
  p_error_code text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_duration_ms integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_id uuid;
  v_conv uuid := null;
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if p_kind not in ('embedding', 'chat') then
    raise exception using errcode = '22023', message = 'invalid_ai_usage_kind';
  end if;

  if p_status not in ('success', 'error', 'timeout') then
    raise exception using errcode = '22023', message = 'invalid_ai_usage_status';
  end if;

  select c.organization_id into v_org from public.condominiums c where c.id = p_condominium_id;
  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  if p_conversation_id is not null then
    select cv.id into v_conv
    from public.conversations cv
    where cv.id = p_conversation_id
      and cv.condominium_id = p_condominium_id
      and cv.user_id = v_uid;
  end if;

  insert into public.ai_usage (
    organization_id,
    condominium_id,
    user_id,
    conversation_id,
    kind,
    provider,
    model,
    status,
    error_code,
    input_tokens,
    output_tokens,
    duration_ms
  ) values (
    v_org,
    p_condominium_id,
    v_uid,
    v_conv,
    p_kind,
    left(nullif(btrim(p_provider), ''), 50),
    left(nullif(btrim(p_model), ''), 100),
    p_status,
    left(nullif(btrim(p_error_code), ''), 100),
    case when p_input_tokens is null or p_input_tokens < 0 then null else p_input_tokens end,
    case when p_output_tokens is null or p_output_tokens < 0 then null else p_output_tokens end,
    case when p_duration_ms is null or p_duration_ms < 0 then null else p_duration_ms end
  ) returning id into v_id;

  return v_id;
end;
$$;

-- Resumo de consumo para o indicador na UI (RF-11 — Should)
create or replace function public.get_ai_usage_summary(
  p_condominium_id uuid,
  p_user_hour_limit integer default 20,
  p_org_month_limit integer default 300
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
  v_hour_limit integer := least(greatest(coalesce(p_user_hour_limit, 20), 1), 10000);
  v_month_limit integer := least(greatest(coalesce(p_org_month_limit, 300), 1), 100000);
begin
  if v_uid is null or not public.is_condominium_member(p_condominium_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  select c.organization_id into v_org from public.condominiums c where c.id = p_condominium_id;
  if v_org is null then
    raise exception using errcode = 'P0002', message = 'condominium_not_found';
  end if;

  select count(*) into v_user_used
  from public.ai_usage u
  where u.user_id = v_uid
    and u.kind = 'question'
    and u.created_at >= now() - interval '1 hour';

  select count(*) into v_org_used
  from public.ai_usage u
  where u.organization_id = v_org
    and u.kind = 'question'
    and u.created_at >= date_trunc('month', now());

  return jsonb_build_object(
    'user_used_hour', v_user_used,
    'user_limit_hour', v_hour_limit,
    'org_used_month', v_org_used,
    'org_limit_month', v_month_limit
  );
end;
$$;
