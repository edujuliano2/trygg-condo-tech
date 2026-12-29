# Relatório E1 — Incremento 2 (Gestão Documental): banco, bucket/policies, RLS e helpers

**Data:** 29/12/2026
**Responsável:** Engineer
**Branch/PR:** `feat/e1-documentos-banco-storage` — PR https://github.com/edujuliano2/trygg-condo-tech/pull/9
**Referências:** `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` §4–§12 (APROVADO), ADR-010, ADR-011, ADR-008; D-07 a D-14

## 1. Migrations aplicadas via MCP `supabase-condo` (ADR-008)

Projeto-alvo confirmado com `get_project_url`: **`https://supabase-supabase.mqxnhx.easypanel.host`**. Nenhum DDL fora do MCP.

| Migration no repositório | Nome `apply_migration` | Versão aplicada | Resultado |
|---|---|---|---|
| `supabase/migrations/20261229000001_create_condominium_documents.sql` | `create_condominium_documents` | `20261229202823` | sucesso |
| `supabase/migrations/20261229000002_create_document_functions_and_triggers.sql` | `create_document_functions_and_triggers` | `20261229202832` | sucesso na 2ª tentativa (1ª retornou HTTP 502 transitório do MCP; verificado que nada havia sido aplicado)` |
| `supabase/migrations/20261229000003_enable_document_rls_and_policies.sql` | `enable_document_rls_and_policies` | `20261229202837` | sucesso |
| `supabase/migrations/20261229000004_set_document_privileges.sql` | `set_document_privileges` | `20261229202839` | sucesso |
| `supabase/migrations/20261229000005_create_document_storage_bucket_and_policies.sql` | `create_document_storage_bucket_and_policies` | `20261229202842` | sucesso (bucket e policies criados via SQL/MCP sem bloqueio de permissão) |

- Total de migrations no banco após E1: 10 (5 do Incremento 1 + 5 do Incremento 2). `list_migrations` confirma as versões.
- `list_tables`/`list_extensions` continuam falhando por auth do `supabase_read_only_user` (PL-08); toda introspecção feita via `execute_sql`.

## 2. O que foi implementado

- **Tabela `public.condominium_documents`** (owner `supabase_admin`, RLS habilitada): colunas, FKs, checks e índices conforme plano §4 (`condominium_id` FK ON DELETE CASCADE; `title` 1–150; `description` ≤ 500; `storage_bucket` fixo `condominium-documents`; `storage_path` único ≤ 1024; `original_filename` 1–255; `mime_type` whitelist D-08; `size_bytes` > 0 e ≤ 20.971.520; `uploaded_by` default `auth.uid()`; `uploaded_by_name` snapshot 1–150; timestamps). Índices: `condominium_id`, `(condominium_id, created_at desc)`, PK, `storage_path` único.
- **Funções (`SECURITY DEFINER`, `search_path=''`):**
  - `public.is_condominium_member(uuid)` — membro da organização do condomínio (owner/member);
  - `public.can_access_condominium_path(text)` — valida path `org/condo/...` com regex UUID, correspondência org/condomínio e vínculo; retorna `false` para path inválido sem lançar exceção;
  - `public.set_document_author_name()` — preenche `uploaded_by`/`uploaded_by_name` no INSERT a partir de `public.users`;
  - `public.enforce_document_storage_quota()` — cota 5 GiB (`5.368.709.120` bytes) com advisory lock por organização; `P0001`/`storage_quota_exceeded`;
  - `public.audit_document_change()` — auditoria atômica `document.uploaded` / `document.replaced` / `document.deleted` em `audit_logs`, metadata sem conteúdo/path/URL/filename.
- **Triggers:** `set_condominium_documents_updated_at` (reusa `set_updated_at`), `set_condominium_documents_author`, `enforce_condominium_documents_quota_insert`, `enforce_condominium_documents_quota_update` (UPDATE OF size_bytes, condominium_id), `audit_condominium_document_change` (AFTER INSERT/UPDATE/DELETE).
- **RLS/policies `public.condominium_documents`:** SELECT/INSERT/UPDATE/DELETE para `authenticated` via `is_condominium_member(condominium_id)`; sem policies para `anon`.
- **Grants:** `REVOKE ALL` de `PUBLIC/anon/authenticated`; `authenticated` recebeu `SELECT`, `INSERT` nas colunas de upload (sem `uploaded_by`/`uploaded_by_name`/id/datas — autor definido por trigger), `UPDATE` nas colunas editáveis (sem `condominium_id`/`uploaded_by`/`uploaded_by_name`/id/datas), `DELETE` (hard delete D-11); `service_role` com privilégios de servidor (auditoria/limpeza). `EXECUTE` dos helpers apenas `authenticated`/`service_role`; funções de trigger sem `EXECUTE` para clientes/roles.
- **Storage:** bucket **`condominium-documents`** criado privado (`public=false`), `file_size_limit=20971520`, `allowed_mime_types` com 7 tipos D-08; 4 policies em `storage.objects` (`documents_objects_{select,insert,update,delete}_member`) para `authenticated` com `bucket_id='condominium-documents'` e `public.can_access_condominium_path(name)`; sem policies para `anon`/`buckets`.
- **Catálogo de auditoria:** `src/server/audit/events.ts` atualizado com `document.uploaded/replaced/deleted/downloaded`.

## 3. Verificações SQL reais (via `execute_sql`, transações com rollback)

| Verificação | Resultado real |
|---|---|
| Estrutura/constraints/índices | Tabela e 8 constraints + 4 índices conforme plano; `relrowsecurity=true` |
| Funções/triggers | 5 funções `SECURITY DEFINER` com `search_path=""`; ACL de helpers apenas `authenticated`/`service_role`; 5 triggers presentes |
| Policies | 4 policies em `public.condominium_documents` e 4 em `storage.objects`; nenhuma para `anon`/`buckets` |
| Bucket | `condominium-documents`, `public=false`, `file_size_limit=20971520`, 7 MIME types |
| **T2-01 anon** | `storage.objects` SELECT → 0 linhas; bucket list anon → `[]`; probe público → HTTP 400 (bucket privado) |
| **T2-02/T2-03** | owner A/member A veem documento do condomínio A (1); owner B vê 0; UPDATE cross-tenant → 0 linhas |
| **T2-04** | INSERT com `condominium_id` de B → `DENIED_42501` |
| **T2-05/T2-07** | owner A e member A criam/editam/excluem documento do condomínio A com sucesso (D-10) |
| **T2-06** | UPDATE `condominium_id` → `DENIED_42501`; UPDATE `uploaded_by` → `DENIED_42501` |
| **T2-08/T2-16/T2-17** | `storage.objects`: A vê/insere apenas path A; INSERT em path de B → `DENIED_42501`; B vê 0; helper retorna `true` para path válido A, `false` para path de outro condomínio/org/inválido |
| **T2-11 cota** | 256 docs de 20 MB = 5.368.709.120 bytes permitidos; 257º INSERT rejeitado `P0001: storage_quota_exceeded`; contagem permanece 256 |
| **T2-12** | Constraints de tamanho/MIME/título/descrição presentes (verificação de catálogo) |
| **T2-15 auditoria** | INSERT → `document.uploaded` (`{mime_type, size_bytes}`); UPDATE de arquivo → `document.replaced`; UPDATE só de título não gera `replaced`; DELETE → `document.deleted` (`{}`); ator/org/resource corretos; sem conteúdo/path/URL/filename |
| `uploaded_by`/`uploaded_by_name` | Trigger preencheu com owner A / “Owner A E7” |
| Resíduo após rollback | 0 em `auth.users`, `condominiums`, `condominium_documents`, `audit_logs` de teste |
| `get_advisors` security | Avisos esperados: `audit_logs` sem policy (default deny), `pg_graphql_authenticated_table_exposed` inclui `condominium_documents` (SELECT autenticado protegido por RLS), helpers `SECURITY DEFINER` executáveis por `authenticated` (`is_condominium_member`, `can_access_condominium_path`) — exigidos pelas policies |
| `get_advisors` performance | INFO: FK `condominium_documents_uploaded_by_fkey` sem índice; FK `created_by` antigas; índice novo ainda não usado — aceitos/registrados |

## 4. Limitações/riscos remanescentes (E1)

- Bucket/policies foram criados via SQL/MCP com sucesso; **CORS do Storage** ainda não foi verificado/configurado (necessário para upload direto no navegador na E2) — verificação operacional pendente.
- Sem UI/actions nesta entrega; upload/confirm/listagem/download/substituição/exclusão entram nas E2/E3.
- `list_tables`/`list_extensions` seguem falhando por auth do `supabase_read_only_user` (PL-08).
- Auditoria de aplicação (`document.downloaded`, `security.access_denied`) depende de `service_role` (configurada em produção; ausente em ambiente local sem a chave — degradação controlada).
- `uploaded_by_name` é snapshot; nome atual do usuário não é atualizado retroativamente.
- Limpeza de objetos órfãos/antivírus permanecem no parking lot (PL-12/PL-13).

**Status E1:** `TESTED` (migrations aplicadas via MCP; verificações SQL e constraints/RLS/policies/cota/auditoria executadas; sem resíduo). Nenhum código de UI/aplicação foi implementado nesta entrega além do catálogo de eventos.
