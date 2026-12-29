-- Incremento 3 — E1: estado de indexação em condominium_documents, trigger de
-- transição e auditoria document.indexed / document.index_failed. ADR-012 / plano §4.2.

alter table public.condominium_documents
  add column indexing_status text not null default 'not_indexed'
    check (indexing_status in ('not_indexed', 'pending', 'indexing', 'indexed', 'failed')),
  add column indexing_error text
    check (indexing_error is null or char_length(indexing_error) <= 100),
  add column indexing_started_at timestamptz,
  add column indexed_at timestamptz;

-- Backfill (na data do planejamento há 0 documentos; mantido por robustez)
update public.condominium_documents
set indexing_status = case
  when mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ) then 'pending'
  else 'not_indexed'
end;

create index condominium_documents_indexing_status_idx
  on public.condominium_documents (condominium_id, indexing_status);

create or replace function public.set_document_indexing_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_indexable boolean;
begin
  v_indexable := new.mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  );

  if tg_op = 'INSERT' then
    new.indexing_status := case when v_indexable then 'pending' else 'not_indexed' end;
    new.indexing_error := null;
    new.indexing_started_at := null;
    new.indexed_at := null;
    return new;
  end if;

  -- UPDATE de campos do arquivo (substituição): reinicia o estado de indexação
  if new.storage_path is distinct from old.storage_path
     or new.original_filename is distinct from old.original_filename
     or new.mime_type is distinct from old.mime_type
     or new.size_bytes is distinct from old.size_bytes then
    new.indexing_status := case when v_indexable then 'pending' else 'not_indexed' end;
    new.indexing_error := null;
    new.indexing_started_at := null;
    new.indexed_at := null;
  end if;

  return new;
end;
$$;

create trigger set_condominium_documents_indexing_state
  before insert or update of storage_path, original_filename, mime_type, size_bytes
  on public.condominium_documents
  for each row execute function public.set_document_indexing_state();

-- Estende a auditoria atômica de documentos com os eventos de indexação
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
  if tg_op = 'DELETE' then v_condo_id := old.condominium_id; else v_condo_id := new.condominium_id; end if;
  select c.organization_id into v_org_id from public.condominiums c where c.id = v_condo_id;
  if tg_op = 'INSERT' then
    v_actor := coalesce(auth.uid(), new.uploaded_by);
    insert into public.audit_logs (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values (v_actor, v_org_id, 'document.uploaded', 'document', new.id, jsonb_build_object('mime_type', new.mime_type, 'size_bytes', new.size_bytes));
    return new;
  end if;
  if tg_op = 'UPDATE' then
    v_changed := array_remove(array[
      case when new.storage_path is distinct from old.storage_path then 'storage_path' end,
      case when new.original_filename is distinct from old.original_filename then 'original_filename' end,
      case when new.mime_type is distinct from old.mime_type then 'mime_type' end,
      case when new.size_bytes is distinct from old.size_bytes then 'size_bytes' end
    ], null);
    if cardinality(v_changed) > 0 then
      v_actor := coalesce(auth.uid(), new.uploaded_by);
      insert into public.audit_logs (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
      values (v_actor, v_org_id, 'document.replaced', 'document', new.id, jsonb_build_object('mime_type', new.mime_type, 'size_bytes', new.size_bytes));
      return new;
    end if;
    if new.indexing_status is distinct from old.indexing_status then
      if new.indexing_status = 'indexed' then
        v_actor := coalesce(auth.uid(), new.uploaded_by);
        insert into public.audit_logs (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
        values (v_actor, v_org_id, 'document.indexed', 'document', new.id, '{}'::jsonb);
      elsif new.indexing_status = 'failed' then
        v_actor := coalesce(auth.uid(), new.uploaded_by);
        insert into public.audit_logs (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
        values (v_actor, v_org_id, 'document.index_failed', 'document', new.id, jsonb_build_object('error_code', coalesce(new.indexing_error, 'unknown')));
      end if;
    end if;
    return new;
  end if;
  v_actor := coalesce(auth.uid(), old.uploaded_by);
  insert into public.audit_logs (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  values (v_actor, v_org_id, 'document.deleted', 'document', old.id, '{}'::jsonb);
  return old;
end;
$$;

revoke all on function public.set_document_indexing_state() from public, anon, authenticated;
revoke all on function public.audit_document_change() from public, anon, authenticated;
