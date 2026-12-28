# Plano Técnico — Incremento 1: Fundação, Autenticação, Multi-tenant e Cadastro de Condomínios

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Versão do plano:** 1.0 (aprovada)
**Data:** 28/12/2026
**Autoria:** Engineer
**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — planejamento técnico validado e Etapa 3 (implementação) autorizada, iniciando por E0/E1 (registro em `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`). Diretriz adicional do PO: toda operação de banco de dados deve usar o MCP `supabase-condo` (`docs/decisions/ADR-008_DIRETRIZ_BANCO_DE_DADOS_VIA_MCP_SUPABASE_CONDO.md`).

### Fontes consultadas

| Fonte | Situação |
|---|---|
| `AGENTS.md` | Vazio (conteúdo oficial pendente — DEP-04) |
| `.opencode/agents/engineer.md` | Metodologia obrigatória de engenharia |
| `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` | v1.0 — aprovado pelo Product Owner em 28/12/2026 |
| `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md` | v1.0 — APPROVED (D-01 a D-06 aprovadas) |
| `workspace/approvals/APROVACAO_PRD_SINDICO_ASSISTENTE_IA_v1.0.md` | Registro de aprovação |
| `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_1_FUNDACAO_v1.0.md` | Registro de aprovação |
| Repositório / Git | Sem commits, branch `master`, sem remoto; apenas documentos de governança/produto; `src/` vazio; `docs/architecture/` e `docs/decisions/` vazios |

**ADRs relacionadas (criadas neste planejamento):**

- `docs/decisions/ADR-001_STACK_E_ARQUITETURA.md` — stack e arquitetura da aplicação
- `docs/decisions/ADR-002_MODELO_DE_DADOS_E_MIGRATIONS.md` — modelo de dados e migrations
- `docs/decisions/ADR-003_PROVISIONAMENTO_ORGANIZACAO.md` — provisionamento transacional (D-01)
- `docs/decisions/ADR-004_RLS_ISOLAMENTO_MULTI_TENANT.md` — RLS, helpers, grants e matriz de acesso
- `docs/decisions/ADR-005_AUTENTICACAO_SESSAO_E_PERFIL.md` — autenticação, sessão, recuperação e perfil
- `docs/decisions/ADR-006_AUDITORIA_E_OBSERVABILIDADE.md` — auditoria, logs, Sentry e métricas
- `docs/decisions/ADR-007_TESTES_E_CI.md` — testes e CI

### Escopo respeitado

Dentro: fundação técnica, autenticação e-mail/senha (cadastro, login, logout, recuperação), perfil (visualizar nome/e-mail, atualizar nome, alterar senha autenticado, alterar e-mail com confirmação), organização inicial automática com vínculo `owner` (D-01), papéis `owner`/`member` (D-03), condomínios com nome obrigatório e único por organização e endereço opcional (D-05), RLS/isolamento multi-tenant, auditoria e observabilidade básica.

Fora (não será criado/instalado neste incremento): documentos/Storage, IA/RAG/pgvector, comunicados, atas, tarefas, WhatsApp/Evolution/n8n, white-label, portal do morador, financeiro, exclusão de condomínios, UI de convites/membros, login social/MFA, avatar/preferências/exclusão de conta.

---

## 1. Arquitetura técnica proposta

### 1.1 Visão geral

```
┌──────────────────────────── Navegador ─────────────────────────────┐
│  React (Client Components apenas onde há interação)                │
│  Formulários (React Hook Form + Zod)                               │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTPS (cookies de sessão HttpOnly/Secure)
┌───────────────────────────────▼────────────────────────────────────┐
│ Next.js App Router na Vercel                                       │
│                                                                    │
│  Proxy/Middleware (refresh de sessão + redirect otimista)          │
│                                                                    │
│  Server Components (leitura) ── Server Actions (mutações)          │
│  Route Handler: /auth/callback (troca de código PKCE por sessão)   │
│                                                                    │
│  src/server: getAuthContext · requireOrgRole · audit · services    │
│  src/lib: validação Zod · erros · logger · clientes Supabase       │
│      ├─ Cliente server user-scoped (JWT do usuário, respeita RLS)  │
│      └─ Cliente admin service_role (SOMENTE auditoria, server-only)│
└───────────────┬──────────────────────────────────┬─────────────────┘
                │                                  │
     ┌──────────▼──────────┐          ┌────────────▼─────────────┐
     │ Supabase Auth       │          │ Supabase PostgreSQL     │
     │ (GoTrue, e-mail/    │          │ Tabelas public.*        │
     │  senha, PKCE,       │          │ RLS default deny        │
     │  e-mails)           │          │ Triggers de             │
     │                     │          │ provisionamento/auditoria│
     └─────────────────────┘          └─────────────────────────┘

Observabilidade: Sentry (client/server/edge) + logs JSON (Vercel) + audit_logs
CI/CD: GitHub Actions (lint, tipos, unit, pgTAP, integração, E2E) → PR → main protegida
```

### 1.2 Decisões arquiteturais (ver ADRs)

| Tema | Decisão | ADR |
|---|---|---|
| Stack | Next.js App Router + React + TypeScript strict + Tailwind + shadcn/ui; Supabase Auth/Postgres/RLS via `@supabase/ssr`; Vercel; Sentry; GitHub | ADR-001 |
| Camadas de autorização | Middleware/proxy (UX) → layout/Server Actions (sessão + vínculo) → RLS (banco, default deny) | ADR-001, ADR-004 |
| Clientes Supabase | browser (mínimo), server user-scoped (negócio), admin service_role (somente auditoria, `server-only`) | ADR-001, ADR-004 |
| Modelo de dados | `users`, `organizations`, `organization_members`, `condominiums`, `audit_logs` | ADR-002 |
| Provisionamento (D-01) | Trigger `AFTER INSERT` em `auth.users` (`SECURITY DEFINER`), atômico com a criação da conta | ADR-003 |
| RLS | RLS em todas as tabelas; helpers `is_org_member`/`is_org_owner` (`SECURITY DEFINER`, `search_path=''`); grants mínimos por coluna; `audit_logs` append-only | ADR-004 |
| Autenticação (D-02/D-06) | Server Actions; `getUser()` sempre no servidor; Zod; reautenticação para senha/e-mail; e-mail com confirmação | ADR-005 |
| Auditoria | Triggers atômicas para dados + módulo de servidor para eventos de sessão/segurança; sem dados sensíveis | ADR-006 |
| Testes | Vitest, RTL, Playwright, pgTAP, Supabase local, GitHub Actions | ADR-007 |

### 1.3 Dependências previstas (a instalar somente após autorização)

**Runtime:** `next`, `react`, `react-dom`, `typescript`, `tailwindcss` (+ `postcss`, `@tailwindcss/postcss` conforme versão), `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `react-hook-form`, `@hookform/resolvers`, `@sentry/nextjs`, `server-only`, componentes Radix exigidos pelos componentes shadcn/ui utilizados (`class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` e primitivos Radix selecionados).

**Desenvolvimento:** `eslint`, config ESLint do Next, `prettier`, `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `@playwright/test`, `supabase` CLI (via `npx`/setup no CI).

