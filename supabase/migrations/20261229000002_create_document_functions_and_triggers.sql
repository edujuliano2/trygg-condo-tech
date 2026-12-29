-- Migration 20261229000002 — Helpers, triggers de autor/cota/auditoria (Incremento 2)
-- ADR-010 / ADR-011 / ADR-006 / D-14. search_path = '' em todas as funções.

-- ---------------------------------------------------------------------------
-- Helpers de autorização/tenant
-- ---------------------------------------------------------------------------
create or replace function public.is_condominium_member(target_condominium_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.condominiums c
    join public.organization_members m
      on m.organization_id = c.organization_id
    where c.id = target_condominium_id
      and m.user_id = auth.uid()
  );
$$;

-- Valida o caminho {organization_id}/{condominium_id}/... sem lançar exceção
-- para caminhos inválidos; verifica vínculo do usuário e correspondência org/condomínio.
create or replace function public.can_access_condominium_path(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org_text text;
  v_condo_text text;
  v_uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if object_name is null then
    return false;
  end if;

  v_org_text := split_part(object_name, '/', 1);
  v_condo_text := split_part(object_name, '/', 2);

  if v_org_text !~* v_uuid_re or v_condo_text !~* v_uuid_re then
    return false;
  end if;

  return exists (
    select 1
    from public.condominiums c
    join public.organization_members m
      on m.organization_id = c.organization_id
    where c.id = v_condo_text::uuid
      and c.organization_id = v_org_text::uuid
      and m.user_id = auth.uid()
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: define autor e snapshot do nome no upload
-- ---------------------------------------------------------------------------
create or replace function public.set_document_author_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_name text;
begin
  v_user_id := coalesce(new.uploaded_by, auth.uid());
  new.uploaded_by := v_user_id;

  if v_user_id is not null then
    select left(btrim(u.full_name), 150)
      into v_name
      from public.users u
     where u.id = v_user_id;
  end if;

  if v_name is null or v_name = '' then
    v_name := left(coalesce(new.uploaded_by_name, 'Usuário'), 150);
  end if;

  new.uploaded_by_name := v_name;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: cota de armazenamento por organização (5 GiB = 5.368.709.120 bytes)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_document_storage_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_used bigint;
  v_quota constant bigint := 5368709120;
begin
  select c.organization_id
    into v_org_id
    from public.condominiums c
   where c.id = new.condominium_id;

  if v_org_id is null then
    -- FK condominium_id rejeitará a linha.
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(v_org_id::text)::bigint);

  select coalesce(sum(d.size_bytes), 0)
    into v_used
    from public.condominium_documents d
    join public.condominiums c on c.id = d.condominium_id
   where c.organization_id = v_org_id
     and (tg_op = 'INSERT' or d.id <> new.id);

  if v_used + new.size_bytes > v_quota then
    raise exception using
      errcode = 'P0001',
      message = 'storage_quota_exceeded';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: auditoria atômica de documentos (D-14 / ADR-006)
-- ---------------------------------------------------------------------------
create or replace function public.audit_document_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_condo_id uuid;
  v_org_id uuid;
  v_actor uuid;
  v_changed text[];
begin
  if tg_op = 'DELETE' then
    v_condo_id := old.condominium_id;
  else
    v_condo_id := new.condominium_id;
  end if;

  select c.organization_id
    into v_org_id
    from public.condominiums c
   where c.id = v_condo_id;

  if tg_op = 'INSERT' then
    v_actor := coalesce(auth.uid(), new.uploaded_by);

    insert into public.audit_logs
      (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values
      (
        v_actor,
        v_org_id,
        'document.uploaded',
        'document',
        new.id,
        jsonb_build_object('mime_type', new.mime_type, 'size_bytes', new.size_bytes)
      );

    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_changed := array_remove(
      array[
        case when new.storage_path is distinct from old.storage_path then 'storage_path' end,
        case when new.original_filename is distinct from old.original_filename then 'original_filename' end,
        case when new.mime_type is distinct from old.mime_type then 'mime_type' end,
        case when new.size_bytes is distinct from old.size_bytes then 'size_bytes' end
      ],
      null
    );

    if cardinality(v_changed) = 0 then
      return new;
    end if;

    v_actor := coalesce(auth.uid(), new.uploaded_by);

    insert into public.audit_logs
      (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values
      (
        v_actor,
        v_org_id,
        'document.replaced',
        'document',
        new.id,
        jsonb_build_object('mime_type', new.mime_type, 'size_bytes', new.size_bytes)
      );

    return new;
  end if;

  -- DELETE
  v_actor := coalesce(auth.uid(), old.uploaded_by);

  insert into public.audit_logs
    (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  values
    (v_actor, v_org_id, 'document.deleted', 'document', old.id, '{}'::jsonb);

  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger set_condominium_documents_updated_at
  before update on public.condominium_documents
  for each row
  execute function public.set_updated_at();

create trigger set_condominium_documents_author
  before insert on public.condominium_documents
  for each row
  execute function public.set_document_author_name();

create trigger enforce_condominium_documents_quota_insert
  before insert on public.condominium_documents
  for each row
  execute function public.enforce_document_storage_quota();

create trigger enforce_condominium_documents_quota_update
  before update of size_bytes, condominium_id on public.condominium_documents
  for each row
  execute function public.enforce_document_storage_quota();

create trigger audit_condominium_document_change
  after insert or update or delete on public.condominium_documents
  for each row
  execute function public.audit_document_change();
