# ADR-007 — Estratégia de testes e CI

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1
**Referências:** `engineer.md` §4 (Etapa 4), §6; RNF-01, RNF-03, RNF-04, RNF-06; US-01 a US-07; DEP-11; D-04

## Contexto

Os critérios de aceite do Incremento 1 incluem fluxos de autenticação, perfil, CRUD de condomínios, auditoria e isolamento multi-tenant. O PRD §12.12 e os requisitos tornam os testes de segurança/isolamento multi-tenant condição de aceite. Nenhuma ferramenta está instalada ainda; a instalação ocorre somente após autorização do PO (Etapa 3).

## Decisão

### 1. Ferramentas propostas (não instaladas)

| Camada | Ferramenta | Uso |
|---|---|---|
| Unitário | Vitest | Esquemas Zod, mapeamento de erros, `safeRedirectPath`, logger, helpers |
| Componentes | Vitest + React Testing Library + jsdom + `@testing-library/user-event` | Formulários, mensagens de validação, estados de erro/sucesso |
| Banco (RLS, triggers, constraints) | pgTAP via Supabase CLI (`supabase test db`) | Políticas RLS, atomicidade do provisionamento, unicidade, grants |
| Integração | Vitest + `@supabase/supabase-js` contra Supabase local | Clientes anon/autenticado reais, isolamento entre tenants, CRUD com RLS |
| E2E | Playwright (Chromium; viewport mobile em smoke) | Fluxos completos de usuário, captura de e-mails via Inbucket/Mailpit local |
| Lint/format/tipos | ESLint, Prettier, `tsc --noEmit` | Qualidade e tipagem estrita |
| CI | GitHub Actions | Execução obrigatória em Pull Requests para `main` (D-04) |

- Sem testes contra ambiente de produção; todos os testes usam Supabase local (Docker) em dev e CI.
- Sem serviço de cobertura externo; relatório de cobertura local/CI (meta inicial a definir na implementação; prioridade em caminhos de segurança).

### 2. Estratégia por nível

#### 2.1 Testes unitários (Vitest)
- Esquemas Zod: e-mail, política de senha, confirmação de senha, `full_name` (trim/limites), condomínio (nome obrigatório, limite, endereço opcional/limite), `safeRedirectPath`.
- Mapeamento de erros: códigos Supabase/Postgres (`23505`, `42501`, `23514`, erros de auth, timeout) → mensagens ER-01 a ER-10 (sem vazamento de detalhes).
- Logger: formato JSON, ausência de campos proibidos.
- `getAuthContext`/`requireOrgRole` com clientes simulados (sem banco).
- Componentes: exibição de erros de campo, estados de carregamento/erro, acessibilidade básica de formulários.

#### 2.2 Testes de banco (pgTAP, `supabase test db`)
- **Provisionamento (ADR-003)**: inserir usuário em `auth.users` → exatamente 1 `public.users`, 1 `organizations`, 1 `organization_members` com `role='owner'`, 1 `audit_logs` `auth.signup`; nome da organização derivado; fallback de nome.
- **Falha no provisionamento (ER-10)**: dentro de transação de teste, forçar erro em `organization_members`/`organizations`; inserir `auth.users`; afirmar falha e ausência de linhas em todas as tabelas; rollback.
- **Atomicidade de auditoria**: `INSERT`/`UPDATE` em `condominiums` gera `condominium.created`/`condominium.updated` com ator (`auth.uid()` simulado) e organização.
- **Constraints**: nome de condomínio duplicado na mesma organização (incluindo variação de caixa/espaços) falha com `23505`; mesmo nome em outra organização permitido; membership duplicada falha com `23505`; nome em branco falha; papel inválido falha.
- **RLS** (simulando `role authenticated`/`anon` e `request.jwt.claims`): matriz completa da ADR-004 — owner/member de A x dados de B; member não atualiza organização; member não vê membership de outro; usuário não vê/edita `public.users` de outro; `anon` sem acesso; `authenticated` sem acesso a `audit_logs`; sem INSERT/DELETE em `condominiums` (DELETE negado); impossibilidade de alterar `organization_id`/`created_by`.
- **Email sync**: `UPDATE auth.users SET email=...` (após confirmação simulada) atualiza `public.users.email` e registra `profile.email_changed`.

#### 2.3 Testes de integração (Vitest + Supabase local)
- Criar usuários reais via Admin API (service_role) em organizações distintas e membros adicionais via SQL de teste (respeitando o provisionamento).
- Validar via `supabase-js` com JWT de usuário: listagem filtrada por RLS; tentativa de leitura/edição de condomínio de outra organização retorna vazio/erro; inserção com `organization_id` alheio falha; `service_role` somente em código de teste para setup/limpeza.
- Fluxos de Server Actions (quando invocáveis isoladamente) ou serviços de servidor com cookies mockados.
- Tratamento de indisponibilidade: mock de `fetch` do Supabase para timeout/5xx → mensagem ER-07/ER-04 e ausência de sessão/dados.

