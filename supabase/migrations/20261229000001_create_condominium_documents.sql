-- Migration 20261229000001 — Tabela public.condominium_documents (Incremento 2 — Gestão Documental)
-- Plano técnico Incremento 2 §4 / ADR-010 / ADR-011 / D-07..D-14.
-- Aplicar exclusivamente via MCP `supabase-condo` (ADR-008).

create table public.condominium_documents (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  description text check (description is null or char_length(btrim(description)) <= 500),
  storage_bucket text not null default 'condominium-documents'
    check (storage_bucket = 'condominium-documents'),
  storage_path text not null unique
    check (char_length(storage_path) between 1 and 1024),
  original_filename text not null
    check (char_length(btrim(original_filename)) between 1 and 255),
  mime_type text not null check (
    mime_type in (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'image/png',
      'image/jpeg'
    )
  ),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  uploaded_by uuid default auth.uid() references public.users (id) on delete set null,
  uploaded_by_name text not null check (char_length(btrim(uploaded_by_name)) between 1 and 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index condominium_documents_condominium_id_idx
  on public.condominium_documents (condominium_id);

create index condominium_documents_condo_created_idx
  on public.condominium_documents (condominium_id, created_at desc);
