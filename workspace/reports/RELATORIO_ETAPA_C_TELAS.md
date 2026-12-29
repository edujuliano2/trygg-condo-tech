# Relatório — Etapa C: Telas (shell, autenticação, painel, condomínios, documentos, assistente, perfil e landing)

**Data:** 29/12/2026
**Responsável:** Engineer (UI/UX — `engineer.md` §5.1; ADR-009)
**Branch/PR:** `feat/telas-design-system` — PR #24 (merge squash em `main`)
**Referências:** briefing de Design System Premium aprovado pelo PO em 29/12/2026; `workspace/approvals/APROVACAO_DESIGN_SYSTEM_v1.0.md`; ADR-015; `docs/design/DESIGN_SYSTEM.md`; ADR-009; ADR-008

## 1. Escopo executado (somente Etapa C)

Aplicação do Design System v1.0 às telas do produto, preservando integralmente banco de dados, RLS, autenticação (fluxos/actions/validações), integrações, auditoria, limites de IA e regras de negócio. **Nenhuma migration, função de banco, dependência ou alteração de RLS/auth/lógica de negócio foi realizada.**

Entregas: shell (sidebar desktop, topbar, bottom nav mobile, drawer Sheet, skip-link, seletor de condomínio com dados reais e menu do usuário), telas de autenticação, dashboard `/painel`, `/condominios`, `/condominios/[id]` (navegação contextual Visão geral · Documentos · Assistente IA), documentos (tabela desktop/lista mobile, busca/filtros, detalhe, upload e substituição), assistente refatorado em componentes, perfil, landing `/`, estilos de carregamento/erro e testes RTL. `/design-system` foi mantida.

## 2. Arquivos criados e modificados

**Criados (código):**
- `src/lib/format.ts` — `formatDateTimePtBr`, `formatDatePtBr`, `getInitials`, `normalizeSearchText`.
- Shell/navegação: `src/components/layout/navigation.ts`, `sidebar-navigation.tsx`, `condominium-switcher.tsx`, `app-shell.tsx`.
- Contexto de condomínio: `src/components/condominiums/condominium-context-header.tsx`, `condominium-search-list.tsx`.
- Documentos: `src/components/documents/document-list.tsx`.
- Assistente: `src/components/assistant/assistant-panel.tsx`, `chat-message.tsx`, `source-citation.tsx`, `document-reference.tsx`, `suggested-action.tsx`, `conversation-history.tsx`.
- Dashboard: `src/server/dashboard/service.ts` (`summarizeDocumentStatuses`, `getOrganizationDocumentsOverview`), `src/app/(app)/painel/loading.tsx`.
- Testes: `tests/unit/layout-navigation.test.tsx`, `condominiums-list.test.tsx`, `documents-list.test.tsx`, `dashboard-summary.test.ts`, `assistant-panel.test.tsx` (evolução de `assistant-chat.test.tsx`), `auth-forms.test.tsx`, `landing-page.test.tsx`.
- Este relatório.

**Modificados:**
- Shell: `src/app/(app)/layout.tsx`, `src/components/layout/user-menu.tsx` (Avatar + DropdownMenu, mantendo `signOutAction`), `src/components/brand/brand-mark.tsx` (tom `inverse` para superfícies escuras).
- Autenticação: `src/app/(auth)/layout.tsx` (layout em duas colunas com marca/benefícios no desktop), `src/components/auth/{login-form,signup-form,forgot-password-form,reset-password-form}.tsx`, `src/app/(auth)/redefinir-senha/page.tsx`, `src/app/(auth)/cadastro/verifique-email/page.tsx`.
- Dashboard/condomínios: `src/app/(app)/painel/page.tsx`, `src/app/(app)/condominios/{page,loading,novo/page,novo/loading,[id]/page,[id]/loading,[id]/not-found}.tsx`.
- Documentos: `src/app/(app)/condominios/[id]/documentos/{page,loading,novo/page,novo/loading,[documentId]/page,[documentId]/not-found,[documentId]/substituir/page}.tsx`.
- Assistente: `src/app/(app)/condominios/[id]/assistente/{page,loading}.tsx`; removidos `assistant-chat.tsx`, `citation-list.tsx`, `conversation-list.tsx` (substituídos pelos novos componentes).
- Perfil/público: `src/app/(app)/perfil/{page,loading}.tsx`, `src/app/page.tsx`, `src/app/global-error.tsx` (cores de sistema, sem hex).
- Removido `src/components/layout/header.tsx` (legado, não utilizado após o novo shell).

