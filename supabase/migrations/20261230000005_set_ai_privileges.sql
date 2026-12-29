-- Incremento 3 — E1: privilégios mínimos das tabelas e funções de IA/RAG.
-- ADR-012 / ADR-013 / plano técnico §4.3-§4.5.

-- RPCs: sem execução para PUBLIC/anon; apenas authenticated e service_role
revoke all on function public.match_document_chunks(uuid, text, integer, double precision) from public, anon;
grant execute on function public.match_document_chunks(uuid, text, integer, double precision) to authenticated, service_role;

revoke all on function public.claim_document_for_indexing(uuid, uuid) from public, anon;
grant execute on function public.claim_document_for_indexing(uuid, uuid) to authenticated, service_role;

revoke all on function public.delete_document_chunks(uuid, uuid) from public, anon;
grant execute on function public.delete_document_chunks(uuid, uuid) to authenticated, service_role;

revoke all on function public.insert_document_chunks(uuid, uuid, jsonb) from public, anon;
grant execute on function public.insert_document_chunks(uuid, uuid, jsonb) to authenticated, service_role;

revoke all on function public.finish_document_indexing(uuid, uuid, text, text) from public, anon;
grant execute on function public.finish_document_indexing(uuid, uuid, text, text) to authenticated, service_role;

revoke all on function public.reserve_ai_question(uuid, integer, integer) from public, anon;
grant execute on function public.reserve_ai_question(uuid, integer, integer) to authenticated, service_role;

revoke all on function public.log_ai_usage_call(uuid, uuid, text, text, text, text, text, integer, integer, integer) from public, anon;
grant execute on function public.log_ai_usage_call(uuid, uuid, text, text, text, text, text, integer, integer, integer) to authenticated, service_role;

revoke all on function public.get_ai_usage_summary(uuid, integer, integer) from public, anon;
grant execute on function public.get_ai_usage_summary(uuid, integer, integer) to authenticated, service_role;

-- Tabelas: grants mínimos para authenticated; service_role para manutenção/relatórios
revoke all on table public.document_chunks, public.conversations, public.messages, public.ai_usage
  from public, anon, authenticated;

grant select on table public.document_chunks to authenticated;

grant select, delete on table public.conversations to authenticated;
grant insert (condominium_id, title) on table public.conversations to authenticated;
grant update (title) on table public.conversations to authenticated;

grant select on table public.messages to authenticated;
grant insert (conversation_id, role, content, citations, model, input_tokens, output_tokens)
  on table public.messages to authenticated;

grant select, insert, update, delete on table public.document_chunks to service_role;
grant select, insert, update, delete on table public.conversations to service_role;
grant select, insert, update, delete on table public.messages to service_role;
grant select, insert, update, delete on table public.ai_usage to service_role;