Nenhuma dependência de IA, Storage, n8n, Evolution API, pgvector, biblioteca de white-label ou ORM adicional será instalada.

### 1.4 Requisitos não funcionais — metas técnicas propostas

| RNF | Meta técnica proposta |
|---|---|
| RNF-01 Segurança multi-tenant | RLS default deny em todas as tabelas; testes obrigatórios T-01 a T-19 (ADR-007); validação de tenant no servidor; nenhuma confiança em IDs do cliente |
| RNF-02 LGPD | Coleta mínima (nome, e-mail); metadados de auditoria sem PII desnecessária; retenção/exclusão pendentes antes de produção; sem IA neste incremento |
| RNF-03 Desempenho/responsividade | Layout mobile-first; listas paginadas não necessárias no volume inicial (ordenadas por nome); índices nas FKs e filtros de RLS; consultas escopadas por organização |
| RNF-04 Erros/disponibilidade | Timeout de 10 s nas chamadas ao Supabase; mensagens claras sem detalhes internos; captura no Sentry; sem estado parcial |
| RNF-05 Escalabilidade | Modelo multi-organização; papéis extensíveis; camadas separadas; sem acoplamento a módulos futuros |
| RNF-06 Observabilidade | Logs JSON estruturados, Sentry com scrubbing, `audit_logs`, métricas iniciais por SQL/Sentry/Vercel |
| RNF-07 Autenticação/credenciais | Senha mínima de 8 com maiúscula/minúscula/dígito; cookies SSR; `getUser()` no servidor; service role somente no servidor; segredos apenas em variáveis de ambiente |

---

## 2. Estrutura de pastas e arquivos previstos

### 2.1 Árvore proposta

```
C:\TRYGG-CONDO-TECH
├─ .github/
│  ├─ pull_request_template.md           (descrição, impacto, testes, riscos — D-04)
│  └─ workflows/ci.yml                    (lint, tipos, unit, pgTAP, integração, build, E2E)
├─ .env.example                           (placeholders das variáveis)
├─ .gitignore                             (hoje vazio — preencher na E0)
├─ README.md                              (hoje vazio — instruções de setup na E0/E1)
├─ AGENTS.md                              (hoje vazio — NÃO será alterado pelo Engineer; pendente DEP-04)
├─ components.json                        (shadcn/ui)
├─ eslint.config.mjs
├─ next.config.ts
├─ package.json / package-lock.json
├─ playwright.config.ts
├─ postcss.config.mjs
├─ tsconfig.json
├─ vitest.config.ts
├─ instrumentation.ts                     (registro Sentry, conforme SDK/versão)
├─ sentry.client.config.ts / sentry.server.config.ts / sentry.edge.config.ts (ou equivalente do wizard)
├─ supabase/
│  ├─ config.toml                         (config Auth local: confirmação, política de senha, URLs)
│  ├─ migrations/
│  │  ├─ 20261228000001_create_core_tables.sql
│  │  ├─ 20261228000002_create_functions_and_triggers.sql
│  │  ├─ 20261228000003_enable_rls_and_policies.sql
│  │  └─ 20261228000004_set_privileges.sql
│  └─ tests/database/
│     ├─ 01_provisioning.test.sql
│     ├─ 02_constraints.test.sql
│     ├─ 03_rls.test.sql
│     └─ 04_audit_triggers.test.sql
├─ src/
│  ├─ middleware.ts                       (ou proxy.ts se Next.js ≥ 16)
│  ├─ app/
│  │  ├─ layout.tsx
│  │  ├─ globals.css
│  │  ├─ page.tsx
│  │  ├─ error.tsx
│  │  ├─ global-error.tsx
│  │  ├─ not-found.tsx
│  │  ├─ (auth)/
│  │  │  ├─ layout.tsx
│  │  │  ├─ login/page.tsx
│  │  │  ├─ login/actions.ts
│  │  │  ├─ cadastro/page.tsx
│  │  │  ├─ cadastro/actions.ts
│  │  │  ├─ cadastro/verifique-email/page.tsx
│  │  │  ├─ recuperar-senha/page.tsx
│  │  │  ├─ recuperar-senha/actions.ts
│  │  │  ├─ redefinir-senha/page.tsx
│  │  │  └─ redefinir-senha/actions.ts
│  │  ├─ auth/
│  │  │  └─ callback/route.ts
│  │  └─ (app)/
│  │     ├─ layout.tsx                    (shell protegido: header, organização, usuário)
│  │     ├─ actions.ts                    (signOutAction)
│  │     ├─ painel/page.tsx
│  │     ├─ condominios/
│  │     │  ├─ page.tsx                   (lista)
│  │     │  ├─ actions.ts                 (create/update)
│  │     │  ├─ novo/page.tsx
│  │     │  └─ [id]/page.tsx              (detalhes + edição)
│  │     └─ perfil/
│  │        ├─ page.tsx
│  │        └─ actions.ts
│  ├─ components/
│  │  ├─ ui/                              (componentes shadcn/ui gerados)
│  │  ├─ layout/header.tsx · user-menu.tsx
│  │  ├─ auth/login-form.tsx · signup-form.tsx · forgot-password-form.tsx · reset-password-form.tsx
│  │  ├─ profile/name-form.tsx · password-form.tsx · email-form.tsx
│  │  └─ condominiums/condominium-form.tsx
│  ├─ lib/
│  │  ├─ supabase/browser.ts · server.ts · admin.ts · session.ts
│  │  ├─ env.ts                           (validação de ambiente; separação client/server)
│  │  ├─ validation/auth.ts · profile.ts · condominium.ts
│  │  ├─ errors.ts                        (AppError, códigos, mapeamentos, mensagens pt-BR)
│  │  ├─ logger.ts                        (server-only, JSON estruturado)
│  │  └─ utils.ts                         (cn, safeRedirectPath, máscaras simples)
│  └─ server/
│     ├─ auth/get-auth-context.ts         (getUser + vínculo + organização + papel)
│     ├─ auth/require-org-role.ts
│     ├─ audit/events.ts                  (constantes do catálogo de eventos)
│     ├─ audit/audit-logger.ts            (server-only, cliente admin)
│     └─ condominiums/service.ts          (list/create/get/update escopados)
└─ tests/
   ├─ unit/                               (*.test.ts)
   ├─ integration/                        (*.int.test.ts)
   └─ e2e/                                (*.spec.ts)
```

### 2.2 Classificação dos arquivos

| Categoria | Arquivos |
|---|---|
| **Criados neste planejamento (documentação)** | `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md`; `docs/decisions/ADR-001...` a `ADR-007...` |
| **A criar na implementação (E0–E6)** | Todos os arquivos da árvore acima, conforme sequência da §12 |
| **A modificar na implementação** | `.gitignore` (vazio → regras de Node/Next/env/OS); `README.md` (vazio → setup, scripts, arquitetura); branch Git `master` → `main` (D-04); demais documentos de governança **não** são alterados |
| **Não alterados** | `AGENTS.md` (pendente definição oficial — DEP-04); `docs/product/*` (aprovados, imutáveis sem autorização); `workspace/approvals/*` |
| **Criados em etapas futuras (fora do escopo)** | Qualquer tabela/rota de documentos, IA, comunicados, atas, tarefas, WhatsApp, white-label, Storage, pgvector |

