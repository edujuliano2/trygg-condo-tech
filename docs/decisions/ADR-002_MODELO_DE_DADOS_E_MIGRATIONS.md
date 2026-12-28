# ADR-002 — Modelo de dados e migrations versionadas (Incremento 1)

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1
**Referências:** PRD v1.0 §8; Requisitos v1.0 (RF-05 a RF-09, RN-01 a RN-12, D-01, D-03, D-05); `engineer.md` §8

## Contexto

O PRD §8 lista as entidades conceituais. Para o Incremento 1 são necessárias apenas as entidades de fundação: `users`, `organizations`, `organization_members`, `condominiums` e `audit_logs`. Documentos, RAG, conversas, comunicados, atas, tarefas, WhatsApp e consumo de IA estão fora do escopo (RN-10) e não serão criados antecipadamente.

O banco é PostgreSQL gerenciado pelo Supabase; `auth.users` é gerenciado pelo Supabase Auth e não deve ser alterado estruturalmente. Dados de tenant precisam de RLS (ADR-004). As migrations devem ser versionadas e não destrutivas (`engineer.md` §8).

## Decisão

### 1. Tabelas e colunas

Todas as tabelas ficam no schema `public`. Chaves primárias UUID com `gen_random_uuid()` (exceto `audit_logs`, com `bigint generated always as identity` para ordenação eficiente de log append-only). Timestamps em `timestamptz` (UTC). Textos validados com `CHECK` de tamanho após `btrim`. `updated_at` mantido por trigger `public.set_updated_at()`.

#### `public.users` (perfil do usuário; 1:1 com `auth.users`)

| Coluna | Tipo | Constraints |
|---|---|---|
| `id` | `uuid` | PK; `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `full_name` | `text` | NOT NULL; `CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 150)` |
| `email` | `text` | NOT NULL; sincronizado de `auth.users.email` por trigger |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

- `full_name` é a fonte da verdade do nome de perfil (não depende de `raw_user_meta_data` após o cadastro).
- `email` só é alterado após confirmação no Supabase Auth (trigger em `auth.users`).
- Sem exclusão de conta neste incremento (D-06).

#### `public.organizations`

| Coluna | Tipo | Constraints |
|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` |
| `name` | `text` | NOT NULL; `CHECK (char_length(btrim(name)) BETWEEN 1 AND 150)` |
| `created_by` | `uuid` | NULL; `REFERENCES public.users(id) ON DELETE SET NULL` |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

- Nome único de organização não é exigido pelo escopo (não há conflito de homônimos).
- Ajuste de nome da organização pelo usuário está fora deste incremento (D-01); a policy de UPDATE para `owner` existe apenas para refletir a matriz D-03 e será testada sem UI.

#### `public.organization_members`

| Coluna | Tipo | Constraints |
|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` |
| `organization_id` | `uuid` | NOT NULL; `REFERENCES public.organizations(id) ON DELETE CASCADE` |
| `user_id` | `uuid` | NOT NULL; `REFERENCES public.users(id) ON DELETE CASCADE` |
| `role` | `text` | NOT NULL; `CHECK (role IN ('owner','member'))` |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

- `UNIQUE (organization_id, user_id)` — impede vínculo duplicado.
- Índice em `user_id` para resolução das organizações do usuário.
- Papel como `text + CHECK` (em vez de `ENUM`) para evolução simples em migrations futuras.
- `owner`/`member` conforme D-03. Sem UI de convites/membros neste incremento; escritas de membership ocorrem apenas no provisionamento (trigger) — nenhuma policy de escrita para clientes.

#### `public.condominiums`

| Coluna | Tipo | Constraints |
|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` |
| `organization_id` | `uuid` | NOT NULL; `REFERENCES public.organizations(id) ON DELETE CASCADE` |
| `name` | `text` | NOT NULL; `CHECK (char_length(btrim(name)) BETWEEN 1 AND 150)` |
| `address` | `text` | NULL; `CHECK (address IS NULL OR char_length(btrim(address)) <= 500)` |
| `created_by` | `uuid` | NULL DEFAULT `auth.uid()`; `REFERENCES public.users(id) ON DELETE SET NULL` |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

