# Relatório de entrega — E0 (parte local) e E1 (scaffold) — Incremento 1

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 1 — Fundação
**Data:** 28/12/2026
**Responsável:** Engineer
**Referências:** `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` §12; `docs/decisions/ADR-001` a `ADR-008`; `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0 (APPROVED); `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`; `.opencode/agents/engineer.md`

## 1. Status das entregas

| Entrega | Status | Observação |
|---|---|---|
| **E0 — Governança técnica do repositório (parte local)** | **PARTIALLY_IMPLEMENTED** | Itens locais concluídos (`.gitignore`, `README.md`, `.env.example`, PR template). Itens que dependem de autorização/acesso do PO **não executados**: renomear branch `master` → `main`, criar repositório remoto privado, push e branch protection (V-09/D-04). |
| **E1 — Scaffold da aplicação** | **TESTED** | Implementado e verificado com execução real: `lint`, `typecheck`, testes unitários (21/21) e `build` verdes; `format:check` verde. |

**E2 (banco/migrations): NÃO iniciada** — MCP `supabase-condo` indisponível (`ECONNREFUSED`). Nenhuma operação de banco foi executada.

## 2. Decisões técnicas registradas (V-12 e correlatas)

- **Next.js 16.5.3** (versão estável vigente na data, fixada sem `latest` flutuante em `package.json`).
  - **V-12 — nomenclatura:** por ser Next.js ≥ 16, o arquivo de interceptação de requisições será **`src/proxy.ts`** (substituto de `middleware.ts`, conforme ADR-001 item 1). Ele será criado na **E3**, junto com a sessão/refresh; nesta E1 não foi criado stub.
  - APIs assíncronas do Next 16 (`cookies()`, `headers()`) deverão ser usadas na E3.
- **TypeScript 5.9.3** (fixado): a versão `latest` do registry (7.1.2) é incompatível com `eslint-config-next@16.5.3` (peer `typescript >=4.8.4 <6.1.0`). `strict: true` + `noUncheckedIndexedAccess: true`.
- **React 19.3.1** / **React DOM 19.3.1**.
- **Tailwind CSS 4.3.5** com `@tailwindcss/postcss` 4.3.5 (configuração CSS-first em `src/app/globals.css`, sem `tailwind.config`).
- **shadcn/ui** (`components.json`, estilo `new-york`, RSC, CSS variables, ícones `lucide`). Componentes base criados manualmente: `button`, `input`, `label`, `card`, `alert`. Primitivos Radix instalados: `@radix-ui/react-slot`, `@radix-ui/react-label`.
- **ESLint 10.17.0** flat config (`eslint-config-next/core-web-vitals` + `eslint-config-next/typescript`), **Prettier 3.10.3** sem plugin adicional (mantida a lista fechada de dependências do plano; `prettier-plugin-tailwindcss` não foi instalado).
- **`"type": "module"`** em `package.json` para carregar `vitest.config.ts` como ESM sem warning do Vite; `next.config.ts`, `postcss.config.mjs` e `eslint.config.mjs` funcionam em ESM.
- **Validação de ambiente (`src/lib/env.ts`):** Zod 4 em escopos separados cliente/servidor, com cache no primeiro acesso (`getClientEnv`/`getServerEnv`) e funções puras (`parseClientEnv`/`parseServerEnv`) testáveis. URLs exigem protocolo `http`/`https`; mensagens de erro citam apenas nomes de variáveis (nunca valores). Optou-se por validação preguiçosa (no primeiro acesso) em vez de no import para não quebrar `next build` sem variáveis; qualquer módulo de servidor/cliente que use env falhará explicitamente ao acessá-la sem configuração.
- **Logger (`src/lib/logger.ts`):** `import "server-only"`, JSON em uma linha por evento, allowlist de campos (`timestamp`, `level`, `event`, `requestId`, `route`, `action`, `userId`, `organizationId`, `durationMs`, `errorCode`, `errorName`, `errorMessage`). Campos fora da allowlist são descartados (mitiga PII/segredos — RN-12/RT-10).
- **Utilitários (`src/lib/utils.ts`):** `cn` e `safeRedirectPath` (apenas caminho relativo iniciado por `/`; rejeita URL absoluta, `//host`, barra invertida, caracteres de controle e valores > 2048).
- **Playwright:** configurado com projetos `chromium` e `mobile-chromium` (Pixel 7), `testDir: tests/e2e`, `webServer: npm run start`. Nenhum teste E2E foi criado/executado nesta entrega (fluxos são das E3–E5).
- **Sentry:** `@sentry/nextjs` 11.29.0 instalado (lista de dependências do plano/ADR-001), **sem integração/configuração ainda** (prevista para E6). `error.tsx`/`global-error.tsx` exibem mensagem genérica e registram no console; `captureException`/scrubbing entram na E6.

