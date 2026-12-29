# ADR-012 — Indexação documental e busca vetorial (pgvector, chunking, embeddings, RPC com RLS e indexação assíncrona)

**Status:** ✅ **APROVADO** pelo Product Owner em 29/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_3_v1.0.md`
**Data:** 29/12/2026
**Incremento:** 3 — Assistente de IA e Busca Documental (RAG)
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §5.4, §5.5, §6, §7, §8, §9, §11, §16; `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` v1.0 (APPROVED); D-15, D-16, D-17, D-18, D-22; ADR-004, ADR-006, ADR-008, ADR-009, ADR-010, ADR-011; `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` §2–§4, §8; ADR-013, ADR-014

## Contexto

O Incremento 3 exige indexar os documentos do Incremento 2 (PDF, DOCX, TXT — D-16) para consulta semântica com pgvector, mantendo isolamento multi-tenant rigoroso (RLS + filtro por condomínio) e estados visíveis de indexação (D-17). A verificação de viabilidade de 29/12/2026 (read-only via MCP `supabase-condo`, projeto `https://supabase-supabase.mqxnhx.easypanel.host`) confirmou:

- PostgreSQL **15.8**; sessão MCP `supabase_admin` (superuser);
- extensão **`vector` 0.8.0 disponível** em `pg_available_extensions` (não instalada; `superuser = true`, `relocatable = true`; suporta ivfflat/HNSW e iterative scans); schema `extensions` existente;
- `condominium_documents` existente (RLS via `is_condominium_member`), com **0 linhas** — não há reindexação retroativa necessária;
- `list_tables`/`list_extensions` do MCP falham (`supabase_read_only_user`, PL-08); introspecção por `execute_sql`;
- Next.js 16.5.3 expõe `after()` (`next/server`), compatível com execução pós-resposta em Server Actions no Vercel;
- bibliotecas avaliadas no registro npm em 29/12/2026: `unpdf@3.1.1` (MIT, sem dependências, serverless-friendly), `mammoth@1.13.1` (BSD-2-Clause, JS puro), `pdf-parse@2.4.5` (depende de binário nativo `@napi-rs/canvas` — evitado), `pdfjs-dist@6.5.438` (Node ≥22.13, exige worker — alternativa), `openai@7.82.1` (Apache-2.0, Node ≥22).

## Decisão

### 1. Extensão e armazenamento vetorial

- Instalar **`vector` (pgvector 0.8.0) no schema `extensions`** via migration aplicada pelo MCP `supabase-condo` (`CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;`), após autorização do PO (ADR-008).
- Tabela `public.document_chunks` com `embedding extensions.vector(1536) NOT NULL` (dimensão fixa do modelo `text-embedding-3-small`; troca de modelo/dimensão exige nova migration + reindexação).
- Colunas: `id`, `document_id`, `condominium_id`, `chunk_index`, `page_number` (nullable), `content`, `embedding`, `created_at`; `UNIQUE (document_id, chunk_index)`; **FK composta `(document_id, condominium_id) → condominium_documents (id, condominium_id)`** (garante consistência multi-tenant do chunk com o documento) com `ON DELETE CASCADE` (exclusão do documento remove chunks atomicamente; requisito de D-17).
- Índices: **HNSW** `(embedding extensions.vector_cosine_ops) WITH (m = 16, ef_construction = 64)`; btree em `condominium_id`; `unique (document_id, chunk_index)` cobre consultas por documento.
- Sem armazenamento de conteúdo do arquivo fora dos chunks; sem vetores em logs/auditoria.

### 2. Extração e chunking (D-16)

- **PDF:** `unpdf` (`extractText` por página) → `{ pageNumber, text }[]`; PDF sem camada de texto → falha `no_extractable_text` (sem OCR — fora do escopo).
- **DOCX:** `mammoth.extractRawText` → texto corrido (`page_number = null`).
- **TXT:** decodificação UTF-8 (remove BOM/caracteres de controle, normaliza `\r\n`).
- **Normalização:** NFC, espaços colapsados, quebras preservadas.
- **Chunking:** ~**1.000 caracteres** (faixa 800–1.200), **overlap ~150 caracteres**, quebra preferencial em parágrafo → linha → frase → palavra; PDFs não cruzam página; `chunk_index` sequencial 0..N-1 por documento; `content` ≤ 8.000 caracteres (constraint).
- **Limites de extração:** máx. **300 páginas**, **300.000 caracteres** e **300 chunks** por documento por execução; excedente truncado (log estruturado; limitação documentada — evita timeout de função serverless).
- **Formatos não indexáveis (D-16):** XLSX, PPTX, PNG e JPG permanecem armazenados/baixáveis com estado `not_indexed`; nunca chamam o provedor nem entram na busca.
- **Dependências aprovadas para o incremento:** `unpdf` e `mammoth` (extração); `openai` (provedor, ver ADR-013). Instalação somente na implementação, após autorização; sem binários nativos; Node ≥ 22 (local/CI Node 24).

