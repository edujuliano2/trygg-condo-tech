# Relatório de entrega — E0 (ações remotas) e E2 (banco/migrations) — Incremento 1

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 1 — Fundação
**Data:** 28/12/2026
**Responsável:** Engineer
**Referências:** Plano técnico §12; ADR-002, ADR-003, ADR-004, ADR-006, ADR-007, ADR-008; `REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0; autorizações do PO de 28/12/2026 (E0 remoto/D-04/V-09 e Etapa 3); relatório anterior `workspace/reports/RELATORIO_E0_E1_INCREMENTO_1.md`

## 1. Status das entregas

| Entrega | Status | Observação |
|---|---|---|
| **E0 — Governança técnica do repositório** | **PARTIALLY_IMPLEMENTED** | Concluídos: branch `master` → `main`, commit inicial, repositório privado GitHub, push da `main`. **Pendente/bloqueado:** branch protection em `main` — GitHub retorna `403` para repositório privado em conta GitHub Free ("Upgrade to GitHub Pro or make this repository public to enable this feature"). Ver §3 e §8. |
| **E2 — Banco, migrations, RLS e provisionamento** | **TESTED** | 4 migrations previstas + 1 forward-fix aplicadas via MCP `supabase-condo` no projeto `http://localhost:8000`; verificações SQL equivalentes executadas (provisionamento, ER-10, constraints, matriz T-01 a T-19, triggers/auditoria/e-mail/updated_at, grants/RLS); sem resíduos de teste. Arquivos pgTAP criados, porém não executados localmente (sem CLI/pgTAP — limitação registrada). |
| **E1 — Scaffold** | TESTED (anterior) | Sem alterações nesta rodada. |

## 2. Fase A — E0 (ações remotas autorizadas)

### 2.1 Git local e remoto

- Branch local renomeada: `master` → `main`.
- Revisão do `git status`: `.gitignore` cobre `node_modules/`, `.next/`, `next-env.d.ts`, `*.tsbuildinfo`, `.env`/`.env.*` (exceto `.env.example`), segredos e artefatos de teste. Nenhum segredo versionado.
- **Commit inicial:** `3d42d5c` — `chore: fundação do repositório (E0 local + E1 scaffold)` (56 arquivos; E0+E1).
- **Repositório GitHub criado:** `https://github.com/edujuliano2/trygg-condo-tech` (**privado**), via REST API autenticada com credencial do Git Credential Manager (token nunca impresso/registrado).
- **Remote:** `origin` = `https://github.com/edujuliano2/trygg-condo-tech.git`.
- **Push:** branch `main` enviada; `main` configurada para rastrear `origin/main`.
- Branch da E2 criada a partir de `main`: `feat/e2-banco-migrations`; commits enviados; **PR #1 aberto** (`https://github.com/edujuliano2/trygg-condo-tech/pull/1`), **não mergeado** (aguarda autorização do PO).

### 2.2 Branch protection — BLOCKED (V-09)

Tentativas de configuração via REST API usando a credencial GitHub existente (`scopes: gist, repo, workflow`; permissão `admin=true` no repositório):

1. `PUT /repos/edujuliano2/trygg-condo-tech/branches/main/protection` (exigir PR, `enforce_admins=true`, sem force push/deleção, histórico linear) → **HTTP 403**:
   `{"message":"Upgrade to GitHub Pro or make this repository public to enable this feature.","documentation_url":"https://docs.github.com/rest/branches/branch-protection#update-branch-protection","status":"403"}`
2. Alternativa via Rulesets: `POST /repos/edujuliano2/trygg-condo-tech/rulesets` → **HTTP 403** com a mesma mensagem (`.../rest/repos/rules#create-a-repository-ruleset`).

**Causa:** branch protection/rulesets em repositórios privados não estão disponíveis no plano GitHub Free da conta `edujuliano2`. Não há falha de autenticação/permissão nem de token; é limitação de plano do GitHub.

**Ação necessária do PO (uma das opções):**
- Fazer upgrade da conta para **GitHub Pro** (ou mover o repositório para uma organização com plano Team/Enterprise) mantendo o repositório privado (opção compatível com D-04); **ou**
- Autorizar explicitamente a mudança de visibilidade para público (conflita com D-04 — decisão do PO).

Após habilitar o plano, a proteção pode ser aplicada pelo Engineer reexecutando o `PUT` (ou pelo PO com `gh`/curl). Exemplo (token via variável de ambiente, sem gravar no repositório):

