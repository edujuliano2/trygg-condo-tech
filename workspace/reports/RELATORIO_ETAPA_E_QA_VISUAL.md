# Relatório — Etapa E: QA visual, acessibilidade e E2E (Playwright/Chromium)

**Data:** 30/12/2026
**Responsável:** Engineer (UI/UX — `engineer.md` §5.1; ADR-009)
**Branch/PR:** `feat/etapa-e-qa-visual` — PR #27 (merge squash em `main`)
**Referências:** briefing de Design System Premium aprovado pelo PO; `workspace/approvals/APROVACAO_DESIGN_SYSTEM_v1.0.md`; ADR-015; `docs/design/DESIGN_SYSTEM.md`; ADR-009

## 1. Escopo executado

QA visual e E2E das telas públicas e autenticadas em desktop (1280×900) e mobile (Pixel 7 / 390×844 e auditorias complementares em 360/768), com Chromium/Playwright (`@playwright/test@1.66.1`, Chromium headless 161), suíte versionada em `tests/e2e/`, evidências visuais em `workspace/reports/evidence/etapa-e/`, verificação de consistência do Design System, acessibilidade/contraste, layout e responsividade. Também foram corrigidos problemas visuais/UX/acessibilidade encontrados, sem alteração de lógica de negócio, banco, RLS ou autenticação.

Ambiente de execução: build de produção (`npm run build`) + `next start -p 3110` (`APP_URL=http://127.0.0.1:3110`), usuário de teste descartável criado via fluxo de cadastro e confirmado para o teste local, com dados de teste exclusivamente no condomínio de teste. **Nenhum dado real de usuário foi acessado ou alterado.** O usuário e os dados de teste foram removidos ao final via MCP `supabase-condo` (ver §8).

Ferramentas: Playwright/Chromium (instalado via `npx playwright install chromium`, autorizado pelo PO); `npm run test:e2e` com projetos `chromium` e `mobile-chromium`; auditoria de overflow/alvos de toque/foco e script de cálculo de contraste WCAG.

## 2. Arquivos criados e modificados (Etapa E)

**Criados**
- `tests/e2e/support.ts` — helpers de login de teste, captura de evidências, checagem de overflow horizontal e variáveis de ambiente (`E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD`, `E2E_CONDO_ID`, `E2E_DOC_ID`, `E2E_CONV_ID`).
- `tests/e2e/public.spec.ts` — páginas públicas, marca, formulários, 404, overflow e screenshots.
- `tests/e2e/app.spec.ts` — painel, condomínios/contexto, documentos (tabela desktop/lista e filtros em Sheet mobile), envio/detalhe/substituição, assistente (chat/citações/histórico mobile), perfil, `/design-system`, drawer mobile (foco/`Esc`/retorno) e itens “Em breve”/`aria-current`.
- `tests/e2e/a11y.spec.ts` — landmarks, `h1` único, hierarquia de headings, navegação por teclado, alvos de toque ≥44px no mobile e overflow.
- `workspace/reports/evidence/etapa-e/` — 33 screenshots (4,2 MB).
- Este relatório.

**Modificados**
- `playwright.config.ts` — `webServer` passa a usar a porta derivada de `APP_URL` (`npm run start -- -p <porta>`), permitindo execução local em porta isolada.
- `src/components/ui/card.tsx` — `CardTitle` aceita `as` (`div` padrão, `h1`/`h2`/`h3`) para semântica de headings sem alterar o visual.
- `src/components/shared/section-card.tsx` — títulos de seção como `h2`.
- `src/components/auth/{login,signup,forgot-password,reset-password}-form.tsx`, `src/app/(auth)/redefinir-senha/page.tsx`, `src/app/(auth)/cadastro/verifique-email/page.tsx` — títulos das telas de autenticação como `h1` (correção de acessibilidade encontrada no QA).

## 3. Suíte E2E e resultados reais

Execução: `APP_URL=http://127.0.0.1:3110 E2E_TEST_EMAIL=... E2E_TEST_PASSWORD=... E2E_CONDO_ID=... E2E_DOC_ID=... E2E_CONV_ID=... npm run test:e2e`.

| Projeto | Testes | Resultado |
|---|---|---|
| `chromium` (Desktop Chrome 1280×900) | 20 | **17 aprovados, 3 ignorados (verificações específicas de mobile), 0 falhas** |
| `mobile-chromium` (Pixel 7 / 390×844) | 20 | **20 aprovados, 0 falhas** |
| **Consolidado** | **40** | **37 aprovados, 3 ignorados (específicos de projeto), 0 falhas** |

