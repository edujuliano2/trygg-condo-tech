-- Migration 20261229000005 — Bucket privado e policies de storage.objects para documentos
-- ADR-010 / ADR-011 / D-08 / D-12. Aplicar exclusivamente via MCP `supabase-condo`.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'condominium-documents',
  'condominium-documents',
  false,
  20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/png',
    'image/jpeg'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Policies em storage.objects: somente authenticated, bucket privado, caminho org/condomínio do usuário.
create policy documents_objects_select_member
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'condominium-documents' and public.can_access_condominium_path(name));

create policy documents_objects_insert_member
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'condominium-documents' and public.can_access_condominium_path(name));

create policy documents_objects_update_member
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'condominium-documents' and public.can_access_condominium_path(name))
  with check (bucket_id = 'condominium-documents' and public.can_access_condominium_path(name));

create policy documents_objects_delete_member
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'condominium-documents' and public.can_access_condominium_path(name));
