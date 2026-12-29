# ADR-015 — Design System e identidade visual (tokens semânticos, tipografia, biblioteca de componentes e preparação white-label)

**Status:** ✅ **APROVADO** — diretriz do Product Owner em 29/12/2026 (briefing de Design System Premium aprovado; ver `workspace/approvals/APROVACAO_DESIGN_SYSTEM_v1.0.md`)
**Data:** 29/12/2026
**Incremento:** Design System (Etapa B do briefing aprovado; transversal aos incrementos)
**Decisores:** Product Owner (diretriz); Engineer (proposta/operacionalização — responsável por UI/UX, ADR-009)
**Referências:** briefing de Design System Premium (29/12/2026); ADR-009; `engineer.md` §5.1; `docs/design/DESIGN_SYSTEM.md`; PRD §5.3 (white-label — Fase 7), §6 (RNF-03 responsividade)

## Contexto

O produto tem posicionamento SaaS executivo premium minimalista (controle, confiança, organização, inteligência, sofisticação e facilidade). A interface do Incremento 3 evoluiu sobre tokens neutros iniciais (oklch monocromáticos) e componentes shadcn/ui básicos, sem uma paleta de marca consolidada, sem escala tipográfica própria, sem biblioteca completa de primitivos (badge, dialog, sheet, tabs, tooltip, select, table etc.) e sem preparação formal para white-label (Fase 7).

O Product Owner aprovou em 29/12/2026 o briefing de Design System Premium (Etapas A–E) e as decisões de confirmação: itens não implementados da navegação como “Em breve” desabilitados (Etapa C); dashboard apenas com dados reais; marca “Síndico Assistente IA” com `BrandMark`; somente tema claro neste ciclo (tokens `.dark` preparados); dependências Radix/primitivos autorizadas; QA visual com Chromium Playwright + usuário descartável (Etapa E); criação de `docs/design/DESIGN_SYSTEM.md`, registro de aprovação e desta ADR.

## Decisão

### 1. Paleta e tokens semânticos

- Adotar a paleta oficial em **CSS variables semânticas** em `src/app/globals.css`, mapeadas no `@theme inline` do Tailwind v4 (nenhum hex espalhado pelos componentes):
  - **Primary** `#172B4D`; **Background** `#F6F8FA`; **Surface/Card** `#FFFFFF`; **Foreground** `#253247`; **Success** `#16836B`; **Warning** `#C58A43`; **Destructive** `#C64F52`; **Border/Input** `#DCE3EA`; **Accent Copper** `#B8794B`.
  - Tokens derivados semanticamente nomeados quando necessários para contraste/uso: `--copper`/`--copper-foreground`/`--copper-strong`, `--success`/`--success-foreground`, `--warning`/`--warning-foreground`/`--warning-strong`, `--destructive`/`--destructive-foreground`, `--secondary`, `--muted`/`--muted-foreground`, `--accent`/`--accent-foreground` (superfícies de hover/interação do shadcn — distinto do “Accent Copper”, que usa tokens próprios `copper`), `--popover`, `--ring`, `--chart-1..5` e tokens de `sidebar`.
  - Superfícies (`card`, `popover`, `sidebar`) derivadas da paleta clara; bordas discretas; sombras leves centralizadas em tokens (`--shadow-xs/sm/md`).
- Tokens de layout: `--radius` = **12px** (cards em `rounded-lg`), raios derivados (`sm` 8px, `md` 10px, `lg` 12px, `xl` 16px), grid base 8px (4px para ajustes finos), inputs/select/textarea com altura **44px** (`h-11`), botões default **40px** (`h-10`), `sm` 36px (`h-9`), `lg` 44px (`h-11`), `icon` 40px (`size-10`).
- **Tema claro** como único tema ativo; bloco `.dark` com paleta escura coerente preparado nos mesmos tokens, sem seletor de tema na interface.

### 2. Tipografia

- **Geist** para títulos/indicadores (`font-display`), **Inter** para texto (`font-sans`) e **Geist Mono** para conteúdo técnico (`font-mono`), via `next/font/google` (`display: swap`, subset `latin`) em `src/app/layout.tsx`.
- Expor as famílias como variáveis de tema `--font-display`, `--font-sans`, `--font-mono` no `@theme inline`; aplicar `font-sans` no `body` e `font-display` em títulos/`CardTitle`/`PageHeader`/indicadores (`StatCard`).

### 3. Biblioteca de componentes

- **Primitivos `src/components/ui/*`** (base shadcn/ui + Radix, API/variantes existentes preservadas):
  - atualizados: `button` (alturas/estados/foco), `input`, `textarea`, `label`, `card` (raio 12px, sombra leve, hierarquia tipográfica), `alert` (variantes default/destructive/success/warning);
  - criados: `badge` (default/secondary/success/warning/destructive/outline/copper), `table`, `skeleton`, `separator`, `sheet` (Radix Dialog), `dialog`, `dropdown-menu`, `tabs`, `tooltip`, `avatar`, `select`.
