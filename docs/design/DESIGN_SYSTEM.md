# Design System — Síndico Assistente IA (Trygg Condo Tech)

**Versão:** 1.0 (Etapa B do briefing de Design System Premium)
**Data:** 29/12/2026
**Status:** ✅ Aprovado pelo Product Owner (ver `workspace/approvals/APROVACAO_DESIGN_SYSTEM_v1.0.md` e ADR-015)
**Implementação:** tokens em `src/app/globals.css`; primitivos em `src/components/ui/*`; compartilhados em `src/components/shared/*`; marca em `src/lib/brand.ts`, `src/components/brand/brand-mark.tsx` e `src/app/icon.svg`; documentação viva em `/design-system` (rota interna autenticada, sem link na navegação principal).

> **Regra de ouro:** componentes usam **apenas tokens semânticos** (classes Tailwind derivadas de variáveis CSS como `bg-primary`, `text-muted-foreground`, `border-border`, `font-display`). **Nunca** espalhar valores hexadecimais pelos componentes.

---

## 1. Posicionamento e princípios

SaaS executivo premium minimalista: **controle, confiança, organização, inteligência, sofisticação e facilidade**. Referências de padrão de mercado (Linear, Stripe, Vercel, Notion, Intercom, Mobbin, Studio Admin) orientam qualidade — sem cópia; identidade própria.

Princípios práticos:

- Fundo predominantemente claro (`#F6F8FA`) com superfícies brancas (`#FFFFFF`), bordas discretas (`#DCE3EA`) e sombras leves.
- Hierarquia clara: títulos em Geist (display), texto em Inter, dados técnicos em Geist Mono.
- Espaçamento generoso em múltiplos de 4/8px; grid base 8px.
- Um único acento de marca (Primary azul-marinho `#172B4D`) e um acento secundário (Copper `#B8794B`) usado com parcimônia (ícones, detalhes, foco e marca).
- Acessibilidade como requisito de qualidade (WCAG 2.1 AA como referência técnica): foco visível, rótulos, contraste, semântica e estados acessíveis.
- Mobile-first (ADR-009): validar larguras comuns (360 / 768 / 1280px).

---

## 2. Tokens de cor

Definidos como CSS variables em `:root` (tema claro) com bloco `.dark` preparado (sem seletor de tema neste ciclo) e mapeados no `@theme inline` do Tailwind v4. Use sempre o token semântico — não o hex.

### 2.1 Paleta oficial

| Token semântico | Variável CSS | Valor (tema claro) | Uso principal |
|---|---|---|---|
| Primary | `--primary` | `#172B4D` | Ações primárias, títulos de marca, superfícies escuras |
| Primary foreground | `--primary-foreground` | `#FFFFFF` | Texto sobre primary |
| Background | `--background` | `#F6F8FA` | Fundo geral da aplicação |
| Surface / Card | `--card` | `#FFFFFF` | Cards, inputs, popovers, superfícies elevadas |
| Foreground | `--foreground` | `#253247` | Texto principal |
| Muted | `--muted` | `#EEF2F6` | Fundos neutros (skeletons, cabeçalhos de tabela) |
| Muted foreground | `--muted-foreground` | `#5B6B7F` | Texto secundário/apoio (contraste AA sobre claro) |
| Secondary | `--secondary` | `#EDF1F5` | Botões/badges secundários |
| Accent (shadcn) | `--accent` | `#E9EEF4` | Hover/seleção de itens do menu e superfícies interativas — **não é o Copper** |
| Accent foreground | `--accent-foreground` | `#172B4D` | Texto sobre accent |
| Success | `--success` | `#16836B` | Confirmações, estados positivos |
| Success foreground | `--success-foreground` | `#FFFFFF` | Texto sobre success |
| Success strong | `--success-strong` | `#116B57` | Texto success em fundo claro (contraste AA — Etapa D) |
| Warning | `--warning` | `#C58A43` | Alertas/atenção (superfícies/ícones/bordas) |
| Warning foreground | `--warning-foreground` | `#172B4D` | Texto sobre superfícies preenchidas com warning |
| Warning strong | `--warning-strong` | `#8C5E24` | Texto de alerta em fundo claro (contraste AA) |
| Destructive | `--destructive` | `#C64F52` | Erros, exclusão, ações destrutivas |
| Destructive foreground | `--destructive-foreground` | `#FFFFFF` | Texto sobre destructive |
| Destructive strong | `--destructive-strong` | `#A63E41` | Texto destructive em fundo claro (contraste AA — Etapa D) |
| Border / Input | `--border` / `--input` | `#DCE3EA` | Bordas discretas, contornos de campos |
| Ring | `--ring` | `#B8794B` | Anel de foco visível (copper) |
| Copper (Accent Copper) | `--copper` | `#B8794B` | Acento de marca: ícones, detalhes, marca, foco |
| Copper foreground | `--copper-foreground` | `#FFFFFF` | Texto/ícone sobre superfícies copper (uso gráfico) |
| Copper strong | `--copper-strong` | `#8A5832` | Texto copper em fundo claro (contraste AA) |
| Charts | `--chart-1..5` | `#172B4D`, `#16836B`, `#B8794B`, `#C58A43`, `#5B6B7F` | Séries de gráficos |
| Sidebar | `--sidebar*` | Derivados de surface/primary/copper | Navegação lateral (Etapa C) |

