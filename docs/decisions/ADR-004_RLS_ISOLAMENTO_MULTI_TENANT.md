# ADR-004 — Isolamento multi-tenant, RLS, grants e funções auxiliares

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1
**Referências:** RF-08; RNF-01, RNF-07; RN-04, RN-06; US-06; ER-05, ER-09; D-03; `engineer.md` §6; RI-02, RI-03, RI-06

## Contexto

O sistema é multi-tenant por organização. Condomínios pertencem a uma organização e o acesso é concedido por associação (`organization_members`) com papel `owner` ou `member`. O isolamento precisa valer tanto na aplicação quanto no banco (RLS), impedindo acesso cruzado mesmo que o cliente chame a API do Supabase diretamente com seu JWT. Nunca desabilitar RLS (`engineer.md` §6).

## Decisão

### 1. Princípios

1. **Default deny**: toda tabela tem RLS habilitada; sem policy aplicável, a operação é negada. `anon` não recebe nenhum privilégio nas tabelas do domínio.
2. **Defesa em profundidade**: middleware/proxy (redirecionamento), layout/Server Actions (validação de sessão e vínculo) e RLS (última barreira no banco).
3. **Identificador de tenant nunca é confiado ao cliente**: em criação, `organization_id` é derivado do contexto autenticado; em leitura/edição, a consulta é escopada por `id` + `organization_id` do contexto, além da RLS.
4. **`service_role` somente no servidor** (`import 'server-only'`), apenas para auditoria de eventos de sessão/segurança; operações de negócio usam o cliente user-scoped.
5. **Storage não se aplica** neste incremento (sem buckets/arquivos). Nenhuma policy de `storage.objects` é criada.
6. **Privilégios explícitos**: além da RLS, revogar privilégios amplos padrão do Supabase em `public` para `anon` e `authenticated` e conceder apenas o necessário (incluindo grants por coluna em UPDATE/INSERT).

### 2. Funções auxiliares (helpers)

```sql
create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_org_owner(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  );
$$;
```

- `SECURITY DEFINER` evita recursão de policy ao consultar `organization_members` dentro de policies de outras tabelas.
- `STABLE` permite cache por statement; índice `organization_members (organization_id, user_id)` e `user_id` dão suporte.
- `auth.uid()` nulo (anônimo ou sem JWT) resulta em `false`.
- `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon; GRANT EXECUTE ... TO authenticated;`.
- Nas policies, usar `(select auth.uid())` para avaliação estável por statement (recomendação de performance do Supabase).

### 3. Policies

```sql
alter table public.users enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.condominiums enable row level security;
alter table public.audit_logs enable row level security;

-- users: cada usuário vê e atualiza apenas o próprio perfil
create policy users_select_own on public.users
  for select to authenticated
  using (id = (select auth.uid()));

create policy users_update_own on public.users
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- organizations: membros leem; somente owner atualiza
create policy organizations_select_member on public.organizations
  for select to authenticated
  using (public.is_org_member(id));

create policy organizations_update_owner on public.organizations
  for update to authenticated
  using (public.is_org_owner(id))
  with check (public.is_org_owner(id));

-- organization_members: usuário lê apenas os próprios vínculos; sem escrita para clientes
create policy organization_members_select_own on public.organization_members
  for select to authenticated
  using (user_id = (select auth.uid()));

-- condominiums: owner e member leem, criam e editam condomínios da própria organização; sem DELETE
create policy condominiums_select_member on public.condominiums
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy condominiums_insert_member on public.condominiums
  for insert to authenticated
  with check (public.is_org_member(organization_id));

create policy condominiums_update_member on public.condominiums
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

-- audit_logs: NENHUMA policy para anon/authenticated (default deny).
-- Escrita apenas por triggers/funções SECURITY DEFINER (owner postgres) e service_role.
```

- `organizations` não tem policy de INSERT/DELETE; `organization_members` não tem INSERT/UPDATE/DELETE; `condominiums` não tem DELETE (RN-09); `users` não tem INSERT/DELETE.
- `audit_logs` não tem policy de SELECT para `authenticated` (sem UI de auditoria neste incremento).

### 4. Grants (privilégios mínimos)

Aplicado na migration de privilégios, após as policies (revogar antes de conceder):

| Tabela/objeto | `anon` | `authenticated` | `service_role` |
|---|---|---|---|
| `public.users` | nenhum | `SELECT`; `UPDATE (full_name)` | privilégios padrão do servidor (usado apenas para auditoria/serviços) |
| `public.organizations` | nenhum | `SELECT`; `UPDATE (name)` | idem |
| `public.organization_members` | nenhum | `SELECT` | idem |
| `public.condominiums` | nenhum | `SELECT`; `INSERT (organization_id, name, address)`; `UPDATE (name, address)` | idem |
| `public.audit_logs` | nenhum | nenhum | `SELECT`, `INSERT`; **sem** `UPDATE`/`DELETE` (append-only) |
| Helpers `is_org_member`/`is_org_owner` | sem EXECUTE | `EXECUTE` | `EXECUTE` |
| Funções de trigger | sem EXECUTE (trigger executa no contexto do owner) | sem EXECUTE | sem EXECUTE |

