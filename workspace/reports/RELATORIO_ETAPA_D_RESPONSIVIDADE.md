# Relatório — Etapa D: Responsividade e refinamentos premium

**Data:** 30/12/2026
**Responsável:** Engineer (UI/UX — `engineer.md` §5.1; ADR-009)
**Branch/PR:** `feat/etapa-d-responsividade` — PR #26 (merge squash em `main`)
**Referências:** briefing de Design System Premium aprovado pelo PO; `workspace/approvals/APROVACAO_DESIGN_SYSTEM_v1.0.md`; ADR-015; `docs/design/DESIGN_SYSTEM.md`; ADR-009

## 1. Escopo executado (somente Etapa D)

Validação responsiva das telas existentes em 1280px, 768px, 390px e 360px e correção de problemas reais de layout, navegação, toque, foco e contraste. **Sem alteração de banco/RLS/auth/integrações/lógica de negócio**, sem novas dependências e sem remover funcionalidades.

Método: build de produção (`npm run build`) + servidor local (`next start -p 3110`), auditoria automatizada com Chromium/Playwright (headless) medindo `scrollWidth`/`innerWidth`, elementos excedendo o viewport, alvos de toque, foco e interação com drawer/filtros/histórico, e inspeção visual das capturas das telas principais. Usuário e dados de teste descartáveis (`qa.etapa-e.20261229@example.com`, condomínio "Condomínio QA Etapa E") criados apenas para validação e removidos na Etapa E.

Rotas auditadas: `/`, `/login`, `/cadastro`, `/recuperar-senha`, `/cadastro/verifique-email`, rota inexistente (404), `/painel`, `/condominios`, `/condominios/novo`, `/condominios/[id]`, documentos (lista/novo/detalhe/substituir), assistente, `/perfil` e `/design-system`.

## 2. Problemas encontrados e corrigidos

1. **Overflow horizontal na landing em 360px (15px).** Cabeçalho com wordmark completo + dois botões não cabia em 360px.
   - Correção: no mobile o cabeçalho usa `BrandMark variant="compact"` (wordmark completo a partir de `sm`), `gap` reduzido, `min-w-0` no link da marca e botões com alvo de 44px no mobile (`h-11 sm:h-9`). Auditoria em 360px passou a `overflow=0`.
2. **Truncamento dos rótulos da sidebar desktop.** Itens como “Central de atividades”, “Ocorrências e riscos” e “Integração WhatsApp” eram cortados por causa da largura 256px + texto auxiliar “Escolha um condomínio” inline + selo “Em breve”.
   - Correção: sidebar `lg:w-72` (288px) com conteúdo `lg:pl-72`; removido o texto auxiliar inline (a orientação permanece via `title`/tooltip “Selecione um condomínio para acessar”); itens com `text-[13px]` e selo “Em breve” compacto; nenhum rótulo truncado em 1280px nem no drawer mobile.
3. **Alvos de toque abaixo de 44px no mobile.**
   - Correções: botão do menu (44px), seletor de condomínio no topo (`h-11 sm:h-9`, com rótulo curto “Condomínio” quando não há condomínio no contexto mantendo `aria-label="Selecionar condomínio"`), gatilho do menu do usuário (`min-h-11 sm:min-h-10`), abas contextuais do condomínio (`h-11 sm:h-9`), botões “Histórico de conversas”, “Nova conversa”, “Filtros” e “Limpar filtros” (`h-11` no mobile), além dos botões de fechar de `Sheet` e `Dialog` (área de toque 44×44 com `hover:bg-accent`).
4. **Bottom nav mobile sem `safe-area` e feedback ativo discreto.**
   - Correções: navegação inferior com `pb-[env(safe-area-inset-bottom)]`; conteúdo do shell com `pb-[calc(6rem+env(safe-area-inset-bottom))]` (desktop `lg:pb-10`); item ativo recebe `aria-current="page"` + `bg-primary/5 text-primary`. Verificado: itens com 57px de altura, sem sobreposição ao final do conteúdo.
5. **Sheets não fechavam após seleção/navegação no mobile.**
   - Correções: `DocumentList` passou a controlar o `Sheet` de filtros e fecha ao selecionar um estado ou limpar filtros (o filtro é aplicado imediatamente); `ConversationHistory` virou componente cliente controlado e fecha ao escolher uma conversa ou “Nova conversa”. Validado via Playwright: `FILTER_CLOSE` (`sheetAfterSelect=0`, contagem 4→1) e `HISTORY_NAV` (`beforeSheet=1`, `afterSheet=0`).
6. **Foco/teclado em overlays.** Validado em Chromium: drawer abre com foco preso no `Sheet` (`Fechar`), fecha com `Esc` e devolve o foco ao botão “Abrir navegação” (`DRAWER_OPEN`/`DRAWER_CLOSED`). `Sheet`/`Dialog` usam Radix (focus trap, `Esc`, backdrop e retorno de foco).
7. **Contraste AA de textos de sucesso/erro em fundos claros.** Medição dos tokens: `success #16836B` sobre `#F6F8FA` = 4.39 e sobre `bg-success/10` ≈ 4.12; `destructive #C64F52` sobre `#F6F8FA` = 4.25 e sobre `bg-destructive/10` ≈ 3.96 (abaixo de 4.5).
   - Correção: criados tokens derivados `--success-strong #116B57` e `--destructive-strong #A63E41` (contraste medido: 6.43/6.04/5.67 e 6.20/5.82/5.43 sobre branco/fundo/tint) mapeados no tema (`text-success-strong`, `text-destructive-strong`) e aplicados em `Alert` (variantes `success`/`destructive`), `Badge`, `IndexingStatusBadge`, `StatCard` (tendências), `FormField`, mensagens de erro dos formulários (auth/condomínio/documentos/perfil) e ações de exclusão de conversa. Documentação atualizada em `docs/design/DESIGN_SYSTEM.md` e na página `/design-system`.