### 3. Estados e reprocessamento (D-17)

- Novas colunas em `public.condominium_documents`: `indexing_status` (`not_indexed|pending|indexing|indexed|failed`, default `not_indexed`), `indexing_error` (código seguro ≤100), `indexing_started_at`, `indexed_at`.
- Trigger `set_document_indexing_state()` (`BEFORE INSERT OR UPDATE OF storage_path, original_filename, mime_type, size_bytes`): define `pending` para PDF/DOCX/TXT e `not_indexed` para os demais; na substituição (mudança de campos de arquivo) reinicia estado/erro/timestamps; impede que clientes definam `indexed` diretamente.
- **Substituição:** o novo arquivo é indexado após a atualização do registro; chunks antigos são removidos antes da gravação dos novos (via RPC); em falha, chunks parciais são removidos e o documento fica `failed` com retry (arquivo/registro novos permanecem, conforme Incremento 2).
- **Exclusão:** `ON DELETE CASCADE` remove os chunks.
- **Falha/retry:** estado `failed` + `indexing_error` (códigos whitelisted: `extraction_failed`, `no_extractable_text`, `embedding_failed`, `provider_unavailable`, `provider_not_configured`, `invalid_content`, `unknown`); botão de nova tentativa para `failed`/`pending`/`indexing` stale (>10 min).
- **Auditoria atômica:** `audit_document_change()` estendida para registrar `document.indexed` (metadata `{}`) e `document.index_failed` (metadata `{ "error_code": ... }`), sem duplicação na aplicação e sem conteúdo.
- **Grants:** `authenticated` recebe apenas `SELECT` das novas colunas; escritas de estado somente via RPC `SECURITY DEFINER`.

### 4. RPCs e isolamento multi-tenant

- **`public.match_document_chunks(p_condominium_id, p_query_embedding text, p_match_count int default 8, p_min_similarity double precision default 0.30)`** — SQL `STABLE`, **`SECURITY INVOKER`** (RLS de `document_chunks` aplicada), `SET search_path = ''`; recebe o embedding como texto e converte `::extensions.vector(1536)` (evita dependência de tipo vetorial no PostgREST); filtra obrigatoriamente `dc.condominium_id = p_condominium_id AND public.is_condominium_member(p_condominium_id)` e faz join em `condominium_documents` (somente documentos `indexed`); ordena por `embedding <=> query` (cosseno), `LIMIT` limitado a 1..20; retorna `chunk_id, document_id, document_title, content, page_number, chunk_index, similarity`. `EXECUTE` apenas `authenticated`/`service_role`. Nunca retorna chunks de outro condomínio/organização (defesa em profundidade: filtro explícito + RLS).
- **Indexação (escrita) — RPCs `SECURITY DEFINER`, `search_path = ''`, EXECUTE apenas `authenticated`/`service_role`:**
  - `claim_document_for_indexing(p_condominium_id, p_document_id)` → valida membership + documento do condomínio + mime indexável + estado permitido (`pending`, `failed`, `indexing` com `indexing_started_at < now() - 10 min`); `UPDATE` atômico para `indexing`; retorna metadados (`storage_bucket`, `storage_path`, `mime_type`, `title`) ou `NULL` (evita dupla execução concorrente);
  - `delete_document_chunks(p_condominium_id, p_document_id)`;
  - `insert_document_chunks(p_condominium_id, p_document_id, p_chunks jsonb)` (lote ≤ 64; valida membership/vínculo/limites/dimensão; converte embedding para `extensions.vector(1536)`);
  - `finish_document_indexing(p_condominium_id, p_document_id, p_status, p_error_code)` (`indexed|failed`; atualiza timestamps/erro; trigger audita).
- **RLS `document_chunks`:** habilitada; policy `SELECT` para `authenticated` com `public.is_condominium_member(condominium_id)`; sem policies de INSERT/UPDATE/DELETE para clientes e sem grants de escrita (escritas somente via RPC); sem acesso `anon`.
- Nenhuma função nova usa `SECURITY DEFINER` sem `SET search_path = ''` e referências qualificadas; operadores do pgvector qualificados (`OPERATOR(extensions.<=>)`) quando necessário; `EXECUTE` revogado de `PUBLIC`/`anon`.

### 5. Indexação assíncrona (Vercel/serverless)