---

## 3. Modelo de dados detalhado

### 3.1 Diagrama de relacionamentos

```
auth.users (Supabase Auth)
   │ 1:1 (trigger cria)
   ▼
public.users (id, full_name, email, ...)
   │ 1:N
   ▼
public.organization_members (organization_id, user_id, role owner|member)
   ▲ N:1
   │
public.organizations (id, name, ...)
   │ 1:N
   ▼
public.condominiums (id, organization_id, name, address, ...)

public.audit_logs (actor_user_id?, organization_id?, action, resource_type, resource_id?, metadata, occurred_at)
   — referências opcionais a users/organizations (ON DELETE SET NULL)
```

### 3.2 DDL de referência (proposta documental — não executada)

```sql
-- 1) Perfil do usuário (1:1 com auth.users)
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 150),
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Organizações
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3) Vínculo usuário x organização com papel
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_members_org_user_unique unique (organization_id, user_id)
);
create index organization_members_user_id_idx on public.organization_members (user_id);

-- 4) Condomínios
create table public.condominiums (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 150),
  address text check (address is null or char_length(btrim(address)) <= 500),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index condominiums_org_name_unique_idx
  on public.condominiums (organization_id, lower(btrim(name)));
create index condominiums_organization_id_idx
  on public.condominiums (organization_id);

-- 5) Auditoria (append-only)
create table public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid references public.users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  resource_type text not null check (char_length(resource_type) between 1 and 100),
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  request_id text
);
create index audit_logs_organization_occurred_idx on public.audit_logs (organization_id, occurred_at desc);
create index audit_logs_actor_occurred_idx on public.audit_logs (actor_user_id, occurred_at desc);
create index audit_logs_action_occurred_idx on public.audit_logs (action, occurred_at desc);
```

### 3.3 Estratégia transacional do provisionamento (D-01)

**Recomendação: trigger `AFTER INSERT` em `auth.users` → `public.handle_new_user()` (`SECURITY DEFINER`, `SET search_path = ''`)** que, na mesma transação do `INSERT` em `auth.users`:

1. cria `public.users` (nome de `raw_user_meta_data->>'full_name'`, fallback prefixo do e-mail; limite 150);
2. cria `public.organizations` (nome inicial derivado do nome do síndico; `created_by = new.id`);
3. cria `public.organization_members` com `role = 'owner'`;
4. registra `auth.signup` em `public.audit_logs`.

| Critério | Opção A: Trigger no banco (recomendada) | Opção B: Server Action + RPC + compensação | Opção C: Híbrida |
|---|---|---|---|
| Atomicidade | Total (rollback do `auth.users` em qualquer falha) | Parcial (depende de compensação `admin.deleteUser`) | Parcial |
| ER-10 (não deixar usuário sem associação) | Atendido por construção | Risco de órfão se compensação falhar | Risco |
| Uso de `service_role` no cadastro | Não | Sim | Sim |
| Complexidade | Baixa na aplicação, testes no banco | Alta (reconciliação, retry, órfãos) | Média |
| Mensagem de erro | Genérica do GoTrue, mapeada para ER-10 | Específica | Mista |
| Cobertura de futuros caminhos de cadastro | Sim (qualquer inserção em `auth.users`) | Apenas a rota implementada | Parcial |

**Consequência:** falha no provisionamento reverte a criação da conta; o visitante recebe mensagem de ER-10 e pode tentar novamente. O detalhe do erro vai para logs/Sentry. A função não é executável por clientes (`REVOKE EXECUTE FROM PUBLIC, anon, authenticated`).

Outros triggers:
- `on_auth_user_email_updated` (`AFTER UPDATE OF email ON auth.users`): sincroniza `public.users.email` e registra `profile.email_changed` (após confirmação do novo e-mail).
- `set_updated_at` (`BEFORE UPDATE`) em `users`, `organizations`, `organization_members`, `condominiums`.
- `audit_condominium_change` (`AFTER INSERT OR UPDATE` em `condominiums`): registra `condominium.created` / `condominium.updated` com ator `coalesce(auth.uid(), new.created_by)`, organização, recurso e metadados mínimos (`name` na criação; `changed_fields` na edição).

### 3.4 Observações de integridade

- `role` como `text + CHECK` (`owner`, `member`).
- Papel `member` e `owner` podem criar/editar condomínios (D-03); somente `owner` atualiza a organização no banco.
- Não há constraint que garanta “pelo menos um owner por organização”; escritas de membership são restritas ao provisionamento neste incremento; a futura gestão de membros deverá preservar a regra.
- Exclusão de condomínio não possui grant/policy (RN-09).
- `users.email` é somente leitura para clientes (grant apenas de `full_name`); alteração ocorre via Supabase Auth com confirmação e trigger de sincronização.
- Sem `pgvector`/Storage neste incremento.

---

## 4. Estratégia de migrations versionadas (proposta — não executar)

| Ordem | Arquivo (diretório `supabase/migrations/`) | Conteúdo |
|---|---|---|
| 1 | `20261228000001_create_core_tables.sql` | Tabelas `users`, `organizations`, `organization_members`, `condominiums`, `audit_logs`; PKs, FKs, checks, índices, `set_updated_at()` |
| 2 | `20261228000002_create_functions_and_triggers.sql` | `handle_new_user`, `handle_user_email_updated`, `is_org_member`, `is_org_owner`, `audit_condominium_change`; triggers em `auth.users`, `condominiums` e `updated_at`; `REVOKE/GRANT EXECUTE` das funções |
| 3 | `20261228000003_enable_rls_and_policies.sql` | `ENABLE ROW LEVEL SECURITY` nas 5 tabelas + policies de SELECT/INSERT/UPDATE conforme ADR-004 |
| 4 | `20261228000004_set_privileges.sql` | `REVOKE ALL` de `anon`/`authenticated` nas tabelas; grants mínimos (tabela/coluna); `audit_logs` append-only (`service_role`: SELECT/INSERT, sem UPDATE/DELETE) |

**Configuração (não migration):** `supabase/config.toml` — Auth local com confirmação de e-mail, política de senha, Secure Email Change, `site_url`/`additional_redirect_urls` para `http://localhost:3000/auth/callback`; em produção, configuração correspondente no projeto Supabase (dashboard/CLI) com autorização.

**Regras:**
- Migrations aplicadas não são editadas; correções por nova migration.
- Nenhuma migration é executada em projeto Supabase remoto ou produção sem autorização explícita do Product Owner.
- Local/CI: `supabase start` → `supabase db reset` (aplica todas as migrations em banco limpo) → `supabase test db` (pgTAP).
- Sem operações destrutivas; sem dados fictícios em produção; sem `seed.sql` de produção.
- Testes pgTAP em `supabase/tests/database/`: `01_provisioning.test.sql` (sucesso, fallback de nome, falha atômica ER-10), `02_constraints.test.sql` (unicidade case-insensitive, checks, FKs, membership única), `03_rls.test.sql` (matriz completa), `04_audit_triggers.test.sql` (eventos de condomínio, sincronização de e-mail).

---

