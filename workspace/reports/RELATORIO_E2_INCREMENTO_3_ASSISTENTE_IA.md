# Relatório E2 — Incremento 3 (Assistente de IA e RAG): pipeline de indexação e estados

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e2-incremento-3-indexacao` — PR #16
**Referências:** plano técnico Incremento 3 §3.2, §4, §8, §9 (APROVADO); ADR-012 (APROVADA); D-16, D-17; ADR-006; ADR-008; ADR-009

## 1. O que foi implementado

- **Extração (`src/server/indexing/extract.ts`):** PDF via `unpdf@3.1.1` (`extractText` com páginas separadas), DOCX via `mammoth@1.13.1` (`extractRawText`), TXT via `TextDecoder` UTF-8; formatos não indexáveis → `invalid_content`; falha de leitor → `extraction_failed` (código seguro, sem detalhes internos).
- **Chunking (`src/server/indexing/chunker.ts`):** normalização (NFC, BOM, controles, quebras/espaços), chunk ~1.000 chars com overlap ~150, quebra preferencial em parágrafo/linha/frase/espaço, páginas de PDF preservadas (`page_number`), DOCX/TXT com `page_number = null`; limites aprovados: 300 páginas, 300.000 chars, 300 chunks (truncamento sinalizado); mínimo de 20 chars para indexação.
- **Serviço de indexação (`src/server/indexing/service.ts`):**
  - `processDocumentIndexing`: claim atômico (`claim_document_for_indexing`) → `provider_not_configured` sem chave → download do objeto do bucket privado (cliente user-scoped com JWT capturado via `src/lib/supabase/bearer.ts`) → extração → chunking → `delete_document_chunks` → embeddings em lotes de 64 (timeout/retry do provedor; `log_ai_usage_call` por lote com sucesso/erro/timeout, sem conteúdo) → `insert_document_chunks` em lotes de 32 → `finish_document_indexing('indexed')` (trigger audita `document.indexed`);
  - em falha: remove chunks parciais, `finish_document_indexing('failed', código)` (trigger audita `document.index_failed` com `error_code`), log estruturado (`document.indexing_failed` com `condominiumId`/`documentId`/`userId`/`durationMs`/`errorCode`), Sentry tag `feature: documents-indexing`, sem conteúdo do arquivo;
  - `scheduleDocumentIndexing`: agenda via `after()` do Next.js 16 (não bloqueia a resposta da Server Action); retorna `skipped` quando o claim não encontra documento elegível (evita duplicidade concorrente).
- **Ações (`src/app/(app)/condominios/[id]/documentos/actions.ts`):**
  - `confirmDocumentUploadAction` e `confirmDocumentReplaceAction` agendam a indexação após sucesso (somente PDF/DOCX/TXT — D-16), capturando o token da sessão antes da resposta; falha no agendamento é registrada (`document.indexing_schedule_skipped`) sem quebrar a operação (documento fica `pending` e pode ser reindexado manualmente);
  - `retryDocumentIndexingAction`: valida ids/auth/tenant (negativa cross-tenant com `security.access_denied` + “Documento não encontrado.”), rejeita formato não indexável (`DOCUMENT_NOT_INDEXABLE`), não reagenda documento `indexed`/`indexing` recente, permite retry para `failed`, `pending` e `indexing` stale (>10 min), agenda via `after()` e revalida as rotas.
- **Serviço de documentos:** `DocumentRow`/seleções incluem `indexing_status`, `indexing_error`, `indexing_started_at`, `indexed_at`.
- **UI/UX (ADR-009):**
  - lista de documentos: selo de estado (`Indexado`, `Pendente`, `Indexando…`, `Falha na indexação`, `Não indexado`) com texto acessível;
  - detalhe do documento: painel “Indexação” com estado, mensagem amigável de erro (mapeada de `indexing_error`), data de conclusão, aviso para formatos não indexáveis, botão “Tentar novamente”/“Indexar documento”, auto-refresh leve (`router.refresh()` a cada 5 s, até ~60 s) enquanto `pending`/`indexing`; estado de erro/sucesso da ação de retry;
  - componentes: `indexing-status-badge.tsx`, `document-indexing-panel.tsx`, `document-retry-indexing-button.tsx`, `document-indexing-auto-refresh.tsx`; sem novas dependências de UI.
- **Logger:** allowlist ampliada com `condominiumId`, `documentId`, `conversationId` (UUIDs; sem conteúdo/PII).
- **Dependências instaladas (aprovadas — V3-06):** `unpdf@3.1.1` (MIT) e `mammoth@1.13.1` (BSD-2-Clause). Nenhuma outra dependência adicionada.

## 2. Verificações executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **35 arquivos, 268 testes aprovados** (novos: `indexing-chunker` 11, `indexing-extract` 5, `indexing-service` 8, `documents-indexing` 7, `documents-indexing-ui` 5; demais suítes existentes mantidas) |
| `npm run build` | **Sucesso** (Next.js 16.5.3; rota do detalhe/lista compiladas com os novos componentes) |

- **Integração SQL:** os RPCs usados pelo pipeline (`claim_document_for_indexing`, `delete_document_chunks`, `insert_document_chunks`, `finish_document_indexing`, `log_ai_usage_call`) e a auditoria `document.indexed`/`document.index_failed` já foram validados na E1 via MCP `supabase-condo` em transação com rollback (resíduo 0); nenhuma nova migration foi necessária na E2.

## 3. Limitações e riscos remanescentes

- Extração real de PDF/DOCX: testada com mocks dos leitores; um PDF/DOCX real será exercitado na homologação/produção (E4) com a chave OpenAI configurada na Vercel. PDFs escaneados sem texto → `no_extractable_text` (sem OCR — D-16).
- Indexação assíncrona via `after()` não é fila durável: se a função serverless for interrompida, o documento pode ficar em `indexing` (retry permitido após 10 min — stale) ou `pending` (retry manual).
- Sem `OPENAI_API_KEY` no ambiente local, o caminho real de embeddings não é executado nos testes; `provider_not_configured` é tratado e coberto por teste.
- `uploaded_by_name`/`indexing_started_at` etc. continuam sendo metadados; nenhum conteúdo/trecho é logado ou auditado.

**Status E2:** `TESTED`.
