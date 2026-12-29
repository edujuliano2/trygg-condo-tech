-- Incremento 3 — E1: extensão pgvector e tabela de chunks de documentos (RAG)
-- Aplicada via MCP supabase-condo (apply_migration). ADR-012 / plano técnico §4.

create extension if not exists vector with schema extensions;

-- Necessário para a FK composta (document_id, condominium_id) -> condominium_documents
alter table public.condominium_documents
  add constraint condominium_documents_id_condominium_id_key unique (id, condominium_id);

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.condominium_documents (id) on delete cascade,
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  page_number integer check (page_number is null or page_number >= 1),
  content text not null check (char_length(btrim(content)) between 1 and 8000),
  embedding extensions.vector(1536) not null,
  created_at timestamptz not null default now(),
  constraint document_chunks_document_chunk_key unique (document_id, chunk_index),
  constraint document_chunks_document_condominium_fkey
    foreign key (document_id, condominium_id)
    references public.condominium_documents (id, condominium_id)
    on delete cascade
);

create index document_chunks_condominium_id_idx
  on public.document_chunks (condominium_id);

create index document_chunks_embedding_hnsw_idx
  on public.document_chunks
  using hnsw (embedding extensions.vector_cosine_ops)
  with (m = 16, ef_construction = 64);

alter table public.document_chunks enable row level security;

create policy document_chunks_select_member
  on public.document_chunks
  for select
  to authenticated
  using (public.is_condominium_member(condominium_id));

revoke all on table public.document_chunks from public, anon, authenticated;
grant select on table public.document_chunks to authenticated;
grant select, insert, update, delete on table public.document_chunks to service_role;