8. **Tabela do `/design-system` em 360/390px.** A tabela permanece com rolagem horizontal interna no wrapper (`overflow-x-auto`), sem overflow da página (`overflow=0`).
9. **Formulários e assistente no mobile.** Inputs/selects/textarea mantêm 44px; formulários empilham corretamente; assistente mantém histórico em `Sheet`, composer com contador/hint e citações expansíveis legíveis, sem overflow horizontal em nenhuma largura.

## 3. Decisões de design/UX

- Sidebar fixa de 288px no desktop (não recolhível nesta etapa; atende “fixa/recolhível”) priorizando legibilidade dos rótulos; drawer mobile equivalente em `Sheet`.
- Texto auxiliar contextual removido do item de navegação (tooltip + `aria-disabled` mantidos) para evitar truncamento; selo “Em breve” preservado.
- Seletor de condomínio com rótulo curto no mobile (“Condomínio”) e nome completo/truncado quando há condomínio no contexto; `aria-label` preservado.
- Filtros de documentos aplicam e fecham o drawer no mobile; histórico de conversas fecha ao navegar.
- Tokens derivados `success-strong`/`destructive-strong` para texto AA em fundos claros, seguindo o padrão já adotado de `copper-strong`/`warning-strong`, sem alterar a paleta oficial aprovada.
- Bottom nav com `safe-area` e estado ativo sutil; conteúdo com folga inferior compatível.

## 4. Evidências de validação (Etapa D)

As capturas finais consolidadas estão na Etapa E (`workspace/reports/evidence/etapa-e/`). Nesta etapa foram geradas capturas temporárias (fora do repositório) em desktop e mobile para inspeção visual, incluindo landing 360/1280, login 390, painel 390/1280, condomínio 390, envio de documento 390, assistente (estado vazio e chat) 390/1280, perfil 390, lista de documentos 390/1280, filtros em `Sheet`, detalhe de documento 390 e drawer de navegação aberto.

| Verificação (Playwright/Chromium local) | Resultado |
|---|---|
| Overflow horizontal documento (`scrollWidth - innerWidth`) em todas as rotas × 1280/768/390/360 | **0** em todas as combinações |
| Elementos fora do viewport (exceto tabela com scroll interno em `/design-system`) | **0** |
| Drawer mobile: foco inicial, `Esc`, retorno de foco | **OK** (`Fechar` focado; fecha; foco volta a “Abrir navegação”) |
| Filtro de documentos no mobile: aplicar e fechar | **OK** (sheet fecha; contagem 4→1) |
| Histórico do assistente no mobile: navegar e fechar | **OK** (sheet fecha ao abrir a conversa) |
| Alvos de toque da bottom nav | 57px de altura (≥44px) |
| Contraste dos tokens (cálculo WCAG) | `foreground` 12.13; `muted-foreground` 5.12; `warning-strong` 5.61; `copper-strong` 5.96; `success-strong` 6.04; `destructive-strong` 5.82 sobre `#F6F8FA` (AA) |

## 5. Testes executados (resultados reais)

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** (0 erros/warnings) |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso — 53 arquivos, 370 testes aprovados** (369 anteriores + 1 novo em `layout-navigation.test.tsx` para item contextual desabilitado apenas via tooltip) |
| `npm run build` | **Sucesso** |

## 6. Limitações encontradas

- Upload real de documento no ambiente local falha com `STORAGE_UNAVAILABLE` (“O armazenamento de arquivos está indisponível no momento...”) — comportamento já conhecido de CORS/rede do Storage no navegador local; não altera o fluxo de upload (validado por testes unitários). Na Etapa E os estados de documentos foram validados com dados de teste criados no banco do condomínio de teste e removidos ao final.
- A chave OpenAI não existe no `.env.local` local; para validar visualmente o painel do assistente foi usada variável de ambiente local fictícia apenas para habilitar a UI (sem chamadas externas reais; nenhuma pergunta foi enviada).
- Itens “Em breve” continuam sem funcionalidade por decisão de produto.

## 7. Pendências

- Etapa E: suíte E2E/QA visual em `tests/e2e/` (desktop e mobile), screenshots versionadas em `workspace/reports/evidence/etapa-e/`, checklist de acessibilidade/contraste, limpeza do usuário/dados de teste via `supabase-condo` e relatório final com parecer sobre os critérios de aceitação (seção 11). **Etapa E concluída em seguida** — ver `workspace/reports/RELATORIO_ETAPA_E_QA_VISUAL.md`.

## 8. Deploy de produção (Vercel) — executado

- **CI do PR #26:** `Qualidade (format, lint, tipos, unit, build)` e `Vercel` concluídos com **sucesso**.
- **Merge:** PR #26 integrado em `main` via squash — commit `ae0ad65ff728a35f39b1324c061fc292d8980abe`.
- **Deploy automático de produção:** `dpl_9AyPnwBja1XDmezbGzujGmwV6nV8` — **READY**, `target: production`, commit `ae0ad65` (`main`); URL `https://trygg-condo-tech-hjifms3px-ejulian.vercel.app`; aliases `https://trygg-condo-tech.vercel.app` (+ `-ejulian`/`-git-main-ejulian`).
- **Validações HTTP em `https://trygg-condo-tech.vercel.app`:** `/` 200 (marca presente), `/login` 200, `/cadastro` 200, `/recuperar-senha` 200, `/icon.svg` 200; `/painel` 307, `/condominios` 307, `/perfil` 307, `/design-system` 307 (proteção de autenticação). Headers de segurança presentes (HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`); `x-powered-by` ausente.