Observações:
- Os 3 testes ignorados são verificações específicas de plataforma (drawer mobile/desktop, alvos de toque mobile/desktop) e não falhas.
- Sem `E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD` os testes autenticados são explicitamente marcados como `skipped` com mensagem (o job E2E do CI permanece condicional por `ENABLE_E2E=true`, sem alteração de CI nesta etapa).
- A execução local usa chave fictícia de OpenAI apenas para habilitar a renderização do painel do assistente (nenhuma chamada externa real foi feita); o upload real de documento não foi executado no browser local por limitação de CORS/rede do Storage (ver §7).

## 4. Evidências visuais (screenshots)

Diretório: `workspace/reports/evidence/etapa-e/` (33 arquivos PNG, capturas de viewport 1280×900 e 390×844).

**Desktop**
- `desktop-landing.png` — landing pública: marca, hero, CTAs, cartão de segurança e recursos.
- `desktop-login.png` — login em duas colunas (painel de marca + formulário) com `h1` “Entrar”.
- `desktop-cadastro.png` — cadastro com todos os campos e dica de senha.
- `desktop-recuperar-senha.png` — recuperação de senha.
- `desktop-not-found.png` — página 404 (“Página não encontrada”).
- `desktop-painel.png` — dashboard com dados reais (1 condomínio, 4 documentos, 1 indexado, 1 em indexação/1 falha, 0/300 perguntas IA), condomínios/documentos recentes.
- `desktop-condominios.png` — lista de condomínios com busca e contagem.
- `desktop-condominio-contexto.png` — contexto do condomínio com abas Visão geral/Documentos/Assistente IA, indicadores e dados cadastrais.
- `desktop-documentos-lista.png` — tabela de documentos com estados (Indexado, Pendente, Falha na indexação, Não indexado).
- `desktop-documento-novo.png` — formulário de envio de documento (Arquivo, Título, Descrição).
- `desktop-documento-detalhe.png` — detalhe do documento com `DataList`, painel de indexação e “Zona de risco”.
- `desktop-documento-substituir.png` — formulário de substituição de arquivo.
- `desktop-assistente-chat.png` — conversa com citação `[1] Convenção do condomínio QA`, botão “Abrir documento” e “Ver trecho”, histórico lateral e composer.
- `desktop-perfil.png` — perfil com `SectionCard` “Dados da conta” e formulários.
- `desktop-design-system.png` — página interna do Design System (tokens, tipografia, componentes).

**Mobile**
- `mobile-landing.png` — landing em 390px com marca compacta e CTAs.
- `mobile-login.png` — login mobile.
- `mobile-cadastro.png` — cadastro mobile.
- `mobile-recuperar-senha.png` — recuperação de senha mobile.
- `mobile-not-found.png` — 404 mobile.
- `mobile-painel.png` — painel mobile com topbar compacta (seletor “Condomínio”, avatar), cards empilhados e bottom nav.
- `mobile-condominios.png` — lista/busca de condomínios mobile.
- `mobile-condominio-contexto.png` — contexto do condomínio em mobile com abas e ações.
- `mobile-documentos-lista.png` — lista de documentos em cards mobile com badges de estado.
- `mobile-documentos-filtros.png` — `Sheet` inferior “Filtrar documentos” com opções de estado e “Limpar filtros”.
- `mobile-documento-novo.png` — envio de documento em mobile.
- `mobile-documento-detalhe.png` — detalhe do documento em mobile.
- `mobile-documento-substituir.png` — substituição em mobile.
- `mobile-assistente-chat.png` — assistente em mobile com citação, “Documentos do condomínio”, botão “Histórico de conversas” e composer.
- `mobile-assistente-historico.png` — `Sheet` “Histórico de conversas” aberto.
- `mobile-perfil.png` — perfil em mobile.
- `mobile-design-system.png` — página do Design System em mobile (tokens com `success-strong`/`destructive-strong`).
- `mobile-drawer-navegacao.png` — drawer de navegação mobile aberto via botão de menu, com itens “Em breve” desabilitados.

## 5. Checklist de acessibilidade, contraste e layout

