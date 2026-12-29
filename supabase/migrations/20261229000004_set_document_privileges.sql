-- Migration 20261229000004 — Grants mínimos e EXECUTE das funções de documentos
-- ADR-010 / ADR-004. Aplicar após RLS/policies.

revoke all on table public.condominium_documents from public, anon, authenticated;

-- authenticated: leitura; escrita/edição apenas nas colunas permitidas; exclusão (hard delete D-11)
grant select on table public.condominium_documents to authenticated;
grant insert (condominium_id, title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes)
  on table public.condominium_documents to authenticated;
grant update (title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes)
  on table public.condominium_documents to authenticated;
grant delete on table public.condominium_documents to authenticated;

-- service_role: privilégios de servidor (auditoria/limpeza administrativa)
grant select, insert, update, delete on table public.condominium_documents to service_role;

-- Helpers de autorização/RLS: executáveis apenas por authenticated/service_role
revoke all on function public.is_condominium_member(uuid) from public, anon;
revoke all on function public.can_access_condominium_path(text) from public, anon;
grant execute on function public.is_condominium_member(uuid) to authenticated, service_role;
grant execute on function public.can_access_condominium_path(text) to authenticated, service_role;

-- Funções de trigger: sem EXECUTE para clientes/roles (executam via trigger)
revoke all on function public.set_document_author_name() from public, anon, authenticated, service_role;
revoke all on function public.enforce_document_storage_quota() from public, anon, authenticated, service_role;
revoke all on function public.audit_document_change() from public, anon, authenticated, service_role;