```bash
curl -X PUT -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/edujuliano2/trygg-condo-tech/branches/main/protection \
  -d '{
    "required_status_checks": null,
    "enforce_admins": true,
    "required_pull_request_reviews": {
      "dismiss_stale_reviews": true,
      "require_code_owner_reviews": false,
      "required_approving_review_count": 0
    },
    "restrictions": null,
    "required_linear_history": true,
    "allow_force_pushes": false,
    "allow_deletions": false,
    "required_conversation_resolution": true
  }'
```

Observação: `required_approving_review_count: 0` exige PR sem exigir aprovação de terceiro (conta única); checks obrigatórios de CI e revisão obrigatória poderão ser ativados na E6 quando o workflow existir e houver mais de um mantenedor.

## 3. Fase B — E2 (banco/migrations) via MCP `supabase-condo`

### 3.1 Projeto-alvo confirmado antes de qualquer DDL

- `get_project_url` → **`http://localhost:8000`** (stack Supabase local/demo).
- `execute_sql`: PostgreSQL **15.8**, conexão como `supabase_admin` (superuser no ambiente local), `auth.uid()` presente, extensão `pgcrypto` presente, schema `public` inicialmente vazio, `auth.users` sem triggers customizados.
- Nenhum projeto remoto/produção foi alterado (ADR-008 item 5; V-13 respeitado).

### 3.2 Migrations versionadas no repositório e aplicadas via `apply_migration`

Arquivos em `supabase/migrations/` (conteúdo enviado ao MCP exatamente conforme os arquivos):

| Arquivo no repositório | Nome `apply_migration` | Versão registrada no banco |
|---|---|---|
| `20261228000001_create_core_tables.sql` | `create_core_tables` | `20261228201319` |
| `20261228000002_create_functions_and_triggers.sql` | `create_functions_and_triggers` | `20261228201324` |
| `20261228000003_enable_rls_and_policies.sql` | `enable_rls_and_policies` | `20261228201329` |
| `20261228000004_set_privileges.sql` | `set_privileges` | `20261228201335` |
| `20261228000005_revoke_audit_sequence_privileges.sql` | `revoke_audit_sequence_privileges` | `20261228201417` |

- **Migration 5 (forward-fix):** durante a verificação de grants foi identificado que a sequence `public.audit_logs_id_seq` (coluna identity) herdou os privilégios padrão do Supabase para `PUBLIC`/`anon`/`authenticated`. Como migrations aplicadas são imutáveis (ADR-002), foi criada e aplicada uma migration forward-fix revogando esses privilégios e mantendo `USAGE, SELECT` apenas para `service_role`. Depois disso, `anon`/`authenticated` ficaram sem privilégio na sequence.
- **Ocorrência operacional do MCP:** a primeira tentativa de `apply_migration` da migration 4 falhou com `duplicate key value violates unique constraint "schema_migrations_pkey"` porque o MCP gera a versão com resolução de segundos e a migration 3 havia sido aplicada no mesmo segundo. A migration 4 não havia sido aplicada; a tentativa seguinte (após avanço do relógio) retornou `success: true`. Nenhum SQL parcial ficou aplicado.
- `list_migrations` final confirma as 5 versões/nomes acima, na ordem.

### 3.3 Conteúdo implementado

1. **Tabelas (`public`):** `users` (1:1 com `auth.users`, `full_name` 1..150 via `btrim`, `email`, timestamps), `organizations`, `organization_members` (papel `owner|member`, unique `(organization_id, user_id)`, índice `user_id`), `condominiums` (nome 1..150, endereço opcional ≤ 500, `created_by default auth.uid()`, índice único funcional `(organization_id, lower(btrim(name)))`, índice `organization_id`), `audit_logs` (`bigint generated always as identity`, checks de action/resource_type/metadata object, índices por organização/ator/ação com `occurred_at desc`). Função `set_updated_at()`.
2. **Funções/triggers:** helpers `is_org_member(uuid)` e `is_org_owner(uuid)` (`STABLE SECURITY DEFINER`, `search_path=''`); `handle_new_user()` (`SECURITY DEFINER`, `search_path=''`) criando `users` + `organizations` + `organization_members (owner)` + `audit_logs (auth.signup, {"role":"owner"})`; `handle_user_email_updated()` sincronizando `public.users.email` e auditando `profile.email_changed` por organização (sem e-mail em metadata); `audit_condominium_change()` registrando `condominium.created` (`{"name": ...}`) e `condominium.updated` (`{"changed_fields": [...]}`); triggers em `auth.users` (insert e update of email), `condominiums` (insert/update) e `updated_at` nas 4 tabelas.
3. **RLS/policies:** RLS habilitada nas 5 tabelas (default deny); policies conforme ADR-004: `users` select/update próprio; `organizations` select membro/update owner; `organization_members` select próprios vínculos; `condominiums` select/insert/update para membros (sem delete); `audit_logs` sem policy (default deny).
4. **Privilégios:** revogados privilégios de `PUBLIC`/`anon`/`authenticated` nas tabelas; `authenticated` recebeu apenas: `SELECT` nas tabelas de leitura permitidas, `UPDATE (full_name)` em `users`, `UPDATE (name)` em `organizations`, `INSERT (organization_id, name, address)` e `UPDATE (name, address)` em `condominiums`; `audit_logs` sem privilégios para clientes; `service_role` com privilégios de servidor nas tabelas de domínio e `SELECT, INSERT` (sem UPDATE/DELETE/TRUNCATE) em `audit_logs`, além de `USAGE, SELECT` na sequence; `EXECUTE` dos helpers apenas `authenticated`/`service_role`; funções de trigger sem `EXECUTE` para `PUBLIC`/`anon`/`authenticated`/`service_role`.

