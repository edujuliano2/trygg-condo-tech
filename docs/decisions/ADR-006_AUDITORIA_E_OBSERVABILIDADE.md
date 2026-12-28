# ADR-006 — Auditoria e observabilidade

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1
**Referências:** RF-09; RNF-06; RN-12; US-07; ER-05, ER-09; PRD §6, §8, §14; RI-11

## Contexto

RF-09 e US-07 exigem registro em `audit_logs` de eventos relevantes de autenticação, perfil, gestão de condomínios e tentativas de acesso não autorizado, com autor, ação, recurso, organização/condomínio e data/hora, sem armazenar senhas ou tokens. RNF-06 exige logs de aplicação, monitoramento de erros e indicadores de disponibilidade e utilização.

## Decisão

### 1. Tabela `audit_logs` (append-only)

- Estrutura conforme ADR-002.
- Escrita somente por:
  1. **Triggers/funções `SECURITY DEFINER`** (owner `postgres`): provisionamento de cadastro (`auth.signup`), alteração de e-mail confirmada (`profile.email_changed`), criação/edição de condomínio (`condominium.created` / `condominium.updated`). Garante atomicidade com a operação de dados.
  2. **Módulo de auditoria de servidor** (`src/server/audit/audit-logger.ts`, `import 'server-only'`), usando o cliente administrativo (`service_role`): eventos de sessão/perfil/segurança que não são mutações de tabela de negócio (login, logout, solicitações, negações). O cliente administrativo é usado exclusivamente nesse módulo.
- Sem privilégios de leitura/escrita para `anon`/`authenticated`; sem UI de auditoria neste incremento.

### 2. Catálogo de eventos

| Evento (`action`) | Origem | Ator | Organização | Recurso | Metadata (mínima) |
|---|---|---|---|---|---|
| `auth.signup` | Trigger `handle_new_user` | novo usuário | nova organização | `user` | `{ "role": "owner" }` |
| `auth.login` | Server Action `signInAction` | usuário | organização do usuário | `user` | `{}` |
| `auth.logout` | Server Action `signOutAction` | usuário | organização do usuário | `user` | `{}` |
| `auth.password_recovery_requested` | Server Action `requestPasswordResetAction` | nenhum (não revela conta) | nulo | `user` | `{}` |
| `auth.password_reset_completed` | Server Action `resetPasswordAction` | usuário | organização do usuário | `user` | `{}` |
| `auth.password_changed` | Server Action `changePasswordAction` | usuário | organização do usuário | `user` | `{}` |
| `profile.name_updated` | Server Action `updateNameAction` | usuário | organização do usuário | `user` | `{}` |
| `profile.email_change_requested` | Server Action `changeEmailAction` | usuário | organização do usuário | `user` | `{}` (sem e-mail) |
| `profile.email_changed` | Trigger `handle_user_email_updated` | usuário | organização(ões) do usuário | `user` | `{}` (sem e-mail) |
| `condominium.created` | Trigger `audit_condominium_change` | usuário (`auth.uid()`) | organização do condomínio | `condominium` | `{ "name": "<nome>" }` |
| `condominium.updated` | Trigger `audit_condominium_change` | usuário (`auth.uid()`) | organização do condomínio | `condominium` | `{ "changed_fields": ["name"] }` |
| `security.access_denied` | Serviço de servidor | usuário autenticado | organização do ator | recurso tentado | `{ "operation": "...", "attempted_resource_type": "...", "attempted_resource_id": "...", "reason": "not_found_or_forbidden" }` |
| `security.role_denied` | Serviço de servidor | usuário autenticado | organização do ator | recurso tentado | `{ "operation": "...", "required_role": "owner" }` |

- Não registrar senhas, tokens, códigos de recuperação, links de e-mail, senhas atuais/novas ou conteúdo de e-mail em `metadata`.
- `request_id` (quando disponível) correlaciona o evento com logs estruturados da requisição.

### 3. Falhas na escrita de auditoria

- Eventos por trigger: atômicos com a operação (se a operação grava, o evento grava; se o evento falha, a operação reverte).
- Eventos escritos pela aplicação (`service_role`): a escrita é aguardada; em caso de falha, o erro é registrado no Sentry com severidade alta e tag `audit_write_failed`, e o log estruturado registra o evento. A operação de sessão/perfil já concluída não é revertida (limitação documentada); para operações de dados (condomínios), a auditoria é atômica por trigger. Monitoramento de `audit_write_failed` deve gerar alerta.