- Como `id`, `created_at`, `updated_at`, `created_by`, `organization_id` não têm grant de UPDATE, o cliente não consegue mover um condomínio entre organizações nem forjar `created_by`/`id` no INSERT (defaults são aplicados pelo banco; `created_by` usa `auth.uid()`).
- `service_role` possui `BYPASSRLS` no Supabase; por isso a restrição de UPDATE/DELETE em `audit_logs` é feita por privilégio explícito.

### 5. Matriz de acesso (owner x member)

| Recurso / operação | `anon` | `member` | `owner` | `service_role` (servidor) |
|---|---|---|---|---|
| Ver próprio perfil (`users` SELECT) | — | próprio | próprio | sim |
| Atualizar próprio nome (`users.full_name`) | — | próprio | próprio | sim |
| Ver organização (`organizations` SELECT) | — | própria(s) | própria(s) | sim |
| Atualizar organização (`organizations.name`) | — | **negado** | própria | sim |
| Ver vínculos (`organization_members` SELECT) | — | próprios | próprios | sim |
| Gerenciar membros (INSERT/UPDATE/DELETE) | — | negado | negado (sem UI; apenas provisionamento) | via trigger/função |
| Listar/ver condomínios da própria organização | — | sim | sim | sim |
| Criar condomínio na própria organização | — | sim | sim | sim |
| Editar condomínio da própria organização | — | sim | sim | sim |
| Excluir condomínio | — | negado | negado | — (não previsto) |
| Acessar condomínio de outra organização | — | negado (RLS) | negado (RLS) | sim (não usado em negócio) |
| Ler `audit_logs` | — | negado | negado | sim |
| Escrever `audit_logs` | — | negado | negado | INSERT via triggers/funções e service_role |

### 6. Tratamento de tentativas negadas e auditoria

- A RLS bloqueia diretamente (`42501`) ou retorna conjunto vazio. A aplicação trata como “não encontrado” genérico (sem revelar existência de recurso de outro tenant) e registra `security.access_denied` via `service_role`.
- Operações restritas a `owner` verificadas na aplicação com `requireOrgRole(orgId, ['owner'])` registram `security.role_denied` e retornam erro genérico.
- Quando o usuário chama a API do Supabase diretamente e é bloqueado pela RLS, não há evento de aplicação; a RLS garante a negação e os logs do Postgres/Supabase registram o erro (limitação documentada).

### 7. Como testar RLS

1. **pgTAP (`supabase test db`)**: em transações controladas, simular requisições com:
   ```sql
   set local role authenticated;
   set local request.jwt.claims = '{"sub":"<user-uuid>","role":"authenticated"}';
   ```
   e verificar `SELECT`/`INSERT`/`UPDATE` por papel e por tenant; `throws_ok` para escritas proibidas; `results_eq` para visibilidade; `set local role anon` para confirmar negação.
2. **Testes de integração (Vitest + `@supabase/supabase-js`)** contra Supabase local: dois usuários reais (JWT via `signInWithPassword`) de organizações distintas; tentar ler/atualizar/criar com `organization_id` do outro; confirmar 0 linhas/erro; tentar acessar `audit_logs`, alterar próprio `email`, alterar `organization_id` de condomínio; confirmar negação.
3. **Testes E2E (Playwright)**: fluxo funcional por papel e tentativa de acesso direto por URL de condomínio de outra organização (deve resultar em página de não encontrado + auditoria registrada).
4. **Automação**: todos os testes de isolamento são obrigatórios no CI em todo PR (ADR-007).

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| RLS + grants mínimos + helpers SECURITY DEFINER | Defesa em profundidade; isolamento no banco mesmo com acesso direto à API | Mais migrations/policies; exige testes dedicados | **Adotada** |
| Apenas serviços de servidor com `service_role` e filtros manuais por `organization_id` | Simples de escrever | Se a chave vazar ou um filtro faltar, há vazamento total; desabilita a proteção do banco | Rejeitada |
| Policies com `EXISTS` inline em `organization_members` | Menos funções | Risco de recursão de policy e pior performance | Rejeitada |
| `organization_members` com SELECT de toda a organização | Permitiria listar colegas | Não exigido neste incremento; exposição desnecessária | Rejeitada (apenas próprios vínculos) |

## Consequências

- Forte garantia de isolamento multi-tenant; qualquer nova tabela de tenant deverá seguir o mesmo padrão (RLS + helpers + grants + testes).
- Formulários e Server Actions não podem confiar em IDs de organização do cliente; camada `src/server` concentra essa validação.
- `service_role` fica restrita à auditoria; toda operação de condomínio/perfil usa RLS.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Policy permissiva por engano | Revisão no PR + testes negativos obrigatórios (pgTAP e integração) |
| Esquecimento de grant/revoke | Migration dedicada + teste anônimo/autenticado em `audit_logs` e `organization_members` |
| Recursão/perda de performance em policies | Helpers `STABLE SECURITY DEFINER` indexados; `(select auth.uid())` |
| `service_role` usada fora do módulo de auditoria | Módulo único com `import 'server-only'`; revisão de imports no PR; teste de bundle |
