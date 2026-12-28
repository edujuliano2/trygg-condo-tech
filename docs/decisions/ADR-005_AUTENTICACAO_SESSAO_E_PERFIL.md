# ADR-005 — Autenticação, sessão, recuperação de senha e perfil (D-02 / D-06)

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1
**Referências:** D-02, D-06; RF-01 a RF-05; RN-01, RN-08; US-01 a US-04; ER-01 a ER-04, ER-06, ER-07; RNF-07; RI-04, RI-10

## Contexto

D-02 define autenticação por e-mail/senha via Supabase Auth (cadastro, login, logout, recuperação de senha; sem login social, magic link ou MFA). D-06 define o perfil: visualizar nome e e-mail, atualizar nome, alterar senha autenticado e alterar e-mail com confirmação (sem avatar, preferências ou exclusão de conta). RN-01 exige e-mail válido e único e política de senha de segurança a ser definida no planejamento técnico.

## Decisão

### 1. Sessão e cookies (Supabase SSR)

- `@supabase/ssr` com cookies `HttpOnly` (quando o serviço os define), `Secure` em produção, `SameSite=Lax`, gerenciados pelo helper de sessão (`src/lib/supabase/server.ts` e atualização no middleware/proxy).
- **Validação de identidade no servidor sempre com `supabase.auth.getUser()`** (valida o JWT junto ao Supabase Auth). Nunca usar `getSession()` como fonte de autorização em servidor.
- O middleware/proxy (`src/proxy.ts` em Next.js ≥ 16 ou `src/middleware.ts`) apenas:
  1. atualiza cookies de sessão;
  2. redireciona requisições não autenticadas em rotas protegidas para `/login?next=<caminho-relativo>`;
  3. redireciona usuários autenticados em `/login` e `/cadastro` para `/painel`.
  - O middleware/proxy não é a única barreira: o layout protegido (`src/app/(app)/layout.tsx`), cada página protegida e cada Server Action revalidam a sessão.
- Redirecionamento pós-login: `safeRedirectPath(next, '/painel')` aceita apenas caminhos relativos iniciados por `/` (rejeita `//`, URLs absolutas, `javascript:`) para evitar open redirect.
- Expiração/refresh de sessão: padrão do Supabase Auth (access token curto + refresh rotativo gerenciado pelo `@supabase/ssr`). Sessão inválida/expirada → `getUser()` retorna erro/nulo → redirecionamento para login (ER-04).

### 2. Política de senha (proposta técnica — sujeita a validação do PO)

- Mínimo de 8 caracteres, com pelo menos: 1 letra minúscula, 1 letra maiúscula e 1 número. Não obrigar símbolo (equilíbrio com NIST), mas permitir.
- Rejeitar senha igual ao e-mail ou ao nome completo; rejeitar senhas comuns/comprometidas se a proteção de senhas vazadas do Supabase estiver disponível no plano contratado (recomendado habilitar).
- Configuração no Supabase Auth (dashboard/`config.toml`): `minimum_password_length = 8`, `password_requirements = "lower_upper_letters_digits"` (nome conforme documentação vigente do Supabase; ajustar na implementação), confirmação de senha apenas no cliente e no Zod do servidor.
- Validação espelhada em Zod (`src/lib/validation/auth.ts`) no cliente e no servidor; o Supabase Auth é a barreira final. Mensagens de erro apontam o requisito violado no campo (ER-02), sem indicar detalhes internos.

### 3. Configuração do Supabase Auth