- **Contraste:** `foreground`/`muted-foreground`/`primary`/`success`/`destructive` foram escolhidos para AA sobre `#FFFFFF`; para texto de sucesso/erro em fundos claros (`#F6F8FA` ou superfícies com tint) use `text-success-strong` e `text-destructive-strong` (Etapa D). Para texto em tom de alerta use `text-warning-strong`; para texto em tom copper use `text-copper-strong`. `warning`/`copper` puros são para fundos, bordas, ícones e detalhes.
- **Tema escuro:** `.dark` redefine os mesmos tokens (fundo `#0F1722`, superfícies `#16202E`, texto `#E6ECF3`, etc.) para futura ativação; **não há seletor de tema** nesta fase.
- **Uso proibido:** hex em componentes, classes arbitrárias de cor (`bg-[#...]`), cores nomeadas fora dos tokens.

---

## 3. Tipografia

| Função | Família | Token / classe Tailwind | Origem (`next/font/google`) |
|---|---|---|---|
| Títulos, display e indicadores | **Geist** | `--font-display` / `font-display` | `Geist` (`variable: "--font-geist"`) |
| Texto corrido e controles | **Inter** | `--font-sans` / `font-sans` | `Inter` (`variable: "--font-inter"`) |
| Técnico (códigos, IDs, dados) | **Geist Mono** | `--font-mono` / `font-mono` | `Geist_Mono` (`variable: "--font-geist-mono"`) |

- Aplicação em `src/app/layout.tsx` (subset `latin`, `display: "swap"`); `body` usa `font-sans`.
- Escala recomendada (Tailwind): `text-xs` (12px) legendas/eyebrows; `text-sm` (14px) texto de apoio/controles; `text-base` (16px) corpo; `text-lg` (18px) títulos de card; `text-xl`/`text-2xl` títulos de seção; `text-3xl`/`text-4xl` títulos de página/hero.
- Títulos usam `font-display`, `font-semibold`, `tracking-tight`; indicadores (`StatCard`) usam `font-display` + `tabular-nums`.
- Não usar mais de duas famílias na mesma tela além do mono para dados técnicos.

---

## 4. Layout, grid, raios, alturas e sombras

