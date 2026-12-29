# Relatório de entrega — E4 (merge) e E5 (condomínios) — Incremento 1

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 1 — Fundação
**Data:** 29/12/2026
**Responsável:** Engineer
**Referências:** `AGENTS.md`; `.opencode/agents/engineer.md` (inclui §5.1); ADR-002, ADR-004, ADR-006, ADR-008, ADR-009; plano técnico §7 e §12; `REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0 (US-05, US-06, US-07; RF-05 a RF-09; ER-05, ER-08, ER-09; D-03, D-05); autorizações do PO de 29/12/2026

## 1. Status das entregas

| Entrega | Status | Observação |
|---|---|---|
| **E4 — Perfil** | **TESTED** (confirmado) | PR #4 mergeado (squash) em `main`: commit `5806da8`. Verificação SQL de integração da E4 segue pendente (MCP indisponível no catálogo — §2). |
| **E5 — Condomínios** | **TESTED** | Implementada e verificada com `format:check`, `lint`, `typecheck`, 151 testes unitários/componentes e `build`. Limitações em §5. PR **#5 aberto, sem merge**. |
| **E0–E3** | TESTED (anterior) | Sem alterações. |

## 2. Merge do PR #4 e disponibilidade do MCP

1. **PR #4 (E4 — Perfil) mergeado** via API GitHub (squash, credencial do Git Credential Manager; token nunca impresso): `merged=true`, commit em `main` **`5806da8`**. `main` local atualizada (`git pull --ff-only`) e branch **`feat/e5-condominios`** criada a partir de `5806da8`.
2. **MCP `supabase-condo` — indisponível no catálogo desta sessão:** a busca de ferramentas retornou apenas `tools.supabase.*` (gerenciamento remoto de projetos Supabase), que **não** são o MCP `supabase-condo` exigido pelo ADR-008 e **não foram utilizados**.
   - Conforme instrução, **nenhuma operação de banco foi executada** (sem `execute_sql`, DDL/DML ou introspecção por caminho alternativo).
   - **Pendente para o PO/ambiente:** disponibilizar o MCP `supabase-condo` no catálogo e, quando disponível, executar a verificação SQL de integração da E4 (que ficou pendente) e da E5 (transações com rollback: isolamento entre tenants, duplicidade case-insensitive, updates/detalhes escopados; `security.access_denied` via serviço; ausência de resíduo). Projeto-alvo confirmado anteriormente: `http://localhost:8000` (stack local/demo).
   - Permanecem válidas as verificações de banco da E2/E3 (RLS/grants das 5 tabelas, índice único funcional de condomínios, triggers `audit_condominium_change` / `handle_user_email_updated`, matriz T-01 a T-19 no nível do banco, grants de `audit_logs` append-only).

## 3. E5 — O que foi implementado

### 3.1 Funcionalidades (US-05, US-06, US-07 / D-03 / D-05)

