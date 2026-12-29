# Relatório E4 e homologação — Incremento 3 (Assistente de IA e Busca Documental — RAG)

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e4-incremento-3-homologacao` — PR #18
**Referências:** plano técnico Incremento 3 (APROVADO), ADR-012/013/014 (APROVADAS), ADR-006, ADR-008, ADR-009; D-15 a D-24; aprovação do PO em 29/12/2026 (`workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_3_v1.0.md`)

## 1. Resumo do Incremento 3 (E1–E4)

| Entrega | Status | PR/commit | Resumo |
|---|---|---|---|
| **E1 — Banco/pgvector, RLS, RPCs + provedor desacoplado** | TESTED | PR #15 / `8ced002` | Extensão `vector` 0.8.0 (schema `extensions`); `document_chunks` (vector 1536, HNSW cosseno, FK composta, RLS); estado/auditoria de indexação em `condominium_documents`; `conversations`/`messages` privadas (D-19); `ai_usage` sem conteúdo (D-22); RPCs (`match_document_chunks` SECURITY INVOKER com filtro/RLS; claim/delete/insert/finish; reserve/log/summary); grants mínimos; provedor OpenAI desacoplado (`openai@7.82.1`, envs opcionais, timeouts/retry, `AI_NOT_CONFIGURED`); eventos de auditoria. |
| **E2 — Pipeline de indexação e estados** | TESTED | PR #16 / `277886e` | Extração PDF (`unpdf@3.1.1`, por página), DOCX (`mammoth@1.13.1`), TXT; chunking ~1.000/overlap 150 com limites 300 páginas/300k chars/300 chunks; indexação assíncrona via `after()` (claim atômico → download do Storage privado → extração → embeddings em lotes de 64 → chunks → finish indexed/failed com auditoria por trigger); agendamento em upload/substituição (PDF/DOCX/TXT; demais `not_indexed`); retry manual (failed/pending/indexing stale >10 min); UI de estados na lista/detalhe (selo, erro amigável, retry, auto-refresh leve). |
| **E3 — Assistente conversacional (RAG, citações, histórico, limites, consumo)** | TESTED | PR #17 / `7c34cce` | Rota `/condominios/[id]/assistente` (chat, histórico privado lateral, nova conversa, exclusão com confirmação, citações expansíveis + download seguro 60 s, aviso de transparência, estados completos, acessibilidade, mobile-first); Server Actions/serviço com validação/tenant/limites D-20 via RPC → embedding → `match_document_chunks` (top-k 8; 0,30) → abstenção sem chat (ER-08) → prompt pt-BR com guardrails/prompt injection → chat `gpt-4o-mini` → citações mapeadas no servidor → persistência → `ai_usage` + auditoria `ai.*` sem conteúdo; D-23 com pergunta preservada; Should RF-11/RF-12 incluídos; sem streaming. |
| **E4 — Auditoria, observabilidade, avaliação, README e homologação** | TESTED | PR #18 | Suíte de avaliação determinística com mocks (grounding/citações/abstenção/prompt injection/isolamento/limites/formatos D-16/auditoria sem conteúdo); verificação SQL consolidada da matriz T3-01..T3-22 em transação com rollback (resíduo 0); revisão de auditoria/consumo/logs; README atualizado; relatório consolidado; verificação de produção na §6. |

## 2. O que foi feito na E4

- **Suíte de avaliação determinística** (`tests/unit/assistant-evaluation.test.ts`): 8 cenários com mocks do provedor (sem chamada real à OpenAI): grounding/citações (marcador inválido `[9]` removido; citações só de trechos fornecidos do condomínio selecionado), prompt injection (conteúdo delimitado em `<trecho>`, instruções de sistema prevalecendo, sem ferramentas/ações — D-24), abstenção sem chat (ER-08), isolamento por condomínio na busca, limite D-20 por organização sem chamar provedor, ER-02 sem documentos indexados, formatos indexáveis/não indexáveis (D-16), ausência de conteúdo/segredo em auditoria e `ai_usage`.
- **Verificação SQL consolidada via MCP `supabase-condo` (transação com `ROLLBACK`):** matriz T3 aplicável executada com resultados reais:
  - **anon:** `conversations`, `document_chunks`, `match_document_chunks` e `reserve_ai_question` → `DENIED_42501`; `has_function_privilege('anon', ..., EXECUTE)` = 0 nas 8 RPCs novas;
  - **A (membro):** claim/insert/finish indexado; busca no próprio condomínio retorna o chunk (1); busca no condomínio B → 0; escrita direta em `document_chunks`/update de `indexing_status`/update de `user_id` em conversa/leitura direta de `ai_usage` → `DENIED_42501`;
  - **A2 (membro da mesma org):** 0 conversas/0 mensagens de A; inserir mensagem na conversa de A → `DENIED_42501`; busca no condomínio da org → 1; limites: 2 permitidas, 3ª negada (`user_hour`, limite 2), org_month negado com limite 2; summary coerente;
  - **B (outra org):** busca no condomínio A → 0; RLS mostra somente chunks do condomínio B; `claim_a` → `NULL`; `insert_document_chunks`/`reserve_ai_question`/`log_ai_usage_call`/`get_ai_usage_summary` no condomínio A → `DENIED_42501`; não vê conversas de A;
  - **substituição/exclusão:** update de arquivo reinicia `pending` e audita `document.replaced`; retry/falha audita `document.index_failed`; exclusão do documento remove chunks por cascade (0); exclusão da conversa remove mensagens (0);
  - **auditoria/consumo:** eventos observados — `document.uploaded`, `document.indexed`, `document.replaced`, `document.index_failed`, `document.deleted`, `ai.question_asked`, `ai.answer_generated`, `ai.answer_abstained`, `ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied` (mais `auth.signup`/`condominium.created`); **0** metadados com pergunta/resposta/trecho/conteúdo/prompt/token/chave/segredo/URL; `ai_usage` sem colunas de conteúdo;
  - **catálogo:** 8 RPCs novas com `search_path = ''` (0 desvios); extensão `vector 0.8.0`; **15 migrations** aplicadas (5 do Incremento 3: `enable_pgvector_and_document_chunks`, `add_document_indexing_state`, `create_conversations_messages_ai_usage`, `create_ai_functions_and_rpcs`, `set_ai_privileges`);
  - **resíduo após rollback: 0** (usuários, documentos, chunks, conversas, mensagens, `ai_usage`, auditoria e organizações de teste); estado do banco permanece com 0 documentos/conversas/ai_usage.
- **`get_advisors`:** security = 21 avisos esperados (`rls_enabled_no_policy` em `ai_usage`/`audit_logs` — default deny com acesso por RPC/service_role; 8 tabelas expostas no GraphQL com SELECT autenticado protegido por RLS; 11 funções `SECURITY DEFINER` executáveis por `authenticated` — helpers de RLS e RPCs controladas, com `PUBLIC`/`anon` revogados). **Performance (obtido em nova tentativa após 502 transitório):** 15 itens sem bloqueio — 4 `unindexed_foreign_keys` INFO (FKs `created_by`/`uploaded_by` e FK composta de `document_chunks`), 6 `auth_rls_initplan` WARN nas policies de `conversations`/`messages` (reavaliação de `auth.uid()` por linha; otimização futura com `(select auth.uid())`, impacto baixo em tabelas pequenas) e 5 `unused_index` INFO (índices novos ainda sem uso com tabelas vazias).
- **README:** atualizado com Incremento 3 (escopo, rotas do assistente e estados de indexação, novas variáveis apenas por nome, decisões de RLS/pgvector/limites/guardrails/modelos e limitações).
- **Logs/Sentry:** revisados os eventos estruturados (`assistant.*`, `document.indexing_*`, `ai_usage.log_failed`, `security.access_denied`) com campos da allowlist (IDs, duração, códigos de erro); nenhum conteúdo de pergunta/resposta/trecho/prompt/chave/URL é logado; Sentry com tags de feature/errorCode/operation e scrubbing existente.

## 3. Arquivos principais criados/alterados no Incremento 3

- **Banco:** `supabase/migrations/20261230000001_enable_pgvector_and_document_chunks.sql`, `20261230000002_add_document_indexing_state.sql`, `20261230000003_create_conversations_messages_ai_usage.sql`, `20261230000004_create_ai_functions_and_rpcs.sql`, `20261230000005_set_ai_privileges.sql`.
- **Domínio/servidor:** `src/lib/ai/config.ts`, `src/lib/assistant/constants.ts`, `src/lib/indexing/status.ts`, `src/lib/validation/assistant.ts`, `src/lib/supabase/bearer.ts`, `src/server/ai/provider/{types,openai,index}.ts`, `src/server/indexing/{chunker,extract,service}.ts`, `src/server/assistant/{types,prompts,answer,service}.ts`, `src/server/audit/events.ts`, `src/server/documents/{service,types}.ts`, `src/lib/{env,errors,logger}.ts`.
- **Aplicação/UI:** `src/app/(app)/condominios/[id]/assistente/{page,loading,actions}.tsx`, `src/app/(app)/condominios/[id]/documentos/{page,actions}.tsx`, `.../[documentId]/page.tsx`, `src/app/(app)/condominios/[id]/page.tsx`, `src/components/assistant/{assistant-chat,citation-list,conversation-delete-button,conversation-list}.tsx`, `src/components/documents/{indexing-status-badge,document-indexing-panel,document-retry-indexing-button,document-indexing-auto-refresh,document-download-button}.tsx`.
- **Testes novos:** `tests/unit/{ai-config,ai-openai-provider,ai-provider-factory,indexing-chunker,indexing-extract,indexing-service,documents-indexing,assistant-prompts,assistant-answer,assistant-service,assistant-actions,assistant-evaluation,validation-assistant}.test.ts`, `tests/unit/{documents-indexing-ui,assistant-chat}.test.tsx`; `tests/unit/env.test.ts` ampliado.
- **Documentação:** plano técnico (status E1–E4 `TESTED`), `README.md`, relatórios `RELATORIO_E1..E4_INCREMENTO_3_ASSISTENTE_IA.md` / `RELATORIO_E4_HOMOLOGACAO_INCREMENTO_3.md`.
- **Dependências (aprovadas — V3-06):** `openai@7.82.1`, `unpdf@3.1.1`, `mammoth@1.13.1` (somente servidor). Nenhuma dependência de UI.

## 4. Verificações finais executadas (resultados reais)

Ambiente local: Windows, Node `v24.19.0`, npm `11.17.0`.

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **42 arquivos, 317 testes aprovados** (inclui suíte de avaliação determinística) |
| `npm run build` | **Sucesso** — rotas `/condominios/[id]/assistente`, `/documentos`, `novo`, `[documentId]`, `substituir` compiladas (dinâmicas) |
| Migrations via MCP `supabase-condo` | **15** aplicadas (5 novas do Incremento 3); projeto confirmado `https://supabase-supabase.mqxnhx.easypanel.host` |
| Verificação SQL E4 (rollback) | Matriz T3 aplicável aprovada; auditoria completa sem conteúdo; resíduo 0 |
| `get_advisors` security | 21 avisos esperados (sem novos riscos) |
| `get_advisors` performance | **15 itens INFO/WARN sem bloqueio** (4 FKs sem índice INFO; 6 `auth_rls_initplan` WARN em `conversations`/`messages`; 5 índices novos ainda não usados INFO) |