| Item | Valor |
|---|---|
| Grid base | 8px (ajustes em 4px) — usar utilitários Tailwind (`gap-2`=8px, `gap-4`=16px, `gap-6`=24px; `p-4`/`p-6`) |
| Largura de conteúdo | `max-w-5xl` no shell atual (`(app)/layout.tsx`); formulários `max-w-2xl` |
| Raio base (`--radius`) | **12px** — cards usam `rounded-lg` (12px) |
| Raios derivados | `rounded-sm` 8px, `rounded-md` 10px, `rounded-lg` 12px, `rounded-xl` 16px |
| Inputs / Select / Textarea | altura **44px** (`h-11`; Textarea `min-h-11`) |
| Button | default **40px** (`h-10`), `sm` 36px (`h-9`), `lg` 44px (`h-11`), `icon` 40px (`size-10`) |
| Sombras | `shadow-xs` (controles), `shadow-sm` (cards), `shadow-md` (popovers/dialog), `shadow-lg` (overlays) — leves, baseadas em `#172B4D` com baixa opacidade |
| Foco | `focus-visible:ring-[3px] focus-visible:ring-ring/50` + borda `ring`; nunca remover foco sem substituto |

- Sombras e raios são tokens em `globals.css` (`@theme inline`); não usar `box-shadow` inline.
- Espaçamento de cards: `py-6`/`px-6`; cabeçalhos com `gap-1.5`; ações alinhadas à direita em `sm:flex-row`.

---

## 5. Catálogo de componentes

### 5.1 Primitivos (`src/components/ui/*`)

| Componente | Arquivo | Variantes / API | Notas |
|---|---|---|---|
| `Button` | `button.tsx` | variantes `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`; tamanhos `default` (40px), `sm` (36px), `lg` (44px), `icon` (40px); `asChild` | `font-sans`, `font-medium`, foco acessível, `aria-invalid` |
| `Input` | `input.tsx` | — | `h-11`, `bg-card`, `rounded-md`, foco/`aria-invalid` |
| `Textarea` | `textarea.tsx` | — | `min-h-11`, `bg-card`, foco/`aria-invalid` |
| `Label` | `label.tsx` | Radix Label | `text-sm font-medium`, estados disabled |
| `Card` + `CardHeader`/`Title`/`Description`/`Content`/`Footer` | `card.tsx` | — | `rounded-lg` (12px), `shadow-sm`, `CardTitle` em `font-display` |
| `Alert` + `AlertTitle`/`AlertDescription` | `alert.tsx` | `default`, `destructive`, `success`, `warning` | `role="alert"`; ícones `size-4` |
| `Badge` | `badge.tsx` | `default`, `secondary`, `success`, `warning`, `destructive`, `outline`, `copper` | pílula `rounded-full`, `text-xs`; tons suaves com tokens fortes para texto |
| `Table` + `Header`/`Body`/`Row`/`Head`/`Cell`/`Caption`/`Footer` | `table.tsx` | — | wrapper com `overflow-x-auto` (mobile) |
| `Skeleton` | `skeleton.tsx` | — | `animate-pulse bg-muted rounded-md` |
| `Separator` | `separator.tsx` | Radix Separator | horizontal/vertical, `bg-border` |
| `Dialog` (+ `Trigger`/`Content`/`Header`/`Footer`/`Title`/`Description`/`Close`) | `dialog.tsx` | Radix Dialog | overlay `bg-foreground/40`, conteúdo `rounded-lg bg-card shadow-lg`, botão fechar acessível |
| `Sheet` (+ `Trigger`/`Content`/`Header`/`Footer`/`Title`/`Description`/`Close`) | `sheet.tsx` | Radix Dialog; `side`: `right` (default), `left`, `top`, `bottom` | drawer para filtros/overlays mobile |
| `DropdownMenu` (+ `Trigger`/`Content`/`Item`/`Label`/`Separator`/`Group`) | `dropdown-menu.tsx` | Radix Dropdown Menu | itens com foco/hover `bg-accent` |
| `Tabs` (+ `List`/`Trigger`/`Content`) | `tabs.tsx` | Radix Tabs | lista `bg-muted`; trigger ativo `bg-card shadow-xs` |
| `Tooltip` (+ `Provider`/`Trigger`/`Content`) | `tooltip.tsx` | Radix Tooltip | conteúdo `bg-primary text-primary-foreground text-xs` |
| `Avatar` (+ `Image`/`Fallback`) | `avatar.tsx` | Radix Avatar | `size-10 rounded-full`, fallback `bg-muted` |
| `Select` (+ `Trigger`/`Value`/`Content`/`Item`/`Label`/`Separator`/`Group`) | `select.tsx` | Radix Select | trigger `h-11`, conteúdo `bg-popover shadow-md`, item com check |

