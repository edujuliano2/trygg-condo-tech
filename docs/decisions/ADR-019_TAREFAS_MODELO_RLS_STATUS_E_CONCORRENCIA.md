# ADR-019 — Tarefas e pendências: modelo, enums de status/prioridade, RLS, RPCs e concorrência otimista

**Status:** ✅ **APROVADO** pelo Product Owner em 30/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_5_v1.0.md` (implementação E1–E4 e publicação em produção via Vercel autorizadas)
**Data:** 30/12/2026
**Incremento:** 5 — Gerador de Atas e Tarefas
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §5.8, §6, §7, §8, §9, §14; `docs/product/REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0 APPROVED (D-48 a D-52, D-54, D-55, D-57, D-58, D-61; RF-15 a RF-23; RNF-01, RNF-03, RNF-05, RNF-06, RNF-08; US-04, US-05; ER-01, ER-02, ER-07, ER-08, ER-10; RN-01, RN-02, RN-09, RN-10); ADR-002, ADR-004, ADR-006, ADR-008, ADR-009, ADR-015, ADR-016; `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0 PROPOSTO (§2, §4, §6, §7–§10)

## Contexto

O Incremento 5 exige gerenciar **tarefas e pendências** manuais por condomínio (D-48: vínculo obrigatório a exatamente um condomínio; sem tarefas globais). D-49 define título 1–150, descrição ≤2.000, prazo opcional (data, sem hora), prioridade `low|medium|high` (default `medium`), status `pending|in_progress|done` (default `pending`, com `completed_at`), autor e datas — sem assignee, anexos, comentários, recorrência ou lembretes. D-50 aplica a matriz de permissões existente (`owner`/`member` da organização; cross-tenant negado + `security.access_denied`). D-51 define as visões **Pendentes** (`pending`/`in_progress`), **Atrasadas** (`due_date < hoje` e status ≠ `done`) e **Concluídas**, com filtro de prioridade, busca por título, ordenação (prazo/prioridade/atualização) e paginação, além de ação rápida concluir/reabrir. **Sem IA em tarefas** (D-52) e sem integrações/notificações (D-56). D-58 exige concorrência otimista (`lock_version`) e D-54 um indicador real no painel via RLS.

A verificação read-only via MCP `supabase-condo` (30/12/2026) confirmou PostgreSQL 15.8, 21 migrations, `tasks` inexistente, `condominiums` com `UNIQUE (id, organization_id)`, helpers `is_condominium_member`/`is_org_member`/`is_org_owner`/`set_updated_at`, padrão de auditoria por triggers sem conteúdo e `ai_usage`/RPCs de comunicados como referência.

## Decisão

### 1. Tabela e tipos

- **`public.tasks`**: `id uuid pk`; `organization_id uuid not null` e `condominium_id uuid not null` com **FK composta** `(condominium_id, organization_id) → condominiums(id, organization_id) ON DELETE CASCADE` (sem tarefas globais); `title text not null` (1–150); `description text` (≤2.000, opcional); `due_date date` (opcional, sem hora); `priority public.task_priority not null default 'medium'`; `status public.task_status not null default 'pending'`; `completed_at timestamptz` com check `(status = 'done' AND completed_at IS NOT NULL) OR (status <> 'done' AND completed_at IS NULL)`; `lock_version int not null default 1 check (>=1)`; `created_by` (default `auth.uid()`, FK `users(id) ON DELETE SET NULL`) / `created_by_name` (snapshot 1–150); `created_at`/`updated_at` (`set_updated_at()`).
- **Enums:** `CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high')` e `CREATE TYPE public.task_status AS ENUM ('pending', 'in_progress', 'done')` — garantem ordenação semântica de prioridade e filtros/contagens consistentes sem mapeamento textual frágil (V5-11).
- **Índices:** `(condominium_id, status, due_date)`, `(condominium_id, status, priority)`, `(condominium_id, updated_at desc)`, `(condominium_id, due_date)`, `(organization_id, status)` — cobrem visões (pendentes/atrasadas/concluídas), ordenações e indicador do painel.
- **Atraso:** `due_date < hoje` e `status <> 'done'`; “hoje” calculado no servidor em `America/Sao_Paulo` (`YYYY-MM-DD`), determinístico e testado (V5-10). Nenhuma coluna derivada persistida (evita divergência).
- Retenção indefinida no MVP (D-57); exclusão do condomínio remove tarefas em cascata. Sem anexos/comentários/checklist/subtarefas/recorrência. **Sem IA** (nenhuma coluna/tabela de sugestão, nenhuma chamada ao provedor ou `ai_usage`).