#### 2.4 Testes E2E (Playwright)
- Cadastro válido → (confirmação de e-mail via Inbucket, se habilitada) → login → painel; organização inicial criada (verificar nome exibido).
- Cadastro com e-mail existente → mensagem genérica sem dados da conta.
- Cadastro inválido → erros de campo; nenhuma conta criada.
- Login inválido → mensagem genérica; sem sessão.
- Acesso a rota protegida sem sessão → redirecionamento para login; sem dados.
- Logout → rotas protegidas bloqueadas.
- Recuperação de senha: solicitar (mensagem genérica) → capturar e-mail no Inbucket → link → definir nova senha → login com nova senha; token inválido/expirado → mensagem ER-06 e link para novo envio.
- Perfil: visualizar nome/e-mail; atualizar nome; validação inválida; alterar senha com senha atual correta/incorreta; alterar e-mail com confirmação (Inbucket) e verificar que o e-mail antigo permanece até confirmação; login com novo e-mail somente após confirmação.
- Condomínios: criar, listar, consultar detalhes, editar, validação de nome vazio, duplicidade (incluindo caixa diferente), isolamento visual entre organizações (usuário de B não vê A; acesso direto por URL a id de A → página de não encontrado).
- Responsividade (RNF-03): smoke em viewport mobile (formulários e listas utilizáveis, sem overflow horizontal crítico).

### 3. Matriz de testes de isolamento multi-tenant (obrigatória)

| # | Ator | Operação | Esperado |
|---|---|---|---|
| T-01 | anon | SELECT em `condominiums`, `organizations`, `organization_members`, `users`, `audit_logs` | negado/sem linhas |
| T-02 | owner A | SELECT condomínios | apenas organização A |
| T-03 | member A | SELECT condomínios | apenas organização A |
| T-04 | owner A / member A | SELECT condomínio de B por id | 0 linhas |
| T-05 | owner A / member A | UPDATE condomínio de B por id | 0 linhas / negado |
| T-06 | owner A / member A | INSERT condomínio com `organization_id` de B | negado (RLS `42501`) |
| T-07 | owner A / member A | UPDATE `organization_id` de condomínio de A | negado (sem grant de coluna) |
| T-08 | owner A | INSERT/UPDATE condomínio em A | permitido |
| T-09 | member A | INSERT/UPDATE condomínio em A | permitido (D-03) |
| T-10 | member A | UPDATE `organizations.name` de A | 0 linhas / negado; tentativa auditada na aplicação |
| T-11 | owner A | UPDATE `organizations.name` de A | permitido (policy) |
| T-12 | member A / owner A | INSERT/UPDATE/DELETE `organization_members` | negado |
| T-13 | member A | SELECT `organization_members` | apenas próprios vínculos |
| T-14 | usuário A | SELECT/UPDATE `public.users` de B | 0 linhas / negado |
| T-15 | usuário A | UPDATE `public.users.email` | negado (sem grant de coluna) |
| T-16 | authenticated | SELECT/INSERT/UPDATE/DELETE `audit_logs` | negado |
| T-17 | authenticated | DELETE `condominiums` | negado (sem policy/grant) |
| T-18 | owner/member A | acesso via URL a `/condominios/[id-de-B]` | página de não encontrado + `security.access_denied` |
| T-19 | member A | operação restrita a owner (helper/serviço) | negado + `security.role_denied` |

### 4. CI (GitHub Actions)

Workflow `.github/workflows/ci.yml` em `pull_request` para `main` e `push` em `main`:

1. `npm ci` (ou gerenciador escolhido no scaffold; fixar lockfile).
2. `lint`, `typecheck`, `test:unit`.
3. Subir Supabase local (`supabase/setup-cli`, `supabase start`), aplicar migrations (`supabase db reset`), rodar `supabase test db` (pgTAP).
4. Testes de integração com variáveis do `supabase status`.
5. `build` (com variáveis locais) e E2E Playwright (`next start` contra Supabase local).
6. Upload de artefatos de falha (relatórios Playwright, logs) quando houver falha.

- Branch protection em `main` (D-04): exigir PR, revisão, checks de CI verdes, sem push direto, histórico linear ou merge commit conforme configuração do repositório; secrets somente em GitHub Secrets/Vercel Environment Variables.
- Status de entrega: só marcar `TESTED` após execução real dos testes aplicáveis com resultados registrados (`engineer.md` §4, §11).

### 5. Dados e limpeza

- Testes criam usuários/condomínios próprios com identificadores únicos e limpam ao final (via `service_role` em ambiente local/CI) ou usam banco recém-resetado por execução.
- Nenhum dado real ou credencial de produção em testes/CI.
- Fixtures determinísticas sem PII real.

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Vitest + RTL + Playwright + pgTAP + Supabase local | Cobertura de UI, integração real e RLS no banco; alinhado ao ecossistema | Requer Docker no CI/dev | **Adotada** |
| Testes E2E com Cypress | Maduro | Playwright já cobre Chromium e viewport mobile com boa integração | Rejeitada |
| Testes de RLS apenas via integração JS | Menos ferramentas | Não valida grants/constraints/triggers diretamente; mais lento | Rejeitada como única camada |
| Jest | Popular | Vitest é mais simples com TS/ESM no Next | Rejeitada |

## Consequências

- CI mais longo (Supabase local + Playwright), porém com garantia real de isolamento multi-tenant e dos critérios de aceite.
- Ferramentas de teste entram apenas na Etapa 3 (após autorização), como devDependencies.
- Testes de banco evoluem junto com cada migration futura.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Testes de RLS incompletos darem falsa segurança | Matriz T-01 a T-19 obrigatória; revisão de PR; novos cenários ao adicionar tabelas |
| Instabilidade do Supabase local no CI | Versão fixa da CLI; `supabase start` com health check; retries controlados |
| E-mails em E2E | Inbucket/Mailpit local; sem envio real |
| Testes não executados serem declarados aprovados | Regra do `engineer.md`: registrar somente resultados executados |