## 3. Decisões de design e UX

### 3.1 Shell e navegação
- **Sidebar desktop fixa (256px)** com superfícies `bg-sidebar`, marca (`BrandMark`) + nome da organização, e seções: Visão geral, Gestão, Inteligência e Configurações.
- **Topbar** com seletor de condomínio (DropdownMenu; dados reais via `listCondominiums` sob RLS), menu do usuário (Avatar + iniciais, e-mail, organização, papel, “Meu perfil” e “Sair”) e botão de navegação no mobile.
- **Mobile:** drawer em `Sheet` (lateral esquerda) com a mesma navegação + **bottom nav** fixa (`Painel`, `Condomínios`, `Assistente`, `Perfil`), com `aria-current` no item ativo e altura de toque confortável.
- **Skip-link** “Pular para o conteúdo” apontando para `#conteudo-principal`; foco visível em links/controles.
- **Itens “Em breve” (desabilitados, sem link, `aria-disabled="true"`, `title="Em breve"`, selo “Em breve”):** Central de atividades, Tarefas, Comunicados, Atas e reuniões, Ocorrências e riscos, Integração WhatsApp, Equipe e permissões e Configurações.
- **Itens contextuais:** “Documentos” e “Assistente IA” apontam para `/condominios/<id>/documentos` e `/condominios/<id>/assistente` quando há um condomínio válido (UUID) no caminho; fora do contexto ficam desabilitados com indicação “Escolha um condomínio” (e no bottom nav o Assistente fica desabilitado com tooltip).
- **Navegação contextual do condomínio:** cabeçalho reutilizável `CondominiumContextHeader` com abas acessíveis “Visão geral”, “Documentos” e “Assistente IA” (`aria-current="page"`), exibido nas rotas do condomínio.

### 3.2 Autenticação
- Layout público em duas colunas (desktop): painel `primary` com marca, proposta de valor e benefícios; formulário à direita. No mobile, marca compacta acima do cartão.
- Formulários mantêm **ids, labels, validações, mensagens, autocomplete e actions existentes**, com foco em 44px, erros com `role="alert"` associados por `aria-describedby` e botões em `h-11`.
- Estados de “link inválido/expirado” e “verifique seu e-mail” redesenhados com ícone, texto e ações preservadas.

### 3.3 Painel `/painel` (somente dados reais)
- Indicadores reais: **Condomínios** (contagem da organização), **Documentos** (total visível sob RLS), **Indexados** (estado `indexed`), **Perguntas de IA no mês** (RPC existente `get_ai_usage_summary`, usando o primeiro condomínio da organização; quando não há condomínio ou RPC indisponível, exibe “—” e dica explicativa).
- Listas reais: “Condomínios recentes” (ordenados por `updated_at`) e “Documentos recentes” (últimos 5 visíveis, com badge de indexação e link para detalhe).
- Novo serviço `getOrganizationDocumentsOverview` apenas **consulta** `condominium_documents` sob RLS (sem criar tabela/função/DB). Contagens agregadas por função pura testada.
- Estados: `Skeleton` em `loading.tsx`, `ErrorState` com “Tentar novamente”, `EmptyState` para primeiro condomínio, vazio de documentos com orientação.