### 2. Acesso: RLS, grants e RPCs

- **RLS habilitada** em `tasks`; policy `SELECT` para `authenticated` com `is_condominium_member(condominium_id) AND is_org_member(organization_id)`; **sem** policies/grants de escrita direta para `authenticated`/`anon`; escritas somente via RPCs `SECURITY DEFINER` (`SET search_path = ''`) e `service_role`; `anon` negado.
- **Grants por coluna:** apenas `SELECT` nas colunas necessárias à leitura (incluindo `id`, `condominium_id`, `organization_id`, `title`, `description`, `due_date`, `priority`, `status`, `completed_at`, `lock_version`, autoria e datas) para `authenticated`; `REVOKE ALL` de `PUBLIC`/`anon`/`authenticated` antes dos grants; `EXECUTE` das RPCs somente `authenticated`/`service_role`.
- **RPCs** (validam `auth.uid()`, membership via `is_condominium_member`/`is_org_member`, condomínio pertencente à organização, limites/enums; autor/organização derivados no servidor; nenhum campo sensível de outro tenant é revelado):
  - `create_task(p_condominium_id, p_title, p_description, p_due_date, p_priority) returns jsonb` — insere `pending`/`medium` (default), autor = `auth.uid()`, `lock_version=1`; retorna `{ ok, task_id, lock_version }`;
  - `update_task(p_task_id, p_condominium_id, p_expected_lock_version, p_title, p_description, p_due_date, p_priority) returns jsonb` — não altera status; lock/conflict; `lock_version+1`;
  - `update_task_status(p_task_id, p_condominium_id, p_expected_lock_version, p_status) returns jsonb` — valida enum; ao `done` define `completed_at = now()`; ao reabrir (`pending`/`in_progress`) limpa `completed_at`; lock/conflict; `lock_version+1`;
  - `delete_task(p_task_id, p_condominium_id) returns boolean` — valida membership e exclui; exclusão simples sem lock (V5-12), com confirmação na UI e auditoria.
- **Leituras** (visões/filtros/busca/ordenação/paginação e indicador do painel) via `SELECT` direto sob RLS; busca por título com `ILIKE` escapando `%`/`_` (≤100 chars); filtros de prioridade/status/prazo; ordenação por `due_date asc nulls last` (default), `priority desc` (enum), `updated_at desc`; paginação 20/página; contagens das visões e do painel calculadas sobre linhas visíveis pela RLS (sem RPC de leitura dedicada, sem novas tabelas/RPC).
- **Cross-tenant:** registros de outra organização não são encontrados; páginas/Server Actions retornam mensagem genérica + `security.access_denied`.

### 3. Status, transições, conclusão e auditoria

- **Fluxo:** `pending` → `in_progress` → `done`; reabertura de `done` para `pending`/`in_progress`; qualquer transição entre os três status é aceita (D-49/D-51), mantendo o check de `completed_at`. `completed_at` registra o momento da conclusão e é limpo ao reabrir.
- **Auditoria por triggers** (`SECURITY DEFINER`, `search_path=''`) em `tasks`:
  - `task.created` — metadata `{ status, priority }` (enums; sem título/descrição);
  - `task.status_changed` — metadata `{ from_status, to_status }`;
  - `task.updated` — metadata `{ changed_fields: [...] }` apenas com nomes dos campos alterados (ex.: `["title","due_date"]`); sem conteúdo;
  - `task.deleted` — metadata `{}`.
  - **Nunca** título ou descrição em `audit_logs`; a aplicação não duplica esses eventos via `writeAuditLog` (apenas `security.access_denied`, sem conteúdo).
- **Concorrência otimista (D-58):** `update_task`/`update_task_status` recebem `p_expected_lock_version`; divergência retorna `{ ok: false, reason: "conflict", current_lock_version, updated_at }` sem sobrescrever; UI exibe aviso para recarregar. `delete_task` não exige lock (V5-12).

