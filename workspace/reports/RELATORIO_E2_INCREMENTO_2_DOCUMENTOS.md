# Relatório E2 — Incremento 2 (Gestão Documental): upload, listagem e download

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e2-documentos-upload-listagem-download` — PR https://github.com/edujuliano2/trygg-condo-tech/pull/10
**Referências:** plano técnico Incremento 2 §3–§10 (APROVADO), ADR-010, ADR-011, ADR-009, ADR-006; D-07 a D-14

## 1. O que foi implementado

- **Validação/tipos de arquivo (`src/lib/documents/file-types.ts`, `validate-file.ts`):** whitelist D-08 (PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG/JPEG), MIME canônico, magic bytes (PDF `%PDF-`, PNG, JPEG, OOXML ZIP `PK\x03\x04`, TXT sem NUL), limites 20 MB/5 GiB em base binária, `formatFileSize`, `getDocumentTypeLabel`, geração/validação estrita de path `org/condo/doc/uuid.ext`, sanitização de nome original; validação cliente assíncrona dos primeiros 16 KB.
- **Zod (`src/lib/validation/document.ts`):** metadados (título ≤150, descrição ≤500), arquivo (nome sanitizado, MIME, tamanho >0 e ≤20 MB, coerência extensão/MIME), prepare/confirm/action IDs; `resolveDocumentTitle` (padrão = nome do arquivo truncado 150) e `normalizeDocumentDescription`.
- **Erros (`src/lib/errors.ts`):** novos códigos/mensagens pt-BR: `DOCUMENT_NOT_FOUND`, `FILE_TYPE_NOT_ALLOWED`, `FILE_TOO_LARGE`, `FILE_CONTENT_MISMATCH`, `STORAGE_QUOTA_EXCEEDED`, `STORAGE_UNAVAILABLE`, `UPLOAD_CONFIRMATION_FAILED`; mapeamento de `P0001 storage_quota_exceeded` → `STORAGE_QUOTA_EXCEEDED`.
- **Serviço (`src/server/documents/service.ts`):** condomínio escopado por id+organização; listagem paginada (`pageSize` 20, máx. 50, ordem `created_at desc`, `count exact`); documento escopado por id+condomínio+organização (com validação do condomínio); uso da organização por `SUM(size_bytes)` (join via embedded `condominium_documents`); criação de registro com mapeamento de erros/quota; logs estruturados sem PII/conteúdo.
- **Storage (`src/server/documents/storage.ts`, server-only):** `createSignedUploadUrl` (upload direto), `createSignedDownloadUrl` (60 s, `download: originalFilename`), `getStoredObjectInfo` (`storage.info`), leitura dos primeiros 16 KB via URL assinada + `Range` para validação de magic bytes no servidor, `verifyStoredDocumentObject` (tamanho/MIME/magic bytes), `removeDocumentObject` (best effort + log/Sentry `document.storage_remove_failed`); erros de Storage → `STORAGE_UNAVAILABLE` sem vazar detalhes; URLs/tokens nunca logados.
- **Server Actions (`src/app/(app)/condominios/[id]/documentos/actions.ts`):**
  - `prepareDocumentUploadAction`: valida metadados/arquivo → sessão/contexto → condomínio da organização (se não → `security.access_denied` + “Condomínio não encontrado.”) → quota prévia → gera `documentId`/path e URL assinada de upload (retorna token/path/dados normalizados; sem registro no banco);
  - `confirmDocumentUploadAction`: revalida sessão/condomínio/quota → valida path exato org/condomínio/documento/extensão (anti-tampering) → verifica objeto/tamanho/MIME/magic bytes no Storage → insere registro (trigger audita `document.uploaded`) → em falha remove o objeto (compensação); `revalidatePath`;
  - `requestDocumentDownloadAction`: valida IDs/sessão/documento no tenant → se não encontrado `security.access_denied` + “Documento não encontrado.” → gera URL assinada 60 s → audita `document.downloaded` via `writeAuditLog` (metadata `{}`, sem URL) → retorna URL ao cliente.
- **UI/UX (ADR-009):**
  - `/condominios/[id]/documentos` (lista paginada, estados carregando/vazio/erro/sucesso, link para detalhe, CTA envio, auditoria de acesso negado a condomínio de outra organização);
  - `/condominios/[id]/documentos/novo` (formulário com file input `accept` D-08, título padrão nome do arquivo, descrição opcional, validação cliente/servidor, estados “Validando/Preparando/Enviando/Confirmando” com `role=status`/`aria-live`, bloqueio de duplo envio, erros inline pt-BR, upload direto via `uploadToSignedUrl` com cliente browser anon);
  - `/condominios/[id]/documentos/[documentId]` (metadados completos: arquivo, tipo, tamanho, autor, datas, descrição; botão de download `DocumentDownloadButton`); `not-found` genérico “Documento não encontrado”; skeletons `loading.tsx`;
  - Link “Documentos do condomínio” na página de detalhe do condomínio;
  - `src/components/ui/textarea.tsx` criado (sem novas dependências); demais componentes reutilizados (`Card`, `Button`, `Input`, `Label`, `Alert`, `lucide-react`).

## 2. Arquivos principais criados/modificados

**Criados:** `src/lib/documents/{file-types,validate-file}.ts`; `src/lib/validation/document.ts`; `src/server/documents/{types,storage,service}.ts`; `src/app/(app)/condominios/[id]/documentos/{page,actions,loading}.tsx`; `src/app/(app)/condominios/[id]/documentos/novo/{page,loading}.tsx`; `src/app/(app)/condominios/[id]/documentos/[documentId]/{page,not-found}.tsx`; `src/components/documents/{document-upload-form,document-download-button}.tsx`; `src/components/ui/textarea.tsx`; testes `tests/unit/{document-file-types,validation-document,documents-service,documents-storage,documents-actions}.test.ts` e `tests/unit/documents-forms.test.tsx`; este relatório.

**Modificados:** `src/lib/errors.ts` (novos códigos/quota); `src/app/(app)/condominios/[id]/page.tsx` (link Documentos); `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` (status E2).

**Dependências:** nenhuma nova. **Banco/Storage:** nenhuma alteração nesta entrega (usa E1).

## 3. Verificações executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **25 arquivos, 203 testes aprovados** (inclui E2: file-types/magic bytes, validação, serviço, storage helpers, actions prepare/confirm/download e componente de upload) |
| `npm run build` | **Sucesso** — novas rotas `/condominios/[id]/documentos`, `/novo`, `/[documentId]` dinâmicas compiladas |

- **Sem novas limitações de banco:** E1 já verificada via MCP (RLS/policies/bucket/quota/auditoria). Nesta E2 não houve DDL/DML.
- **Limitação de integração Storage HTTP/browser:** não foi executado upload/download real contra o Storage público nesta entrega (sem usuário/JWT de teste confirmado disponível e sem browsers/E2E); a validação de Storage foi feita por testes unitários com mocks e pelas policies/catálogo via MCP na E1. A verificação HTTP/Storage e CORS permanecem pendentes (registrar para E4/homologação).
- **Observação de implementação (`createSignedUploadUrl`):** a API do Storage 1.48.26/storage-js não aceita `expiresIn` para URL assinada de upload (apenas `upsert`); a URL é de uso único e expiração gerenciada pelo Storage; a confirmação no servidor valida imediatamente path/objeto/conteúdo e a URL nunca é logada/persistida. A URL de download mantém 60 s explícitos (D-12).

**Status E2:** `TESTED` (verificações executadas; limitações de ambiente registradas).
