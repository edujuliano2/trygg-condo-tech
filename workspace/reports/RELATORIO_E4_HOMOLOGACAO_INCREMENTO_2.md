# Relatório E4 e homologação — Incremento 2 (Gestão Documental)

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e4-documentos-homologacao` — PR https://github.com/edujuliano2/trygg-condo-tech/pull/12
**Referências:** plano técnico Incremento 2 (APROVADO), ADR-010, ADR-011, ADR-008, ADR-009, ADR-006; D-07 a D-14; aprovação do PO em 29/12/2026 (`workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_2_v1.0.md`)

## 1. Resumo do Incremento 2 (E1–E4)

| Entrega | Status | PR/commit | Resumo |
|---|---|---|---|
| **E1 — Banco, bucket/policies, RLS e helpers** | TESTED | PR #9 / `39ea0ba` | 5 migrations aplicadas via MCP `supabase-condo` (tabela `condominium_documents`, helpers, triggers de autor/cota/auditoria/updated_at, RLS/grants, bucket privado `condominium-documents` + 4 policies em `storage.objects`). Verificações SQL T2-01..T2-18, cota e resíduo 0. |
| **E2 — Upload, listagem e download** | TESTED | PR #10 / `c65b2ae` | Validação D-08/D-13 (extensão/MIME/magic bytes/limites), upload direto via URL assinada (`prepare`/`confirm` com compensação), listagem paginada, detalhe, download assinado 60 s e auditoria `document.downloaded`; rotas/UI responsivas. |
| **E3 — Substituição e exclusão** | TESTED | PR #11 / `de6b8be` | Substituição (novo upload/validação/quota com desconto/UPDATE/remoção best-effort do objeto antigo) e exclusão (confirmação explícita → DELETE → remoção best-effort do objeto), com auditoria por trigger e erros mapeados. |
| **E4 — Auditoria, observabilidade, ajustes e homologação** | TESTED | PR #12 | Validação final dos eventos D-14 (transação SQL com rollback), revisão de logs/auditoria sem URL/conteúdo, `get_advisors`, README atualizado com a gestão documental, relatório consolidado e verificação de produção. |

## 2. O que foi feito na E4

- **Auditoria D-14 ponta a ponta (via MCP `supabase-condo`, transação com rollback):**
  - INSERT/UPDATE/DELETE de documento como usuário autenticado geraram, respectivamente, `document.uploaded` (`{mime_type, size_bytes}`), `document.replaced` (`{mime_type, size_bytes}`) e `document.deleted` (`{}`), com ator, organização e `resource_id` corretos;
  - `document.downloaded` (`{}`) e `security.access_denied` (`operation`, `attempted_resource_type`, `attempted_resource_id`, `reason`) inseridos via `service_role` (fluxo do `writeAuditLog`);
  - verificação de metadata: **0** ocorrências de `storage_path`, `signed`, `url`, `content`, `token`, `email` ou `senha` em `audit_logs`; nenhuma URL assinada/conteúdo persistido;
  - resíduo após rollback: 0 em `auth.users`, `condominium_documents` e `audit_logs` de teste.
- **Advisors (`get_advisors`):**
  - security: 10 avisos esperados — `audit_logs` sem policy (default deny), `condominium_documents` e demais tabelas visíveis no GraphQL com SELECT autenticado (RLS protege), 4 helpers `SECURITY DEFINER` executáveis por `authenticated` (`is_condominium_member`, `can_access_condominium_path`, `is_org_member`, `is_org_owner`) exigidos pelas policies;
  - performance: INFO de FKs `created_by`/`uploaded_by` sem índice e índice novo ainda não usado (volume inicial; sem ação obrigatória).
- **Storage HTTP (somente leitura):** `GET /storage/v1/bucket` anon → 200 `[]`; `GET /storage/v1/object/public/condominium-documents/probe` → 400 (bucket privado, sem URL pública); `GET /storage/v1/object/condominium-documents/...` sem autorização → 400/negado.
- **Logs/observabilidade:** `logger` com allowlist e redação de e-mail/tokens em `errorMessage`; `writeAuditLog` sanitiza metadata; erros de Storage/documentos capturados com tags `feature: documents`/`errorCode` (Sentry quando DSN configurado); nenhuma URL assinada/token/conteúdo é logado.
- **README:** atualizado com o Incremento 2 (rotas de documentos, formatos/limites D-08, bucket privado, upload direto/URLs assinadas 60 s, substituição/exclusão, auditoria, cota 5 GiB/20 MB e decisões principais); stack atualizada com Supabase Storage.
- **Verificação de produção (após merge em `main`, auto-deploy Vercel):** registrada na seção 5.

## 3. Arquivos principais alterados na E4

- `README.md` — documentação do Incremento 2 e rotas/fluxos de documentos.
- `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` — status E1–E4 atualizados na tabela §12 (`TESTED`).
- `workspace/reports/RELATORIO_E4_HOMOLOGACAO_INCREMENTO_2.md` — este relatório.
- Nenhuma alteração de código de aplicação/banco na E4; nenhuma dependência nova.

## 4. Verificações finais executadas (resultados reais)

Ambiente local: Windows, Node `v24.19.0`, npm `11.17.0`.

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** — sem erros |
| `npm run test:unit` | **Sucesso** — **27 arquivos, 219 testes aprovados** |
| `npm run build` | **Sucesso** — rotas `documentos`, `novo`, `[documentId]`, `[documentId]/substituir` dinâmicas compiladas; demais rotas mantidas |
| Migrations via MCP `supabase-condo` | 10 migrations aplicadas (5 Incremento 1 + 5 Incremento 2); `list_migrations` confirma; nenhuma pendente |
| Verificações SQL E1/E4 | Estrutura/RLS/grants/policies/bucket/cota/auditoria aprovadas; resíduo 0 (detalhes nos relatórios E1 e neste) |
| Verificação Storage HTTP read-only | Bucket privado confirmado; acesso público/anon negado |

## 5. Deploy em produção (Vercel) e validações HTTP — executado

- **Deploy de produção (auto-deploy após merge do PR #12 em `main`):**
  - ID: `dpl_71Zt6QeHVVRczGaaozNr1KyhRVYc`
  - Estado: **READY** (`target: production`, commit `f4d45f6350c9b172468caab59f7ff49e71e458a0`, branch `main`)
  - URL do deploy: `https://trygg-condo-tech-1etwyvi89-ejulian.vercel.app`
  - Aliases: **`https://trygg-condo-tech.vercel.app`**, `trygg-condo-tech-ejulian.vercel.app`, `trygg-condo-tech-git-main-ejulian.vercel.app`
  - Build concluído em ~2 min; sem erro de build.