### 5.2 Componentes compartilhados (`src/components/shared/*`)

| Componente | Uso |
|---|---|
| `PageHeader` | Cabeçalho de página: breadcrumb opcional, título (`font-display`, `text-2xl`/`sm:text-3xl`), descrição e ações |
| `FormField` | Rótulo + controle + hint/erro acessíveis; injeta `id`, `aria-invalid` e `aria-describedby` no controle filho |
| `EmptyState` | Estado vazio com ícone opcional, título, descrição e ação |
| `ErrorState` | Estado de erro com descrição, ação de retry (`retryHref` ou `onRetry`) e/ou ação customizada |
| `ListRow` / `DataList` | Linha de lista com título/descrição/meta/leading/trailing (com link opcional) e lista de definições `label → valor` |
| `StatCard` | Indicador: rótulo, valor em `font-display tabular-nums`, ícone e tendência opcional (`up`/`down`/`neutral`), dica |
| `SectionCard` | Card de seção com título/descrição/ação e conteúdo/footer |

> As telas existentes serão migradas gradualmente para estes componentes nas Etapas C/D; nenhum fluxo de negócio muda na Etapa B.

### 5.3 Marca (`src/lib/brand.ts`, `src/components/brand/brand-mark.tsx`, `src/app/icon.svg`)

- **Nome da plataforma:** “Síndico Assistente IA” (`BRAND.productName`), short name “Síndico IA”, empresa “Trygg Condo Tech”.
- `BrandMark`: monograma geométrico (quadrado arredondado em `primary` com dois chevrons, um claro e um `copper`) + wordmark; variantes `full` (padrão) e `compact`; tamanhos `sm`/`md`/`lg`; acessível (`aria-label` no modo compacto/ícone; decorativo quando acompanhado do wordmark).
- `src/app/icon.svg`: favicon com o monograma nas cores da marca.
- Sem hex nos componentes: o SVG usa `currentColor` + classes de token.

---

## 6. Regras de uso (do / don't)

**Do**

- Usar tokens semânticos e classes Tailwind existentes (`bg-card`, `text-muted-foreground`, `border-border`, `font-display`).
- Reutilizar primitivos de `src/components/ui/*` e compartilhados de `src/components/shared/*` antes de criar novos.
- Manter hierarquia: um `h1` por página (via `PageHeader`), títulos de seção em `font-display`.
- Espaçar com múltiplos de 4/8px (`gap-2/4/6`, `p-4/6`); agrupar ações à direita em telas `sm+`.
- Estados interativos claros: hover discreto (`bg-accent`), foco visível, disabled com opacidade, loading com `Skeleton`/texto “Carregando…” acessível.
- Textos em pt-BR, objetivos, sem jargão técnico; erros orientam o próximo passo e não expõem detalhes internos.

**Don't**

- ❌ Hex, rgb ou cores nomeadas em componentes (`bg-[#172B4D]`, `text-red-500`).
- ❌ Sombras fortes, raios aleatórios, fontes diferentes de Geist/Inter/Geist Mono.
- ❌ Botões/links sem rótulo acessível ou sem foco visível.
- ❌ Tabelas sem wrapper de rolagem ou sem cabeçalho semântico.
- ❌ Textos de alerta em `text-warning` puro sobre fundo claro (usar `text-warning-strong`).
- ❌ Dados fictícios em telas de produção (dashboard utiliza somente dados reais).
- ❌ Introduzir tema escuro/seletor ou UI de white-label nesta fase.

---

## 7. Acessibilidade

