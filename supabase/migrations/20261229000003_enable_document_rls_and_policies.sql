-- Migration 20261229000003 — RLS e policies de public.condominium_documents
-- ADR-010 / D-10 / D-11: owner e member da organização do condomínio.

alter table public.condominium_documents enable row level security;

create policy condominium_documents_select_member
  on public.condominium_documents
  for select
  to authenticated
  using (public.is_condominium_member(condominium_id));

create policy condominium_documents_insert_member
  on public.condominium_documents
  for insert
  to authenticated
  with check (public.is_condominium_member(condominium_id));

create policy condominium_documents_update_member
  on public.condominium_documents
  for update
  to authenticated
  using (public.is_condominium_member(condominium_id))
  with check (public.is_condominium_member(condominium_id));

create policy condominium_documents_delete_member
  on public.condominium_documents
  for delete
  to authenticated
  using (public.is_condominium_member(condominium_id));
