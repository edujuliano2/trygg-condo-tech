# Relatório E3 — Incremento 2 (Gestão Documental): substituição e exclusão

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e3-documentos-substituicao-exclusao` — PR https://github.com/edujuliano2/trygg-condo-tech/pull/11
**Referências:** plano técnico Incremento 2 §6–§10 (APROVADO), ADR-010, ADR-011, ADR-009, ADR-006; D-11, D-12, D-13, D-14

## 1. O que foi implementado

- **Serviço (`src/server/documents/service.ts`):** `updateDocumentFileRecord` (UPDATE apenas de `storage_path`, `original_filename`, `mime_type`, `size_bytes`, escopado por id + condomínio; mapeia erros/quota) e `deleteDocumentRecord` (DELETE escopado por id + condomínio; hard delete D-11).
- **Validação (`src/lib/validation/document.ts`):** `prepareDocumentReplaceSchema` e `confirmDocumentReplaceSchema` (mesmas regras D-08/D-13 de arquivo + IDs/path).
- **Server Actions (`.../documentos/actions.ts`):**
  - `prepareDocumentReplaceAction`: valida documento existente no tenant (`security.access_denied` + “Documento não encontrado.” se ausente/outra org) → quota considerando desconto do tamanho atual (`uso - atual + novo ≤ 5 GiB`) → gera novo caminho `org/condomínio/documento/novo-uuid.ext` → URL assinada de upload;
  - `confirmDocumentReplaceAction`: valida path exato (anti-tampering), recalcula quota com desconto, verifica objeto/MIME/tamanho/magic bytes no Storage → atualiza registro (trigger audita `document.replaced`; `updated_at` via trigger) → remove objeto anterior best effort; em falha remove o novo objeto e preserva o arquivo/registro anterior (compensação);
  - `deleteDocumentAction`: valida documento no tenant → `DELETE` do registro (trigger audita `document.deleted`) → `removeDocumentObject` best effort (log/Sentry em falha) → `revalidatePath`; documento não encontrado → auditoria `security.access_denied` + “Documento não encontrado.”; não há duplicação de evento de auditoria na aplicação.
- **UI/UX (ADR-009):**
  - página `/condominios/[id]/documentos/[documentId]/substituir` com `DocumentReplaceForm` (arquivo atual exibido, seleção/validação cliente+srv, fases validando/preparando/enviando/confirmando com `role=status`/`aria-live`, bloqueio de duplo envio, erros inline pt-BR, sucesso com `router.refresh`);
  - `DocumentDeleteButton` com confirmação explícita acessível (painel `Alert`, foco no botão de confirmação, Cancelar não altera nada, estado “Excluindo...”, erro genérico em falha, redireciona para lista após sucesso);
  - página de detalhe do documento ganhou botões “Substituir documento” e “Excluir documento” (além do download existente).

## 2. Arquivos principais

**Criados:** `src/components/documents/document-replace-form.tsx`, `src/components/documents/document-delete-button.tsx`, `src/app/(app)/condominios/[id]/documentos/[documentId]/substituir/page.tsx`, `tests/unit/documents-replace-delete.test.ts`, `tests/unit/documents-delete.test.tsx`.
**Modificados:** `src/lib/validation/document.ts`, `src/server/documents/types.ts`, `src/server/documents/service.ts`, `src/app/(app)/condominios/[id]/documentos/actions.ts`, `src/app/(app)/condominios/[id]/documentos/[documentId]/page.tsx`, `tests/unit/documents-service.test.ts`, plano técnico (status E3).
**Dependências:** nenhuma nova. **Banco/Storage:** nenhuma alteração (usa E1/E2).

## 3. Verificações executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **27 arquivos, 219 testes aprovados** (inclui E3: serviço update/delete, prepare/confirm replace, delete action, confirmação/cancelamento em componente) |
| `npm run build` | **Sucesso** — rota `/condominios/[id]/documentos/[documentId]/substituir` dinâmica compilada |

**Limitações:** integração Storage HTTP/CORS real e E2E/browser continuam não executados (sem usuário/JWT de teste confirmado e sem browsers/Inbucket acessíveis); comportamentos de Storage/policies foram validados na E1 via MCP e os fluxos por testes unitários/componentes. Remoção física do Storage em exclusão/substituição é best effort, com log/Sentry em falha (objeto privado sem referência; limpeza futura PL-13).

**Status E3:** `TESTED` (verificações executadas; limitações de ambiente registradas).
