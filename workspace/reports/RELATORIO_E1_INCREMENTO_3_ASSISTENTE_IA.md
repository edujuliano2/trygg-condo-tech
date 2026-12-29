# Relatório E1 — Incremento 3 (Assistente de IA e RAG): banco/pgvector/RLS/RPCs + provedor desacoplado

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e1-incremento-3-banco-provedor` — PR #15
**Referências:** plano técnico Incremento 3 §4, §5, §11 (APROVADO); ADR-012, ADR-013, ADR-014 (APROVADAS); ADR-008 (banco via MCP `supabase-condo`); ADR-009; D-15, D-16, D-17, D-19, D-20, D-22

## 1. O que foi implementado

- **Migrations (5, aplicadas via MCP `supabase-condo` — `apply_migration`; projeto `https://supabase-supabase.mqxnhx.easypanel.host` confirmado com `get_project_url`):**
  1. `enable_pgvector_and_document_chunks`: extensão **`vector` 0.8.0** no schema `extensions`; `public.document_chunks` (`embedding extensions.vector(1536)`, `UNIQUE(document_id, chunk_index)`, FK composta `(document_id, condominium_id)` → `condominium_documents` com `ON DELETE CASCADE`, índice **HNSW cosseno** `m=16/ef_construction=64`, índice `condominium_id`); RLS habilitada + policy `SELECT` para `authenticated` via `is_condominium_member`; sem grants de escrita para clientes.
  2. `add_document_indexing_state`: colunas `indexing_status` (`not_indexed|pending|indexing|indexed|failed`), `indexing_error` (≤100), `indexing_started_at`, `indexed_at` em `condominium_documents`; backfill idempotente; índice `(condominium_id, indexing_status)`; trigger `set_document_indexing_state()` (INSERT: `pending` para PDF/DOCX/TXT e `not_indexed` para os demais; UPDATE de campos de arquivo/substituição reinicia o estado); `audit_document_change()` estendida para auditar `document.indexed` e `document.index_failed` (metadata `error_code`) sem duplicar `document.replaced`.
  3. `create_conversations_messages_ai_usage`: tabelas `conversations` (privada por `user_id`, D-19), `messages` (imutáveis, citações `jsonb`), `ai_usage` (metadados sem conteúdo, D-22); índices; RLS/policies `conversations_*_own` (`user_id = auth.uid() AND is_condominium_member(condominium_id)`) e `messages_select_own`/`messages_insert_own` via conversa própria; `ai_usage` com RLS sem policies para clientes.
  4. `create_ai_functions_and_rpcs`: `match_document_chunks` (**`SECURITY INVOKER`**, `STABLE`, `search_path=''`, filtro explícito `condominium_id` + `is_condominium_member` + join em documentos `indexed`, `similarity = 1 - (embedding <=> query)`, `top-k` 1..20, limiar padrão 0,30); `claim_document_for_indexing` (claim atômico `pending/failed/stale>10min → indexing`); `delete_document_chunks`; `insert_document_chunks` (lotes ≤64, embedding texto/vetor → `extensions.vector(1536)`); `finish_document_indexing` (`indexed|failed`, trigger audita); `reserve_ai_question` (advisory lock por organização; conta 20/h/usuário e 300/mês/org em `ai_usage`; reserva `kind='question'`); `log_ai_usage_call` (metadados por chamada, sem conteúdo); `get_ai_usage_summary` (RF-11).
  5. `set_ai_privileges`: `EXECUTE` dos RPCs revogado de `PUBLIC`/`anon` e concedido a `authenticated`/`service_role`; grants mínimos por coluna para `authenticated` (`document_chunks` SELECT; `conversations` SELECT/DELETE/INSERT(condominium_id,title)/UPDATE(title); `messages` SELECT/INSERT(...); `ai_usage` sem acesso direto); `service_role` para manutenção/relatórios; trigger functions sem EXECUTE para clientes.
