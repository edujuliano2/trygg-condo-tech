-- Incremento 4 — E1: extensão aditiva de ai_usage para gerações de comunicados.
-- ADR-017 / plano técnico §4.3 e §6. Não altera linhas existentes.

alter table public.ai_usage
  drop constraint ai_usage_kind_check;

alter table public.ai_usage
  add constraint ai_usage_kind_check
  check (kind in ('question', 'embedding', 'chat', 'announcement_generation'));

alter table public.ai_usage
  drop constraint ai_usage_kind_status_check;

alter table public.ai_usage
  add constraint ai_usage_kind_status_check check (
    (kind = 'question' and status in ('accepted', 'success', 'abstained', 'error', 'timeout'))
    or (kind in ('embedding', 'chat') and status in ('success', 'error', 'timeout'))
    or (
      kind = 'announcement_generation'
      and status in ('accepted', 'success', 'error', 'timeout')
    )
  );

create index ai_usage_user_announcement_generation_idx
  on public.ai_usage (user_id, created_at desc)
  where kind = 'announcement_generation';

create index ai_usage_org_announcement_generation_idx
  on public.ai_usage (organization_id, created_at desc)
  where kind = 'announcement_generation';