## 5. Políticas de RLS, funções auxiliares e matriz de acesso

### 5.1 Funções auxiliares

```sql
create or replace function public.is_org_member(target_org_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_org_owner(target_org_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;
```
`SECURITY DEFINER` (evita recursão de policy), `SET search_path = ''`, `STABLE`, `EXECUTE` somente para `authenticated`.

### 5.2 Policies (resumo; detalhamento na ADR-004)

| Tabela | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `users` | `id = (select auth.uid())` | — | `id = (select auth.uid())` (grant só de `full_name`) | — |
| `organizations` | `is_org_member(id)` | — | `is_org_owner(id)` (grant só de `name`) | — |
| `organization_members` | `user_id = (select auth.uid())` | — | — | — |
| `condominiums` | `is_org_member(organization_id)` | `with check is_org_member(organization_id)` (grant de `organization_id, name, address`) | `using/with check is_org_member(organization_id)` (grant de `name, address`) | — (RN-09) |
| `audit_logs` | nenhuma policy (default deny) | nenhuma policy (escrita só por triggers/`SECURITY DEFINER` e `service_role`) | nenhuma | nenhuma |

### 5.3 Grants e `service_role`

- `anon`: sem privilégios em todas as tabelas do domínio.
- `authenticated`: apenas os privilégios da tabela acima (incluindo grants por coluna para impedir alteração de `organization_id`, `created_by`, `email`, etc.).
- `service_role`: privilégios de servidor; usado exclusivamente em `src/server/audit/audit-logger.ts`; `audit_logs` sem UPDATE/DELETE.
- Funções de trigger sem `EXECUTE` para clientes; helpers com `EXECUTE` apenas para `authenticated`.
- Storage: não aplicável neste incremento (nenhum bucket criado).

### 5.4 Matriz de acesso (papéis)

| Operação | `anon` | `member` | `owner` | `service_role` (servidor) |
|---|---|---|---|---|
| Ver/atualizar próprio perfil (nome) | negado | próprio | próprio | sim |
| Ver organização | negado | própria(s) | própria(s) | sim |
| Atualizar nome da organização | negado | **negado** | própria (policy; sem UI neste incremento) | sim |
| Ver próprios vínculos | negado | próprios | próprios | sim |
| Gerenciar membros (INSERT/UPDATE/DELETE) | negado | negado | negado (só provisionamento) | — |
| Ver/listar condomínios da própria organização | negado | sim | sim | sim |
| Criar/editar condomínio da própria organização | negado | sim | sim | sim |
| Excluir condomínio | negado | negado | negado | — |
| Acessar condomínio de outra organização | negado | negado (RLS) | negado (RLS) | não usado em negócio |
| Ler/escrever `audit_logs` diretamente | negado | negado | negado | ler/inserir (append-only) |

### 5.5 Como testar RLS

1. **pgTAP** (`supabase test db`): simulação com `set local role authenticated` + `set local request.jwt.claims = '{"sub":"<uuid>","role":"authenticated"}'`; validar SELECT/INSERT/UPDATE por tenant e papel; `throws_ok` para operações proibidas; `set local role anon` para negação total.
2. **Integração** (Vitest + `supabase-js`): usuários reais em organizações A/B (owner e member); tokens reais; tentar ler/editar por id de B; inserir com `organization_id` de B; alterar `organization_id`; acessar `audit_logs`; alterar `email`; todos os casos da matriz T-01 a T-19 (ADR-007).
3. **E2E**: acesso direto a URL de condomínio de outra organização → “não encontrado” + evento `security.access_denied`.
4. Todos obrigatórios no CI em cada PR.

---

## 6. Fluxos de autenticação e perfil

### 6.1 Princípios de sessão

- `@supabase/ssr`; cookies de sessão; atualização no middleware/proxy (`src/middleware.ts` ou `src/proxy.ts`).
- Em servidor: **sempre `supabase.auth.getUser()`** para validar identidade; nunca `getSession()` como prova de autenticação.
- Layout protegido, páginas e Server Actions revalidam a sessão (middleware é apenas otimização de UX).
- `safeRedirectPath` para o parâmetro `next` (apenas caminho relativo iniciado por `/`).
- Sessão ausente/expirada → redirecionar `/login?next=...` (ER-04), sem exibir dados.

### 6.2 Rotas e Server Actions

| Rota | Tipo | Acesso | Comportamento | Auditoria |
|---|---|---|---|---|
| `/` | Página | Público | Links para login/cadastro; autenticado pode seguir para `/painel` | — |
| `/cadastro` | Página + `signUpAction` | Público | `full_name`, `email`, `password`, `confirmPassword`; Zod; `auth.signUp` com `options.data.full_name`; trigger provisiona organização/owner; mensagens ER-01/ER-02/ER-07/ER-10; redireciona `/painel` (se sessão) ou `/cadastro/verifique-email` (se confirmação habilitada) | `auth.signup` (trigger, atômico) |
| `/cadastro/verifique-email` | Página | Público | Instrução para confirmar e-mail (quando confirmação habilitada) | — |
| `/login` | Página + `signInAction` | Público | `email`, `password`; `signInWithPassword`; erro genérico ER-03; redireciona `next` sanitizado ou `/painel` | `auth.login` (sucesso) |
| `/auth/callback` | Route Handler GET | Público com `code` | `exchangeCodeForSession`; usado por confirmação de cadastro, recuperação e alteração de e-mail; redireciona para `next` seguro; em falha, para login ou `/redefinir-senha?status=token_invalido` | — |
| `/recuperar-senha` | Página + `requestPasswordResetAction` | Público | `resetPasswordForEmail` com `redirectTo=${APP_URL}/auth/callback?next=/redefinir-senha`; resposta genérica; falha de envio → ER-07 | `auth.password_recovery_requested` |
| `/redefinir-senha` | Página + `resetPasswordAction` | Requer sessão de recuperação | Sem sessão/token inválido: ER-06 com link para novo envio. Com sessão: valida política, `updateUser({ password })`, redireciona `/painel` | `auth.password_reset_completed` |
| Logout (`signOutAction`) | Server Action | Autenticado | Auditoria → `auth.signOut()` → `/login` | `auth.logout` |
| `/perfil` | Página + ações | Autenticado | Visualizar nome/e-mail; atualizar nome; alterar senha; alterar e-mail com confirmação | ver §6.4 |

### 6.3 Senha e e-mail (D-06)

- **Política de senha (proposta):** mínimo 8 caracteres, com minúscula, maiúscula e dígito; sem obrigatoriedade de símbolo; proibir senha igual a e-mail/nome; habilitar proteção de senhas vazadas se disponível no plano. Validação espelhada com Zod no cliente e no servidor; Supabase Auth como barreira final (ER-02).
- **Alterar senha autenticado:** exige senha atual; reautenticação via `signInWithPassword`; se falhar → “Senha atual incorreta.”; se ok → `updateUser({ password })`; auditoria `auth.password_changed`.
- **Alterar e-mail com confirmação:** exige senha atual (reautenticação) + novo e-mail; `updateUser({ email })`; Supabase envia confirmação (com Secure Email Change recomendado: confirmação no e-mail antigo e no novo); o e-mail antigo permanece ativo e visível até a confirmação; não é possível login com o novo e-mail antes da confirmação; após confirmação, trigger sincroniza `public.users.email` e registra `profile.email_changed`; auditoria `profile.email_change_requested` (sem armazenar o e-mail).
- **Atualizar nome:** Zod (trim, 1–150), `UPDATE public.users` (RLS + grant de coluna), auditoria `profile.name_updated`, `revalidatePath('/perfil')`.
- **Visualização do perfil:** `getUser()` + SELECT do próprio `public.users`; exibe apenas nome e e-mail; nunca senha/credenciais.

