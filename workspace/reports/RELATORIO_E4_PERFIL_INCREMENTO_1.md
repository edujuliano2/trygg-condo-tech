# Relatório de entrega — E3 (merge), governança de design e E4 (perfil) — Incremento 1

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 1 — Fundação
**Data:** 29/12/2026
**Responsável:** Engineer
**Referências:** `AGENTS.md` v1.0; `.opencode/agents/engineer.md` (inclui §5.1); ADR-009; plano técnico §12; ADR-005, ADR-006, ADR-007, ADR-008; `REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0 (US-04, RF-04, RN-08); D-06; V-02; V-03; autorizações do PO de 29/12/2026

## 1. Status das entregas

| Entrega | Status | Observação |
|---|---|---|
| **E3 — Autenticação e sessão** | TESTED (mantida) | PR #2 mergeado (squash) em `main`: commit `e6beccd`. |
| **Governança de design (ADR-009)** | Concluída | PR #3 mergeado (squash) em `main`: commit `d814986`; `.opencode/agents/engineer.md`, `AGENTS.md` e `docs/decisions/ADR-009_DIRETRIZ_DESIGN_INTERFACE_UI_UX.md` commitados exatamente como aprovados. |
| **E4 — Perfil** | **TESTED** | Implementada e verificada com `format:check`, `lint`, `typecheck`, 118 testes unitários/componentes e `build`. Limitações registradas em §6. PR **#4 aberto, sem merge**. |
| **E2 — Banco** | TESTED (anterior) | Sem novas migrations/DDL nesta entrega. |

## 2. Ações remotas executadas

1. **Merge do PR #2 (E3)** via API GitHub com credencial do Git Credential Manager (token nunca impresso): `merged=true`, commit squash em `main` **`e6beccd`**.
2. **Branch `docs/diretriz-design-engineer`** criada a partir da `main`; commitadas exatamente as 3 alterações do PM aprovadas pelo PO:
   - `.opencode/agents/engineer.md` (nova seção 5.1 — UI/UX, papel atualizado);
   - `AGENTS.md` (papel do Engineer inclui desenhar a interface);
   - `docs/decisions/ADR-009_DIRETRIZ_DESIGN_INTERFACE_UI_UX.md`.
   - **PR #3** criado e **mergeado (squash)** — commit em `main`: **`d814986`** (`docs(governanca): diretriz de design UI/UX do Engineer (ADR-009) (#3)`).
3. `main` local atualizada; branch **`feat/e4-perfil`** criada a partir de `d814986`. Commit E4: **`1ffb601`** (`feat(profile): perfil com nome, senha, e-mail e auditoria (E4)`).
4. **PR #4 aberto, sem merge (aguardando revisão do PO):** https://github.com/edujuliano2/trygg-condo-tech/pull/4

**Branch protection em `main`:** permanece ativa (PR obrigatório, histórico linear, `enforce_admins=true`, force push/delete bloqueados); PRs #2 e #3 foram integrados por squash, compatíveis com histórico linear.

## 3. E4 — O que foi implementado

### 3.1 Funcionalidades (US-04 / D-06 / ADR-005)

- **Visualização do perfil (`/perfil`):** rota protegida (sob shell `(app)`, que revalida `getAuthContext`), com `getAuthContext("/perfil")` + `getProfileForUser` (SELECT do próprio `public.users` via cliente user-scoped/RLS). Exibe nome e e-mail (card “Dados da conta”), nunca senha/credenciais. Corrige o atalho do painel/header que retornava 404.
- **Atualizar nome (`updateNameAction`):** Zod (`trim`, 1–150), `UPDATE public.users SET full_name = ...` via RLS + grant de coluna (`UPDATE (full_name)`); auditoria `profile.name_updated` (ator, organização, recurso `user`, metadata `{}`); `revalidatePath("/perfil")`; mensagem de sucesso “Nome atualizado com sucesso.”.
- **Alterar senha autenticado (`changePasswordAction`):** campos `currentPassword`, `newPassword`, `confirmPassword`; validação V-02 (mín. 8, maiúscula, minúscula, dígito), confirmação e nova senha diferente da atual; **reautenticação** via `signInWithPassword({ email, password: currentPassword })`; falha de senha atual → erro de campo “Senha atual incorreta.” (sem detalhes); sucesso → `updateUser({ password })`; auditoria `auth.password_changed`; mensagem “Senha alterada com sucesso.”. Falhas de Auth mapeadas para novos contextos `password_change` (incluindo precedência corrigida de `same_password` sobre mensagens genéricas com “password”).
- **Alterar e-mail com confirmação (`changeEmailAction`):** campos `newEmail`, `currentPassword`; validação de e-mail e e-mail diferente do atual; reautenticação com senha atual; `updateUser({ email: newEmail }, { emailRedirectTo: `${APP_URL}/auth/callback?next=/perfil` })` (fluxo PKCE já existente da E3; com Secure Email Change — V-03 — a confirmação ocorre nos dois endereços conforme configuração do Auth); e-mail antigo permanece ativo/visível até a confirmação; auditoria `profile.email_change_requested` com metadata `{}` (sem e-mail); `revalidatePath("/perfil")`; mensagem clara de que a alteração só será efetivada após confirmação. Quando o GoTrue expõe `user.new_email` após a solicitação, a página exibe aviso de alteração pendente (card “Dados da conta” e formulário). Após confirmação, o trigger `handle_user_email_updated` (E2) sincroniza `public.users.email` e registra `profile.email_changed` sem armazenar o e-mail.
- **Mapeamento de erros (`src/lib/errors.ts`):** novos contextos `password_change` e `email_change` (senha fraca/igual, `email_exists` sem enumeração → “Não foi possível usar este e-mail.”, e-mail inválido, 401 → `UNAUTHENTICATED`, 5xx → `SERVICE_UNAVAILABLE`); corrigida a ordem de verificação de `same_password` no contexto `password_reset`.
- **Serviço (`src/server/profile/service.ts`, server-only):** `getProfileForUser` (retorna `null` se ausente/formato inválido; erro de consulta → `AppError(SERVICE_UNAVAILABLE)` com log interno) e `updateProfileName` (retorna `false` se nenhuma linha atualizada; erro → `AppError` mapeado; log interno).
- **Auditoria:** `profile.name_updated`, `auth.password_changed`, `profile.email_change_requested` via `writeAuditLog` (cliente `service_role`, server-only, falha não reverte operação e gera log/Sentry `audit_write_failed`); `profile.email_changed` permanece atômico via trigger do banco (E2).

### 3.2 Decisões de design (ADR-009 / `engineer.md` §5.1)

- **Paleta/tokens:** mantidos os tokens neutros/profissionais já definidos em `src/app/globals.css` (variáveis CSS `oklch` + `@theme inline`: `background`, `foreground`, `card`, `muted`, `primary`, `destructive`, `border`, `input`, `ring`, raio `--radius`); nenhum valor mágico novo de cor/tipografia; sem white-label (Fase 7).
- **Tipografia/layout:** tipografia do sistema (herdada do layout raiz); hierarquia `h1` (`text-2xl font-semibold tracking-tight`) + descrição `text-sm text-muted-foreground`; conteúdo em coluna com `max-w-3xl`, cards empilhados no mobile e formulários de e-mail/senha lado a lado em `lg:grid-cols-2` (mobile-first).
- **Consistência/reuso:** shell existente (`(app)/layout.tsx` + `Header`/`UserMenu`), `Card`, `Input`, `Label`, `Button`, `Alert` de `src/components/ui/*`; nenhuma biblioteca de UI/animação adicionada; nenhum componente duplicado fora de `src/components/profile/*`.
- **Estados:** carregamento via `src/app/(app)/perfil/loading.tsx` (skeleton com `animate-pulse`, `aria-busy`, texto `sr-only`); erro de carregamento com card “Não foi possível carregar seu perfil”, mensagem pt-BR e ação “Tentar novamente”; estado vazio não se aplica (perfil possui nome/e-mail obrigatórios por schema); sucesso/erro/submetendo em cada formulário (Alert, botão desabilitado, textos “Salvando.../Enviando...”).
- **Acessibilidade (WCAG 2.1 AA como referência técnica):** HTML semântico (`main`, `h1`, `dl/dt/dd`, `form`, `label` associado via `htmlFor`/`id`), `aria-invalid`, `aria-describedby` para erros/textos auxiliares, foco visível pelos tokens `ring`, `Alert` com `role="alert"`, dicas de política de senha e `autoComplete` adequado (`name`, `email`, `current-password`, `new-password`).
- **Formulários/UX:** validação inline em pt-BR (cliente via RHF + Zod e servidor via Zod), foco no primeiro campo inválido (cliente e erros de servidor via `setFocus`), prevenção de duplo envio (`isSubmitting` + estado `isLocked`), bloqueio de e-mail igual ao atual no cliente e no servidor, mensagens que orientam o próximo passo sem vazar detalhes internos.

### 3.3 Arquivos criados/modificados

**Criados:**
- `src/app/(app)/perfil/actions.ts`
- `src/app/(app)/perfil/page.tsx`
- `src/app/(app)/perfil/loading.tsx`
- `src/components/profile/name-form.tsx`
- `src/components/profile/password-form.tsx`
- `src/components/profile/email-form.tsx`
- `src/lib/validation/profile.ts`
- `src/server/profile/service.ts`
- `tests/unit/validation-profile.test.ts`
- `tests/unit/profile-service.test.ts`
- `tests/unit/profile-actions.test.ts`
- `tests/unit/profile-forms.test.tsx`
- `workspace/reports/RELATORIO_E4_PERFIL_INCREMENTO_1.md` (este relatório)

**Modificados:**
- `src/lib/errors.ts` — contextos `password_change`/`email_change` e correção de precedência `same_password`.
- `tests/unit/errors.test.ts` — testes dos novos mapeamentos.
- `tests/unit/auth-actions.test.ts` — apenas formatação (Prettier).
- `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` — somente status da E4 na tabela §12 (`PLANNED` → `TESTED`); E3 mantida `TESTED`.

**Dependências:** **nenhuma nova** (reutilizados os pacotes fixados na E1). **Banco:** nenhuma alteração de schema/migration/DDL nesta entrega. **Não alterados:** PRD, requisitos aprovados, ADRs, `workspace/approvals/*` existentes, `AGENTS.md` e `engineer.md` (conteúdo aprovado).

## 4. Verificações executadas (resultados reais)

Ambiente: Windows, Node `v24.19.0`, npm `11.17.0`.

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** — “All matched files use Prettier code style!” |
| `npm run lint` | **Sucesso** — 0 erros, 0 warnings |
| `npm run typecheck` (`tsc --noEmit`) | **Sucesso** — sem erros |
| `npm run test:unit` (`vitest run`) | **Sucesso** — **14 arquivos, 118 testes aprovados** (0 falhas), ~24,5 s |
| `npm run build` (`next build`, Next 16.5.3/Turbopack) | **Sucesso** — rota **`/perfil`** dinâmica incluída; demais rotas mantidas; `Proxy (Middleware)` detectado |

### 4.1 Cobertura dos testes adicionados (E4)

- `validation-profile.test.ts`: `updateNameSchema` (trim, vazio, 150/151); `changePasswordSchema` (senha atual obrigatória, política V-02, confirmação, nova ≠ atual); `changeEmailSchema` (e-mail normalizado/válido e senha atual).
- `profile-service.test.ts`: `getProfileForUser` (sucesso, ausente, formato inválido, erro → `SERVICE_UNAVAILABLE` sem vazar detalhes); `updateProfileName` (update apenas de `full_name` no próprio id, `false` sem linha, erro 42501 → `FORBIDDEN`).
- `profile-actions.test.ts`: `updateNameAction` (validação, sem sessão, sucesso + auditoria `profile.name_updated` + `revalidatePath`, não persistido → erro genérico + Sentry, erro de serviço sem expor detalhes); `changePasswordAction` (validação, reautenticação falha → campo “Senha atual incorreta.”, falha de rede, senha fraca → campo, `same_password` com mensagem contendo “password”, sucesso com `signInWithPassword` + `updateUser` + auditoria `auth.password_changed`); `changeEmailAction` (validação, mesmo e-mail, reautenticação falha, `email_exists` → mensagem genérica sem enumeração, sucesso com `updateUser({ email }, { emailRedirectTo })` + auditoria `profile.email_change_requested` sem e-mail + `revalidatePath`).
- `profile-forms.test.tsx` (jsdom/RTL): `NameForm` (label associado, validação inline de nome vazio com `aria-invalid`, envio e feedback de sucesso + refresh); `EmailForm` (e-mail atual/pendente visíveis, bloqueio de e-mail igual ao atual sem chamar a ação); `PasswordForm` (dica de política e validação inline de confirmação).
- `errors.test.ts`: novos mapeamentos `password_change`/`email_change` e precedência de `same_password` (inclusive em `password_reset`).
- Testes das entregas anteriores permanecem verdes — total **118**.

### 4.2 Verificação de banco / MCP `supabase-condo`

- **MCP `supabase-condo` indisponível no catálogo desta sessão.** A busca de ferramentas retornou apenas `tools.supabase.*` (ferramentas de gerenciamento remoto de projetos Supabase), que **não** são o MCP `supabase-condo` exigido pelo ADR-008 e **não foram utilizadas**.
- Conforme instrução, **nenhuma operação de banco foi executada** (não houve `execute_sql`, DDL/DML ou introspecção fora do MCP). A verificação SQL de integração da E4 (por exemplo, `UPDATE users.full_name` sob RLS/grant e `SELECT` do próprio perfil em transação com rollback) **não foi executada nesta rodada** e fica registrada como pendência para reexecução quando o MCP estiver disponível no catálogo.
- Permanecem válidas as verificações da E2/E3 já registradas: RLS/grants de `public.users` (`SELECT` próprio; `UPDATE (full_name)`; sem `UPDATE(email)`), trigger `handle_user_email_updated` (sincronização de e-mail + `profile.email_changed` sem e-mail) e `writeAuditLog` via `service_role` (`INSERT` permitido; `UPDATE`/`DELETE` negados).

## 5. Limitações e pendências para o PO

1. **Configuração do Supabase Auth (V-01/V-02/V-03) continua não aplicada:** o ambiente/API Auth não está acessível a partir do host e o MCP de banco não expõe configuração de Auth. Para o fluxo pleno de alteração de e-mail e login em homologação/produção, o PO precisa habilitar no projeto Supabase: confirmação de e-mail, política de senha (`minimum_password_length=8`, `password_requirements=lower_upper_letters_digits`), **Secure Email Change** (confirmação nos dois endereços — V-03), `site_url` e redirect URLs incluindo `APP_URL/auth/callback` (e `http://localhost:3000/auth/callback` em dev), além de SMTP personalizado antes de produção (V-06).
2. **E2E Playwright e validação visual em navegador não executados:** não há navegadores Playwright/Inbucket disponíveis e a API Supabase Auth (`http://localhost:8000/auth/v1`) não responde a partir do host, impedindo sessão autenticada real. A validação visual/responsividade (360px/768px/1280px), navegação por teclado e foco **não pôde ser comprovada em navegador**; como evidência técnica foram executados testes de componentes em jsdom (labels, `aria-invalid`, mensagens inline, feedback de sucesso) e build de produção. Registrar como limitação até ambiente de homologação acessível.
3. **Verificação de integração SQL via MCP não executada nesta rodada** (MCP ausente do catálogo — §4.2). Nenhuma operação alternativa fora do MCP foi feita (ADR-008).
4. **E-mail pendente:** o aviso de alteração pendente depende de `user.new_email` retornado pelo GoTrue após a solicitação; caso o provedor não exponha esse campo no ambiente, a confirmação é comunicada pela mensagem de sucesso e pelos e-mails enviados, mantendo o e-mail antigo visível até a confirmação.
5. **Sentry:** `captureException` já é chamado nas ações de perfil com tag `feature: profile`; inicialização/scrubbing/source maps continuam para a E6.
6. **Rotas E5:** o atalho `/condominios` do painel/header ainda retornará 404 até a E5.
7. **PR #4 não mergeado** (aguarda revisão/autorização do PO); sem deploy.
8. **`list_tables`/`list_extensions` do MCP** continuam com falha de autenticação do `supabase_read_only_user` quando o MCP estiver disponível (usar `execute_sql`).

## 6. Próximos passos

1. PO revisar e autorizar o merge do **PR #4**.
2. PO disponibilizar o MCP `supabase-condo` no catálogo e o ambiente Supabase Auth acessível para: reexecutar verificação SQL da E4, aplicar V-01/V-02/V-03 e executar E2E/homologação.
3. Após merge da E4: **E5 — Condomínios** (listar, criar, detalhar, editar; isolamento multi-tenant + auditoria) e **E6 — Observabilidade, CI e homologação**.

---

**Fim do relatório.** PR #2 mergeado (`e6beccd`); governança de design mergeada (`d814986`); E4 `TESTED` (com limitações de ambiente: MCP ausente do catálogo, E2E/validação visual não executados e configuração de Auth pendente), PR #4 aberto sem merge.
