-- Migration 20261228000003 — RLS habilitada e policies (ADR-004)
-- Default deny: sem policy aplicável, a operação é negada.

alter table public.users enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.condominiums enable row level security;
alter table public.audit_logs enable row level security;

-- users: cada usuário vê e atualiza apenas o próprio perfil
create policy users_select_own
  on public.users
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy users_update_own
  on public.users
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- organizations: membros leem; somente owner atualiza
create policy organizations_select_member
  on public.organizations
  for select
  to authenticated
  using (public.is_org_member(id));

create policy organizations_update_owner
  on public.organizations
  for update
  to authenticated
  using (public.is_org_owner(id))
  with check (public.is_org_owner(id));

-- organization_members: usuário lê apenas os próprios vínculos; sem escrita para clientes
create policy organization_members_select_own
  on public.organization_members
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- condominiums: owner e member leem, criam e editam condomínios da própria organização; sem DELETE
create policy condominiums_select_member
  on public.condominiums
  for select
  to authenticated
  using (public.is_org_member(organization_id));

create policy condominiums_insert_member
  on public.condominiums
  for insert
  to authenticated
  with check (public.is_org_member(organization_id));

create policy condominiums_update_member
  on public.condominiums
  for update
  to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

-- audit_logs: NENHUMA policy para anon/authenticated (default deny).
-- Escrita apenas por triggers/funções SECURITY DEFINER e service_role.