## 5. Critérios de aceite e rastreabilidade (D-15 a D-24)

- **RF-01/RF-02 (indexação/estados):** pipeline E2, trigger/estados/auditoria E1, retry/auto-refresh; XLSX/PPTX/PNG/JPG `not_indexed` (D-16).
- **RF-03/RF-04 (chat/grounding/abstenção):** rota e serviços E3; prompt/guardrails e abstenção sem chat (ER-08); avaliação determinística E4.
- **RF-05/RF-07 (histórico/privacidade):** conversas privadas por usuário (RLS), exclusão com confirmação/cascade, negativas com `security.access_denied`.
- **RF-06/RNF-01 (isolamento):** RLS + filtro obrigatório no RPC `match_document_chunks` + validações no servidor; matriz T3 verificada via SQL.
- **RF-08 (auditoria):** eventos `document.indexed`/`document.index_failed` (trigger) e `ai.*`/`security.access_denied` (aplicação), sem conteúdo.
- **RF-09/RF-11 (limites/consumo/indicador):** RPC `reserve_ai_question` (20/h/usuário; 300/mês/org configuráveis), `log_ai_usage_call`, `get_ai_usage_summary` e indicador na UI (Should).
- **RF-10/RF-12 (UI/acessibilidade/citações/fonte):** componentes ADR-009; citações expansíveis com download seguro 60 s (Should).
- **RF-12/ER-01..ER-09:** validações Zod, mensagens pt-BR, D-23 com pergunta preservada, ER-09 com erro controlado.
- **D-19/D-21/D-22:** conversas privadas/mensagens imutáveis; retenção indefinida com exclusão manual (PL-09 antes de dados reais); `ai_usage` sem conteúdo.
- **D-24:** assistente sem ferramentas/ações; prompt proíbe ações; interface não expõe tools.