| Configuração | Valor proposto | Observação |
|---|---|---|
| Fluxo de autenticação | E-mail + senha (PKCE) | D-02; sem provedores sociais, magic link ou MFA |
| Confirmação de e-mail no cadastro | **Habilitada (recomendado)** | Garante posse do e-mail; o trigger de provisionamento (ADR-003) cria organização/usuario/membership no `signUp`; login só após confirmação. Ponto de validação com o PO (alternativa: desabilitar no Incremento 1) |
| Alteração de e-mail | Confirmação habilitada; **Secure Email Change habilitado (recomendado)** | Confirmação por e-mail; com Secure Email Change, confirmação nos dois endereços (antigo e novo) antes de efetivar |
| Recuperação de senha | Habilitada | Link de uso único com expiração padrão; redireciona via `/auth/callback` |
| Site URL / Redirect URLs | `APP_URL`, `APP_URL/auth/callback`, `http://localhost:3000/auth/callback` (dev) | Necessário em URLs de e-mail |
| Rate limits | Padrões do Supabase Auth | Proteção contra abuso; sem CAPTCHA neste incremento |
| JWT expiry / refresh rotation | Padrões do Supabase | Sem alteração neste incremento |

- E-mails transacionais (confirmação de cadastro, recuperação, alteração de e-mail) usam o serviço de e-mail do Supabase. O envio em produção exige SMTP personalizado (ponto pendente com o PO/infra — ver plano §11); em desenvolvimento/CI usa-se o servidor de e-mail local do Supabase (Inbucket/Mailpit).

### 4. Rotas, Server Actions e Route Handlers

| Rota / arquivo | Tipo | Acesso | Responsabilidade |
|---|---|---|---|
| `/` (`src/app/page.tsx`) | Página pública | Público | Página inicial mínima com links para login/cadastro; usuário autenticado pode ser direcionado a `/painel` |
| `/cadastro` (`(auth)/cadastro/page.tsx` + `actions.ts`) | Página + Server Action `signUpAction` | Público | Cadastro: `full_name`, `email`, `password`, `confirmPassword` |
| `/cadastro/verifique-email` | Página pública | Público | Instrução para confirmar e-mail, exibida quando confirmação está habilitada e `signUp` não retorna sessão |
| `/login` (`(auth)/login/page.tsx` + `actions.ts`) | Página + Server Action `signInAction` | Público | Login: `email`, `password`; mensagem genérica em falha |
| `/auth/callback` (`src/app/auth/callback/route.ts`) | Route Handler `GET` | Público (com `code`) | Troca `code` por sessão (`exchangeCodeForSession`); redireciona para `next` sanitizado ou `/painel`; em erro, redireciona para login ou redefinição com indicador de token inválido |
| `/recuperar-senha` (`(auth)/recuperar-senha/page.tsx` + `actions.ts`) | Página + Server Action `requestPasswordResetAction` | Público | Solicita envio do link (`resetPasswordForEmail`) com resposta genérica |
| `/redefinir-senha` (`(auth)/redefinir-senha/page.tsx` + `actions.ts`) | Página + Server Action `resetPasswordAction` | Requer sessão de recuperação | Sem sessão: informa token inválido/expirado e oferece novo envio (ER-06). Com sessão: define nova senha (`updateUser({ password })`) |
| `/sair` (Server Action `signOutAction` em `src/app/(app)/actions.ts` ou formulário no header) | Server Action | Autenticado | Registra auditoria `auth.logout`, encerra sessão (`signOut`), redireciona para `/login` |
| `/painel` | Página protegida | Autenticado | Boas-vindas, nome da organização, atalhos para condomínios e perfil |
| `/perfil` (`(app)/perfil/page.tsx` + `actions.ts`) | Página + Server Actions | Autenticado | Visualizar nome/e-mail; `updateNameAction`; `changePasswordAction`; `changeEmailAction` |
| `/condominios`, `/condominios/novo`, `/condominios/[id]` | Páginas + Server Actions | Autenticado | Ver plano §7 |

- Todas as Server Actions: validar entrada com Zod; obter usuário com `getUser()`; retornar estado tipado `{ ok, fieldErrors, formError }` (sem lançar mensagens internas ao cliente); usar `revalidatePath` nas páginas afetadas.
- Respostas de erro usam mensagens genéricas e não revelam existência de conta (ver ER-01/ER-03 no plano §9).

### 5. Fluxos detalhados

