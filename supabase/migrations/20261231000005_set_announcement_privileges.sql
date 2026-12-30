-- Incremento 4 — E1: privilégios mínimos de comunicados/versões e RPCs.
-- ADR-016 / ADR-017 / plano técnico §4.4–§4.5.

-- Tabelas: authenticated apenas SELECT por coluna; escritas somente via RPC/service_role
revoke all on table public.announcements, public.announcement_versions
  from public, anon, authenticated;

grant select (
  id, organization_id, condominium_id, title, subject, body, status,
  current_version, lock_version, created_by, created_by_name, approved_by,
  approved_by_name, approved_at, approved_version, created_at, updated_at
) on table public.announcements to authenticated;

grant select (
  id, announcement_id, condominium_id, organization_id, version_number,
  title, subject, body, status, origin, solicitation, sources, gaps, flags,
  provider, model, input_tokens, output_tokens, duration_ms, author_id,
  author_name, updated_by, updated_by_name, created_at, updated_at
) on table public.announcement_versions to authenticated;

grant select, insert, update, delete on table public.announcements to service_role;
grant select, insert, update, delete on table public.announcement_versions to service_role;

-- RPCs: EXECUTE apenas authenticated/service_role
revoke all on function public.reserve_announcement_generation(uuid, integer, integer) from public, anon;
grant execute on function public.reserve_announcement_generation(uuid, integer, integer) to authenticated, service_role;

revoke all on function public.finalize_announcement_generation(uuid, text, text, text, text, integer, integer, integer) from public, anon;
grant execute on function public.finalize_announcement_generation(uuid, text, text, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.get_announcement_usage_summary(uuid, integer, integer) from public, anon;
grant execute on function public.get_announcement_usage_summary(uuid, integer, integer) to authenticated, service_role;

revoke all on function public.create_announcement_draft(uuid, text, text, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) from public, anon;
grant execute on function public.create_announcement_draft(uuid, text, text, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.create_announcement_version(uuid, uuid, integer, text, text, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) from public, anon;
grant execute on function public.create_announcement_version(uuid, uuid, integer, text, text, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.start_announcement_revision(uuid, uuid, integer) from public, anon;
grant execute on function public.start_announcement_revision(uuid, uuid, integer) to authenticated, service_role;

revoke all on function public.update_announcement_draft(uuid, uuid, integer, text, text, text) from public, anon;
grant execute on function public.update_announcement_draft(uuid, uuid, integer, text, text, text) to authenticated, service_role;

revoke all on function public.approve_announcement(uuid, uuid, integer) from public, anon;
grant execute on function public.approve_announcement(uuid, uuid, integer) to authenticated, service_role;

revoke all on function public.delete_announcement(uuid, uuid) from public, anon;
grant execute on function public.delete_announcement(uuid, uuid) to authenticated, service_role;

-- Funções de trigger: sem EXECUTE para clientes/roles
revoke all on function public.audit_announcement_change() from public, anon, authenticated, service_role;
revoke all on function public.audit_announcement_version_change() from public, anon, authenticated, service_role;

-- Helpers usados em policies: garantir execução para authenticated/service_role
grant execute on function public.is_condominium_member(uuid) to authenticated, service_role;
grant execute on function public.is_org_member(uuid) to authenticated, service_role;
