-- Incremento 3 — E1: conversas/mensagens privadas por usuário (D-19/D-21) e
-- registro de consumo de IA (D-22) sem conteúdo. ADR-013 / ADR-014 / plano §4.3-§4.4.

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  title text not null default 'Nova conversa'
    check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_condo_user_updated_idx
  on public.conversations (condominium_id, user_id, updated_at desc);
create index conversations_user_id_idx
  on public.conversations (user_id);

create trigger set_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(btrim(content)) between 1 and 12000),
  citations jsonb not null default '[]'::jsonb
    check (jsonb_typeof(citations) = 'array'),
  model text check (model is null or char_length(model) <= 100),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  created_at timestamptz not null default now()
);

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc, id asc);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  kind text not null check (kind in ('question', 'embedding', 'chat')),
  provider text check (provider is null or char_length(provider) between 1 and 50),
  model text check (model is null or char_length(model) between 1 and 100),
  status text not null check (status in ('accepted', 'success', 'error', 'timeout', 'abstained')),
  error_code text check (error_code is null or char_length(error_code) <= 100),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  created_at timestamptz not null default now(),
  constraint ai_usage_kind_status_check check (
    (kind = 'question' and status in ('accepted', 'success', 'abstained', 'error', 'timeout'))
    or (kind in ('embedding', 'chat') and status in ('success', 'error', 'timeout'))
  )
);

create index ai_usage_user_question_idx
  on public.ai_usage (user_id, created_at desc) where kind = 'question';
create index ai_usage_org_question_idx
  on public.ai_usage (organization_id, created_at desc) where kind = 'question';
create index ai_usage_condo_created_idx
  on public.ai_usage (condominium_id, created_at desc);
create index ai_usage_conversation_id_idx
  on public.ai_usage (conversation_id) where conversation_id is not null;

-- RLS — conversas privadas do usuário criador, dentro de condomínio acessível (D-19)
alter table public.conversations enable row level security;

create policy conversations_select_own
  on public.conversations
  for select
  to authenticated
  using (user_id = auth.uid() and public.is_condominium_member(condominium_id));

create policy conversations_insert_own
  on public.conversations
  for insert
  to authenticated
  with check (user_id = auth.uid() and public.is_condominium_member(condominium_id));

create policy conversations_update_own
  on public.conversations
  for update
  to authenticated
  using (user_id = auth.uid() and public.is_condominium_member(condominium_id))
  with check (user_id = auth.uid() and public.is_condominium_member(condominium_id));

create policy conversations_delete_own
  on public.conversations
  for delete
  to authenticated
  using (user_id = auth.uid() and public.is_condominium_member(condominium_id));

-- RLS — mensagens acessíveis somente através de conversa própria
alter table public.messages enable row level security;

create policy messages_select_own
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
        and public.is_condominium_member(c.condominium_id)
    )
  );

create policy messages_insert_own
  on public.messages
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
        and public.is_condominium_member(c.condominium_id)
    )
  );

-- ai_usage: RLS habilitada sem policies para clientes (acesso somente via RPCs
-- SECURITY DEFINER e service_role)
alter table public.ai_usage enable row level security;