- **Componentes compartilhados `src/components/shared/*`:** `PageHeader`, `FormField`, `EmptyState`, `ErrorState`, `ListRow`/`DataList`, `StatCard`, `SectionCard`.
- **Dependências Radix autorizadas (versões fixadas):** `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-tabs`, `@radix-ui/react-tooltip`, `@radix-ui/react-select`, `@radix-ui/react-separator`, `@radix-ui/react-avatar` (além de `@radix-ui/react-slot` e `@radix-ui/react-label` já existentes). Sem novas bibliotecas de UI/estilo fora dos primitivos autorizados.
- Página interna protegida `/design-system` (dentro de `(app)`, sem link na navegação principal) exibindo tokens e componentes reais como documentação viva.
- A refatoração das telas de negócio para os novos padrões ocorre nas Etapas C/D; a Etapa B não altera fluxos/lógica de negócio.

### 4. Identidade visual e preparação white-label (Fase 7)

- Centralizar marca em `src/lib/brand.ts` (`BRAND.productName = "Síndico Assistente IA"`, short name, empresa, descrição, atributo futuro `data-org-theme`).
- Criar `src/components/brand/brand-mark.tsx` (monograma geométrico + wordmark, variantes `full`/`compact`, acessível, usando tokens) e `src/app/icon.svg` (favicon com o monograma da marca).
- Corrigir a marca exibida (“Síndico Assistente IA”) em metadata/título/template e onde havia textos corrompidos (“SA-ndico”) de marca (layout raiz, layout de autenticação, página inicial, header, descrição do pacote).
- **Preparação white-label (sem UI de configuração por organização nesta fase):** documentar em `docs/design/DESIGN_SYSTEM.md` como sobrescrever nome/logotipo/cor primária/favicon/identidade da organização no futuro via variáveis CSS em escopo (`[data-org-theme="..."] { --primary: ...; --copper: ...; }`) e configuração de marca por organização (Fase 7). Nada é configurável por organização agora.

### 5. Acessibilidade, estados e responsividade

- Manter `focus-visible` com anel de foco acessível (`ring` + `ring-[3px]`), `aria-invalid`, `disabled`, contraste AA (tokens de texto escolhidos para contraste sobre as superfícies claras; `warning-strong`/`copper-strong` para texto em tons de alerta/copper), HTML semântico e rótulos associados.
- Estados obrigatórios documentados e representados nos componentes: carregamento (`Skeleton`), vazio (`EmptyState`), erro com recuperação (`ErrorState`/`Alert`), sucesso e envio/desabilitado.
- Responsividade mobile-first preservada (ADR-009); `Sheet`/`Dialog` para overlays; tabelas com wrapper de rolagem horizontal.

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Tokens semânticos CSS + `@theme inline` (Tailwind v4) | Centraliza paleta, troca futura por organização (white-label), sem hex nos componentes | Exige disciplina de revisão | **Adotada** |
| Cores hard-coded por componente | Rapidez | Inconsistência, impossibilita white-label, viola briefing | Rejeitada |
| Biblioteca de UI externa adicional (ex.: MUI, Chakra) | Componentes prontos | Conflita com shadcn/ui/Radix já adotados, peso e identidade | Rejeitada |
| Radix primitives + wrappers shadcn-like locais | Acessibilidade robusta, sob controle do projeto, já alinhado ao stack | Mais arquivos | **Adotada** |
| Tema escuro com seletor neste ciclo | Flexibilidade | Fora do escopo aprovado (somente claro; `.dark` preparado) | Rejeitada |
| White-label completo agora | — | Fase 7; depende de modelo de dados/configuração por organização | Apenas preparação |

## Consequências

- Componentes passam a referenciar apenas tokens semânticos; mudanças de marca/tema tornam-se centralizadas em `globals.css`/`brand.ts`.
- A página `/design-system` serve como referência viva interna (protegida, sem link na navegação).
- Novos pacotes Radix fixados no `package.json` (compatíveis com React 19/Next 16); nenhuma alteração de banco, RLS, autenticação ou integrações.
- Etapas C/D/E seguem com a adoção dos componentes nas telas, itens futuros de navegação como “Em breve” desabilitados, dashboard somente com dados reais e QA visual com Playwright/Chromium.
- White-label (Fase 7) poderá sobrescrever tokens via `data-org-theme`/CSS e configuração de marca sem reescrever componentes, desde que a regra “sem hex em componentes” seja mantida.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Regressão visual/classes em telas existentes | Preservar API/variantes dos primitivos; manter todos os testes (326) passando; build + HTTP smoke local/produção |
| Contraste insuficiente em tons de alerta/copper | Tokens `warning-strong`/`copper-strong` para texto; revisão documentada no DESIGN_SYSTEM |
| Hex reintroduzido em componentes | Revisão no PR + regra documentada; tokens centralizados em `globals.css` |
| Dependências Radix incompatíveis/instáveis | Versões exatas; testes de renderização dos primitivos; build verificado |
| Escopo white-label antecipado | Apenas preparação/documentação; sem UI/configuração por organização |

## Referências

- `workspace/approvals/APROVACAO_DESIGN_SYSTEM_v1.0.md`
- `docs/design/DESIGN_SYSTEM.md`
- ADR-009 (diretriz de design UI/UX); `engineer.md` §5.1
- briefing de Design System Premium aprovado pelo Product Owner em 29/12/2026