### 3.4 Verificações reais via `execute_sql` (introspecção e comportamento)

**Introspecção (catálogos):**
- 5 tabelas em `public`, todas com `relrowsecurity = true` (owner `supabase_admin` no ambiente local).
- Colunas, defaults (`gen_random_uuid()`, `auth.uid()`, `now()`), FKs, checks, unique e índices conferem com ADR-002.
- 8 policies criadas em `public` com os nomes/papéis/comandos de ADR-004; `audit_logs` sem policies.
- 6 funções em `public` com `search_path=''`; as 4 `SECURITY DEFINER` de negócio/trigger + helpers; `EXECUTE` restrito conforme §3.3.
- 7 triggers customizados: `on_auth_user_created` e `on_auth_user_email_updated` em `auth.users`; `set_updated_at` em 4 tabelas; `audit_condominium_change` em `condominiums`.
- Grants de tabela/coluna e sequence verificados (`has_table_privilege`/`has_column_privilege`/`has_sequence_privilege`): `anon` sem SELECT em nenhuma das 5 tabelas; `authenticated` sem `UPDATE(email)`/`UPDATE(organization_id)`/`DELETE`; `service_role` sem UPDATE/DELETE em `audit_logs`; `anon`/`authenticated` sem USAGE na sequence `audit_logs_id_seq`.

**Provisionamento e ER-10 (executados em transações com `rollback`):**
- Inserção em `auth.users` cria exatamente 1 `public.users`, 1 `organizations`, 1 membership `owner` e 1 `audit_logs` `auth.signup` com metadata `{"role":"owner"}`.
- `full_name` com espaços foi normalizado (`trim`) e nome da organização derivado do síndico; fallback sem `full_name` usou prefixo do e-mail (`fallback@example.test` → `fallback`).
- **ER-10:** com trigger temporário forçando falha no insert de `organization_members`, o `INSERT INTO auth.users` falhou e não deixou resíduo em `auth.users`, `public.users`, `organizations`, `organization_members` nem `audit_logs`; após remover a condição de falha, a nova tentativa concluiu o provisionamento com `owner`.

**Constraints (transações com `rollback`):**
- Membership duplicada → `23505`; papel inválido → `23514`.
- Condomínio: nome duplicado na mesma organização com variação de caixa/espaços (`"  bloco a  "` vs `"Bloco A"`) → `23505`; mesmo nome em outra organização permitido; nome em branco → `23514`; endereço com 501 caracteres → `23514`.

**Auditoria, e-mail e `updated_at`:**
- `condominium.created` com `{"name":"Bloco A"}`; `condominium.updated` com `{"changed_fields":["name","address"]}`; em operação autenticada, `created_by` recebeu `auth.uid()`, ator da auditoria foi o usuário autenticado e `organization_id` foi a organização do condomínio.
- `UPDATE auth.users SET email=...` sincronizou `public.users.email` e gerou `profile.email_changed` com metadata `{}` (sem e-mail).
- `set_updated_at` atualizou `updated_at` (`updated_at > created_at` com `created_at` no passado).

**Matriz de isolamento multi-tenant T-01 a T-19 (executada em transação com `set local role`/`request.jwt.claims` e `rollback`):**