### 6.4 Tratamento de confirmação de e-mail no cadastro

- **Recomendado:** confirmação habilitada no Supabase Auth. O cadastro cria conta + organização + vínculo (trigger) e mostra tela de verificação; o login só é permitido após confirmação do e-mail. Requer SMTP funcional (produção com SMTP personalizado).
- **Alternativa:** confirmação desabilitada — o cadastro já retorna sessão e redireciona a `/painel`. A decisão é de produto e está listada na §11 (V-01).

---

## 7. Autorização no servidor e CRUD de condomínios

### 7.1 Contexto de autenticação e autorização

`src/server/auth/get-auth-context.ts`:
1. cliente server user-scoped → `auth.getUser()`; se nulo/erro → redirecionar `/login?next=<caminho>` (em Server Actions: retornar `UNAUTHENTICATED`/redirecionar).
2. consultar `organization_members` + `organizations` do usuário (RLS limita aos próprios vínculos; grant de SELECT próprio).
3. Se **nenhum vínculo**: bloquear acesso (situação anômala dado o trigger); logar erro no Sentry; exibir página de erro genérica sem dados. Não criar organização automaticamente nesta etapa.
4. Se múltiplos vínculos: no Incremento 1 a UI não tem seletor de organização; usar o vínculo mais antigo de forma determinística e registrar aviso; a resolução explícita de organização ativa fica para incremento futuro (o modelo já suporta).
5. Retornar `{ user, membership, organization, role }`.

`src/server/auth/require-org-role.ts`: `requireOrgRole(orgId, ['owner'])` — valida papel via vínculo carregado/consulta; em negação, registra `security.role_denied` (via auditoria) e retorna erro genérico “Você não tem permissão para esta operação.” (ER-09).

### 7.2 Regras de tenant (defesa em profundidade)

1. **Criação de condomínio:** `organization_id` vem exclusivamente de `getAuthContext().organization.id` — nunca do formulário/URL.
2. **Leitura/edição por id:** consulta via cliente user-scoped com `.eq('id', id).eq('organization_id', ctx.organization.id).maybeSingle()`; RLS reforça.
   - Se não retornar linha: registrar `security.access_denied` (ator = usuário, organização do ator, metadados com id tentado e operação; sem consultar dados do outro tenant) e responder com “Condomínio não encontrado.” (página `notFound()` ou erro genérico na ação). Não revelar existência em outra organização (ER-05).
3. **Atualização:** `UPDATE ... WHERE id = id AND organization_id = ctx.organization.id`; se 0 linhas → mesma tratativa de negação/erro.
4. Nunca aceitar `organization_id`, `created_by`, `id`, `created_at` do cliente.

### 7.3 CRUD de condomínios (D-05)

| Operação | Rota / ação | Validação | Banco | Auditoria | Erros |
|---|---|---|---|---|---|
| Listar | `GET /condominios` (Server Component) | — | SELECT RLS ordenado por `name` | — | — |
| Criar (form) | `GET /condominios/novo` | — | — | — | — |
| Criar (submit) | `createCondominiumAction` | `name` obrigatório (trim, 1–150); `address` opcional (trim, máx. 500; vazio → `NULL`) | INSERT com `organization_id` do contexto, `name`, `address`; `created_by` default `auth.uid()` | `condominium.created` (trigger) | ER-08; duplicidade → erro no campo “Já existe um condomínio com este nome nesta organização.” (`23505`); falha → mensagem genérica, sem alteração |
| Detalhes | `GET /condominios/[id]` | id UUID válido | SELECT escopado por id + organização | `security.access_denied` se não encontrado | `notFound()` genérico |
| Editar | `POST` via `updateCondominiumAction` na página de detalhes | mesmas regras | SELECT escopado + UPDATE escopado; trigger `updated_at`/auditoria | `condominium.updated` (trigger; `changed_fields`) | ER-08; duplicidade `23505`; negação → genérica + auditoria |
| Excluir | **não existe** | — | sem grant/policy | — | — |

- Após criar/editar: `revalidatePath('/condominios')`, `revalidatePath('/condominios/[id]')` e redirecionamento para detalhes/lista.
- A lista reflete apenas a(s) organização(ões) do usuário via RLS.
- Endereço é texto livre único (sem estrutura de logradouro neste incremento).
- `member` e `owner` têm as mesmas permissões sobre condomínios (D-03).

---

## 8. Auditoria e observabilidade

### 8.1 Eventos em `audit_logs` (catálogo fechado)

| Evento | Origem | Ator | Organização | Recurso | Metadata |
|---|---|---|---|---|---|
| `auth.signup` | Trigger `handle_new_user` | novo usuário | nova organização | `user` | `{ "role": "owner" }` |
| `auth.login` | `signInAction` (módulo de auditoria) | usuário | organização do usuário | `user` | `{}` |
| `auth.logout` | `signOutAction` | usuário | organização do usuário | `user` | `{}` |
| `auth.password_recovery_requested` | `requestPasswordResetAction` | nulo | nulo | `user` | `{}` |
| `auth.password_reset_completed` | `resetPasswordAction` | usuário | organização do usuário | `user` | `{}` |
| `auth.password_changed` | `changePasswordAction` | usuário | organização do usuário | `user` | `{}` |
| `profile.name_updated` | `updateNameAction` | usuário | organização do usuário | `user` | `{}` |
| `profile.email_change_requested` | `changeEmailAction` | usuário | organização do usuário | `user` | `{}` (sem e-mail) |
| `profile.email_changed` | Trigger `handle_user_email_updated` | usuário | organização(ões) do usuário | `user` | `{}` |
| `condominium.created` | Trigger `audit_condominium_change` | `auth.uid()` | organização do condomínio | `condominium` | `{ "name": "..." }` |
| `condominium.updated` | Trigger `audit_condominium_change` | `auth.uid()` | organização do condomínio | `condominium` | `{ "changed_fields": [...] }` |
| `security.access_denied` | Serviço de servidor | usuário autenticado | organização do ator | recurso tentado | operação, tipo/id tentados, motivo |
| `security.role_denied` | Serviço de servidor | usuário autenticado | organização do ator | recurso tentado | operação, papel exigido |

- Proibido registrar senhas, tokens, códigos, links de e-mail ou e-mails em `metadata` (RN-12, RI-11).
- Escrita por triggers = atômica com a operação. Escrita pelo servidor = cliente admin (`service_role`, `server-only`), aguardada; falha gera `captureException` no Sentry com tag `audit_write_failed` e log estruturado, sem reverter a operação já concluída (limitação documentada e monitorada).
- Sem UI de leitura de auditoria neste incremento; sem privilégios de leitura para clientes.