#### 5.1 Cadastro (US-01)
1. Visitante envia `full_name`, `email`, `password`, `confirmPassword`.
2. Validação Zod no servidor (e no cliente via RHF): e-mail válido, política de senha, confirmação igual, `full_name` 1–150 caracteres após trim.
3. Server Action chama `supabase.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: `${APP_URL}/auth/callback?next=/painel` } })` com cliente de servidor anônimo.
4. Trigger `on_auth_user_created` cria `public.users`, organização inicial, vínculo `owner` e auditoria `auth.signup` atomicamente (ADR-003).
5. Tratamento:
   - `error`: mapear (e-mail duplicado, senha fraca, indisponibilidade) — ER-01/ER-02/ER-07; mensagens sem expor conta existente.
   - `user.identities` vazio (resposta ofuscada do Supabase para e-mail já existente quando confirmação habilitada): exibir mensagem genérica tipo “Não foi possível concluir o cadastro com este e-mail. Se já existir uma conta, use Entrar ou Recuperar senha.” — sem confirmar existência (ER-01).
   - Sucesso com sessão (confirmação desabilitada): redirecionar para `/painel`.
   - Sucesso sem sessão (confirmação habilitada): redirecionar para `/cadastro/verifique-email`.
6. Falha no trigger → transação revertida; mensagem ER-10 (“Não foi possível concluir o cadastro. Tente novamente.”); nova tentativa permitida.

#### 5.2 Login (US-02)
1. Validação de campos; `signInWithPassword`.
2. Falha: mensagem genérica “E-mail ou senha inválidos.” (ER-03), sem indicar campo, sem sessão. Erro `email_not_confirmed` (usuário existe e senha correta): informar que é necessário confirmar o e-mail (não revela dados de terceiros).
3. Sucesso: `getUser()` + leitura de vínculo/organização; registrar auditoria `auth.login` (via módulo de auditoria, `service_role`); redirecionar para `next` sanitizado ou `/painel`.

#### 5.3 Logout (US-02)
1. Server Action autenticada; registra `auth.logout` (antes de encerrar); `supabase.auth.signOut()`; limpa cookies; redireciona `/login`.
2. Após logout, rotas protegidas redirecionam para login; nenhum dado é exibido.

#### 5.4 Recuperação de senha (US-03)
1. `/recuperar-senha`: valida e-mail; chama `resetPasswordForEmail(email, { redirectTo: `${APP_URL}/auth/callback?next=/redefinir-senha` })`.
2. Resposta sempre genérica: “Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.” (sem enumeração).
3. Falha de transporte/serviço do Supabase (erro retornado ou timeout) → ER-07: “Não foi possível enviar o e-mail agora. Tente novamente em instantes.” + log/Sentry. Não cria acesso alternativo.
4. Link do e-mail → `/auth/callback?code=...&next=/redefinir-senha` → `exchangeCodeForSession`:
   - sucesso → redireciona `/redefinir-senha` (sessão de recuperação ativa);
   - falha (token inválido/expirado/reutilizado) → redireciona `/redefinir-senha?status=token_invalido` (ER-06).
5. `/redefinir-senha`:
   - sem sessão ou `status=token_invalido`: mensagem de token inválido/expirado, sem formulário ativo, com link “Solicitar novo link” para `/recuperar-senha` (ER-06).
   - com sessão: formulário nova senha + confirmação; valida política; `updateUser({ password })`; auditoria `auth.password_reset_completed`; redireciona para `/painel` (ou `/login` com mensagem de sucesso — decisão de UX; propõe-se `/painel` mantendo a sessão de recuperação).
   - erro de validação/serviço: mensagem clara, senha não alterada.