- **Camada desacoplada de provedor de IA:**
  - `src/lib/ai/config.ts`: defaults aprovados (chat `gpt-4o-mini`, embeddings `text-embedding-3-small`, dimensão 1536, limites D-20 20/300, top-k 8, similaridade 0,30, pergunta ≤2.000, histórico ≤10, timeouts 10 s/25 s, 1 retry, batch 64, sem streaming);
  - `src/server/ai/provider/types.ts`: interfaces `AiProvider` (embeddings/chat), `AiProviderError` com `kind`/`code` seguros;
  - `src/server/ai/provider/openai.ts`: SDK oficial `openai@7.82.1` (chat completions com `max_completion_tokens` 900, `temperature` 0,2; `embeddings.create` com `dimensions: 1536`); timeouts por requisição; 1 retry apenas em 429/5xx/timeout/rede; validação de dimensão/quantidade de embeddings e conteúdo do chat; erros sanitizados (sem prompt/chave);
  - `src/server/ai/provider/index.ts`: `isAiConfigured()`/`getAiProvider()` — sem `OPENAI_API_KEY` lança `AppError("AI_NOT_CONFIGURED")` sem chamada externa;
  - `src/lib/env.ts`: variáveis opcionais `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, `OPENAI_EMBEDDING_MODEL`, `AI_USER_HOURLY_LIMIT`, `AI_ORG_MONTHLY_LIMIT`, `AI_RETRIEVAL_TOP_K`, `AI_RETRIEVAL_MIN_SIMILARITY` (validação; ausência/vazio → defaults); `.env.example` atualizado (apenas nomes/placeholders, sem segredos);
  - `src/lib/errors.ts`: novos códigos `AI_NOT_CONFIGURED`, `AI_NO_INDEXED_DOCUMENTS`, `AI_USAGE_LIMIT_EXCEEDED`, `AI_PROVIDER_UNAVAILABLE`, `CONVERSATION_NOT_FOUND` (mensagens pt-BR);
  - `src/server/audit/events.ts`: eventos `document.indexed`, `document.index_failed`, `ai.question_asked`, `ai.answer_generated`, `ai.answer_abstained`, `ai.provider_failed`, `ai.usage_limit_exceeded`.
- **Dependência instalada:** `openai@7.82.1` (Apache-2.0; aprovada — V3-06). `unpdf`/`mammoth` ficam para a E2 (instalação aprovada). Nenhuma dependência de UI.

## 2. Verificações SQL via MCP `supabase-condo` (transação com `ROLLBACK`)

- Catálogo: extensão `vector 0.8.0` no schema `extensions`; 4 tabelas novas (`conversations`, `messages`, `ai_usage`, `document_chunks`) com 0 linhas; colunas de indexação presentes; 9 funções novas com `proconfig = search_path=""` (exceto `match_document_chunks` = `SECURITY INVOKER`, demais `SECURITY DEFINER`); policies/grants/índices (incluindo HNSW) confirmados; 15 migrations aplicadas.
- Testes funcionais (usuários A, A2 membro da mesma org, B de outra org; condomínios A/B; documentos A/B; chunks sintéticos 1536 dims):
  - documento PDF criado → `indexing_status = pending`; XLSX → `not_indexed`; `claim_document_for_indexing` → `indexing` e segundo claim concorrente → `NULL`;
  - `insert_document_chunks` (2 chunks) → `finish_document_indexing('indexed')` → status `indexed`; auditoria `document.indexed` (ator A) registrada;
  - `match_document_chunks` no condomínio próprio retorna os 2 chunks (similaridade 1.0000, páginas 1 e 2); consulta ortogonal (similaridade −1) → 0 linhas (abstenção por limiar); membro A2 da mesma org recupera chunks do condomínio a que pertence;
  - `authenticated` não insere direto em `document_chunks` (`DENIED_42501`), não atualiza `indexing_status` (`DENIED_42501`), não lê `ai_usage` (`DENIED_42501`);
  - B (outra org): busca no condomínio A → 0 linhas; RLS mostra somente chunks do condomínio B; `claim_document_for_indexing`/`insert_document_chunks`/`delete_document_chunks`/`reserve_ai_question` no condomínio A → `NULL`/`DENIED_42501`; B busca no próprio condomínio → 1 linha; A busca no condomínio B → 0 linhas; B não vê conversas de A (0 linhas);
  - conversas/mensagens: A cria conversa e 2 mensagens (com citações) → A vê 1 conversa/2 mensagens; A2 (mesma org) vê 0 mensagens de A e não insere mensagem na conversa de A (`DENIED_42501`); A não consegue excluir a conversa de A2 (0 linhas);
  - limites/consumo: `reserve_ai_question` com limite 2/h → 2 permitidas e 3ª negada (`scope=user_hour`, `retry_after_seconds=3600`); com limite mensal 2 → negada (`scope=org_month`); `log_ai_usage_call` embedding/chat registrados; `get_ai_usage_summary` coerente;
  - substituição: UPDATE de `storage_path`/`original_filename` reinicia `pending` e audita `document.replaced`; re-claim + `delete_document_chunks` (removeu 2) + `finish('failed','extraction_failed')` → status `failed|extraction_failed` e auditoria `document.index_failed` com `{"error_code":"extraction_failed"}`; exclusão do documento remove chunks por cascade (0) e audita `document.deleted`;
  - auditoria sem conteúdo: 0 metadados com trecho/conteúdo/embedding/chunk;
  - **resíduo após rollback: 0** (usuários, docs, chunks, conversas, mensagens, `ai_usage`, auditoria e organizações de teste).
- **`get_advisors` (security):** 21 avisos esperados — `rls_enabled_no_policy` em `ai_usage`/`audit_logs` (default deny; acesso por RPC/service_role), `pg_graphql_authenticated_table_exposed` (tabelas com SELECT autenticado protegidas por RLS), `authenticated_security_definer_function_executable` para helpers/RPCs exigidos pelas policies e operações controladas (revogados de `PUBLIC`/`anon`). **Performance:** consulta retornou HTTP 502 transitório no upstream; reexecutada na E4.

## 3. Verificações de código executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **30 arquivos, 234 testes aprovados** (novos: `ai-config`, `ai-openai-provider`, `ai-provider-factory`; env ampliado) |
| `npm run build` | **Sucesso** (Next.js 16.5.3) |

**Limitações:** sem `OPENAI_API_KEY` no ambiente local, os testes do provedor usam mocks (nenhuma chamada real à OpenAI); o caminho real será validado em produção/homologação (Vercel já com a chave configurada pelo PM). `list_tables`/`list_extensions` continuam falhando (PL-08); introspecção via `execute_sql`.

**Status E1:** `TESTED`.