| Teste | Resultado verificado |
|---|---|
| T-01 anon SELECT nas 5 tabelas | `DENIED_42501` em todas |
| T-02 owner A SELECT condomínios | apenas organização A (`["Condo A1"]`) |
| T-03 member A SELECT condomínios | apenas condomínios da organização A |
| T-04 owner/member A SELECT condomínio de B por id | 0 linhas |
| T-05 owner/member A UPDATE condomínio de B | 0 linhas; nome de B inalterado |
| T-06 owner/member A INSERT condomínio com `organization_id` de B | `DENIED_42501` |
| T-07 owner/member A UPDATE `organization_id` de condomínio de A | `DENIED_42501` |
| T-08 owner A INSERT/UPDATE condomínio em A | 1 linha inserida / 1 linha atualizada |
| T-09 member A INSERT/UPDATE condomínio em A | 1 linha inserida / 1 linha atualizada |
| T-10 member A UPDATE `organizations.name` de A | 0 linhas; nome inalterado |
| T-11 owner A UPDATE `organizations.name` de A | 1 linha atualizada |
| T-12 member/owner A INSERT/UPDATE/DELETE `organization_members` | `DENIED_42501` nos três (ambos os papéis) |
| T-13 member A SELECT `organization_members` | apenas próprios vínculos (`foreign_rows = 0`) |
| T-14 usuário A SELECT/UPDATE `public.users` de B | 0 linhas; `full_name` de B inalterado |
| T-15 usuário A UPDATE `public.users.email` | `DENIED_42501`; `UPDATE(full_name)` próprio permitido (1 linha) |
| T-16 authenticated SELECT/INSERT/UPDATE/DELETE `audit_logs` | `DENIED_42501` nos quatro |
| T-17 authenticated DELETE `condominiums` | `DENIED_42501` |
| T-18 URL de condomínio de outro tenant + `security.access_denied` | Isolamento por id coberto no banco (T-04/T-05); página “não encontrado” e evento de auditoria de aplicação são da E5 (E2E) |
| T-19 member tentando operação de owner / helpers | `is_org_owner(A)=false`, `is_org_member(A)=true`, `org B=false`; UPDATE de organização negado (T-10); `requireOrgRole`/`security.role_denied` são da E3/E5 |

**Limpeza:** após as transações de teste, contagem confirmada em 0 linhas em `auth.users`, `users`, `organizations`, `organization_members`, `condominiums` e `audit_logs`; nenhuma função/trigger temporária permaneceu (6 funções de produção).

### 3.5 Advisors (`get_advisors`)

- **Security:**
  - `INFO rls_enabled_no_policy` em `public.audit_logs` — **esperado**: default deny, sem policies para clientes (ADR-004).
  - `WARN pg_graphql_authenticated_table_exposed` em `condominiums`, `organization_members`, `organizations`, `users` — esperado: `authenticated` tem `SELECT` nessas tabelas (protegidas por RLS). O GraphQL do Supabase expõe o nome das tabelas, não os dados entre tenants.
  - `WARN authenticated_security_definer_function_executable` em `is_org_member`/`is_org_owner` — esperado e exigido por ADR-004 (helpers de RLS executáveis por `authenticated`). Avaliar mitigação futura (ex.: mover helpers para schema privado) apenas com decisão do PO/ADR; não alterado nesta entrega.
- **Performance (INFO):** FKs `condominiums.created_by` e `organizations.created_by` sem índice de cobertura e índices recentes ainda não utilizados (banco novo). Não são erros; índices não previstos no ADR-002 — registrar como sugestão técnica futura.

### 3.6 Testes pgTAP no repositório (não executados localmente)

Criados os 4 arquivos previstos em `supabase/tests/database/`:
- `01_provisioning.test.sql`
- `02_constraints.test.sql`
- `03_rls.test.sql`
- `04_audit_triggers.test.sql`

**Limitação:** não há Supabase CLI/Docker/pgTAP instalados neste ambiente (ADR-008 também substitui o caminho local de CLI por MCP). Os arquivos não foram executados via `supabase test db`; as verificações equivalentes foram executadas via `execute_sql` e registradas no §3.4. `supabase/config.toml` não foi criado (configuração de Auth via CLI local foi substituída pelo projeto gerenciado/conectado ao MCP; ajustes de Auth — confirmação de e-mail, política de senha, Secure Email Change, URLs de redirect — seguem pendentes de configuração no ambiente/PO, V-01/V-02/V-03).

### 3.7 Ferramentas MCP com falha (registro)

- `list_tables` (`schemas:["public"], verbose:false`) → `PgMetaDatabaseError: password authentication failed for user "supabase_read_only_user"`.
- `list_extensions` → mesmo erro `password authentication failed for user "supabase_read_only_user"`.
- Introspecção equivalente realizada com `execute_sql` (`information_schema`, `pg_catalog`, `pg_policies`, `pg_proc`, `pg_trigger`, `pg_roles`, `pg_default_acl`).
- Funcionaram normalmente nesta rodada: `get_project_url`, `list_migrations`, `execute_sql`, `get_advisors` (security/performance) e `apply_migration`. `get_publishable_keys` não foi utilizada (não havia necessidade de chaves nesta entrega).