- HTML semântico (`header`, `main`, `nav`, `table`, `dl`, `ul/ol`) e hierarquia de títulos.
- `label` associado a cada campo (`htmlFor`/`id`; `FormField` automatiza); `aria-required`, `aria-invalid`, `aria-describedby` para hints/erros.
- Foco visível sempre (`focus-visible:ring-[3px] ring-ring/50`); ordem de tabulação natural; diálogos/sheets com foco gerenciado pelo Radix (título obrigatório em `DialogTitle`/`SheetTitle`).
- Mensagens de status/erro em `role="alert"`/`aria-live`; `aria-busy` em carregamentos.
- Contraste: tokens de texto AA sobre superfícies claras (ver §2); ícones informativos acompanhados de texto.
- Alvos de toque confortáveis (controles 40–44px) e layout responsivo mobile-first.
- Referência técnica: WCAG 2.1 AA (o requisito formal de acessibilidade do produto permanece pendência do PO — Q-22).

---

## 8. Estados padrão

| Estado | Padrão |
|---|---|
| Carregando | `Skeleton` com dimensões próximas ao conteúdo final; `aria-busy="true"` e texto `sr-only` (“Carregando…”) |
| Vazio | `EmptyState` com título, orientação e ação primária (ex.: “Enviar primeiro documento”) |
| Erro | `ErrorState`/`Alert variant="destructive"` com mensagem em pt-BR e ação de recuperação (“Tentar novamente”/link) |
| Sucesso | `Alert variant="success"` ou feedback inline com `role="status"` |
| Limite/atenção | `Alert variant="warning"`/`Badge variant="warning"` com texto em `warning-strong` |
| Enviando/desabilitado | Botão desabilitado com texto de progresso (“Enviando…”), prevenção de duplo envio, foco no primeiro campo inválido |

---

## 9. White-label (preparação — Fase 7)

Hoje existe apenas a base; **não há UI nem configuração por organização**. Para o futuro:

1. **Marca centralizada:** `src/lib/brand.ts` concentra nome, short name, descrição, empresa e o atributo reservado `ORG_THEME_ATTRIBUTE = "data-org-theme"`. `BrandMark` e `icon.svg` derivam dessa identidade (o favicon dinâmico por organização dependerá de rota/asset próprio na Fase 7).
2. **Cor primária e acentos por organização:** aplicar `data-org-theme="<org-id>"` (ou classe) no elemento raiz/escopo e sobrescrever **apenas variáveis CSS semânticas**:
   ```css
   [data-org-theme="org-exemplo"] {
     --primary: #123456;
     --primary-foreground: #ffffff;
     --ring: #123456;
     --copper: #b8794b;
     --copper-strong: #8a5832;
   }
   ```
   Como todos os componentes usam `bg-primary`, `text-primary`, `ring-ring`, etc., a troca de marca ocorre sem reescrever componentes. Tokens derivados (`primary-foreground`, `ring`) devem ser ajustados junto para manter contraste.
3. **Logotipo/nome por organização:** na Fase 7, um componente de marca por organização (upload no Storage + metadados na organização) renderizará `<img>`/wordmark próprios no shell, mantendo `BrandMark` como fallback da plataforma.
4. **Favicon/identidade:** `src/app/icon.svg` é o favicon padrão da plataforma; favicon por organização exigirá metadados/rota dinâmica na Fase 7.
5. **Regras:** nunca sobrescrever classes/estilos por componente; apenas tokens no escopo da organização. Sem hex em componentes; tokens continuam centralizados em `globals.css`.

Nesta Etapa B permanecem como estão: nenhuma tabela, RLS, autenticação ou configuração de organização é alterada.

---

## 10. Documentação viva e governança

