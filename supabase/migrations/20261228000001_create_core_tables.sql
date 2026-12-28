-- Migration 20261228000001 — Tabelas principais, constraints, FKs, índices e set_updated_at()
-- Incremento 1 — Fundação (ADR-002). Aplicar via MCP `supabase-condo` (ADR-008).

-- 1) Perfil do usuário (1:1 com auth.users)
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 150),
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Organizações
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3) Vínculo usuário x organização com papel
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_members_org_user_unique unique (organization_id, user_id)
);

create index organization_members_user_id_idx on public.organization_members (user_id);

-- 4) Condomínios
create table public.condominiums (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 150),
  address text check (address is null or char_length(btrim(address)) <= 500),
  created_by uuid default auth.uid() references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index condominiums_org_name_unique_idx
  on public.condominiums (organization_id, lower(btrim(name)));

create index condominiums_organization_id_idx on public.condominiums (organization_id);

-- 5) Auditoria (append-only)
create table public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid references public.users (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  resource_type text not null check (char_length(resource_type) between 1 and 100),
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  request_id text
);

create index audit_logs_organization_occurred_idx
  on public.audit_logs (organization_id, occurred_at desc);

create index audit_logs_actor_occurred_idx
  on public.audit_logs (actor_user_id, occurred_at desc);

create index audit_logs_action_occurred_idx
  on public.audit_logs (action, occurred_at desc);

-- Trigger function auxiliar: mantém updated_at atualizado
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
