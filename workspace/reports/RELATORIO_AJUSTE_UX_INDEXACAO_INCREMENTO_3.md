# Relatório de ajuste — UX e diagnóstico da indexação (Incremento 3, pós-homologação)

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `fix/indexacao-ux` — PR #20
**Referências:** plano técnico Incremento 3 (APROVADO); ADR-009 (UI/UX); ADR-012/013/014; D-15 a D-24; relato do PO em produção (29/12/2026)

## 1. Diagnóstico (com evidências)

### 1.1 Causa raiz comum: divergência de id entre preparação e banco

- No upload, `prepareDocumentUploadAction` gera um `documentId` (UUID) usado no caminho do Storage (`{org}/{condo}/{documentId}/{object_uuid}.{ext}`), retornado ao cliente e usado no agendamento da indexação.
- `createDocumentRecord` (`src/server/documents/service.ts`) **não enviava `id`** no INSERT (a coluna não estava no grant de INSERT de `authenticated`); o banco gerava outro UUID (`gen_random_uuid()`).
- Evidência no documento do PO (`63cf8780-048c-4a91-bbac-7cf25652d2fc`): `storage_path = a3135d2f-.../05e77a4d-.../dcecf588-16f5-40d1-9ad1-66c73a851282/4da84a59-....pdf` — o segmento de documento no caminho é `dcecf588...`, diferente do `id` da linha (`63cf8780...`).
- Consequências:
  1. **`security.access_denied` de `view_document` (3 eventos em 22:09:03–22:09:04, id `dcecf588...`):** `confirmDocumentUploadAction` retornava o `documentId` da preparação (`dcecf588...`), o formulário redirecionava para `/condominios/.../documentos/dcecf588...` e a página de detalhe não encontrava o documento → `notFound()` + auditoria `view_document` (repetida em 3 requisições de navegação/refresh). Era **bug real de id**, não ruído.
  2. **Indexação automática não executou:** o `after()` agendado no confirm chamava `claim_document_for_indexing(condo, dcecf588...)`; como não existia linha com esse id, o RPC retornava `NULL` e `processDocumentIndexing` retornava `{status: "skipped"}` **sem log**. O documento ficava `pending` até o PO abrir o documento real (`63cf8780...`, via lista) e clicar em “Indexar documento” por volta de 22:10:33.
- **Latência de ~99 s:** não foi do pipeline. Logs de runtime da Vercel (`dpl_G3WkAZuU9n1b96HFvbtRUfpqQrt1`, região gru1, Node 26):
  - `22:10:40.672Z document.indexing_completed durationMs: 5118` (invocação `POST /condominios/.../documentos/63cf8780...` iniciada em `22:10:33.626Z` — ação de retry manual) — ou seja, **o pipeline real levou ~5,1 s** (download + extração `unpdf` + chunking + embedding de 12.863 tokens em 1.565 ms + gravação de 58 chunks em lotes).
  - `22:10:36.823Z` aviso do `unpdf` (`standardFontDataUrl`) durante a extração.
  - Nenhum log de indexação entre `22:08:00Z` e `22:10:36Z`, coerente com o `skipped` silencioso do agendamento com id errado; a demora de ~96 s foi o tempo até o clique em “Indexar documento”.
  - O documento entrou `indexed` às `22:10:40.589Z` (chunks entre `22:10:39.798Z` e `22:10:40.145Z`); as perguntas às `22:11:15`/`22:11:42` foram respondidas com sucesso (gpt-4o-mini, 2 citações cada, ~5,2–5,8 s por pergunta).

### 1.2 Segunda causa da confusão (estado do assistente)

- Entre o upload e a conclusão, a página do assistente mostrava apenas o cartão estático “É necessário ter documentos indexados”, sem indicar indexação em andamento, sem auto-refresh e sem diferenciar falha/não indexável/sem documentos.

## 2. Correções e melhorias implementadas

### 2.1 Consistência de id (corrige redirect, auditoria e indexação automática)