- **Listar condomínios (`/condominios`):** rota protegida que revalida a sessão (`getAuthContext("/condominios")`); consulta `listCondominiums` com filtro explícito `organization_id = contexto` + RLS, ordenada por nome. Estados: carregamento (`loading.tsx` com skeleton acessível), erro com ação “Tentar novamente”, vazio (“Nenhum condomínio cadastrado” + CTA “Cadastrar condomínio”) e lista de cartões com nome/endereço (ou “Endereço não informado”) e link para detalhes. Corrige o atalho `/condominios` do painel/header.
- **Cadastrar (`/condominios/novo` + `createCondominiumAction`):** validação Zod (nome obrigatório, `trim`, 1–150; endereço opcional, `trim`, ≤ 500; vazio → `NULL` via `normalizeCondominiumAddress`). O `organization_id` vem **exclusivamente** do contexto autenticado (`getActionAuthContext`), nunca do formulário/URL. INSERT com `organization_id`, `name`, `address` (grant de coluna da E2; `created_by` default `auth.uid()`); duplicidade `23505` → erro de campo no nome “Já existe um condomínio com este nome nesta organização.”; outros erros → mensagem genérica, sem alteração. Auditoria `condominium.created` é atômica pelo trigger da E2 (não duplicada na aplicação). Após sucesso: `revalidatePath("/condominios")` e redirect para `/condominios/[id]` (detalhes).
- **Consultar detalhes (`/condominios/[id]`):** valida UUID; consulta `getCondominiumById` escopada por `id` **e** `organization_id` do contexto (RLS reforça); exibe nome e endereço individualizados em card “Informações” + formulário de edição. Se não encontrado (inexistente ou de outra organização): registra `security.access_denied` via `writeAuditLog` (ator = usuário autenticado, organização do ator, recurso `condominium`, `resourceId = id` tentado, metadata `{ operation: "view_condominium", attempted_resource_type: "condominium", attempted_resource_id, reason: "not_found_or_forbidden" }`) e chama `notFound()`, exibindo página genérica “Condomínio não encontrado” sem revelar existência (ER-05). UUID inválido → `notFound()` sem consultar dados. Erro de carregamento → card de erro com “Tentar novamente”.
- **Editar (`updateCondominiumAction`):** valida `id` UUID + nome/endereço; `UPDATE` apenas de `name`/`address` escopado por `id` e `organization_id` do contexto; se nenhuma linha atualizada → `security.access_denied` auditado + mensagem genérica “Condomínio não encontrado.” (sem revelar existência); duplicidade `23505` → erro de campo no nome; outros erros → genérico. Auditoria `condominium.updated` (`changed_fields`) permanece atômica pelo trigger da E2. Após sucesso: `revalidatePath("/condominios")` e `revalidatePath("/condominios/[id]")` + feedback “Condomínio atualizado com sucesso.”.
- **Sem exclusão:** não há rota, ação, botão ou grant/policy de DELETE (RN-09 / PRD §5.2).
- **Papéis (D-03):** `owner` e `member` podem consultar/cadastrar/editar condomínios da própria organização. Não há operação owner-only nesta entrega; o controle de vínculo/papel ocorre em `getActionAuthContext`/`resolveAuthContext`, o tenant é sempre derivado do contexto e a RLS/grants do banco são a última barreira. `requireOrgRole` (E3) permanece disponível/testado para operações restritas a owner em entregas futuras.
- **Duplicidade case-insensitive:** depende do índice único funcional `condominiums_org_name_unique_idx` (`organization_id, lower(btrim(name))`) da E2, mapeado de `23505` para erro de campo (ER-08).

### 3.2 Decisões de design (ADR-009 / `engineer.md` §5.1)

- **Reuso e tokens:** mantidos os tokens neutros de `globals.css` (variáveis `oklch` e `@theme inline`) e os componentes `Card`, `Input`, `Label`, `Button`, `Alert`; sem novas bibliotecas/dependências; sem white-label. Ícone `ChevronRight` de `lucide-react` (já instalado) apenas decorativo com `aria-hidden`.
- **Layout:** mesmo shell `(app)/layout.tsx` + `Header`/`UserMenu`; cabeçalho de página com título `text-2xl` + descrição e CTA “Novo condomínio” adaptando-se de coluna (mobile) para linha (`sm:flex-row`); conteúdo em `max-w-2xl`/`max-w-3xl`; lista em cartões clicáveis com foco visível (`focus-visible:ring`); formulário em card único reutilizado para criar/editar.
- **Estados:** carregamento com skeletons acessíveis (`aria-busy`, texto `sr-only`) em `condominios/loading.tsx`, `novo/loading.tsx` e `[id]/loading.tsx`; vazio na lista; erro com ação de recuperação; detalhe inexistente em `[id]/not-found.tsx` genérico; sucesso/erro/submetendo nos formulários; sem estado vazio aplicável a formulários.
- **Acessibilidade:** `main`/`h1`, `dl/dt/dd` nos detalhes, `label` associado (`htmlFor`/`id`), `aria-required`, `aria-invalid`, `aria-describedby` para erros/dicas, `Alert` com `role="alert"`, foco visível, textos de ajuda claros em pt-BR, `autoComplete` adequado (incluindo `street-address` no endereço).
- **UX/formulários:** validação inline cliente (RHF + Zod) e servidor (Zod), foco no primeiro campo inválido (cliente e erro de servidor via `setFocus`), prevenção de duplo envio (`isSubmitting` + `isLocked`), botão desabilitado com texto “Salvando...”, erros de duplicidade exibidos no campo nome, mensagens sem detalhes internos (sem jargões).