## 3. O que foi implementado

### E0 — Governança técnica (local)

- `.gitignore` preenchido: Node/Next (`node_modules`, `.next`, `out`, `build`, `dist`, `next-env.d.ts`, `*.tsbuildinfo`), testes (`coverage`, `playwright-report`, `test-results`), ambiente/segredos (`.env`, `.env.*` exceto `.env.example`, `*.pem`, `*.key`), Supabase local, Vercel, Sentry, logs, SO, IDEs.
- `README.md`: visão do produto/incremento, escopo e fora de escopo, stack, pré-requisitos, setup local, variáveis de ambiente, scripts, estrutura de pastas, diretriz de banco via MCP (`ADR-008`), links para documentos e notas de segurança. Sem segredos.
- `.env.example`: somente placeholders com os nomes exatos do ADR-001 (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`).
- `.github/pull_request_template.md`: descrição, impacto, testes (checklist com comandos reais), riscos/rollback e checklist de escopo/segurança/MCP.
- **Não realizado (aguarda PO/V-09):** renomear branch, criar remoto GitHub, commit/push, branch protection. O repositório permanece em `master`, **sem commits**; os arquivos estão no working tree como não rastreados (ver §8).

### E1 — Scaffold da aplicação

- Configuração: `package.json` (+ `package-lock.json`), `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `components.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`, `playwright.config.ts`.
- App Router: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx` (home mínima em pt-BR com links para `/login` e `/cadastro`), `src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx`.
- UI base: `src/components/ui/{button,input,label,card,alert}.tsx`.
- Biblioteca: `src/lib/env.ts`, `src/lib/logger.ts`, `src/lib/utils.ts`.
- Testes: `tests/setup.ts`, `tests/mocks/server-only.ts`, `tests/unit/{utils,env,logger}.test.ts`, `tests/unit/ui-button.test.tsx`.
- Diretórios previstos ainda vazios (criados nas próximas entregas): `src/server/`, `src/app/(auth)`, `src/app/(app)`, `src/components/{auth,layout,profile,condominiums}`, `src/middleware.ts`/`src/proxy.ts`, `supabase/`, `.github/workflows/`. Não foram criados stubs fora do escopo da E1.

## 4. Arquivos criados/modificados

**Criados (E0):** `.env.example`, `.github/pull_request_template.md`.

**Modificados (E0):** `.gitignore` (vazio → regras), `README.md` (vazio → documentação).

**Criados (E1):**
- `package.json`, `package-lock.json` (gerado pelo `npm install`)
- `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `components.json`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`
- `.prettierrc.json`, `.prettierignore`
- `src/app/{layout.tsx,globals.css,page.tsx,error.tsx,global-error.tsx,not-found.tsx}`
- `src/components/ui/{button.tsx,input.tsx,label.tsx,card.tsx,alert.tsx}`
- `src/lib/{env.ts,logger.ts,utils.ts}`
- `tests/setup.ts`, `tests/mocks/server-only.ts`, `tests/unit/{utils.test.ts,env.test.ts,logger.test.ts,ui-button.test.tsx}`

**Gerados por ferramentas (ignorados pelo `.gitignore`):** `next-env.d.ts`, `.next/`, `tsconfig.tsbuildinfo`, `node_modules/`.

**Não alterados:** `AGENTS.md` (vazio, pendente V-08), `docs/product/*`, `docs/decisions/*`, `workspace/approvals/*`. `opencode.json` permanece com o conteúdo original (sem alteração de configuração).
**Observação de transparência:** `npm run format` (Prettier) reformatou apenas espaços/linhas em `.opencode/agents/engineer.md` e `.opencode/agents/pm.md` (sem mudança de instruções); esses caminhos e `opencode.json` foram adicionados ao `.prettierignore` para não serem mais tocados. O newline final de `opencode.json` foi restaurado ao estado anterior.

## 5. Dependências instaladas

Instalação com versões **exatas** (sem `^`/`latest`), via `npm install` (493 pacotes). `npm ls --depth=0` não reportou conflitos de peer além de avisos transitórios do npm.

**Runtime:**

| Pacote | Versão |
|---|---|
| next | 16.5.3 |
| react / react-dom | 19.3.1 |
| @supabase/supabase-js | 2.121.0 |
| @supabase/ssr | 0.12.7 |
| zod | 4.6.7 |
| react-hook-form | 7.94.0 |
| @hookform/resolvers | 7.0.37 |
| @sentry/nextjs | 11.29.0 |
| server-only | 0.0.1 |
| class-variance-authority | 0.7.1 |
| clsx | 2.1.1 |
| tailwind-merge | 3.7.3 |
| lucide-react | 1.96.0 |
| @radix-ui/react-slot | 1.5.6 |
| @radix-ui/react-label | 2.1.23 |

**Desenvolvimento:**

| Pacote | Versão |
|---|---|
| typescript | 5.9.3 |
| @types/node | 26.6.12 |
| @types/react | 19.3.4 |
| @types/react-dom | 19.3.0 |
| tailwindcss | 4.3.5 |
| @tailwindcss/postcss | 4.3.5 |
| eslint | 10.17.0 |
| eslint-config-next | 16.5.3 |
| prettier | 3.10.3 |
| vitest | 5.1.2 |
| @vitejs/plugin-react | 6.4.0 |
| jsdom | 31.3.0 |
| @testing-library/react | 16.3.3 |
| @testing-library/dom | 10.4.2 |
| @testing-library/jest-dom | 8.0.0 |
| @testing-library/user-event | 14.6.15 |
| @playwright/test | 1.66.1 |

Nenhuma dependência de IA, pgvector, n8n, Evolution API, Storage, ORM ou white-label foi instalada.

## 6. Comandos executados e resultados reais

Ambiente: Windows, Node `v24.19.0`, npm `11.17.0`, git `2.55.0.windows.3`.

| Comando | Resultado |
|---|---|
| `npm install --no-audit --no-fund` | Sucesso (493 pacotes; avisos informativos de peer dependency do npm) |
| `npm run lint` | **Sucesso** — 0 erros, 0 warnings |
| `npm run typecheck` (`tsc --noEmit`) | **Sucesso** — sem erros |
| `npm run test:unit` (`vitest run`) | **Sucesso** — 4 arquivos, **21 testes aprovados** (0 falhas), duração ~7,6 s |
| `npm run build` (`next build`, Next 16.5.3/Turbopack) | **Sucesso** — compilação, TypeScript e geração estática; rotas: `/` (estática), `/_not-found` |
| `npm run format:check` | **Sucesso** — todos os arquivos casam com o Prettier |

Cobertura dos testes unitários da E1: `cn`/`safeRedirectPath` (URLs absolutas, `//`, barra invertida, controles, fallback), validação de env cliente/servidor (incluindo ausência/URL inválida/protocolo não HTTP e não vazamento de valores), logger (JSON estruturado, níveis, allowlist sem e-mail/senha/token, `describeError`) e componentes base (`Button` clique, `Label`/`Input` acessível, `aria-invalid`).

**Não executados nesta entrega (e motivo):**
- Testes E2E Playwright: nenhum fluxo/teste criado ainda (E3–E5); navegadores não instalados.
- Testes de integração e pgTAP: dependem de E2/banco e do MCP `supabase-condo` (indisponível).
- Testes de build com variáveis de ambiente reais: não há credenciais/Supabase configurado (V-09); o build da E1 não importa `env.ts` em rotas.

## 7. Banco de dados e disponibilidade do MCP `supabase-condo`

- **Nenhuma operação de banco foi executada** (sem DDL/DML/migrations), conforme ADR-008 e instrução da rodada.
- **MCP `supabase-condo`: INDISPONÍVEL.** Testes somente leitura realizados em 28/12/2026:
  - `GET http://127.0.0.1:8080/mcp` → `ECONNREFUSED` (não foi possível conectar);
  - chamada da ferramenta MCP `list_tables` (`schemas: ["public"], verbose: false`) → `MCP tool "list_tables" on server "supabase-condo" failed: ECONNREFUSED`.
- `opencode.json` não foi alterado.
- **Consequência:** E2 permanece **BLOCKED** até o servidor MCP voltar a responder e a conexão ser confirmada; nenhuma alternativa fora do MCP foi usada (vedado por ADR-008).

## 8. Estado do Git

- Branch atual: `master`; **sem commits** (`git log` → não há commits).
- Alterações apenas no working tree (arquivos não rastreados); `.gitignore` já ignora `node_modules/`, `.next/`, `next-env.d.ts`, `.env.local`, caches e relatórios de teste.
- **Não realizado:** renomear branch `master` → `main`, criar branch curta, `git add`/`commit`, criar repositório remoto, `git push`, branch protection. O plano (D-04) e a diretriz da rodada condicionam ações de branch/remoto à autorização/acesso do PO (V-09). Nenhum commit foi feito localmente para não contrariar o fluxo de branch curta/PR sem autorização.

## 9. Checklist V-09 — provisionamento (depende do PO)

| Item | Status | Observação |
|---|---|---|
| Repositório privado no GitHub | Pendente (PO) | Criar e informar URL/remote |
| Renomear branch `master` → `main` e definir padrão | Pendente (PO) | Não executado nesta rodada |
| Branch protection em `main` (PR obrigatório, checks verdes, sem push direto) | Pendente (PO) | Requer repositório remoto |
| Push do código / commit inicial | Pendente (PO) | Autorização explícita necessária |
| Projeto Supabase (URL, anon key, service role key) | Pendente (PO) | Credenciais apenas em `.env.local`/Vercel/GitHub Secrets |
| Configuração do Supabase Auth (confirmação de e-mail — V-01, política de senha — V-02, Secure Email Change — V-03, URLs de redirect) | Pendente (PO) | Feita via painel/MCP quando disponível |
| Servidor MCP `supabase-condo` acessível (`http://127.0.0.1:8080/mcp`) | **Bloqueado** | Em 28/12/2026 retorna `ECONNREFUSED`; bloqueia E2 |
| SMTP personalizado e remetente para produção (V-06) | Pendente (PO) | Bloqueia produção, não o desenvolvimento |
| Projeto Vercel + variáveis de ambiente | Pendente (PO) | Deploy somente com autorização |
| Projeto Sentry (DSN, org, project, auth token) | Pendente (PO) | Necessário para E6 |
| Conteúdo oficial do `AGENTS.md` (V-08) | Pendente (PO/PM) | Arquivo permanece vazio; não alterado |
| Decisões de produto/técnicas ainda não decididas (V-04 a V-07, V-10, V-11, V-13) | Pendentes | Não ampliamos escopo; usados padrões do plano/ADRs |

## 10. Limitações conhecidas e riscos remanescentes

1. **E2 bloqueada:** MCP `supabase-condo` indisponível; migrations/RLS/triggers/testes pgTAP não iniciados.
2. **Autenticação/sessão/rotas de negócio ausentes (esperado):** `/login`, `/cadastro` e `/painel` ainda não existem; os links da home retornarão 404 até a E3. `src/proxy.ts` (decisão V-12 para Next 16) será criado na E3.
3. **Sentry instalado, porém não configurado:** scrubbing, `instrumentation.ts`, configs de client/server/edge e source maps ficam para E6.
4. **Validação de env é preguiçosa:** `getClientEnv`/`getServerEnv` falham no primeiro acesso; a E3 deve garantir que CI/preview tenham as variáveis (pelo menos placeholders) para build/testes.
5. **CI ainda não existe:** `.github/workflows/ci.yml` está previsto para E6; os checks desta E1 foram executados localmente.
6. **E2E não executado:** sem navegadores Playwright instalados e sem fluxos implementados; `playwright.config.ts` usa `APP_URL` e `npm run start` (exige build prévio).
7. **Segredos:** nenhum segredo real foi criado/versionado; `.env.example` contém apenas placeholders; `.env.local` está ignorado.
8. **Prettier fora do escopo:** ver observação no §4 (somente espaços em `.opencode/agents/*.md`; caminhos adicionados ao `.prettierignore`).
9. **Riscos herdados do plano permanecem:** RT-01/RT-02 (isolamento/service role) serão tratados nas E2–E5; RT-15/V-07 (LGPD/retenção) bloqueia produção.

## 11. Próximos passos

1. PO disponibilizar/acessar o MCP `supabase-condo` para desbloquear E2 (confirmar projeto-alvo via `get_project_url` antes de qualquer DDL, conforme ADR-008).
2. PO validar os itens V-09 (GitHub/branch `main`, Supabase, Vercel, Sentry) e V-08 (`AGENTS.md`).
3. Após E2: E3 (clientes Supabase, `src/proxy.ts`, auth/sessão, erros, auditoria, telas de cadastro/login/recuperação), E4 (perfil), E5 (condomínios), E6 (Sentry/CI/homologação).

---

**Fim do relatório.** E0 (parte local): `PARTIALLY_IMPLEMENTED`; E1: `TESTED` com comandos executados e resultados registrados acima.