### 4. Logs estruturados

- `src/lib/logger.ts` (server-only) emite JSON no stdout (coletado pela Vercel), campos: `timestamp`, `level`, `event`, `requestId`, `route`/`action`, `userId` (quando autenticado), `organizationId`, `durationMs`, `errorCode` (sem mensagens sensíveis).
- Nunca logar: senhas, tokens, cookies, chaves, corpos completos de requisição, e-mail em texto livre quando evitável, dados de outro tenant.
- Níveis: `info` para eventos de negócio; `warn` para negações/validação inesperada; `error` para falhas de dependência/infraestrutura (também enviadas ao Sentry).

### 5. Sentry

- `@sentry/nextjs` com configuração para client, server e edge + `instrumentation.ts`.
- `beforeSend`/`beforeBreadcrumb` com scrubbing de PII/segredos (remover cookies, headers `authorization`, parâmetros de URL sensíveis, e-mails, tokens).
- `captureException` nos limites de erro (`error.tsx`, `global-error.tsx`), Server Actions e Route Handlers, com tags `feature` (`auth`, `profile`, `condominiums`) e `errorCode`; sem dados pessoais.
- `tracesSampleRate` inicial baixo (ex.: 0,1 em produção; 1,0 em desenvolvimento), ajustável.
- Source maps enviados no build via `SENTRY_AUTH_TOKEN` (segredo no CI/Vercel, nunca no repositório).
- Ambientes separados (`development`, `preview`, `production`).

### 6. Métricas iniciais (PRD §14 / RNF-06)

| Indicador | Fonte | Forma de obtenção |
|---|---|---|
| Síndicos cadastrados | `public.users` / `auth.signup` | Contagem SQL / consulta em `audit_logs` |
| Organizações criadas | `public.organizations` / `auth.signup` | Contagem SQL |
| Condomínios cadastrados | `public.condominiums` / `condominium.created` | Contagem SQL |
| Usuários ativos (logins no período) | `audit_logs` (`auth.login`) | Contagem distinta de `actor_user_id` por período |
| Tentativas de acesso negadas | `audit_logs` (`security.access_denied`, `security.role_denied`) | Contagem por período/ação |
| Erros de aplicação | Sentry | Taxa de erros por release/rota |
| Disponibilidade | Vercel/Sentry | Monitoramento de requisições/erros |
| Latência de operações | Logs estruturados (`durationMs`) | Agregação nos logs da Vercel |

- Não há ferramenta adicional de BI/APM neste incremento; as consultas são feitas via SQL no Supabase (relatórios manuais) e Sentry/Vercel. Dashboards automáticos ficam para evolução futura.

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Triggers de banco + auditoria de aplicação via `service_role` | Atomicidade em mutações de dados; integridade (clientes não forjam eventos); eventos de sessão fora do banco cobertos | Dois caminhos de escrita; exige `service_role` restrita ao módulo | **Adotada** |
| Toda auditoria via aplicação (service_role) | Um único ponto | Perda de eventos se o código esquecer/falhar; não atômico com escrita de dados | Rejeitada |
| Auditoria via RPC `SECURITY DEFINER` chamada pelo cliente autenticado | Sem service_role | Cliente pode forjar eventos e inflar logs | Rejeitada |
| Auditoria nativa do Supabase Auth (plano pago) | Pronta | Cobertura limitada a auth; não cobre condomínios; dependência de plano | Não usada como única fonte |

## Consequências

- Eventos de dados são confiáveis e atômicos; eventos de sessão dependem do módulo de auditoria e são monitorados.
- `audit_logs` cresce sem retenção definida; política de retenção necessária antes de produção (DEP-10).
- Logs e Sentry devem ser revisados para garantir ausência de segredos/PII (RI-11).

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Auditoria registrar dados sensíveis | Catálogo fechado de eventos; revisão de metadata; testes que verificam ausência de e-mail/senha/token |
| Falha silenciosa de auditoria de sessão | `captureException` + tag `audit_write_failed`; alerta no Sentry |
| Sentry capturar PII | `beforeSend` com scrubbing; revisão de eventos |
| `service_role` usada indevidamente | Módulo único server-only; revisão de imports; teste de bundle |