### 3.3 Arquivos criados/modificados

**Criados:**
- `src/app/(app)/condominios/page.tsx`
- `src/app/(app)/condominios/actions.ts`
- `src/app/(app)/condominios/loading.tsx`
- `src/app/(app)/condominios/novo/page.tsx`
- `src/app/(app)/condominios/novo/loading.tsx`
- `src/app/(app)/condominios/[id]/page.tsx`
- `src/app/(app)/condominios/[id]/loading.tsx`
- `src/app/(app)/condominios/[id]/not-found.tsx`
- `src/components/condominiums/condominium-form.tsx`
- `src/lib/validation/condominium.ts`
- `src/server/condominiums/service.ts`
- `tests/unit/validation-condominium.test.ts`
- `tests/unit/condominiums-service.test.ts`
- `tests/unit/condominiums-actions.test.ts`
- `tests/unit/condominiums-forms.test.tsx`
- `workspace/reports/RELATORIO_E5_CONDOMINIOS_INCREMENTO_1.md` (este relatório)

**Modificados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` — somente status da E5 na tabela §12 (`PLANNED` → `TESTED`); E4 mantida `TESTED`.

**Dependências:** **nenhuma nova** (apenas pacotes já fixados na E1; `lucide-react` já está na lista aprovada). **Banco:** nenhuma alteração de schema/migration/DDL. **Não alterados:** PRD, requisitos aprovados, ADRs, `workspace/approvals/*` existentes, `AGENTS.md` e `.opencode/agents/*`.

## 4. Verificações executadas (resultados reais)

Ambiente: Windows, Node `v24.19.0`, npm `11.17.0`.

| Verificação | Resultado |
|---|---|
| `npm run format:check` | **Sucesso** — “All matched files use Prettier code style!” |
| `npm run lint` | **Sucesso** — 0 erros, 0 warnings |
| `npm run typecheck` (`tsc --noEmit`) | **Sucesso** — sem erros |
| `npm run test:unit` (`vitest run`) | **Sucesso** — **18 arquivos, 151 testes aprovados** (0 falhas), ~33 s |
| `npm run build` (`next build`, Next 16.5.3/Turbopack) | **Sucesso** — rotas dinâmicas `/condominios`, `/condominios/novo`, `/condominios/[id]` incluídas; demais rotas mantidas; `Proxy (Middleware)` detectado |

### 4.1 Cobertura dos testes adicionados (E5)

- `validation-condominium.test.ts`: nome obrigatório/trim/150; endereço opcional/vazio/500; `normalizeCondominiumAddress` (vazio/whitespace → `null`); UUID válido/inválido; schema de atualização; mensagem padronizada de duplicidade.
- `condominiums-service.test.ts`: listagem escopada por organização e ordenada por nome; erro inesperado → `SERVICE_UNAVAILABLE` sem vazar detalhes; busca por `id + organization_id` e retorno `null` quando ausente/de outra organização; erro 42501 → `FORBIDDEN`; criação com `organization_id` recebido do contexto; `23505` → `CONFLICT` com erro de campo no nome; falha sem id; atualização apenas de nome/endereço escopada por id+organização; `false` sem linhas; duplicidade na edição.
- `condominiums-actions.test.ts`: validação antes da autenticação; `UNAUTHENTICATED`; criação ignora `organization_id` enviado no formulário e usa o do contexto; `member` também cria (D-03); duplicidade → erro de campo no nome sem redirect; falha inesperada → mensagem genérica + Sentry `feature: condominiums`; atualização valida UUID/campos; não atualizado → `security.access_denied` auditado + “Condomínio não encontrado.” sem revalidar; sucesso → `Update` escopado, revalidação de lista/detalhe e feedback; duplicidade na edição.
- `condominiums-forms.test.tsx` (jsdom/RTL): labels associados; validação inline de nome vazio com `aria-invalid`; envio de `FormData` na criação; erro de duplicidade do servidor exibido no campo com foco; modo edição preenche valores, envia `id` e exibe feedback de sucesso com `router.refresh()`.
- Suítes anteriores (E1–E4) permanecem verdes — total **151**.

### 4.2 Verificação de banco (MCP `supabase-condo`)

**Não executada** nesta sessão porque o MCP `supabase-condo` não está disponível no catálogo de ferramentas (apenas `tools.supabase.*`, não utilizados — §2). Nenhuma operação de banco foi feita fora do MCP. Ficam registradas como pendência a verificação SQL de integração da E4 e da E5 quando o MCP estiver disponível (transações com rollback, sem resíduo).

## 5. Limitações, riscos e pendências para o PO

1. **MCP `supabase-condo` ausente do catálogo:** verificações SQL de integração da E4 e E5 pendentes; nenhuma operação de banco executada. Solicitar disponibilização do MCP no catálogo da sessão para concluir as verificações (ADR-008).
2. **E2E Playwright e validação visual em navegador não executados:** sem navegadores/Inbucket e API Supabase Auth (`http://localhost:8000/auth/v1`) inacessível a partir do host; não foi possível validar sessão autenticada real, responsividade (360/768/1280px), foco/teclado em navegador. Evidências técnicas: testes de componentes jsdom/RTL e build de produção. Registrar limitação até ambiente de homologação acessível.
3. **Configuração de Auth V-01/V-02/V-03 continua pendente** no projeto Supabase (confirmação de e-mail, política de senha, Secure Email Change, redirect URLs, SMTP V-06); necessária para fluxos completos em homologação/produção.
4. **Auditoria de tentativas negadas no detalhe:** a página `/condominios/[id]` registra `security.access_denied` via `writeAuditLog`; a falha de escrita de auditoria não bloqueia a resposta genérica (monitorada via log/Sentry, conforme ADR-006). O mesmo vale para o `notFound()` de UUID inválido, que não gera evento porque o identificador não é um recurso válido.
5. **Trigger de auditoria de condomínios:** `condominium.created/updated` são gerados atomicamente pelo trigger do banco (E2); a aplicação não duplica esses eventos. Casos de update sem alteração de campos ainda geram evento com `changed_fields: []` conforme trigger da E2 (comportamento já existente; sem mudança de schema nesta entrega).
6. **Sentry:** `captureException` é chamado nas ações de condomínios com tag `feature: condominiums`; inicialização/scrubbing/source maps permanecem para a E6.
7. **PR #5 não mergeado** (aguarda revisão/autorização do PO); sem deploy.
8. **`list_tables`/`list_extensions`** do MCP continuam com falha de autenticação do `supabase_read_only_user` quando o MCP estiver disponível (usar `execute_sql`).

## 6. Próximos passos

1. PO revisar e autorizar o merge do **PR #5**.
2. PO/ambiente disponibilizar o MCP `supabase-condo` no catálogo e o stack Supabase Auth acessível para: executar as verificações SQL pendentes (E4/E5), aplicar V-01/V-02/V-03 e rodar E2E/homologação.
3. Após merge da E5: **E6 — Observabilidade, segurança e homologação** (Sentry com scrubbing/source maps, CI GitHub Actions com `.github/workflows/ci.yml`, testes de responsividade, verificação de bundle sem segredos, métricas, relatório final).

---

**Fim do relatório.** PR #4 mergeado (`5806da8`); E5 `TESTED` com limitações de ambiente registradas (MCP `supabase-condo` ausente do catálogo, E2E/validação visual não executados, Auth V-01/V-02/V-03 pendente); PR #5 aberto sem merge.