#### 5.5 Perfil (US-04 / D-06)
- **Visualização**: Server Component carrega `getUser()` e `public.users` (SELECT do próprio registro via RLS); exibe apenas nome e e-mail; nunca exibe senha/tokens.
- **Atualizar nome** (`updateNameAction`): valida `full_name` (trim, 1–150); `UPDATE public.users SET full_name = ...` via cliente user-scoped (RLS + grant de coluna); auditoria `profile.name_updated`; `revalidatePath('/perfil')`. Dados inválidos → erros de campo, sem alteração.
- **Alterar senha autenticado** (`changePasswordAction`): campos `currentPassword`, `newPassword`, `confirmPassword`; valida política; **reautentica** com `signInWithPassword({ email: user.email, password: currentPassword })` — se falhar, erro “Senha atual incorreta.” (sem detalhes); em seguida `updateUser({ password: newPassword })`; auditoria `auth.password_changed`; mensagem de sucesso. (Opcional recomendado: encerrar outras sessões com `signOut({ scope: 'others' })` — avaliar na implementação sem ampliar escopo funcional.)
- **Alterar e-mail** (`changeEmailAction`): campos `newEmail`, `currentPassword`; valida e-mail e reautentica com senha atual; chama `updateUser({ email: newEmail })` (com `emailRedirectTo` para `/auth/callback?next=/perfil`); Supabase envia confirmação (com Secure Email Change, para antigo e novo). O e-mail antigo permanece ativo e é o exibido até a confirmação; `public.users.email` só é atualizado pelo trigger `handle_user_email_updated` após a confirmação em `auth.users`, que também registra `profile.email_changed`. Interface informa que a alteração só será efetivada após confirmação e que não é possível login com o novo e-mail antes disso. Auditoria `profile.email_change_requested` (sem armazenar o e-mail no metadata).

### 6. Tratamento de indisponibilidade e timeouts (ER-07)

- Chamadas ao Supabase Auth/banco no servidor envolvidas por helper de timeout (ex.: `AbortSignal.timeout(10_000)` no `fetch` customizado do cliente Supabase ou `Promise.race`), mapeando timeout/erro de rede para erro de aplicação `SERVICE_UNAVAILABLE`.
- Nenhuma rota oferece “acesso alternativo” em falha de e-mail/provedor; usuário recebe mensagem clara e pode tentar novamente.
- Erros detalhados (status, código Supabase, mensagem) apenas em logs estruturados/Sentry; nunca no HTML/JSON retornado ao cliente.

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Server Actions para todos os fluxos de autenticação (exceto callback) | Validação e segredos no servidor; menos endpoints; cookies SSR | Exige cuidado com CSRF (embutido no Next) e com validação server-side | **Adotada** |
| Chamadas diretas do cliente ao Supabase Auth | Simples | Validação/autorização duplicada; mais exposição; auditoria de login exigiria rota extra | Rejeitada |
| Redefinição de senha via token próprio | Controle | Reimplementa fluxo já seguro do Supabase; mais superfície de erro | Rejeitada |
| Login social/MFA | — | Fora da decisão D-02 neste incremento | Rejeitada |

## Consequências

- Fluxo de cadastro depende do trigger de banco (ADR-003) e da configuração de Auth (confirmação de e-mail, templates, URLs de redirecionamento).
- Alteração de e-mail é assíncrona por natureza; a UI deve comunicar claramente o estado pendente.
- A reautenticação para troca de senha/e-mail aumenta a segurança sem exigir MFA.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Enumeração de contas em cadastro/login/recuperação | Mensagens genéricas; tratar resposta ofuscada do `signUp`; mesmo texto para e-mail existente/inexistente na recuperação |
| Open redirect via `next` | `safeRedirectPath` com allowlist de caminho relativo |
| Sessão expirada exibir dados em cache | Rotas protegidas dinâmicas com `getUser()`; sem cache de dados autenticados (`no-store`/dinâmico); redirecionamento em sessão nula |
| Falha de envio de e-mail em produção | SMTP personalizado + monitoramento Sentry; mensagem ER-07; documento de dependência §11 |
| Confirmação de e-mail no cadastro impactar UX | Validar com PO; mensagem clara na tela `/cadastro/verifique-email`; fallback documentado (desabilitar confirmação) |