- Índice único funcional `UNIQUE (organization_id, lower(btrim(name)))` — unicidade de nome por organização, case-insensitive e sem espaços nas bordas (D-05). Violação retorna SQLSTATE `23505`.
- Índice em `organization_id`.
- `address` é texto livre opcional (D-05); a aplicação converte string vazia/whitespace em `NULL`.
- Exclusão de condomínio não é permitida neste incremento (RN-09): não há policy nem grant de DELETE.

#### `public.audit_logs`

| Coluna | Tipo | Constraints |
|---|---|---|
| `id` | `bigint` | PK `GENERATED ALWAYS AS IDENTITY` |
| `occurred_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `actor_user_id` | `uuid` | NULL; `REFERENCES public.users(id) ON DELETE SET NULL` |
| `organization_id` | `uuid` | NULL; `REFERENCES public.organizations(id) ON DELETE SET NULL` |
| `action` | `text` | NOT NULL; `CHECK (char_length(action) BETWEEN 1 AND 100)` |
| `resource_type` | `text` | NOT NULL; `CHECK (char_length(resource_type) BETWEEN 1 AND 100)` |
| `resource_id` | `uuid` | NULL |
| `metadata` | `jsonb` | NOT NULL DEFAULT `'{}'`; `CHECK (jsonb_typeof(metadata) = 'object')` |
| `request_id` | `text` | NULL (correlação com logs estruturados) |

- Índices: `(organization_id, occurred_at DESC)`, `(actor_user_id, occurred_at DESC)`, `(action, occurred_at DESC)`.
- Append-only: sem grants de UPDATE/DELETE para clientes nem para `service_role`; leitura apenas por `service_role`/funções `SECURITY DEFINER` (nenhuma UI de auditoria neste incremento).
- Nunca armazenar senhas, tokens, links de recuperação nem e-mail em `metadata` (RI-11, RN-12). Metadados limitados a identificadores de recurso, nome do condomínio (para o evento de criação/edição) e nomes de campos alterados.

### 2. Funções e triggers (proposta; ver ADR-003/ADR-004)

| Objeto | Tipo | Finalidade |
|---|---|---|
| `public.set_updated_at()` | trigger function | Atualiza `updated_at` em `BEFORE UPDATE` de `users`, `organizations`, `organization_members`, `condominiums` |
| `public.handle_new_user()` | trigger function `SECURITY DEFINER` | Provisionamento atômico: `users` + `organizations` + `organization_members (owner)` + auditoria `auth.signup` (ADR-003) |
| `public.handle_user_email_updated()` | trigger function `SECURITY DEFINER` | Sincroniza `public.users.email` após confirmação do novo e-mail em `auth.users` e registra auditoria `profile.email_changed` |
| `public.is_org_member(uuid)` | função `STABLE SECURITY DEFINER` | Helper RLS: usuário pertence à organização |
| `public.is_org_owner(uuid)` | função `STABLE SECURITY DEFINER` | Helper RLS: usuário é `owner` da organização |
| `public.audit_condominium_change()` | trigger function `SECURITY DEFINER` | Auditoria atômica de `INSERT`/`UPDATE` em `condominiums` (`condominium.created` / `condominium.updated`) |

Todas as funções `SECURITY DEFINER` usam `SET search_path = ''` com referências totalmente qualificadas e `EXECUTE` revogado de `PUBLIC`/`anon`, concedido apenas quando necessário (`authenticated` para helpers de RLS; triggers dispensam grant).

### 3. Migrations versionadas (proposta de arquivos)

Diretório `supabase/migrations/`, nomes com timestamp UTC no padrão Supabase CLI (`YYYYMMDDHHMMSS_descricao.sql`):

| Ordem | Arquivo proposto | Conteúdo |
|---|---|---|
| 1 | `20261228000001_create_core_tables.sql` | `users`, `organizations`, `organization_members`, `condominiums`, `audit_logs`; constraints, FKs, índices e `set_updated_at` |
| 2 | `20261228000002_create_functions_and_triggers.sql` | Helpers `is_org_member`/`is_org_owner`, `handle_new_user`, `handle_user_email_updated`, `audit_condominium_change`; triggers em `auth.users`, `condominiums` e `updated_at` |
| 3 | `20261228000003_enable_rls_and_policies.sql` | `ENABLE ROW LEVEL SECURITY` em todas as tabelas; policies de SELECT/INSERT/UPDATE |
| 4 | `20261228000004_set_privileges.sql` | `REVOKE ALL` de `anon`/`authenticated`, grants coluna/tabela mínimos, `audit_logs` append-only para `service_role`, grants de execução das funções |

- `supabase/config.toml` (configuração do projeto local/CLI, não é migration): ajustes de Auth (confirmação de e-mail, política de senha, alteração segura de e-mail, URLs de redirecionamento) conforme ADR-005.
- Testes de banco (pgTAP) em `supabase/tests/database/*.sql`, executados com `supabase test db` (ADR-007).
- Sem `seed.sql` com dados fictícios em produção. Dados de teste são criados em ambiente local/CI via API admin do Supabase em transações/limpeza controladas.
- Seeds locais opcionais, se necessários, ficam restritos ao ambiente local e nunca são aplicados em produção.

### 4. Regras de operação das migrations

- Migrations já aplicadas são imutáveis; correções são feitas por nova migration (forward-fix).
- Nenhuma migration é executada em produção sem autorização explícita (`engineer.md` §8, §10).
- Ordem garantida: tabelas → funções/triggers → RLS/policies → grants.
- Sem operações destrutivas (`DROP`, `TRUNCATE`, alteração de tipo com perda de dados) neste incremento.
- Aplicação local: `supabase start` + `supabase db reset` (recria o banco local e aplica todas as migrations).
- pgvector e Storage não são habilitados neste incremento.

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Schema `public` com `users` como perfil separado de `auth.users` | Alinhado ao PRD §8; permite RLS e colunas próprias sem tocar no schema `auth` | Necessita sincronização por trigger | **Adotada** |
| Expor `auth.users` diretamente como entidade de usuário | Menos tabelas | Não permite RLS/colunas próprias com segurança; schema gerenciado pelo Supabase | Rejeitada |
| Papéis como `ENUM` | Tipagem forte | Evolução de valores mais burocrática em migrations | Rejeitada (text + CHECK) |
| Unicidade de condomínio case-sensitive | Simples | Permite “Bloco A” e “bloco a” na mesma organização | Rejeitada (índice em `lower(btrim(name))`) |
| Exclusão lógica (`deleted_at`) | Prepararia exclusão futura | Fora do escopo; complexidade sem requisito aprovado | Rejeitada neste incremento |

## Consequências

- Modelo mínimo alinhado ao escopo; extensível para fases seguintes (`condominium_id` em tabelas futuras, mais papéis, organização com mais membros).
- A unicidade de nome de condomínio depende do índice funcional; a aplicação deve mapear `23505` para mensagem de campo (ER-08).
- Não há invariante de “pelo menos um owner por organização” garantido por constraint; a escrita de membership é restrita ao provisionamento e a futura gestão de membros deverá preservar essa regra.
- Retenção/exclusão de `audit_logs` e de contas/usuários não confirmados permanece pendente de definição antes de produção (DEP-10, PRD §16.6).

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Trigger em `auth.users` quebrar em atualização do Supabase | Padrão oficial documentado; teste de provisionamento no CI; `search_path = ''` |
| Divergência entre `auth.users.email` e `public.users.email` | Trigger de sincronização + teste de alteração de e-mail |
| Nome duplicado com variações de caixa/espaço | Índice único funcional + normalização na aplicação |
| Crescimento de `audit_logs` sem retenção | Política de retenção a definir antes de produção; índices para consulta por período |