### 3.4 Condomínios e documentos
- `/condominios`: `PageHeader` com ação “Novo condomínio”, busca client-side por nome/endereço (ignora acentos) com contagem `aria-live`, `ListRow` com link para detalhe, `EmptyState` e `ErrorState`.
- `/condominios/[id]`: `CondominiumContextHeader`, três `StatCard` reais (Documentos, Indexados, Pendências via `getCondominiumIndexingSummary`), `DataList` de informações e formulário de edição preservado.
- `/condominios/[id]/documentos`: `DocumentList` com **tabela semântica no desktop** (Título, Estado, Tipo, Tamanho, Enviado em, Enviado por, ação) e **lista de cards no mobile** (`ListRow`). Busca por título/arquivo/autor e filtro por estado de indexação são **client-side sobre a página atual** (paginação server-side de 20 itens preservada); no mobile os filtros abrem em `Sheet` inferior. Auto-refresh de indexação e paginação mantidos.
- Detalhe do documento: cabeçalho com ações Baixar/Substituir, informações em `DataList`, painel de indexação preservado (retry/estados) e “Zona de risco” com exclusão confirmada em etapa (`role="alert"` e foco no botão de confirmar, como antes).
- Upload/substituição: fluxo (validar → preparar → upload assinado → confirmar), campos, mensagens e auto-indexação preservados; páginas com `PageHeader` e retorno contextual.
- Páginas de loading (`Skeleton`) e `not-found` migradas para `EmptyState`/`PageHeader`.

### 3.5 Assistente de IA
- Refatorado em componentes reutilizáveis: `AssistantPanel` (estado/envio/limite/erro), `ChatMessage` (bolhas usuário/IA), `SourceCitation` (fonte + “Abrir documento” via URL assinada + “Ver trecho”), `DocumentReference` (documento/página), `SuggestedAction` (sugestões clicáveis que preenchem o campo) e `ConversationHistory` (aside no desktop e `Sheet` no mobile).
- Preservados: RAG, citações, limites (D-20), auditoria, ações server-side, consumo exibido (`x/y nesta hora · a/b neste mês`), privacidade e exclusão de conversas.
- Novos estados de UX: sugestões de pergunta no estado inicial; aviso `Alert variant="warning"` e bloqueio do envio quando o limite de perguntas é atingido; aviso discreto quando uma resposta não cita trechos; botão “Tentar novamente” mantendo a pergunta em caso de indisponibilidade.
- Estados de indexação (`AssistantAvailability` + auto-refresh) preservados com os mesmos textos/links.

### 3.6 Perfil, landing e respostas do sistema
- Perfil: `PageHeader`, `SectionCard` “Dados da conta” com `DataList` (nome, e-mail, organização, papel), alerta de alteração de e-mail pendente e formulários de nome/e-mail/senha preservados.
- Landing `/`: página pública com header (marca + Entrar/Criar conta), hero, cartões de recursos (condomínios, documentos pesquisáveis, assistente com fontes), destaques de segurança/multi-tenant, CTA final e footer; textos da marca via `BRAND`.
- `global-error.tsx` sem valores hex (cores de sistema `Canvas`/`CanvasText`/`GrayText`).

