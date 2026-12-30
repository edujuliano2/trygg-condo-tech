-- Incremento 5 — E1: privilégios mínimos de atas/versões/tarefas e RPCs.
-- ADR-018 / ADR-019 / plano técnico §4.6.

-- Tabelas: authenticated apenas SELECT por coluna; escritas somente via RPC/service_role
revoke all on table public.meeting_minutes, public.meeting_minute_versions, public.tasks
  from public, anon, authenticated;

grant select (
  id, organization_id, condominium_id, title, body, meeting_type, meeting_type_other,
  meeting_date, meeting_time, location, participants, agenda_items, deliberations, notes,
  status, current_version, lock_version, created_by, created_by_name, approved_by,
  approved_by_name, approved_at, approved_version, created_at, updated_at
) on table public.meeting_minutes to authenticated;

grant select (
  id, minute_id, condominium_id, organization_id, version_number, title, body, status,
  origin, sections, input_snapshot, gaps, flags, provider, model, input_tokens,
  output_tokens, duration_ms, author_id, author_name, updated_by, updated_by_name,
  created_at, updated_at
) on table public.meeting_minute_versions to authenticated;

grant select (
  id, organization_id, condominium_id, title, description, due_date, priority, status,
  completed_at, lock_version, created_by, created_by_name, created_at, updated_at
) on table public.tasks to authenticated;

grant select, insert, update, delete on table public.meeting_minutes to service_role;
grant select, insert, update, delete on table public.meeting_minute_versions to service_role;
grant select, insert, update, delete on table public.tasks to service_role;

-- RPCs de atas: EXECUTE apenas authenticated/service_role
revoke all on function public.reserve_meeting_minute_generation(uuid, integer, integer) from public, anon;
grant execute on function public.reserve_meeting_minute_generation(uuid, integer, integer) to authenticated, service_role;

revoke all on function public.finalize_meeting_minute_generation(uuid, text, text, text, text, integer, integer, integer) from public, anon;
grant execute on function public.finalize_meeting_minute_generation(uuid, text, text, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.get_meeting_minute_usage_summary(uuid, integer, integer) from public, anon;
grant execute on function public.get_meeting_minute_usage_summary(uuid, integer, integer) to authenticated, service_role;

revoke all on function public.create_meeting_minute_draft(uuid, text, text, text, text, date, time without time zone, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) from public, anon;
grant execute on function public.create_meeting_minute_draft(uuid, text, text, text, text, date, time without time zone, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.create_meeting_minute_version(uuid, uuid, integer, text, text, text, text, date, time without time zone, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) from public, anon;
grant execute on function public.create_meeting_minute_version(uuid, uuid, integer, text, text, text, text, date, time without time zone, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.start_meeting_minute_revision(uuid, uuid, integer) from public, anon;
grant execute on function public.start_meeting_minute_revision(uuid, uuid, integer) to authenticated, service_role;

revoke all on function public.update_meeting_minute_draft(uuid, uuid, integer, text, text) from public, anon;
grant execute on function public.update_meeting_minute_draft(uuid, uuid, integer, text, text) to authenticated, service_role;

revoke all on function public.approve_meeting_minute(uuid, uuid, integer) from public, anon;
grant execute on function public.approve_meeting_minute(uuid, uuid, integer) to authenticated, service_role;

revoke all on function public.delete_meeting_minute(uuid, uuid) from public, anon;
grant execute on function public.delete_meeting_minute(uuid, uuid) to authenticated, service_role;

-- RPCs de tarefas: EXECUTE apenas authenticated/service_role
revoke all on function public.create_task(uuid, text, text, date, text) from public, anon;
grant execute on function public.create_task(uuid, text, text, date, text) to authenticated, service_role;

revoke all on function public.update_task(uuid, uuid, integer, text, text, date, text) from public, anon;
grant execute on function public.update_task(uuid, uuid, integer, text, text, date, text) to authenticated, service_role;

revoke all on function public.update_task_status(uuid, uuid, integer, text) from public, anon;
grant execute on function public.update_task_status(uuid, uuid, integer, text) to authenticated, service_role;

revoke all on function public.delete_task(uuid, uuid) from public, anon;
grant execute on function public.delete_task(uuid, uuid) to authenticated, service_role;

-- Funções de trigger: sem EXECUTE para clientes/roles
revoke all on function public.audit_meeting_minute_change() from public, anon, authenticated, service_role;
revoke all on function public.audit_meeting_minute_version_change() from public, anon, authenticated, service_role;
revoke all on function public.audit_task_change() from public, anon, authenticated, service_role;

-- Helpers usados em policies: garantir execução para authenticated/service_role
grant execute on function public.is_condominium_member(uuid) to authenticated, service_role;
grant execute on function public.is_org_member(uuid) to authenticated, service_role;
