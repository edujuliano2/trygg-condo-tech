-- Migration 20261228000004 — Privilégios mínimos, grants por coluna e revogação de EXECUTE
-- Incremento 1 — Fundação (ADR-004). Aplicar após policies (migration 3).

-- ---------------------------------------------------------------------------
-- Tabelas: revogar privilégios amplos padrão do Supabase de PUBLIC/anon/authenticated
-- ---------------------------------------------------------------------------
revoke all on table public.users from public, anon, authenticated;
revoke all on table public.organizations from public, anon, authenticated;
revoke all on table public.organization_members from public, anon, authenticated;
revoke all on table public.condominiums from public, anon, authenticated;
revoke all on table public.audit_logs from public, anon, authenticated;

-- audit_logs é append-only também para service_role (sem UPDATE/DELETE/TRUNCATE)
revoke all on table public.audit_logs from service_role;

-- ---------------------------------------------------------------------------
-- Grants mínimos para authenticated (incluindo grants por coluna)
-- ---------------------------------------------------------------------------
grant select on table public.users to authenticated;
grant update (full_name) on table public.users to authenticated;

grant select on table public.organizations to authenticated;
grant update (name) on table public.organizations to authenticated;

grant select on table public.organization_members to authenticated;

grant select on table public.condominiums to authenticated;
grant insert (organization_id, name, address) on table public.condominiums to authenticated;
grant update (name, address) on table public.condominiums to authenticated;

-- audit_logs: nenhum privilégio para authenticated (default deny)

-- ---------------------------------------------------------------------------
-- Grants de servidor para service_role
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on table public.users to service_role;
grant select, insert, update, delete on table public.organizations to service_role;
grant select, insert, update, delete on table public.organization_members to service_role;
grant select, insert, update, delete on table public.condominiums to service_role;

grant select, insert on table public.audit_logs to service_role;
grant usage, select on sequence public.audit_logs_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- Funções: helpers RLS executáveis apenas por authenticated/service_role
-- ---------------------------------------------------------------------------
revoke all on function public.is_org_member(uuid) from public, anon;
revoke all on function public.is_org_owner(uuid) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated, service_role;
grant execute on function public.is_org_owner(uuid) to authenticated, service_role;

-- Funções de trigger: sem EXECUTE para clientes/roles (executam via trigger)
revoke all on function public.set_updated_at() from public, anon, authenticated, service_role;
revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
revoke all on function public.handle_user_email_updated() from public, anon, authenticated, service_role;
revoke all on function public.audit_condominium_change() from public, anon, authenticated, service_role;
