-- Incremento 4 — E1: tabelas de comunicados e versões (D-25 a D-41).
-- ADR-016 / plano técnico §4.1–§4.2. DDL aditiva; aplicada via MCP supabase-condo.

alter table public.condominiums
  add constraint condominiums_id_organization_key unique (id, organization_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  condominium_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  subject text not null check (char_length(btrim(subject)) between 1 and 100),
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  status text not null default 'draft' check (status in ('draft', 'approved')),
  current_version integer not null default 1 check (current_version >= 1),
  lock_version integer not null default 1 check (lock_version >= 1),
  created_by uuid default auth.uid() references public.users (id) on delete set null,
  created_by_name text not null check (char_length(btrim(created_by_name)) between 1 and 150),
  approved_by uuid references public.users (id) on delete set null,
  approved_by_name text check (
    approved_by_name is null or char_length(btrim(approved_by_name)) between 1 and 150
  ),
  approved_at timestamptz,
  approved_version integer check (
    approved_version is null
    or (approved_version >= 1 and approved_version <= current_version)
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcements_condominium_org_fkey
    foreign key (condominium_id, organization_id)
    references public.condominiums (id, organization_id) on delete cascade,
  constraint announcements_id_condominium_key unique (id, condominium_id),
  constraint announcements_status_approval_check check (
    (status = 'draft' and approved_at is null and approved_version is null)
    or (
      status = 'approved'
      and approved_at is not null
      and approved_version = current_version
    )
  )
);

create index announcements_condo_updated_idx
  on public.announcements (condominium_id, updated_at desc);
create index announcements_condo_status_updated_idx
  on public.announcements (condominium_id, status, updated_at desc);
create index announcements_org_status_idx
  on public.announcements (organization_id, status);
create index announcements_condo_subject_idx
  on public.announcements (condominium_id, subject);

create trigger set_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

create table public.announcement_versions (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null,
  condominium_id uuid not null,
  organization_id uuid not null,
  version_number integer not null check (version_number >= 1),
  title text not null check (char_length(btrim(title)) between 1 and 150),
  subject text not null check (char_length(btrim(subject)) between 1 and 100),
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  status text not null default 'draft' check (status in ('draft', 'approved')),
  origin text not null default 'ai_generation'
    check (origin in ('ai_generation', 'manual_edit')),
  solicitation text check (
    solicitation is null or char_length(btrim(solicitation)) between 1 and 2000
  ),
  sources jsonb not null default '[]'::jsonb
    check (jsonb_typeof(sources) = 'array'),
  gaps jsonb not null default '[]'::jsonb
    check (jsonb_typeof(gaps) = 'array'),
  flags jsonb not null default '{}'::jsonb
    check (jsonb_typeof(flags) = 'object'),
  provider text check (provider is null or char_length(provider) between 1 and 50),
  model text check (model is null or char_length(model) <= 100),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  author_id uuid references public.users (id) on delete set null,
  author_name text not null check (char_length(btrim(author_name)) between 1 and 150),
  updated_by uuid references public.users (id) on delete set null,
  updated_by_name text check (
    updated_by_name is null or char_length(btrim(updated_by_name)) between 1 and 150
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcement_versions_announcement_condo_fkey
    foreign key (announcement_id, condominium_id)
    references public.announcements (id, condominium_id) on delete cascade,
  constraint announcement_versions_condo_org_fkey
    foreign key (condominium_id, organization_id)
    references public.condominiums (id, organization_id) on delete cascade,
  constraint announcement_versions_announcement_version_key
    unique (announcement_id, version_number),
  constraint announcement_versions_generation_solicitation_check check (
    origin <> 'ai_generation' or solicitation is not null
  )
);

create index announcement_versions_announcement_version_idx
  on public.announcement_versions (announcement_id, version_number desc);
create index announcement_versions_condo_created_idx
  on public.announcement_versions (condominium_id, created_at desc);

create trigger set_announcement_versions_updated_at
  before update on public.announcement_versions
  for each row execute function public.set_updated_at();
