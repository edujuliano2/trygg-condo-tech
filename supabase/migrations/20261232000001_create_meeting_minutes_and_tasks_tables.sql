-- Incremento 5 — E1: tabelas de atas/versões e tarefas (D-42 a D-61).
-- ADR-018 / ADR-019 / plano técnico §4.1–§4.3. DDL aditiva; aplicada via MCP supabase-condo.

-- 1) Atas de reunião (documento atual)
create table public.meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  condominium_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  meeting_type text not null check (
    meeting_type in ('ago', 'age', 'conselho', 'administrativa', 'outro')
  ),
  meeting_type_other text check (
    meeting_type_other is null or char_length(btrim(meeting_type_other)) between 1 and 80
  ),
  meeting_date date not null,
  meeting_time time without time zone,
  location text check (location is null or char_length(btrim(location)) between 1 and 200),
  participants jsonb not null default '[]'::jsonb check (
    jsonb_typeof(participants) = 'array' and jsonb_array_length(participants) <= 100
  ),
  agenda_items jsonb not null default '[]'::jsonb check (
    jsonb_typeof(agenda_items) = 'array' and jsonb_array_length(agenda_items) <= 50
  ),
  deliberations text check (
    deliberations is null or char_length(btrim(deliberations)) between 1 and 8000
  ),
  notes text check (notes is null or char_length(btrim(notes)) between 1 and 8000),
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
  constraint meeting_minutes_condominium_org_fkey
    foreign key (condominium_id, organization_id)
    references public.condominiums (id, organization_id) on delete cascade,
  constraint meeting_minutes_id_condominium_key unique (id, condominium_id),
  constraint meeting_minutes_type_other_check check (
    (
      meeting_type = 'outro'
      and meeting_type_other is not null
      and char_length(btrim(meeting_type_other)) between 1 and 80
    )
    or (meeting_type <> 'outro' and meeting_type_other is null)
  ),
  constraint meeting_minutes_status_approval_check check (
    (status = 'draft' and approved_at is null and approved_version is null)
    or (
      status = 'approved'
      and approved_at is not null
      and approved_version = current_version
    )
  )
);

create index meeting_minutes_condo_updated_idx
  on public.meeting_minutes (condominium_id, updated_at desc);
create index meeting_minutes_condo_status_updated_idx
  on public.meeting_minutes (condominium_id, status, updated_at desc);
create index meeting_minutes_condo_meeting_date_idx
  on public.meeting_minutes (condominium_id, meeting_date desc);
create index meeting_minutes_condo_meeting_type_idx
  on public.meeting_minutes (condominium_id, meeting_type);
create index meeting_minutes_org_status_idx
  on public.meeting_minutes (organization_id, status);

create trigger set_meeting_minutes_updated_at
  before update on public.meeting_minutes
  for each row execute function public.set_updated_at();

-- 2) Versões preservadas das atas
create table public.meeting_minute_versions (
  id uuid primary key default gen_random_uuid(),
  minute_id uuid not null,
  condominium_id uuid not null,
  organization_id uuid not null,
  version_number integer not null check (version_number >= 1),
  title text not null check (char_length(btrim(title)) between 1 and 150),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  status text not null default 'draft' check (status in ('draft', 'approved')),
  origin text not null default 'ai_generation'
    check (origin in ('ai_generation', 'manual_edit')),
  sections jsonb not null default '{}'::jsonb
    check (jsonb_typeof(sections) = 'object'),
  input_snapshot jsonb not null default '{}'::jsonb
    check (jsonb_typeof(input_snapshot) = 'object'),
  gaps jsonb not null default '[]'::jsonb check (
    jsonb_typeof(gaps) = 'array' and jsonb_array_length(gaps) <= 20
  ),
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
  constraint meeting_minute_versions_minute_condo_fkey
    foreign key (minute_id, condominium_id)
    references public.meeting_minutes (id, condominium_id) on delete cascade,
  constraint meeting_minute_versions_condo_org_fkey
    foreign key (condominium_id, organization_id)
    references public.condominiums (id, organization_id) on delete cascade,
  constraint meeting_minute_versions_minute_version_key
    unique (minute_id, version_number),
  constraint meeting_minute_versions_ai_input_check check (
    origin <> 'ai_generation' or input_snapshot <> '{}'::jsonb
  )
);

create index meeting_minute_versions_minute_version_idx
  on public.meeting_minute_versions (minute_id, version_number desc);
create index meeting_minute_versions_condo_created_idx
  on public.meeting_minute_versions (condominium_id, created_at desc);

create trigger set_meeting_minute_versions_updated_at
  before update on public.meeting_minute_versions
  for each row execute function public.set_updated_at();

-- 3) Tarefas e pendências (manuais, sem IA — D-48 a D-52)
create type public.task_priority as enum ('low', 'medium', 'high');
create type public.task_status as enum ('pending', 'in_progress', 'done');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  condominium_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  description text check (
    description is null or char_length(btrim(description)) between 1 and 2000
  ),
  due_date date,
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'pending',
  completed_at timestamptz,
  lock_version integer not null default 1 check (lock_version >= 1),
  created_by uuid default auth.uid() references public.users (id) on delete set null,
  created_by_name text not null check (char_length(btrim(created_by_name)) between 1 and 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_condominium_org_fkey
    foreign key (condominium_id, organization_id)
    references public.condominiums (id, organization_id) on delete cascade,
  constraint tasks_completed_at_check check (
    (status = 'done' and completed_at is not null)
    or (status <> 'done' and completed_at is null)
  )
);

create index tasks_condo_status_due_idx
  on public.tasks (condominium_id, status, due_date);
create index tasks_condo_status_priority_idx
  on public.tasks (condominium_id, status, priority);
create index tasks_condo_updated_idx
  on public.tasks (condominium_id, updated_at desc);
create index tasks_condo_due_idx
  on public.tasks (condominium_id, due_date);
create index tasks_org_status_idx
  on public.tasks (organization_id, status);

create trigger set_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();