### 8.2 Logs de aplicação

- `src/lib/logger.ts` (server-only): JSON por linha no stdout da Vercel (`timestamp`, `level`, `event`, `requestId`, `route/action`, `userId?`, `organizationId?`, `durationMs?`, `errorCode?`).
- Sem PII/segredos/cookies/tokens; mensagens internas de erro apenas em log/Sentry.

### 8.3 Sentry

- `@sentry/nextjs` (client/server/edge) + `instrumentation.ts`; DSNs por ambiente; source maps via `SENTRY_AUTH_TOKEN` no CI/Vercel.
- Scrubbing em `beforeSend`/`beforeBreadcrumb` (cookies, `authorization`, e-mails, tokens, parâmetros sensíveis).
- `captureException` em `error.tsx`, `global-error.tsx`, Server Actions, Route Handler e falhas de dependência; tags `feature` e `errorCode`.
- `tracesSampleRate` inicial 0,1 em produção.

### 8.4 Métricas iniciais

| Indicador | Fonte |
|---|---|
| Síndicos cadastrados | contagem `public.users` / `auth.signup` |
| Organizações criadas | contagem `public.organizations` |
| Condomínios cadastrados | contagem `public.condominiums` / `condominium.created` |
| Usuários ativos no período | `audit_logs` `auth.login` (distintos por período) |
| Tentativas negadas | `audit_logs` `security.*` |
| Erros e disponibilidade | Sentry + logs Vercel |
| Latência | `durationMs` nos logs estruturados |

Sem ferramenta adicional de BI/APM neste incremento.

---

## 9. Tratamento de erros e exceções (ER-01 a ER-10)

**Padrão:** módulo `src/lib/errors.ts` com `AppError` (código interno, mensagem ao usuário, erros de campo, status) e mapeamento de erros do Supabase/Postgres (`23505` unicidade, `42501` RLS/permissão, `23514` check, códigos de Auth, timeout/rede). Mensagens exibidas em pt-BR; nenhum detalhe interno, stack trace ou mensagem crua do banco é retornado ao cliente. Detalhes vão para log/Sentry.

| ID | Situação | Comportamento técnico | Onde |
|---|---|---|---|
| ER-01 | Cadastro com e-mail existente | `signUp` retorna erro ou usuário com `identities` vazio (resposta ofuscada quando confirmação habilitada) → mensagem genérica “Não foi possível concluir o cadastro com este e-mail. Se já existir uma conta, use Entrar ou Recuperar senha.”; nenhuma conta duplicada; nenhum dado da conta existente | `signUpAction`; teste E2E/unit |
| ER-02 | E-mail inválido ou senha fora da política | Zod no cliente e no servidor retorna erros de campo; Supabase Auth como barreira final; conta não criada | `signUpAction`/`resetPasswordAction`/`changePasswordAction`; testes unit |
| ER-03 | Login com credenciais inválidas | Mensagem genérica “E-mail ou senha inválidos.”; sem indicar campo; sem sessão | `signInAction`; E2E |
| ER-04 | Acesso protegido sem sessão/expirada | Middleware/proxy redireciona `/login?next=...`; layout/página/Server Action revalidam `getUser()`; nenhum dado protegido renderizado | middleware/proxy, `(app)/layout.tsx`, `getAuthContext`; E2E |
| ER-05 | Acesso/alteração de dados de outra organização/condomínio | RLS nega/retorna vazio + filtro de tenant no servidor; resposta “Condomínio não encontrado.”; `security.access_denied` registrado; nenhum dado exibido/alterado | serviços de condomínio; testes pgTAP/integração/E2E |
| ER-06 | Token de recuperação inválido/expirado | `/auth/callback` falha → `/redefinir-senha?status=token_invalido`; página sem formulário ativo exibe mensagem e link para `/recuperar-senha`; senha não alterada | callback + página redefinir; E2E |
| ER-07 | Falha no envio de e-mail ou indisponibilidade do provedor | Timeout (10 s) e erros de rede/5xx mapeados para “Não foi possível concluir agora. Tente novamente em instantes.” (no envio de recuperação: “Não foi possível enviar o e-mail agora. Tente novamente em instantes.”); sem acesso alternativo; log/Sentry | wrapper de cliente Supabase + ações; teste com mock de falha |
| ER-08 | Erro de validação ou falha ao salvar/editar condomínio | Erros de campo do Zod; `23505` → erro de nome duplicado; outros erros → mensagem genérica; operação única (sem alteração parcial); não confirma sucesso | `condominium-form` + ações/serviço; E2E/integração |
| ER-09 | `member` tenta operação restrita a `owner` | RLS/policy e `requireOrgRole` negam; `security.role_denied`; mensagem “Você não tem permissão para esta operação.” | `require-org-role` + RLS; testes pgTAP/unit/integração |
| ER-10 | Falha no provisionamento da organização no cadastro | Trigger reverte a transação (sem conta/órfão); `signUpAction` mapeia erro para “Não foi possível concluir o cadastro. Tente novamente.”; log/Sentry; nova tentativa permitida | trigger + `signUpAction`; pgTAP de atomicidade + E2E de nova tentativa |

---

## 10. Estratégia de testes

Ferramentas propostas (a instalar somente após autorização): Vitest, React Testing Library + jsdom, Playwright, pgTAP (via Supabase CLI), ESLint/Prettier/tsc, GitHub Actions. Detalhamento completo na ADR-007.

### 10.1 Níveis

- **Unitários:** Zod (auth, perfil, condomínio), `safeRedirectPath`, mapeamento de erros, logger, helpers de autorização com mocks.
- **Componentes:** formulários e mensagens de validação/erro.
- **Banco (pgTAP):** provisionamento atômico (sucesso e falha ER-10), constraints/índices, triggers de auditoria, sincronização de e-mail, RLS por papel/tenant.
- **Integração (Vitest + Supabase local):** clientes `anon`/autenticados reais, isolamento entre organizações, CRUD com RLS, mapeamento de erros.
- **E2E (Playwright + Inbucket local):** todos os fluxos US-01 a US-07, incluindo links de e-mail e viewport mobile.
- **Segurança/isolamento:** matriz T-01 a T-19 (ADR-007) obrigatória; verificação de bundle sem `service_role`/segredos; cookies e redirecionamentos.

### 10.2 Matriz de aceite (cenários → testes previstos)