### 4. Interface e indicador do painel

- Rota `/condominios/[id]/tarefas` com `CondominiumContextHeader` (aba **Tarefas**), abas/segmentos acessíveis **Pendentes · Atrasadas · Concluídas** com contagens reais, filtro por prioridade, busca, ordenação, paginação; criação/edição em `Dialog`/`Sheet`; ações rápidas concluir/reabrir, editar e excluir (confirmação acessível); atraso sinalizado com texto/badge (não apenas cor); estados de carregamento/vazio/erro/conflito; design system (ADR-009/015), mobile-first, alvos ≥44px, pt-BR.
- **Painel (RF-22 Should — V5-13):** `getOrganizationTasksOverview` lê `tasks` sob RLS (`status`, `due_date`) e `summarizeTaskStatuses(rows, today)` (função pura) retorna `{ total, pending, inProgress, overdue, done }`; 6º `StatCard` “Tarefas” (valor = pendentes + em andamento; dica com atrasadas); sem novas tabelas/RPC.

### 5. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Tabela `tasks` com RLS SELECT e escritas via RPCs `SECURITY DEFINER` | Isolamento, autoria/status/`completed_at`/lock centralizados, auditável | Mais RPCs/triggers | **Adotada** |
| Escritas diretas via RLS (`INSERT/UPDATE/DELETE`) | Menos funções | Cliente forjaria autoria/`completed_at`/lock e auditoria; risco de sobrescrita | Rejeitada |
| `status`/`priority` como `text` + check | Menos tipos | Ordenação semântica de prioridade exige `CASE`/mapeamento; inconsistência | Rejeitada (enums) |
| Coluna `is_overdue` persistida | Consulta simples | Divergência com o relógio/data; atualização em lote necessária | Rejeitada (cálculo em `America/Sao_Paulo`) |
| Tarefas globais da organização | Flexibilidade | Fora do escopo (D-48/D-61) | Rejeitada |
| IA para criar/priorizar tarefas | Automação | Fora do escopo (D-52/D-61) | Rejeitada |
| Controle por `updated_at` | Menos uma coluna | Empates/precisão de relógio; menos determinístico | Rejeitada (`lock_version`) |
| Lock também na exclusão | Consistência | Pode bloquear limpeza de tarefa já alterada; confirmação + auditoria bastam | Rejeitada (V5-12) |

### 6. Consequências

- Nova migration via MCP `supabase-condo` (ADR-008), aditiva e não destrutiva: enums `task_priority`/`task_status`, tabela `tasks`, constraints/FKs/índices, RPCs, RLS/triggers/grants.
- Novos módulos `src/lib/tasks/constants.ts`, `src/lib/validation/task.ts`, `src/server/tasks/{types,service}.ts`, Server Actions e UI `/condominios/[id]/tarefas`; atualização da navegação/abas e do painel (6º `StatCard`).
- Testes determinísticos (unitários/serviço/ações, atraso no fuso, filtros/ordenação, conflito, RTL, T5-18..T5-24, T5-25, T5-31, T5-33) e E2E condicional com limpeza de dados.
- Sem IA, notificações, assignee ou integrações neste incremento; itens futuros permanecem fora do escopo (D-61/backlog).

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Vazamento entre organizações/condomínios | RLS + FK composta + membership em todas as RPCs + validação server-side + T5 |
| Cliente forjar autoria/status/`completed_at` | Sem grants de escrita direta; status/`completed_at` derivados nas RPCs; autor = `auth.uid()` |
| Sobrescrita concorrente | `lock_version` + conflito explícito (`current_lock_version`/`updated_at`) + UI de recarga |
| Auditoria expor conteúdo | Triggers só com enums/nomes de campos + T5-22 |
| Atraso incorreto por fuso | “Hoje” em `America/Sao_Paulo`, determinístico e testado (V5-10) |
| Indicador do painel divergente | Mesma leitura RLS e função pura de resumo; sem dados de outro tenant |
| Escopo ampliar (assignee, notificações, IA) | Escopo fechado D-61; melhorias registradas em `workspace/backlog/` |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0 (APPROVED)
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS_v1.0.md`
- `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0 PROPOSTO
- ADR-002, ADR-004, ADR-006, ADR-008, ADR-009, ADR-015, ADR-016
