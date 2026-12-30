-- Incremento 5 — E1: extensão aditiva de ai_usage para gerações de atas.
-- ADR-018 / plano técnico §4.4 e §5.3. Não altera linhas/kind existentes.

alter table public.ai_usage
  drop constraint ai_usage_kind_check;

alter table public.ai_usage
  add constraint ai_usage_kind_check
  check (
    kind in (
      'question',
      'embedding',
      'chat',
      'announcement_generation',
      'meeting_minute_generation'
    )
  );

alter table public.ai_usage
  drop constraint ai_usage_kind_status_check;

alter table public.ai_usage
  add constraint ai_usage_kind_status_check check (
    (kind = 'question' and status in ('accepted', 'success', 'abstained', 'error', 'timeout'))
    or (kind in ('embedding', 'chat') and status in ('success', 'error', 'timeout'))
    or (
      kind in ('announcement_generation', 'meeting_minute_generation')
      and status in ('accepted', 'success', 'error', 'timeout')
    )
  );

create index ai_usage_user_meeting_minute_generation_idx
  on public.ai_usage (user_id, created_at desc)
  where kind = 'meeting_minute_generation';

create index ai_usage_org_meeting_minute_generation_idx
  on public.ai_usage (organization_id, created_at desc)
  where kind = 'meeting_minute_generation';