## 4. Verificações executadas (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** — todos os arquivos no padrão Prettier |
| `npm run lint` | **Sucesso** — 0 erros/0 warnings |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso** — **53 arquivos, 369 testes aprovados** (350 existentes preservados/ajustados + 19 novos) |
| `npm run build` | **Sucesso** — todas as rotas compiladas (incluindo landing estática `/`, `/icon.svg` e rotas dinâmicas) |
| Servidor local (`next start` em `127.0.0.1:3105`) | `/` 200, `/login` 200, `/cadastro` 200, `/recuperar-senha` 200, `/cadastro/verifique-email` 200, `/icon.svg` 200; `/painel` 307, `/condominios` 307, `/perfil` 307, `/design-system` 307, `/condominios/<id>/documentos` 307, `/condominios/<id>/assistente` 307 (proteção de autenticação) |
| Headers (`/` local) | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` restritiva |
| Varredura de hex em `src` (.tsx/.ts) | **1 ocorrência** — apenas `themeColor` no metadata de `src/app/layout.tsx` (permitido pela Etapa B) |

**Testes adicionados/atualizados:**
- `layout-navigation.test.tsx`: extração de condomínio por UUID, item ativo, itens “Em breve” sem link/`aria-disabled`/tooltip, Documentos/Assistente contextuais, `AppShell` (skip-link, marca, seletor, menu do usuário, drawer, bottom nav e Assistente habilitado com condomínio).
- `condominiums-list.test.tsx`: busca sem acento, contagem, vazio e navegação contextual do condomínio.
- `documents-list.test.tsx`: tabela acessível + lista mobile, links de detalhe, badges, filtros por busca/estado e limpar filtros.
- `dashboard-summary.test.ts`: agregação de estados de indexação (incluindo entrada vazia).
- `assistant-panel.test.tsx`: casos existentes preservados + sugestões de pergunta e limite atingido.
- `auth-forms.test.tsx`: campos, `autocomplete`, links e botões dos quatro formulários.
- `landing-page.test.tsx`: título, recursos e CTAs públicos.

## 5. Problemas encontrados e limitações conhecidas

- Nenhum bloqueio técnico. O lint apontou `setState` síncrono em efeito para fechar o drawer mobile; ajustado removendo o efeito (o fechamento ocorre via `onNavigate` nos links).
- Filtros e busca de condomínios/documentos são aplicados no cliente sobre os itens carregados (condomínios: lista completa da organização; documentos: página atual de 20 itens), preservando a paginação server-side existente.
- O dashboard exibe consumo de IA da organização via RPC existente usando o primeiro condomínio da organização; sem condomínio (ou RPC indisponível), o indicador mostra “—” sem inventar dados.
- Formulários de upload/substituição/exclusão/download/retry e painel de indexação mantiveram lógica e componentes; apenas páginas e estados visuais ao redor foram migrados (mudanças de markup mínimo).
- Mantidas as pendências já registradas: CORS do Storage não verificado; E2E/QA visual com Playwright pendente (Etapa E); Sentry sem DSN (PL-01); PL-09 LGPD antes de dados reais; sem streaming de IA.

## 6. Deploy de produção (Vercel) — executado

- **CI do PR #24:** checks `Qualidade (format, lint, tipos, unit, build)` e `Vercel` concluídos com **sucesso**; `Banco local (Supabase + pgTAP)` e `E2E (Playwright)` condicionais ignorados (sem alterações de banco/E2E).
- **Merge:** PR #24 integrado em `main` via squash — commit `5eb7940978a01905b804ba5bb17d8dc501f74172`.
- **Deploy automático de produção:** `dpl_EoYQmBLfxaT76Kes9Q2duX7Em6sx` — **READY**, `target: production`, commit `5eb7940` (`main`); URL `https://trygg-condo-tech-fc7c6n6yf-ejulian.vercel.app`; aliases `https://trygg-condo-tech.vercel.app` (+ `-ejulian`/`-git-main-ejulian`). Build concluído sem erros.
- **Validações HTTP em `https://trygg-condo-tech.vercel.app`:** `/` 200 (landing com marca “Síndico Assistente IA”), `/login` 200, `/cadastro` 200, `/recuperar-senha` 200, `/icon.svg` 200; `/painel` 307, `/condominios` 307, `/perfil` 307, `/design-system` 307, `/condominios/<id>/documentos` 307 e `/condominios/<id>/assistente` 307 (proteção de autenticação). Headers de segurança presentes (HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`); `x-powered-by` ausente.

## 7. Pendências para as próximas etapas

- **Etapa D:** refinamentos premium (microcopy, espaçamentos finos, consistência de estados e transições, ajustes de acessibilidade visual).
- **Etapa E:** QA visual com Playwright/Chromium e usuário de teste descartável; screenshots e evidências; validação de responsividade (360/768/1280px), foco/teclado e contraste.
- Itens marcados “Em breve” permanecem sem funcionalidade até aprovação de requisitos específicos.
- White-label por organização (Fase 7) permanece apenas preparado (tokens + `data-org-theme` + `brand.ts`).