| História | Cenário | Verificação prevista |
|---|---|---|
| US-01 | Cadastro válido | E2E-01; PGTAP-01 (trigger cria user/org/owner/audit); INT-01 |
| US-01 | E-mail já existente | E2E-02; UT-01 (mensagem genérica) |
| US-01 | Dados inválidos | UT-02 (Zod); E2E-03 |
| US-01 | Falha no provisionamento | PGTAP-02 (rollback atômico); E2E-04 (nova tentativa) |
| US-02 | Login válido | E2E-05; INT-02 (audit `auth.login`) |
| US-02 | Login inválido | E2E-06; UT-03 |
| US-02 | Área protegida sem sessão | E2E-07 |
| US-02 | Logout | E2E-08 |
| US-03 | Solicitação de recuperação | E2E-09 (Inbucket); UT-04 (resposta genérica) |
| US-03 | Token inválido/expirado | E2E-10 |
| US-03 | Redefinição com token válido | E2E-11; INT-03 (audit) |
| US-04 | Visualização do perfil | E2E-12 |
| US-04 | Atualização do nome | E2E-13; PGTAP-05 (RLS/grant); INT-04 (audit) |
| US-04 | Alteração de e-mail com confirmação | E2E-14 (Inbucket; antigo ativo até confirmar); PGTAP-06 (sync + audit) |
| US-04 | Alteração de senha autenticado | E2E-15; UT-05 (reautenticação mockada) |
| US-04 | Dados inválidos no perfil | UT-06; E2E-16 |
| US-05 | Cadastro de condomínio | E2E-17; PGTAP-07 (audit trigger); INT-05 |
| US-05 | Nome obrigatório vazio | UT-07; E2E-18 |
| US-05 | Nome duplicado na organização | PGTAP-03 (case-insensitive); E2E-19 |
| US-05 | Listagem autorizada | E2E-20; PGTAP-08; INT-06 |
| US-05 | Consulta individualizada | E2E-21 |
| US-05 | Edição de condomínio | E2E-22; PGTAP-07; INT-07 |
| US-06 | Acesso a condomínio de outra organização por id | PGTAP-09; INT-08; E2E-23 (+ audit `security.access_denied`) |
| US-06 | Manipulação de identificadores do cliente | INT-09 (insert/update com org alheia); PGTAP-10 |
| US-06 | RLS no banco | PGTAP-11 (matriz T-01 a T-19) |
| US-06 | Permissões por papel | PGTAP-12 (member não atualiza organization); UT-08 (`requireOrgRole`); INT-10 (`security.role_denied`) |
| US-06 | Lista isolada por organização | PGTAP-13; INT-11; E2E-24 |
| US-07 | Eventos de autenticação | PGTAP-01; INT-02/03/04; verificação de ausência de senha/token |
| US-07 | Eventos de condomínio | PGTAP-07 |
| US-07 | Tentativa de acesso negada | INT-08/10; E2E-23 (audit `security.access_denied`/`role_denied`) |

### 10.3 CI

`.github/workflows/ci.yml` em PR para `main`: `npm ci` → lint → typecheck → unit → Supabase local + migrations + pgTAP → integração → build → E2E (Playwright com Inbucket) → artefatos em falha. Branch `main` protegida (D-04). Status `TESTED` apenas após execução real com resultados registrados.

---

## 11. Riscos técnicos, impactos e pontos de validação

### 11.1 Riscos técnicos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| RT-01 | Vazamento entre tenants (IDOR/RLS ausente ou permissiva) | Crítico | RLS default deny + grants por coluna + validação de tenant no servidor + matriz de testes T-01 a T-19 no CI |
| RT-02 | Exposição da `service_role` | Crítico | Somente em `src/server/audit/audit-logger.ts` com `server-only`; variável sem `NEXT_PUBLIC_`; revisão de bundle no CI |
| RT-03 | Falha no trigger de provisionamento gerar erro opaco | Médio | Mapeamento para ER-10; Sentry com detalhe; teste pgTAP de atomicidade; retry do usuário |
| RT-04 | Dependência de e-mail do Supabase (limites/entregabilidade) | Médio | Ambiente local com Inbucket; SMTP personalizado antes de produção; monitoramento; mensagem ER-07 |
| RT-05 | Confirmação de e-mail no cadastro alterar UX esperada | Médio | Validação com PO (V-01); tela de verificação clara; alternativa documentada |
| RT-06 | Trigger em `auth.users` sensível a mudanças do Supabase | Médio | Padrão oficial; testes no CI; `search_path=''`; monitoramento |
| RT-07 | Duplicidade de condomínio com variações de caixa/espaço | Baixo | Índice único funcional `lower(btrim(name))`; normalização e mapeamento `23505` |
| RT-08 | Contas não confirmadas acumuladas com organização criada | Médio (LGPD/custo) | Política de retenção/expurgo antes de produção (V-07); monitoramento |
| RT-09 | Auditoria de eventos de sessão falhar silenciosamente | Médio | Sentry `audit_write_failed`; logs estruturados; eventos de dados atômicos por trigger |
| RT-10 | Sentry registrar PII/segredos | Médio | `beforeSend` com scrubbing; revisão de eventos; proibição de e-mail/senha em metadata |
| RT-11 | Usuário com múltiplas organizações sem seletor | Baixo (não ocorre neste incremento) | Modelo suporta; `getAuthContext` determinístico + aviso; seletor em incremento futuro |
| RT-12 | Mudanças de API do Next.js (cookies assíncronos, `proxy.ts`) | Baixo | Versão fixada no scaffold; decisão registrada no PR |
| RT-13 | CI lento/instável com Supabase local + Playwright | Baixo | Versão fixa da CLI; health check; retries controlados |
| RT-14 | `.gitignore` vazio / segredos versionados (RI-08) | Alto | Preencher `.gitignore` na E0 antes de qualquer código; `.env.example` apenas com placeholders; revisão de PR |
| RT-15 | Retenção/exclusão LGPD pendente (DEP-10) | Alto (antes de produção) | Coleta mínima desde já; bloqueia apenas produção, não o desenvolvimento local |

### 11.2 Pontos que precisam de validação do Product Owner / PM

| ID | Ponto | Recomendação do Engineer | Classificação | Bloqueia início da implementação? |
|---|---|---|---|---|
| V-01 | Confirmação de e-mail no cadastro (D-02 não detalha) | **Habilitar** confirmação de e-mail; tela `/cadastro/verifique-email`; login somente após confirmação | Produto (PO) | Não bloqueia scaffold/banco; define o fluxo de UX do cadastro |
| V-02 | Política de senha (ER-02 pede detalhamento) | Mínimo 8 caracteres com minúscula, maiúscula e dígito; sem símbolo obrigatório; proteção de senhas vazadas se disponível | Produto/técnico (PO) | Não (proposta padrão já definida) |
| V-03 | Alteração de e-mail: confirmação simples ou nos dois endereços | **Secure Email Change** (confirmação no e-mail antigo e no novo) | Produto/técnico (PO) | Não (recomendação padrão) |
| V-04 | Derivação do nome inicial da organização (D-01) | Nome = `full_name` do síndico; fallback prefixo do e-mail | Produto (PO) | Não |
| V-05 | Limites de campos (não definidos no PRD) | `full_name` 150, nome do condomínio 150, endereço 500 caracteres | Técnico (PO valida) | Não |
| V-06 | Provedor de SMTP para produção e remetente | Supabase padrão em dev/homologação; definir SMTP personalizado (ex.: provedor transacional) antes de produção | Infraestrutura/PO | Não bloqueia dev; **bloqueia produção** |
| V-07 | Retenção/exclusão de `audit_logs`, contas não confirmadas e dados pessoais (PRD §16.6, §16.5; DEP-10) | Definir política antes de produção | Produto/Jurídico (PO/PM) | Não bloqueia dev; **bloqueia produção** |
| V-08 | Conteúdo oficial do `AGENTS.md` (DEP-04) | PO/PM fornecerem o conteúdo; Engineer não altera o arquivo | Governança (PO/PM) | Recomenda-se resolver antes da implementação |
| V-09 | Provisionamento de contas/serviços: repositório privado GitHub + branch protection (D-04), projeto Supabase, projeto Vercel, projeto Sentry e credenciais | Engineer prepara checklist; criação/credenciais dependem de autorização e acesso do PO | Operacional/infraestrutura (PO) | Necessário para E6/homologação; banco local e código podem iniciar sem |
| V-10 | Escritas de `organization_members` bloqueadas para clientes neste incremento (apenas provisionamento) | Confirmar interpretação de D-03 (sem UI de convites/membros; modelo pronto) | Produto (PO) | Não |
| V-11 | Ausência de UI de leitura de auditoria neste incremento | RF-09 exige registro; leitura fica para depois | Produto (PO) | Não |
| V-12 | Versão do Next.js e nomenclatura `middleware.ts`/`proxy.ts` | Fixar versão estável na E1 e registrar no PR | Técnico (Engineer) | Não |
| V-13 | Deploy em produção e execução de migrations no Supabase remoto | Somente após autorização explícita do PO | Governança (PO) | **Bloqueia produção** |

