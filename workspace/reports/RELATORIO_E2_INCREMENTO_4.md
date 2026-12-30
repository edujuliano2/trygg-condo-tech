# Relatório — Incremento 4 / E2: Geração, solicitação, versões, edição e exclusão (UI + server)

**Data:** 30/12/2026
**Responsável:** Engineer
**Status:** ✅ **TESTED**
**Referências:** requisitos v1.0 APPROVED; plano técnico v1.0 APPROVED; ADR-016/017; ADR-009/015; E1 (`RELATORIO_E1_INCREMENTO_4.md`)

## 1. Escopo executado

Server Actions e telas do Gerador de Comunicados para geração a partir de solicitação, edição de rascunho com concorrência otimista, nova versão por IA em `Sheet`, exclusão com confirmação e apresentação de fontes/lacunas/avisos de tema sensível/transparência/LGPD. Lista/histórico, aprovação, cópia/impressão, versões consultáveis e navegação contextual ficam para a E3 conforme plano. Sem novas dependências e sem alterações de banco (migrations já aplicadas na E1).

## 2. Arquivos criados/modificados

**Criados:**
- `src/app/(app)/condominios/[id]/comunicados/actions.ts` — `generateAnnouncementAction`, `saveAnnouncementDraftAction`, `startAnnouncementRevisionAction`, `approveAnnouncementAction` (preparada para E3), `deleteAnnouncementAction`; validação Zod, auth/tenant/condomínio, auditoria `security.access_denied`, mapeamento de conflito/limite/provedor e `revalidatePath`.
- `src/app/(app)/condominios/[id]/comunicados/novo/page.tsx` + `loading.tsx` — solicitação em linguagem natural, avisos de IA/LGPD, verificação de IA configurada, contexto de documentos indexados e resumo de uso.
- `src/app/(app)/condominios/[id]/comunicados/[announcementId]/page.tsx` + `loading.tsx` + `not-found.tsx` — detalhe/rascunho (editor), visualização de aprovado (somente leitura), solicitação original, fontes, lacunas, tema sensível, transparência; acesso negado auditado com `notFound()`.
- `src/components/announcements/`: `announcement-request-form.tsx`, `announcement-editor.tsx`, `new-version-sheet.tsx`, `delete-announcement-dialog.tsx`, `announcement-status-badge.tsx`, `announcement-sources.tsx`, `announcement-gaps.tsx`, `sensitive-theme-alert.tsx`.
- Testes: `tests/unit/announcements-request-form.test.tsx`, `tests/unit/announcements-editor.test.tsx`, `tests/unit/announcements-actions.test.ts`.
- Este relatório.

**Modificados:**
- `src/server/announcements/types.ts` — `AnnouncementActionState`.
- `src/server/announcements/service.ts` — export `hasIndexedDocumentsForCondominium` (consulta segura para UI).
- `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` — status E2 na tabela §12.

## 3. Decisões de UI/UX (ADR-009/015)

- **Solicitação (`/novo`):** `Textarea` com contador (≤2.000), hint que explica o uso opcional de documentos indexados (ou geração apenas da solicitação), preservação do texto em erro/timeout/limite, botão desabilitado durante envio/limite, aviso de transparência de IA/privacidade/LGPD; sucesso redireciona ao rascunho.
- **Editor (`/[announcementId]` rascunho):** título (1–150), assunto com `select` dos 6 exemplos do PRD + “Outro” (texto livre ≤100), corpo (≤10.000) com contador, hints/erros `aria-describedby`/`role="alert"`, foco no primeiro campo inválido; salvar com `lock_version`; conflito exibe alerta com botão “Recarregar comunicado” preservando o texto editado; sucesso com `Alert success` e `router.refresh()`.
- **Nova versão por IA:** `Sheet` com solicitação pré-preenchida/editável, contador, resumo de uso, estados “Gerando nova versão…”, erro preservando solicitação e ação de recarregar em conflito.
- **Exclusão:** `Dialog` de confirmação com aviso irreversível e estado `Excluindo...`; redireciona para o condomínio (a lista de comunicados é adicionada na E3).
- **Fontes/lacunas/avisos:** fontes listadas com índice, documento, página/trecho expansível e link para o documento; lacunas `[A CONFIRMAR]` em `Alert warning`; tema sensível detectado por palavras-chave em aviso não bloqueante; transparência de IA/LGPD visível nas telas.
- **Acessibilidade/responsividade:** componentes do design system, alvos ≥44px no mobile, `aria-busy` em geração/salvamento, `Alert` com `role="alert"`, layout mobile-first (grid vira coluna única; editor/fontes empilhados).

## 4. Verificações reais

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** |
| `npm run lint` | **Sucesso** (0 erros/warnings) |
| `npm run typecheck` | **Sucesso** |
| `npm run test:unit` | **Sucesso — 61 arquivos, 407 testes aprovados** (397 anteriores + 10 novos de E2) |
| `npm run build` | **Sucesso** (novas rotas dinâmicas compiladas) |

**Testes novos:** formulário de solicitação (validação, envio/redirect, preservação em erro, limite), editor (salvar com lock, conflito com recarregar, assunto “Outro” + erros de campo), ações (validação sem auth/serviço, geração + revalidação, condomínio de outra org negado com `security.access_denied`, conflito ao salvar).

## 5. Limitações e pendências

- Sem `OPENAI_API_KEY` no ambiente local: chamadas reais não executadas; testes usam mocks (caminho real validado em produção/homologação pelo PO).
- Lista/histórico (`/comunicados`), aprovação explícita pelo editor, cópia/impressão, histórico de versões consultável, navegação contextual/aba e indicador do painel serão entregues na E3/E4 conforme plano (a action de aprovação já existe preparada para a E3).
- Sem exclusão de versões individuais; sem publicação/envio; sem anexos; sem white-label (escopo aprovado).