- **Migration** `grant_document_id_insert` (aplicada via MCP `supabase-condo`; total **16** migrations): `grant insert (id) on table public.condominium_documents to authenticated;` — a RLS continua exigindo `is_condominium_member(condominium_id)` e `id` continua sem grant de UPDATE.
- `createDocumentRecord` agora exige `id` e insere o mesmo UUID gerado na preparação (igual ao caminho do Storage).
- `confirmDocumentUploadAction` usa o `id` persistido retornado pelo banco (`createdDocument.id`) tanto no retorno (redirect para o detalhe) quanto no agendamento da indexação — defesa em profundidade mesmo se o banco divergir.
- Verificação SQL (transação com rollback): INSERT autenticado com `id` explícito aceito (`pending`), UPDATE de `id` negado (`DENIED_42501`), resíduo 0.
- Observação: o documento já existente do PO mantém o caminho antigo (opaco; continua funcional para download/indexação/substituição). Novos uploads passam a ter id e caminho consistentes.

### 2.2 Instrumentação e otimização do pipeline de indexação

- **Logs estruturados (sem conteúdo/segredos):** novos campos na allowlist (`downloadMs`, `extractMs`, `chunkMs`, `embedMs`, `saveMs`, `chunkCount`) e eventos:
  - `document.indexing_scheduled` (ao agendar no `after()`), `document.indexing_started` (início do processamento), `document.indexing_skipped` (quando o claim não encontra documento elegível — antes silencioso; agora com `errorCode=CLAIM_NOT_AVAILABLE`), `document.indexing_completed` com tempos por etapa e nº de chunks; `document.indexing_failed` mantido.
- **Otimizações:**
  - embeddings em lotes de 64 processados com **concorrência limitada a 2** (ordem dos chunks preservada; `ai_usage` por lote mantido);
  - limpeza de chunks antigos movida para depois dos embeddings (antes da gravação; em falha o catch continua limpando), reduzindo o tempo com estado parcial;
  - o pipeline real de 78 KB/25 páginas já levava ~5,1 s; com a correção do id, a indexação automática ocorre logo após o `after()` (sem esperar clique manual).

### 2.3 UX — estados claros e indexação automática visível (ADR-009)

- **Serviço:** `getCondominiumIndexingSummary` (contagem por estado: `indexed`, `pending`, `indexing`, `failed`, `notIndexed`, `total`) para orientar a tela do assistente.
- **Página do assistente** (`/condominios/[id]/assistente`) — novo componente `AssistantAvailability` + `AssistantIndexingAutoRefresh` (refresh a cada 5 s, até ~2 min, `role="status"`/`aria-live="polite"`):
  - há `pending`/`indexing` → **“Documentos em indexação — você poderá perguntar em instantes”** com texto de que a indexação é automática, auto-refresh e link para documentos; ao concluir, a página re-renderiza e o chat é habilitado automaticamente;
  - há `failed` (sem indexação em andamento) → “Não foi possível indexar os documentos” + link “Ver documentos e tentar novamente”;
  - há apenas `not_indexed` (XLSX/PPTX/PNG/JPG) → “Somente PDF, DOCX e TXT podem ser consultados” + link “Enviar documento compatível”;
  - nenhum documento → “É necessário ter documentos indexados” com texto de indexação automática + link “Enviar documento”.
- **Detalhe do documento** (`DocumentIndexingPanel`):
  - `pending`: “Documento enviado — indexação automática em andamento. Você poderá fazer perguntas no Assistente assim que a indexação terminar.”;
  - `indexing`: “Indexação automática em andamento…”; auto-refresh com mensagem “Indexação automática em andamento. Atualizando o status automaticamente…”;
  - `indexed`: texto “Conteúdo indexado e disponível para perguntas no Assistente deste condomínio.” + botão/link **“Ir para o Assistente”**;
  - `failed`/`not_indexed`/stale mantidos com retry e mensagens amigáveis.
- **Lista de documentos:** quando há documento `pending`/`indexing`, exibe mensagem acessível de indexação automática em andamento e auto-refresh leve.
- **Substituição:** mensagem de sucesso passa a informar “A indexação automática do novo arquivo foi iniciada.”
- Sem novas dependências de UI; componentes/tokens existentes; pt-BR; mobile-first; acessibilidade preservada.

## 3. Arquivos alterados

