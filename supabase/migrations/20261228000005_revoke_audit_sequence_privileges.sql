-- Migration 20261228000005 — Forward-fix: revogar privilégios da sequence de audit_logs
-- Incremento 1 — Fundação (ADR-002, ADR-004).
-- A migration 4 revogou os privilégios das tabelas, mas a sequence da coluna identity
-- herdou os privilégios padrão do Supabase para PUBLIC/anon/authenticated.
-- audit_logs deve ser acessível apenas via triggers/funções SECURITY DEFINER e service_role
-- (append-only: SELECT/INSERT; sem UPDATE/DELETE).

revoke all on sequence public.audit_logs_id_seq from public, anon, authenticated;
grant usage, select on sequence public.audit_logs_id_seq to service_role;