- **Mecanismo adotado:** `after()` do Next.js 16 na Server Action de confirmação de upload/substituição (após sucesso) e em Server Action de retry; o processamento roda na mesma invocação serverless (sem fila dedicada), com cliente Supabase user-scoped criado a partir do JWT capturado antes da resposta (sem depender de cookies após a resposta); `export const maxDuration = 60` nas rotas (limite do plano Hobby; revalidar; Pro permite mais).
- **Pipeline:** `claim_document_for_indexing` → download do objeto do bucket privado (user-scoped, policy por path) → extração → chunking → embeddings OpenAI em lotes de 64 (timeout 10 s, 1 retry em 429/5xx/rede) → `delete_document_chunks` → `insert_document_chunks` em lotes → `finish_document_indexing('indexed')`; em falha: limpeza de chunks parciais + `finish_document_indexing('failed', code)` + log/Sentry.
- **Sem chave OpenAI:** falha controlada `provider_not_configured` sem chamada ao provedor.
- **Limitações declaradas:** não é fila durável; documento pode ficar em `indexing` se a função for interrompida (retry permitido após 10 min — stale); documentos muito grandes truncados pelos limites de extração; fila dedicada (n8n/QStash/cron) fora do escopo do incremento (avaliar se o volume exigir).
- **UI/estados:** lista/detalhe de documentos exibem o estado (`Indexado`, `Indexando…`, `Pendente`, `Falha na indexação`, `Não indexado`), erro amigável mapeado do código, botão de retry e auto-refresh leve (`router.refresh()` a cada ~5 s enquanto pendente/indexando) — ADR-009.

### 6. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| pgvector + `document_chunks` + RPC `SECURITY INVOKER` com filtro explícito/RLS | Alinhado ao PRD §7/§8; isolamento no banco; pgvector 0.8.0 disponível | Requer cuidado com dimensão/índice e filtros | **Adotada** |
| Busca exata sem índice HNSW (volume inicial pequeno) | Simples | Não escala; índice HNSW é barato de criar e suportado | Rejeitada como única (HNSW criado; busca exata continua possível) |
| RPC de busca `SECURITY DEFINER` | Dispensa grant de SELECT em chunks | Bypassa RLS; risco de vazamento se filtro falhar | Rejeitada (usar INVOKER + RLS) |
| Passar embedding como `vector` no RPC via PostgREST | Assinatura “natural” | Risco de incompatibilidade de tipo fora do schema exposto | Rejeitada (parâmetro `text` convertido no SQL) |
| Indexação síncrona na confirmação do upload | Fluxo único | Atrasa a resposta e pode estourar timeout da Server Action | Rejeitada |
| Fila dedicada (n8n/QStash/cron) | Durável, retries, paralelismo | Infra adicional fora do escopo (n8n = Fase 6) | Fora deste incremento |
| `pdf-parse`/`@napi-rs/canvas` ou `pdfjs-dist` direto | Populares | Dependência nativa/pesada ou configuração de worker; `unpdf` é mais simples | Rejeitada (fallback `pdfjs-dist` se `unpdf` falhar na E2) |
| Indexar XLSX/PPTX/imagens | Mais cobertura | Explicitamente fora do escopo (D-16); exigiria OCR/parsers adicionais | Rejeitada |

### 7. Consequências

- Requer extensão `vector` e 5 migrations via MCP `supabase-condo` (após autorização): `enable_pgvector_and_document_chunks`, `add_document_indexing_state`, `create_conversations_messages_ai_usage`, `create_ai_functions_and_rpcs`, `set_ai_privileges`.
- Novas dependências de runtime server-only: `unpdf`, `mammoth` (e `openai` pela ADR-013); exigem Node ≥ 22 (compatível com local/CI; revalidar runtime Vercel).
- Acompanhamento de custo/erros de embedding em `ai_usage` (ADR-013); `ai_usage` também registra chamadas de embedding da indexação.
- Sem reindexação retroativa (0 documentos no banco na data do planejamento); documentos que falharem podem ser reindexados pelo usuário.
- Limitações: extração parcial de documentos muito grandes; PDFs escaneados não indexáveis (sem OCR); indexação não durável em caso de interrupção da função serverless (retry manual).

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Vazamento entre tenants na busca vetorial | RLS + filtro explícito no RPC + membership check + join em `condominium_documents` + matriz T3-01..T3-22 |
| Chunks órfãos/divergentes de documento/condomínio | FK composta `(document_id, condominium_id)` + `ON DELETE CASCADE` + limpeza explícita na reindexação |
| Índice HNSW com filtro retornando menos resultados | pgvector 0.8.0 (`hnsw.iterative_scan`, `ef_search`); volume inicial permite busca exata; validar `EXPLAIN` na E1 |
| Timeout/limite da função serverless | Limites de extração (300 páginas/300k chars/300 chunks); `maxDuration = 60`; claim stale + retry manual; documentar evolução para fila |
| Extração falha/corrompida | Estado `failed` com código seguro e retry; fallback `pdfjs-dist` se `unpdf` insuficiente; testes com fixtures |
| Dependência nativa/worker incompatível com serverless | Escolha de `unpdf`/`mammoth` puros; validar build/import na E1/E2 |
| Cliente forja estado/chunks diretamente | Sem grants de escrita; RPCs `SECURITY DEFINER` com validação; trigger define estado inicial/reset |
| `search_path` inseguro em funções | `SET search_path = ''`, referências/operadores qualificados, revisão de catálogo na E1 |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` v1.0 (APPROVED)
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`
- `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` (v1.0 PROPOSTO)
- ADR-004, ADR-006, ADR-008, ADR-009, ADR-010, ADR-011; ADR-013; ADR-014