- **Banco:** `supabase/migrations/20261230000006_grant_document_id_insert.sql` (aplicada via MCP).
- **Código:** `src/server/documents/service.ts`, `src/app/(app)/condominios/[id]/documentos/actions.ts`, `src/server/indexing/service.ts`, `src/lib/logger.ts`, `src/server/assistant/service.ts`, `src/server/assistant/types.ts`, `src/app/(app)/condominios/[id]/assistente/page.tsx`, `src/app/(app)/condominios/[id]/documentos/page.tsx`, `src/components/assistant/assistant-availability.tsx` (novo), `src/components/assistant/assistant-indexing-auto-refresh.tsx` (novo), `src/components/documents/document-indexing-panel.tsx`, `src/components/documents/document-indexing-auto-refresh.tsx`, `src/components/documents/document-replace-form.tsx`.
- **Testes:** `tests/unit/assistant-availability.test.tsx` (novo), `tests/unit/documents-indexing.test.ts` (regressão de id persistido), `tests/unit/documents-service.test.ts`, `tests/unit/documents-actions.test.ts`, `tests/unit/documents-indexing-ui.test.tsx`, `tests/unit/assistant-service.test.ts` (resumo de indexação), `tests/unit/indexing-service.test.ts` (múltiplos lotes de embedding).
- **Docs:** `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` (seção de ajustes pós-homologação) e este relatório.

## 4. Verificações executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **43 arquivos, 326 testes aprovados** |
| `npm run build` | **Sucesso** |
| Migrations via MCP | **16** aplicadas (`grant_document_id_insert`); verificação SQL transacional com rollback (id explícito aceito, update de id negado, resíduo 0) |

## 5. Limitações e o que o PO deve testar

- A instrumentação por etapas só aparecerá nos próximos eventos `document.indexing_completed` (produção). O documento existente permanece funcional; o caminho antigo não é alterado.
- Concorrência de embeddings limitada a 2 lotes; para documentos pequenos (1 lote) o ganho é nulo (o pipeline já levava ~5 s).
- Sem mudanças em modelo/limites/guardrails (D-15 a D-24 preservados); sem chamadas reais à OpenAI nos testes.
- **Passo a passo de teste do PO em produção (após o deploy):**
  1. Em um condomínio, envie um documento **PDF, DOCX ou TXT** (ex.: outro PDF de regimento).
  2. Após “Confirmando envio…”, a tela deve abrir o **detalhe do documento correto** com selo “Pendente”/“Indexando…” e o texto “Documento enviado — indexação automática em andamento…”, atualizando automaticamente (não deve aparecer “Documento não encontrado” nem eventos `security.access_denied`).
  3. Sem clicar em nada, abra o **Assistente** do condomínio: deve aparecer “Documentos em indexação — você poderá perguntar em instantes” com atualização automática; em instantes o campo de pergunta aparece sozinho (sem recarregar manualmente).
  4. Faça uma pergunta sobre o documento → resposta com citações “[1] …” (documento/página/trecho) e botão “Abrir documento”; verifique também uma pergunta sem base (deve abster-se).
  5. No detalhe do documento indexado, deve aparecer o botão “Ir para o Assistente”. Verifique também que os eventos `security.access_denied` de `view_document` não se repetem para novos uploads e que os logs `document.indexing_completed` mostram os tempos por etapa (`downloadMs`, `extractMs`, `chunkMs`, `embedMs`, `saveMs`).
- Pendências já conhecidas seguem no parking lot (PL-09 LGPD/DPA antes de dados reais, CORS do Storage, E2E/browsers, Sentry etc.).

## 6. Deploy de produção (Vercel) — executado

- **Deploy (auto-deploy após merge do PR #20 em `main`):** `dpl_Su9PueZrobRNhQP8NpPMcuxfENTb` — **READY**, `target: production`, commit `aa6262897fede7ebf73175013c5194db68ef5022`, branch `main`; URL `https://trygg-condo-tech-ft99ij38z-ejulian.vercel.app`; aliases `https://trygg-condo-tech.vercel.app` (+ `-ejulian`/`-git-main-ejulian`). Build concluído sem erros.
- **Validações HTTP em `https://trygg-condo-tech.vercel.app`:** `/` 200, `/login` 200, `/cadastro` 200; `/perfil` 307 → login; `/condominios` 307 → login; `/condominios/<uuid>/documentos` 307 → login; `/condominios/<uuid>/assistente` 307 → login (sem vazar dados). Headers de segurança presentes (HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`); `x-powered-by` ausente.
- **Validação funcional real (upload → indexação automática → assistente):** a ser executada pelo PO em produção conforme passo a passo da §5 (sessão autenticada/browser não disponíveis nesta sessão).

**Status do ajuste:** `TESTED` (verificações locais e SQL executadas; deploy/validações de produção registrados acima).