- **Rota interna:** `/design-system` (dentro de `(app)`, exige autenticação; sem link na navegação principal) exibe tokens, tipografia, raios/sombras, botões, badges, formulários, alertas, cards, tabela, tabs, dialog, sheet, dropdown, tooltip, avatar, skeleton, separador e estados usando os componentes reais.
- **Alterações futuras:** seguir ADR-015 e ADR-009; novos tokens/componentes devem ser adicionados a este documento e à página `/design-system`; manter ausência de hex em componentes e os testes unitários/componentes verdes.
- **Etapas seguintes:** C (telas/fluxos com navegação “Em breve” desabilitada e dashboard com dados reais), D (refinamentos premium), E (QA visual com Playwright/Chromium e usuário de teste descartável).

---

## 11. Entrada por voz — `VoiceInput` (Incremento 6)

**Arquivo:** `src/components/shared/voice-input.tsx` · **Demo:** `/design-system` (seção “Entrada por voz (VoiceInput)”, em `demoMode` simulado sem microfone/rede/consumo).

- **Uso:** componente client que encapsula um `Textarea` controlado + botão de microfone (ícone `Mic` do `lucide-react`, sem novas dependências). Props principais: `id`, `name`, `value`, `onChange`, `maxLength`, `condominiumId`, `label` (contexto do `aria-label`), `rows`, `placeholder`, `disabled`, `textareaRef`, `onBlur`, `aria-invalid`, `aria-describedby`, `aria-required`, `demoMode`.
- **Campos elegíveis (D-62):** pergunta do Assistente; solicitação de Comunicado (novo + nova versão) e corpo do Comunicado; deliberações e notas do formulário de Ata e corpo da Ata; descrição de Tarefa; descrição de Documento (≤500, com inserção parcial + aviso). **Não usar** em senha, e-mail, OTP, datas, selects, filtros/buscas, números, títulos/campos de uma linha ou listas estruturadas (pautas/participantes).
- **Estados:** ocioso (botão microfone + aviso visível “O áudio é enviado para transcrição e não é armazenado”), gravando (timer MM:SS, `Parar`, `Cancelar`; auto-stop em 2 min), transcrevendo (`Loader2`, `aria-busy`), sucesso (texto inserido no cursor/fim, editável, sem auto-submit, `role="status"`) e erro (mensagem pt-BR em `role="alert"`, nova tentativa preservando o texto do campo). Múltiplas gravações permitidas; inserção respeita `maxLength` (insere o que couber + aviso); campo `disabled`/`readonly` mantém o texto sem ditado.
- **Consentimento/LGPD:** no primeiro uso por navegador, `Dialog` do design system com aceite obrigatório (“Cancelar” ou “Aceitar e gravar”); consentimento salvo apenas em `localStorage` (`trygg:voice-consent:v1`), fallback em memória por página; recusa mantém a digitação normal.
- **Captura/limites:** `MediaRecorder` nativo com negociação `audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` → `audio/mp4;codecs=mp4a.40.2`; mono; `audioBitsPerSecond` ~64 kbps quando suportado; limite técnico de 4.000.000 bytes e duração 500 ms–120.000 ms; cleanup de tracks/timers/`AbortController` em stop/cancelar/erro/unmount; permissão negada ou browser sem suporte → mensagem clara e digitação preservada.
- **Acessibilidade/responsividade:** botão nativo com `aria-label` dinâmico e `title`/tooltip, alvo ≥44px (`size-11`/`h-11`), foco visível, tolerância a teclado, timer com `aria-label` sem interromper leitor de tela a cada segundo, mensagens em `role="status"`/`role="alert"`, `aria-invalid`/`aria-describedby` repassados ao `Textarea`; mobile-first (ADR-009/015), sem overflow em 360/768/1280px.
- **`demoMode`:** usado somente no `/design-system`; simula gravação/transcrição localmente (sem `getUserMedia`, `MediaRecorder` ou `fetch`) e reaproveita consentimento/estados/inserção. Nunca usar em campos reais.
- **Segurança/privacidade:** o componente envia o áudio ao endpoint autenticado `POST /api/transcriptions` com `condominiumId` e `durationMs`; áudio/transcrição não são persistidos no servidor, nem gravados em logs/auditoria/`ai_usage` (ver ADR-020).