## 4. Arquivos criados/modificados nesta rodada

**Criados (E2):**
- `supabase/migrations/20261228000001_create_core_tables.sql`
- `supabase/migrations/20261228000002_create_functions_and_triggers.sql`
- `supabase/migrations/20261228000003_enable_rls_and_policies.sql`
- `supabase/migrations/20261228000004_set_privileges.sql`
- `supabase/migrations/20261228000005_revoke_audit_sequence_privileges.sql` (forward-fix)
- `supabase/tests/database/01_provisioning.test.sql`
- `supabase/tests/database/02_constraints.test.sql`
- `supabase/tests/database/03_rls.test.sql`
- `supabase/tests/database/04_audit_triggers.test.sql`
- `workspace/reports/RELATORIO_E0_REMOTO_E2_INCREMENTO_1.md` (este relatório)

**Modificados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` — somente coluna de status da E2 na tabela §12 (`PLANNED` → `TESTED`); E0 permanece `PARTIALLY_IMPLEMENTED`.

**Git/PR:**
- `main`: commit inicial `3d42d5c` (E0+E1) enviado ao remoto privado.
- `feat/e2-banco-migrations`: commit `59cb6c0` (`feat(db): migrations de fundação, RLS, grants, triggers e testes pgTAP (E2)`) + este relatório; **PR #1** aberto em `https://github.com/edujuliano2/trygg-condo-tech/pull/1` (sem merge).

**Não alterados:** `AGENTS.md` (vazio, pendente V-08), `docs/product/*`, `docs/decisions/*`, `workspace/approvals/*`, `opencode.json`, código da aplicação (E1).

## 5. Pendências para o PO / riscos remanescentes

| Item | Situação | Ação/observação |
|---|---|---|
| Branch protection em `main` (V-09) | **BLOCKED** | Requer GitHub Pro ou repositório público (decisão do PO). Após upgrade, aplicar proteção (comando no §2.2) e validar registro via API. |
| Merge do PR #1 (E2) | Aguarda PO | PR aberto, checks manuais documentados; merge somente com autorização. |
| Branch protection enforcement de checks de CI | Pendente (E6) | Sem workflow de CI ainda; ativar checks obrigatórios após criar `.github/workflows/ci.yml`. |
| Ajustes de Auth (V-01, V-02, V-03) no ambiente Supabase | Pendente | Confirmação de e-mail, política de senha, Secure Email Change, `site_url`/redirect URLs — configurar no projeto/ambiente com autorização do PO. |
| `supabase/config.toml` / execução pgTAP | Pendente de ambiente com CLI/Docker | Arquivos pgTAP criados; execução local não disponível (ADR-008 usa MCP). |
| Avisos de advisors | Aceitos/documentados | `audit_logs` sem policy (default deny), helpers SECURITY DEFINER executáveis por `authenticated` (ADR-004), tabelas visíveis no GraphQL (RLS protege dados), FKs `created_by` sem índice (INFO/sugestão). |
| Ambiente de banco atual | Supabase local/demo (`http://localhost:8000`) | Nenhuma migration em produção/remoto; projeto Supabase de produção/homologação e credenciais seguem dependentes do PO (V-09/V-13). |
| V-08 (`AGENTS.md`) | Pendente | Arquivo não alterado. |
| Retenção/LGPD (V-07/DEP-10) | Pendente | Bloqueia produção, não o desenvolvimento. |

## 6. Próximos passos

1. PO decidir sobre plano GitHub para habilitar branch protection (ou autorizar exceção) e revisar/mergear o PR #1.
2. Engineer segue para **E3 — Autenticação e sessão** (clientes Supabase, `src/proxy.ts`, Zod de auth, erros, `getAuthContext`, auditoria de sessão, telas/actions de cadastro/login/logout/recuperação/redefinição) após merge da E2 e com variáveis de Auth definidas; DDL futuras, se necessárias, exclusivamente via MCP `supabase-condo`.

---

**Fim do relatório.** E0: `PARTIALLY_IMPLEMENTED` (branch protection BLOCKED por limitação de plano GitHub); E2: `TESTED` (migrations aplicadas e verificações SQL equivalentes executadas via MCP; pgTAP criado e não executado localmente por ausência de CLI/pgTAP).
