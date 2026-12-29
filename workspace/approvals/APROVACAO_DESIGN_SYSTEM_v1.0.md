# Registro de Aprovação — Design System Premium (Etapa B) — v1.0

**Data:** 29/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento de referência:** briefing de Design System Premium aprovado pelo Product Owner em 29/12/2026 (posicionamento, paleta, tipografia, padrões visuais e etapas A–E)
**Responsável:** Engineer (também responsável por UI/UX — `engineer.md` §5.1; ADR-009)

## Evidência da aprovação

Em 29/12/2026, o Product Owner aprovou o briefing de Design System Premium e respondeu de forma explícita às perguntas de confirmação:

> “1) deixar em breve, 2) so dados reais, 3) ok, 4) ok, 5) ok, 6) sim, 7) ok”

Interpretação registrada pelo Engineer:

1. **Itens de navegação ainda não implementados:** permanecerão visíveis como **“Em breve” desabilitados** (a implementação visual da navegação é da Etapa C; nesta etapa não há alteração de navegação de negócio).
2. **Dashboard:** exibe **somente dados reais** (sem métricas fictícias/placeholder).
3. **Marca:** exibida como **“Síndico Assistente IA”** com `BrandMark` (monograma geométrico + wordmark); correção de textos com mojibake (“SA-ndico”) onde aplicável.
4. **Tema:** **somente tema claro** neste ciclo; tokens `.dark` preparados no CSS, sem seletor de tema na interface.
5. **Dependências:** pacotes Radix/primitivos **autorizados** para os componentes da biblioteca de UI, com versões fixadas.
6. **QA visual:** **sim** — Chromium via Playwright e usuário de teste descartável autorizados (execução prevista para a Etapa E).
7. **Governança:** criação de `docs/design/DESIGN_SYSTEM.md`, deste registro de aprovação e da **ADR-015** (Etapa B).

## Escopo aprovado do briefing (resumo)

- **Posicionamento:** SaaS executivo premium minimalista — controle, confiança, organização, inteligência, sofisticação e facilidade (referências de padrão: Linear, Stripe, Vercel, Notion, Intercom, Mobbin, Studio Admin — sem cópia; identidade própria).
- **Paleta oficial:** Primary `#172B4D`; Background `#F6F8FA`; Surface `#FFFFFF`; Foreground `#253247`; Success `#16836B`; Warning `#C58A43`; Destructive `#C64F52`; Border `#DCE3EA`; Accent Copper `#B8794B`. Tokens semânticos em CSS variables (nenhum hex espalhado pelos componentes); tokens derivados (ex.: `copper`/`copper-strong`, `warning-strong`) quando necessário para contraste/uso.
- **Tipografia:** **Geist** (títulos/indicadores/display), **Inter** (texto), **Geist Mono** (técnico), via `next/font/google` com variáveis `--font-display`, `--font-sans`, `--font-mono`.
- **Padrões:** grid 8px (base 4px); cards raio **12px**; inputs/select/textarea altura **44px**; botões 40–44px (sm 36px, icon 40px); bordas discretas; sombras leves; fundo predominantemente claro; espaçamento generoso; hierarquia clara.
- **Biblioteca de componentes:** primitivos shadcn/ui-like em `src/components/ui/*` (atualizar `button`, `input`, `textarea`, `label`, `card`, `alert`; criar `badge`, `table`, `skeleton`, `separator`, `sheet`, `dialog`, `dropdown-menu`, `tabs`, `tooltip`, `avatar`, `select`) + componentes compartilhados em `src/components/shared/*` (`PageHeader`, `FormField`, `EmptyState`, `ErrorState`, `ListRow`/`DataList`, `StatCard`, `SectionCard`).
- **White-label (preparação, sem implementação por organização — Fase 7):** nome da plataforma, logotipo, cor primária, favicon e identidade da organização centralizados/preparados (`src/lib/brand.ts`, `src/components/brand/brand-mark.tsx`, `src/app/icon.svg`; estratégia de sobrescrita por `data-org-theme`/variáveis CSS documentada em `docs/design/DESIGN_SYSTEM.md`).
- **Etapas:** A (descoberta/auditoria) → **B (Design System — esta entrega)** → C (telas/fluxos) → D (detalhes/premium) → E (QA visual/Playwright/homologação).

## Limites e restrições

- **Sem alterações de banco de dados, RLS, autenticação, integrações ou lógica de negócio/rotas existentes** além de metadata/layout/tipografia/branding necessários à Etapa B.
- Sem ampliar escopo funcional, sem remover funcionalidades e sem introduzir dados fictícios em produção.
- White-label permanece apenas **preparado** (sem UI de configuração por organização; isso é Fase 7).
- Não alterar PRD, requisitos aprovados, ADRs 001–014 (apenas criar a ADR-015), approvals existentes, `AGENTS.md` e `.opencode/agents/*`; nenhum segredo solicitado, lido ou impresso.
- Publicação em produção via Vercel autorizada após merge em `main` (verificação de deploy READY e rotas/headers).