| Item | Verificação/resultado |
|---|---|
| Landmarks | `header`, `main`, `nav` (“Navegação principal” no desktop; “Navegação inferior” no mobile; “Navegação do condomínio” nas rotas contextuais) validados em testes E2E. |
| Headings | **1 `h1` por página** (públicas e autenticadas) e títulos de seção em `h2`; corrigido no QA: telas de autenticação não tinham `h1` (CardTitle agora aceita `as="h1"`; SectionCard usa `h2`). Teste E2E exige exatamente 1 `h1`. |
| `aria-current`/`aria-disabled` | Item ativo da sidebar/bottom nav/abas contextuais com `aria-current="page"`; itens “Em breve” com `aria-disabled="true"`, `title="Em breve"` e sem link; itens contextuais sem condomínio com `aria-disabled` e tooltip “Selecione um condomínio para acessar”. |
| Foco e teclado | Skip-link é o primeiro foco no shell e leva a `#conteudo-principal`; ordem de tabulação do login validada (e-mail → “Esqueceu sua senha?” → senha → Entrar); drawer mobile prende foco no `Sheet`, fecha com `Esc` e devolve foco ao gatilho; `Sheet`/`Dialog` têm botão “Fechar” com área 44×44. |
| Rótulos e erros | Campos com `label` associado, `autocomplete`, `aria-invalid`, `aria-describedby` e mensagens `role="alert"` preservados; testes unitários e E2E cobrem formulários. |
| Ícones | Ícones decorativos com `aria-hidden="true"` (Lucide); ícones de estado acompanhados de texto; botões de ícone com `aria-label`. |
| Contraste (WCAG, fundo `#FFFFFF`/`#F6F8FA`/tints) | `foreground` 12,92/12,13; `muted-foreground` 5,45/5,12; `primary` 14,10; `success-strong` 6,43/6,04/5,67; `destructive-strong` 6,20/5,82/5,43; `warning-strong` 5,61; `copper-strong` 5,96. Tokens puros `success` (4,39 sobre fundo) e `destructive` (4,25 sobre fundo) foram substituídos por `*-strong` em textos de `Alert`, `Badge`, erros de formulário, badge de indexação e tendências. `copper` puro (3,57) permanece apenas em ícones/detalhes não textuais. |
| Alvos de toque | Inputs/selects/textarea 44px; topbar mobile (menu, seletor, usuário) ≥44px; bottom nav com 57px de altura; gatilhos de Sheet/filtros/histórico e botões de fechar com 44px; links inline de texto seguem o Design System (controles principais ≥44px). |
| Layout/overflow | `scrollWidth - innerWidth = 0` em todas as rotas testadas nos dois projetos (1280/390) e nas auditorias 360/768 da Etapa D; tabela do `/design-system` rola internamente no wrapper, sem overflow da página. |
| Consistência | Tokens semânticos (zero hex em componentes, exceto `themeColor` no metadata), Geist/Inter/Geist Mono, raios 12px em cards, sombras leves, variantes e estados hover/focus/disabled consistentes; microcopy pt-BR revisada; `Sheet`/`Dialog` coerentes. |
| Estados | Loading (`Skeleton`), vazio (`EmptyState`), erro (`ErrorState`), sucesso (`Alert success`), limite/atenção (`Alert warning`) e desabilitado/submetendo presentes nas telas principais. |

## 6. Problemas encontrados e corrigidos

- **Telas de autenticação sem `h1`:** `CardTitle` era sempre `div`; adicionado suporte a `as` e aplicado `as="h1"` nas telas de login/cadastro/recuperar/redefinir/verifique-email; `SectionCard` passou a usar `h2`. Validado por testes E2E de headings.
- **Ordem de foco do login:** o teste inicial esperava e-mail → senha direto, mas o layout coloca o link “Esqueceu sua senha?” antes do campo Senha (ordem visual acessível); expectativa do teste ajustada para refletir a ordem real (sem mudança de UI).
- **Base URL/porta do Playwright:** `webServer` fixava `npm run start` na porta 3000; atualizado para derivar a porta de `APP_URL`, viabilizando execução isolada em 3110 sem conflito com servidor local.
- **Falha de execução do assistente sem variável de ambiente local:** na primeira rodada o servidor iniciado pelo Playwright não herdou a chave fictícia de OpenAI e exibiu corretamente “Assistente indisponível neste ambiente”; reexecutado com a variável local definida, o chat/citação foram validados. Não é bug de aplicação — comportamento esperado sem `OPENAI_API_KEY`.
- Correções da Etapa D revalidadas visualmente no QA: overflow da landing em 360px, sidebar sem truncamento, alvos de toque, safe-area da bottom nav, `Sheets` que fecham ao selecionar/navegar, foco/`Esc` do drawer e contraste AA com tokens `*-strong`.