---

## 12. Sequência de implementação (entregas pequenas e verificáveis)

Todas as entregas estão **PLANNED** (nenhuma foi iniciada). Cada entrega deve ser feita em branch curta (`feat/...`, `fix/...`, `docs/...`) e mergeada via Pull Request com descrição, impacto, testes e riscos (D-04).

| Entrega | Status | Escopo | Arquivos principais previstos | Verificação |
|---|---|---|---|---|
| **E0 — Governança técnica do repositório** | PARTIALLY_IMPLEMENTED | Preencher `.gitignore` e `README.md`; `.env.example`; PR template; renomear branch `master` → `main`; criar repositório privado GitHub e branch protection (requer autorização) | `.gitignore`, `README.md`, `.env.example`, `.github/pull_request_template.md`, config Git/GitHub | `git status` limpo; nenhum segredo; branch protection ativa |
| **E1 — Scaffold da aplicação** | TESTED | Next.js App Router + TS strict + Tailwind + shadcn/ui; ESLint/Prettier; configuração de testes; env validation; logger; layouts/erros básicos; home mínima | `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `components.json`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `src/app/{layout,globals.css,page,error,global-error,not-found}`, `src/lib/{env,logger,utils}.ts`, `src/components/ui/*` | lint, typecheck, unit e build verdes |
| **E2 — Banco, migrations, RLS e provisionamento** | PLANNED | 4 migrations; `config.toml`; funções/triggers; policies/grants; testes pgTAP | `supabase/config.toml`, `supabase/migrations/2026122800000{1..4}_*.sql`, `supabase/tests/database/0{1..4}_*.test.sql` | `supabase start`, `supabase db reset`, `supabase test db` verdes (ambiente local; **sem remoto/produção**) |
| **E3 — Autenticação e sessão** | PLANNED | Clientes Supabase; sessão/middleware; Zod de auth; erros; `getAuthContext`; módulo de auditoria; callback; telas/actions de cadastro, login, logout, recuperação e redefinição; verificação de e-mail | `src/lib/supabase/{browser,server,admin,session}.ts`, `src/lib/validation/auth.ts`, `src/lib/errors.ts`, `src/server/auth/*`, `src/server/audit/*`, `src/middleware.ts`/`proxy.ts`, `src/app/auth/callback/route.ts`, `src/app/(auth)/**`, `src/app/(app)/actions.ts`, `src/app/(app)/layout.tsx`, `src/app/(app)/painel/page.tsx`, `src/components/auth/*`, `src/components/layout/*`; testes unit/integração/E2E de auth | Testes de US-01, US-02, US-03, US-07 (auth) e verificação de eventos de auditoria |
| **E4 — Perfil** | PLANNED | Visualizar nome/e-mail; atualizar nome; alterar senha autenticado; alterar e-mail com confirmação; auditoria | `src/app/(app)/perfil/{page.tsx,actions.ts}`, `src/components/profile/*`, `src/lib/validation/profile.ts` (e ajustes de serviço/auditoria se necessário); testes | Testes de US-04 e auditoria; E2E com Inbucket (confirmação de e-mail) |
| **E5 — Condomínios** | PLANNED | Listar, criar, consultar detalhes e editar; validações; duplicidade; tratamento de acesso negado + auditoria; triggers de auditoria verificados | `src/app/(app)/condominios/{page.tsx,actions.ts,novo/page.tsx,[id]/page.tsx}`, `src/components/condominiums/*`, `src/lib/validation/condominium.ts`, `src/server/condominiums/service.ts`; testes | Testes de US-05, US-06, US-07 (condomínios) e matriz de isolamento T-01 a T-19 |
| **E6 — Observabilidade, segurança e homologação** | PLANNED | Sentry com scrubbing/source maps; logs estruturados finais; CI completo; testes de responsividade; verificação de bundle sem segredos; consultas de métricas; relatório de testes; README final | `instrumentation.ts`, `sentry.*.config.ts`, `.github/workflows/ci.yml`, ajustes finais, documentação de resultados | Pipeline CI completo verde; relatório de testes executados; validação do PO em ambiente de preview (autorização) |

**Observações sobre a sequência:**
- E0–E2 não dependem de credenciais de produção (apenas ambiente local/CI); E6 e qualquer uso de serviços remotos (GitHub push, Supabase remoto, Vercel, Sentry) dependem de autorização explícita do PO.
- Nenhum status pode ir além de `IN_PROGRESS`/`IMPLEMENTED`/`TESTED` conforme execução real; `TESTED` somente após testes executados e registrados.

---

## 13. Entregáveis e registro desta etapa de planejamento

- **Documentos criados (somente documentação técnica):**
  1. `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` (este documento)
  2. `docs/decisions/ADR-001_STACK_E_ARQUITETURA.md`
  3. `docs/decisions/ADR-002_MODELO_DE_DADOS_E_MIGRATIONS.md`
  4. `docs/decisions/ADR-003_PROVISIONAMENTO_ORGANIZACAO.md`
  5. `docs/decisions/ADR-004_RLS_ISOLAMENTO_MULTI_TENANT.md`
  6. `docs/decisions/ADR-005_AUTENTICACAO_SESSAO_E_PERFIL.md`
  7. `docs/decisions/ADR-006_AUDITORIA_E_OBSERVABILIDADE.md`
  8. `docs/decisions/ADR-007_TESTES_E_CI.md`
- **Não realizado (por regra):** nenhum código de aplicação criado; `src/` permanece vazio; nenhuma dependência instalada; nenhuma migration executada; nenhum deploy, commit ou push; `docs/product/*`, `workspace/*` e `AGENTS.md` não foram alterados.

### Critérios para autorização de implementação

1. Product Owner valida o planejamento técnico e as ADRs 001–007 (ou solicita ajustes).
2. Product Owner decide os pontos V-01 a V-13 aplicáveis ao início da implementação (mínimo: V-01, V-02, V-03, V-08, V-09).
3. Product Owner autoriza explicitamente o início da Etapa 3 (implementação), começando por E0/E1.
