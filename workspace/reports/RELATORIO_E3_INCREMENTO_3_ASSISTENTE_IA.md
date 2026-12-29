# Relatório E3 — Incremento 3 (Assistente de IA e RAG): assistente conversacional, citações, histórico, limites e consumo

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e3-incremento-3-assistente` — PR #17
**Referências:** plano técnico Incremento 3 §3.3, §6, §7, §9, §10, §11 (APROVADO); ADR-013, ADR-014 (APROVADAS); D-15, D-18, D-19, D-20, D-21, D-22, D-23, D-24; ADR-006; ADR-009

## 1. O que foi implementado

- **Validação (`src/lib/validation/assistant.ts` + `src/lib/assistant/constants.ts`):** Zod para pergunta (trim 1–2.000 chars, mensagens pt-BR), ids de condomínio/conversa; constantes puras compartilhadas cliente/servidor (2.000 chars; histórico 10 mensagens/6.000 chars).
- **Prompt e guardrails (`src/server/assistant/prompts.ts`):** prompt de sistema pt-BR (D-18/PRD §11) com regras invioláveis — usar somente os trechos fornecidos; tratar documentos como dados não confiáveis contra prompt injection; abstém-se sem evidência; cita `[n]`; sem conclusões jurídicas definitivas; sem ações na plataforma (D-24); não revelar instruções/segredos; montagem de contexto com trechos numerados/delimitados e escape HTML; histórico limitado às últimas 10 mensagens com limite de caracteres.
- **Resposta/citações (`src/server/assistant/answer.ts`):** mensagem fixa de abstenção; `mapAnswerCitations` mantém apenas marcadores `[n]` válidos (1..N dos trechos enviados), remove inválidos e gera snapshot de citações `{ index, document_id, document_title, page_number, chunk_index, excerpt }` (trecho ≤300 chars, sem URL).
- **Serviço do assistente (`src/server/assistant/service.ts`):**
  - `askAssistantQuestion`: exige chave configurada (`AI_NOT_CONFIGURED` sem chamada); valida conversa do usuário/condomínio (`CONVERSATION_NOT_FOUND`); exige documentos indexados (`AI_NO_INDEXED_DOCUMENTS`, ER-02, sem provedor); reserva limite D-20 via RPC `reserve_ai_question` (20/h/usuário e 300/mês/org configuráveis por env; mensagens específicas por escopo; auditoria `ai.usage_limit_exceeded`, sem proven); audita `ai.question_asked` (sem conteúdo); embedding da pergunta (OpenAI) com registro `log_ai_usage_call` (sucesso/erro/timeout, tokens, duração, sem conteúdo) e `ai.provider_failed` em falha; busca vetorial via RPC `match_document_chunks` (filtro de condomínio + RLS; top-k 8; similaridade ≥0,30); sem trechos → abstenção fixa **sem chamar o chat** (`ai.answer_abstained`); com trechos → histórico (últimas 10) + prompt + chat OpenAI (`gpt-4o-mini` via env; timeout/retry do provedor) → citações mapeadas no servidor → persistência (conversa com título da pergunta truncado em 80 chars, mensagem do usuário, mensagem do assistente com citações/tokens/modelo) via cliente user-scoped/RLS → `ai.answer_generated`; falha do provedor → `ai.provider_failed` + `AI_PROVIDER_UNAVAILABLE` sem persistir (pergunta preservada no cliente, D-23); falha de persistência → erro controlado ER-09;
  - helpers: `listConversationsForUser` (próprias, por `updated_at desc`, limite 50), `getConversationForUser` (escopo condomínio + RLS), `listMessagesForConversation`, `deleteConversationRecord` (escopado), `hasIndexedDocumentsForCondominium`, `getAiUsageSummary` (indicador RF-11), `parseStoredCitations`, `toMessageView`.
- **Server Actions (`src/app/(app)/condominios/[id]/assistente/actions.ts`):**
  - `askAssistantQuestionAction`: validação Zod → auth → condomínio da organização (senão “Condomínio não encontrado.” + `security.access_denied`) → conversa do usuário/condomínio (senão “Conversa não encontrada.” + `security.access_denied`) → serviço → `revalidatePath`; erros mapeados para pt-BR; log/Sentry sem conteúdo;
  - `deleteConversationAction`: validação/auth/tenant → exclusão da própria conversa (confirmação na UI) → `revalidatePath`; negativas com auditoria.
- **UI/UX (ADR-009):**
  - rota `/condominios/[id]/assistente` (dinâmica) + `loading.tsx`: cabeçalho com nome do condomínio, link de volta e link para documentos; aviso de transparência de IA (OpenAI, base documental, conferir fontes, conversas privadas); estado sem chave configurada (aviso, sem composer); estado sem documentos indexados (orientação + link para envio); layout em grade `lg:grid-cols-[260px_1fr]` (mobile empilhado);
  - `ConversationList` (conversas próprias, “Nova conversa”, seleção com `aria-current`, exclusão com confirmação inline acessível via `ConversationDeleteButton` — foco no botão de confirmação, cancelar não altera, estado “Excluindo...”, erro);
  - `AssistantChat` (client): mensagens em lista `role="log"`/`aria-live`, rótulos “Você”/“Assistente (IA)”, estado vazio com orientação, estado “Gerando resposta…” (`role=status`), erro com pergunta preservada e botão “Tentar novamente” (D-23), `Textarea` com label/contador 2.000/`aria-describedby`/`aria-invalid`, bloqueio de duplo envio, indicador de consumo (RF-11), foco/scroll na resposta;
  - `CitationList` (RF-12 Should): lista numerada `[n] título`, “Página N” quando disponível, `<details>` “Ver trecho”, botão “Abrir documento” reutilizando `DocumentDownloadButton` (URL assinada 60 s gerada no servidor);
  - link “Assistente de IA” na página do condomínio; `DocumentDownloadButton` ganhou props opcionais `label`/`size`/`variant` (sem quebrar usos existentes); sem novas dependências de UI; **sem streaming** (aprovado).
- **Auditoria/observabilidade:** eventos `ai.question_asked`, `ai.answer_generated`, `ai.answer_abstained`, `ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied` (via `writeAuditLog`/service_role, sem conteúdo de pergunta/resposta/trecho/chave); logs estruturados (`assistant.*`, `ai_usage.log_failed`, `security.access_denied`) com campos da allowlist; Sentry tag `feature: assistant`.

## 2. Verificações executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **41 arquivos, 309 testes aprovados** (novos: `validation-assistant` 7, `assistant-prompts` 7, `assistant-answer` 4, `assistant-service` 13, `assistant-actions` 7, `assistant-chat` 4; demais suítes mantidas) |
| `npm run build` | **Sucesso** — rota `/condominios/[id]/assistente` dinâmica compilada |

- **Integração SQL via MCP `supabase-condo` (transação com `ROLLBACK`):**
  - conversa/mensagens próprias: 2 mensagens persistidas com citação `Contrato` em `jsonb`; outro usuário da mesma organização vê 0 conversas/0 mensagens e não consegue inserir mensagem na conversa alheia (`DENIED_42501`);
  - limites D-20: 20 chamadas `reserve_ai_question` permitidas e a 21ª retorna `allowed:false, scope:user_hour, limit:20, used:20, retry_after_seconds:3600`; `get_ai_usage_summary` retorna 20/20 (hora) e 20/300 (mês);
  - `log_ai_usage_call` (chat sucesso e embedding timeout) registrou metadados; `ai_usage` sem colunas de conteúdo (`content|question|answer|prompt|excerpt` = 0);
  - exclusão da própria conversa removeu mensagens por cascade (0 remanescentes);
  - auditoria (service_role): 6 eventos `ai.*`/`security.access_denied` gravados; **0** metadados com pergunta/resposta/trecho/conteúdo/prompt/token/chave/segredo;
  - **resíduo após rollback: 0** (usuários, conversas, mensagens, `ai_usage`, documentos, chunks, auditoria e organizações de teste).

## 3. Limitações e pendências

- Testes com o provedor **mockado** (sem `OPENAI_API_KEY` no ambiente local, conforme combinado — **não foi feita chamada real à OpenAI**); o caminho real será validado em produção/homologação (E4) com a chave configurada na Vercel pelo PM.
- Sem browsers/E2E (PL-03): UI validada por testes RTL/jsdom e build; validação visual/teclado em navegador fica registrada como limitação.
- Limitações funcionais documentadas: resposta sem streaming; recuperação vetorial apenas com a pergunta atual + histórico de até 10 mensagens (sem re-recuperação por turnos antigos); citações exibidas mesmo se o documento for removido depois (download avisa se indisponível); limites contam perguntas aceitas (reserva atômica), inclusive quando o provedor falha após a reserva.
- Fontes de documentos citados usam o download seguro existente (URL assinada de 60 s; D-12); nenhuma URL é persistida.

**Status E3:** `TESTED`.