## 7. Limitações registradas

- **Upload real no ambiente local:** falha com `STORAGE_UNAVAILABLE` (CORS/rede do Storage no navegador local; comportamento já conhecido, sem alteração de código). No QA foram validados o formulário de envio e os estados de documentos com dados de teste criados no condomínio de teste; a lógica de upload/prepare/confirm permanece coberta por testes unitários e deve ser homologada em ambiente com CORS configurado (produção).
- **OpenAI local:** `.env.local` não possui `OPENAI_API_KEY`; usada variável fictícia apenas para renderizar o painel do assistente no QA (nenhuma pergunta foi enviada). Em produção o serviço está configurado.
- **`SUPABASE_SERVICE_ROLE_KEY` ausente no `.env.local`:** durante os logins locais os logs registraram `audit_write_failed` (“SUPABASE_SERVICE_ROLE_KEY não configurada”), sem bloquear o fluxo (fallback existente). Não foram alterados auth/auditoria; registrar como limitação do ambiente local.
- **Dados de teste:** QA visual/E2E usou exclusivamente usuário, organização, condomínio, documentos e conversa de teste; removidos integralmente ao final (§8). Nenhum screenshot de produção/real foi gerado.
- Itens “Em breve” permanecem sem funcionalidade (escopo aprovado); white-label segue apenas preparado (Fase 7).

## 8. Limpeza do usuário e dados de teste (MCP `supabase-condo`)

- Usuário de teste descartável: `qa.etapa-e.20261229@example.com` (organização “QA Etapa E”, condomínio “Condomínio QA Etapa E”, 4 documentos e 1 conversa com 2 mensagens, criados apenas para o QA).
- **Antes da limpeza (contagens):** `test_auth_users=1`, `test_profiles=1`, `test_orgs=1`, `test_condos=1`, `test_docs=4`, `test_convs=1`, `test_audit=8`.
- **Ações executadas:** exclusão dos `audit_logs` do usuário/organização de teste; exclusão da organização de teste (cascata de condomínio, documentos, chunks, conversas, mensagens, ai_usage e members); exclusão de `public.users` e `auth.users` do usuário de teste; remoção de 4 registros de auditoria `document.deleted` gerados pela cascata (órfãos, sem ator/organização).
- **Depois da limpeza (verificação):** todos os indicadores de teste = **0** (`test_auth_users`, `test_profiles`, `test_orgs`, `test_condos`, `test_docs`, `test_convs`, `test_audit`, `orphan_msgs`, `null_audit_rows`). Totais do banco retornaram ao baseline: **1 usuário, 1 perfil, 1 organização, 1 membership, 1 condomínio, 1 documento, 2 conversas, 8 mensagens, 14 ai_usage, 21 audit_logs** — idênticos ao estado anterior ao QA, sem resíduo.

## 9. Parecer final sobre os critérios de aceitação do briefing (seção 11)