## 6. Homologação em produção (Vercel) — executado

- **Deploy de produção (auto-deploy após merge do PR #18 em `main`):**
  - ID: `dpl_9twAWDbeD1j7cDYdsyVHCWSE19Hs`
  - Estado: **READY** (`target: production`, commit `28b1aa4cc9cf75adde890b795148165beb7431f3`, branch `main`)
  - URL do deploy: `https://trygg-condo-tech-88sehqvfr-ejulian.vercel.app`
  - Aliases: **`https://trygg-condo-tech.vercel.app`**, `trygg-condo-tech-ejulian.vercel.app`, `trygg-condo-tech-git-main-ejulian.vercel.app`
- **Variáveis de ambiente na Vercel (apenas nomes/tipos; valores não lidos/exibidos):** `OPENAI_API_KEY` (**sensitive**, production/preview/development), `OPENAI_CHAT_MODEL` (plain), `OPENAI_EMBEDDING_MODEL` (plain); `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_URL`, `SUPABASE_SERVICE_ROLE_KEY` (sensitive) presentes.
- **Validações HTTP em `https://trygg-condo-tech.vercel.app`:**
  - `/` → **200**; `/login` → **200**; `/cadastro` → **200**
  - `/perfil` → **307** → `/login?next=%2Fperfil`
  - `/condominios` → **307** → `/login?next=%2Fcondominios`
  - `/condominios/<uuid>` → **307** → login
  - `/condominios/<uuid>/documentos` → **307** → login
  - `/condominios/<uuid>/documentos/novo` → **307** → login
  - `/condominios/<uuid>/documentos/<uuid>` → **307** → login
  - `/condominios/<uuid>/documentos/<uuid>/substituir` → **307** → login
  - `/condominios/<uuid>/assistente` → **307** → `/login?next=%2Fcondominios%2F<uuid>%2Fassistente` (sem vazar dados)
  - `/condominios/<uuid>/assistente?conversa=<uuid>` → **307** → login
- **Headers de segurança (`GET /` em produção):** `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`; `x-powered-by` ausente.
- **Build de produção:** concluído sem erros (deploy READY; rotas dinâmicas do assistente e de documentos compiladas).
- **Teste funcional real da OpenAI/upload:** não executado sem sessão autenticada/browser e upload real nesta sessão; deve ser validado pelo PO em produção (chave e modelos configurados; limite de gasto US$ 50 definido pelo PO).

## 7. Limitações e pendências para o PO

1. **Teste real da OpenAI (produção/homologação) não executado nesta sessão:** o ambiente local não possui `OPENAI_API_KEY` (conforme combinado) e os testes usam mocks. A chave está configurada na Vercel (variável *sensitive*) com `OPENAI_CHAT_MODEL=gpt-4o-mini` e `OPENAI_EMBEDDING_MODEL=text-embedding-3-small`; o PO deve validar o fluxo real (upload de PDF/DOCX/TXT → indexação → pergunta → citação/abstenção) em produção/homologação. **Limite de gasto mensal de US$ 50** definido pelo PO na conta OpenAI.
2. **CORS do Storage (Incremento 2)** continua não verificado: necessário para upload direto do navegador antes do teste funcional completo de upload; a indexação e o assistente no servidor não dependem de CORS.
3. **Extração real de PDF/DOCX** validada por mocks/build; PDFs escaneados sem texto → `no_extractable_text` (sem OCR — D-16); extração limitada a 300 páginas/300k chars/300 chunks.
4. **Indexação assíncrona** via `after()` não é fila durável: interrupção da função serverless pode deixar `indexing` (retry permitido após 10 min) ou `pending` (retry manual); `maxDuration = 60`.
5. **Sem browsers/E2E (PL-03):** UI validada por RTL/jsdom e build; validação visual/teclado/responsividade em navegador permanece pendente (PL-03).
6. **Sem streaming de resposta** (aprovado V3-09); recuperação vetorial por pergunta atual + histórico ≤10 mensagens.
7. **`get_advisors` performance:** 6 avisos `auth_rls_initplan` nas policies de `conversations`/`messages` e FKs/índices INFO (otimização futura, sem impacto funcional/segurança); `list_tables`/`list_extensions` continuam falhando (PL-08; usado `execute_sql`).
8. **Parking lot/LGPD:** política formal de retenção/LGPD e DPA/transparência (PL-09) antes de produção com dados reais; Sentry (PL-01), CI avançado/E2E (PL-02/PL-03), V-02/V-03 (PL-04/PL-05), rotação de chaves (PL-06), CSP (PL-07), SMTP (PL-10), antivírus (PL-12), limpeza de órfãos (PL-13). Sem Sentry DSN, `captureException` é no-op e falhas ficam nos logs.
9. **Sem alterações fora do escopo:** PRD, requisitos aprovados, conteúdo aprovado das ADRs (apenas status), approvals existentes, `AGENTS.md` e `.opencode/agents/*` permanecem íntegros; nenhum segredo foi solicitado, lido, gravado ou impresso.