- **Validações HTTP em `https://trygg-condo-tech.vercel.app`:**
  - `/` → **200**; `/login` → **200**; `/cadastro` → **200**
  - `/perfil` → **307** → `/login?next=%2Fperfil`
  - `/condominios` → **307** → `/login?next=%2Fcondominios`
  - `/condominios/<uuid>/documentos` → **307** → `/login?next=%2Fcondominios%2F<uuid>%2Fdocumentos` (sem vazar dados)
  - `/condominios/<uuid>/documentos/novo` → **307** → login
  - `/condominios/<uuid>/documentos/<uuid>` → **307** → login
  - `/condominios/<uuid>/documentos/<uuid>/substituir` → **307** → login
- **Headers de segurança (`HEAD/GET /` em produção):** `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`; `x-powered-by` ausente.
- **Storage público (leitura):** `GET /storage/v1/object/public/condominium-documents/probe` → **400**; `GET /storage/v1/object/condominium-documents/probe/file.pdf` com anon → **400** (bucket privado; sem URL pública).

## 6. Limitações e pendências para o PO

1. **Integração Storage HTTP/E2E/browser:** não foi executado upload/download/substituição/exclusão real pelo navegador contra o Storage público nesta sessão (sem suíte E2E/browsers instalados e sem usuário/JWT de teste confirmado disponível). Validação feita por testes unitários/componentes, SQL via MCP e leitura HTTP do Storage. **CORS do Storage** para upload direto do navegador (origens Vercel/localhost) precisa ser confirmado no ambiente do PO antes do teste funcional completo de upload.
2. **`createSignedUploadUrl` sem `expiresIn`:** a API Storage 1.48.26/storage-js não expõe expiração configurável para URL assinada de upload (apenas `upsert`); token é de uso único e expiração gerenciada pelo Storage; a confirmação no servidor valida imediatamente o objeto e a URL nunca é logada/persistida. Download mantém 60 s explícitos.
3. **Remoção física best effort:** em exclusão/substituição, falha ao remover objeto do Storage é logada/Sentry (`document_storage_cleanup_failed`) sem reverter o registro; objeto fica privado/sem referência. Limpeza periódica de órfãos está no parking lot (PL-13).
4. **Antivírus/scan de malware** fora do escopo (D-13) — PL-12; validação por extensão/MIME/magic bytes (OOXML como ZIP; TXT sem NUL).
5. **LGPD/retenção (PL-09)** continua pendente e bloqueia produção com dados reais de titulares; coleta mínima e exclusão efetiva implementadas.
6. **Sentry/CI avançado/E2E/V-02/V-03** permanecem no parking lot (PL-01..PL-05); observabilidade atual = logs estruturados + auditoria. `SUPABASE_SERVICE_ROLE_KEY` configurada na Vercel (auditoria de aplicação ativa em produção).
7. **`list_tables`/`list_extensions` do MCP** falham por auth do `supabase_read_only_user` (PL-08); usado `execute_sql`.
8. **`uploaded_by_name`** é snapshot do nome no momento do upload (não reflete alterações posteriores do perfil).
9. **Itens Should** (busca/filtro por título, indicador de uso de armazenamento, paginação avançada) fora do Must; não implementados.

## 7. Critérios de aceite e rastreabilidade

- US-01 (upload): rotas `/novo`, ações prepare/confirm, validações D-08/D-13, cota, auditoria `document.uploaded`; testes E2 + SQL E1.
- US-02 (lista): `/documentos` paginada, estados vazio/erro/loading, isolamento por condomínio/organização.
- US-03 (download): Server Action autenticada, URL assinada 60 s, `document.downloaded` sem URL, cross-tenant negado/auditado.
- US-04 (substituição): rota `/substituir`, prepare/confirm replace, quota com desconto, `document.replaced`, preservação do arquivo anterior em falha.
- US-05 (exclusão): confirmação explícita acessível, hard delete, `document.deleted`, remoção best effort do objeto.
- US-06 (isolamento): RLS + policies Storage por path + validações de tenant no servidor + matriz T2-01..T2-18 via SQL.
- US-07 (auditoria): eventos D-14 verificados; sem conteúdo/URL/segredo.
- Fora do escopo confirmado: indexação/RAG/pgvector (D-07), antivírus, versionamento, categorias/tags, compartilhamento externo, white-label e demais fases do PRD.