| Critério | Parecer |
|---|---|
| 1. Design System e identidade visual da plataforma aplicados (tokens semânticos, Geist/Inter/Geist Mono, primitivos, shared, marca “Síndico Assistente IA”, favicon, preparação white-label) | **Atendido.** Tokens em `globals.css`, zero hex em componentes (exceto `themeColor`), marca/BrandMark/icon.svg, `/design-system` viva. |
| 2. Telas principais redesenhadas com dados reais e estados completos | **Atendido.** Landing, auth, painel, condomínios/contexto, documentos (lista/novo/detalhe/substituir), assistente, perfil e `/design-system`; dashboard apenas com dados reais; loading/vazio/erro/sucesso/limite presentes. |
| 3. Shell e navegação (sidebar desktop, topbar, bottom nav mobile, drawer `Sheet`, skip-link, seletor de condomínio, menu do usuário, itens “Em breve” desabilitados, itens contextuais) | **Atendido.** Validado por testes RTL e E2E (inclui `aria-current`, `aria-disabled`, foco/`Esc`/retorno de foco e alvos ≥44px). |
| 4. Responsividade mobile-first (360/390/768/1280) sem overflow horizontal/quebras | **Atendido.** Auditoria com 0 overflow em todas as rotas × larguras; tabelas adaptadas e filtros em `Sheet` no mobile. |
| 5. Acessibilidade e contraste AA (landmarks, headings, foco visível, teclado, rótulos/erros, ícones, alvos de toque, contraste de tokens) | **Atendido** como referência técnica WCAG 2.1 AA, com tokens `success-strong`/`destructive-strong` para AA em fundos claros. Ressalva: o requisito formal de acessibilidade do produto segue pendência do PO (Q-22); links textuais inline mantêm densidade compacta do DS. |
| 6. Sem alteração de banco/RLS/auth/lógica de negócio ou novas dependências de UI | **Atendido.** Nenhuma migration/DDL/DML de produto; apenas leitura/limpeza do usuário de teste via MCP; `@playwright/test` já existia; somente Chromium instalado localmente. |
| 7. Testes automatizados e build verdes (unitários, build, lint, tipos, formatação) | **Atendido.** `format:check`, `lint`, `typecheck`, `test:unit` (53 arquivos/370 testes) e `build` aprovados; suíte E2E criada e executada (37 aprovados/3 ignorados/0 falhas). |
| 8. QA visual em desktop e mobile com Playwright/Chromium, screenshots e evidências versionadas | **Atendido com limitação registrada.** 33 screenshots em `workspace/reports/evidence/etapa-e/`; upload real local bloqueado por CORS/rede do Storage e OpenAI local sem chave real (UI validada com variável fictícia; nenhuma chamada externa). Fluxo de upload coberto por testes unitários; recomenda-se smoke de upload em produção/homologação com CORS configurado. |
| 9. Isolamento/segurança e proteção de dados reais durante o QA | **Atendido.** Rotas protegidas retornam 307 → login; nenhum dado real foi tocado; uso de usuário/condomínio exclusivamente de teste e limpeza confirmada (baseline restaurado). |
| 10. Documentação e governança (relatórios B/C/D/E, DESIGN_SYSTEM atualizado, ADR-015/approval preservados) | **Atendido.** Relatórios versionados; `DESIGN_SYSTEM.md` e `/design-system` atualizados com tokens `*-strong`; PRD/ADRs/approvals/AGENTS não alterados. |
| 11. Deploy de produção Vercel READY com rotas/headers validados | **Atendido.** Etapa D (`ae0ad65` / `dpl_9AyPnwBja1XDmezbGzujGmwV6nV8`) e Etapa E (`d472b3a` / `dpl_G5TuYAHruJkhBs4HCvoQAF3y4Rsd`) com deploy **READY**; públicas 200, protegidas 307, 404 e headers de segurança validados em `https://trygg-condo-tech.vercel.app` (ver §11). |

## 10. Testes finais executados (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** (0 erros/warnings) |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso — 53 arquivos, 370 testes aprovados** |
| `npm run build` | **Sucesso** |
| `npm run test:e2e` (APP_URL local :3110, projetos `chromium` e `mobile-chromium`) | **37 aprovados, 3 ignorados (específicos de projeto), 0 falhas** (40 testes) |

## 11. Deploy de produção (Vercel) — Etapa E executado

- **CI do PR #27:** `Qualidade (format, lint, tipos, unit, build)` e `Vercel` concluídos com **sucesso**; `Banco local (Supabase + pgTAP)` e `E2E (Playwright)` condicionais ignorados (sem alterações de banco; job E2E do CI permanece condicional por `ENABLE_E2E=true`).
- **Merge:** PR #27 integrado em `main` via squash — commit `d472b3ad85bac91b933f7390771fb26bce82f7c4`.
- **Deploy automático de produção:** `dpl_G5TuYAHruJkhBs4HCvoQAF3y4Rsd` — **READY**, `target: production`, commit `d472b3a` (`main`); URL `https://trygg-condo-tech-qxxi2bas6-ejulian.vercel.app`; aliases `https://trygg-condo-tech.vercel.app` (+ `-ejulian`/`-git-main-ejulian`).
- **Validações HTTP em `https://trygg-condo-tech.vercel.app`:** `/` 200 (marca “Síndico Assistente IA”), `/login` 200 (`<h1>` presente; marca presente), `/cadastro` 200, `/recuperar-senha` 200, `/icon.svg` 200, rota inexistente 404; `/painel` 307, `/condominios` 307, `/perfil` 307, `/design-system` 307, `/condominios/<id>/documentos` 307, `/condominios/<id>/assistente` 307 (proteção de autenticação). Headers de segurança presentes (HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`); `x-powered-by` ausente.
- A Etapa D também foi implantada e validada isoladamente: `ae0ad65` / `dpl_9AyPnwBja1XDmezbGzujGmwV6nV8` — **READY**.
