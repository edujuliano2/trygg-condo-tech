# Relatório — Incremento 5 / E1: Banco, RLS, RPCs, auditoria e domínio/guardrails (sem UI)

**Data:** 30/12/2026
**Responsável:** Engineer
**Status:** ✅ **TESTED**
**Referências:** `docs/product/REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0 (APPROVED); `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0 (APROVADO); ADR-018/ADR-019 (APROVADAS); `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_5_v1.0.md`; ADR-008; ADR-013

## 1. Escopo executado

Fundação do Incremento 5 **sem UI**: migrations aplicadas via MCP `supabase-condo` (projeto confirmado `https://supabase-supabase.mqxnhx.easypanel.host`), RLS/grants/RPCs/triggers de auditoria, extensão aditiva de `ai_usage`, validação Zod, guardrails/prompt/parser (sem RAG), serviço de geração de atas (limites, sem fallback, falha controlada, concorrência otimista) e serviços de tarefas (CRUD/status/visões/atraso em `America/Sao_Paulo`) **sem IA**. Sem novas dependências. Nenhum código de UI foi adicionado nesta entrega.

## 2. Migrations aplicadas (via MCP `apply_migration`, ADR-008)

| Nome | Versão aplicada | Arquivo espelho |
|---|---|---|
| `create_meeting_minutes_and_tasks_tables` | `20261230131945` | `supabase/migrations/20261232000001_create_meeting_minutes_and_tasks_tables.sql` |
| `extend_ai_usage_meeting_minute_generation` | `20261230131947` | `supabase/migrations/20261232000002_extend_ai_usage_meeting_minute_generation.sql` |
| `create_meeting_minute_and_task_rpcs` | `20261230132005` | `supabase/migrations/20261232000003_create_meeting_minute_and_task_rpcs.sql` |
| `enable_minute_task_rls_and_audit` | `20261230132010` | `supabase/migrations/20261232000004_enable_minute_task_rls_and_audit.sql` |
| `set_minute_task_privileges` | `20261230132015` | `supabase/migrations/20261232000005_set_minute_task_privileges.sql` |

- **Tabelas:** `meeting_minutes` (entrada estruturada tipo/data/hora/local/participantes/pautas/deliberações/notas, título 1–150, corpo ≤20.000, status `draft|approved`, `current_version`, `lock_version`, autor/aprovador/datas, FKs compostas com `condominiums(id, organization_id)`, checks de tipo/“Outro” coerente, JSONB e coerência de aprovação); `meeting_minute_versions` (versão única por ata, conteúdo/seções/`input_snapshot`/`gaps`/`flags`, origem, consumo, autor/editor; `CHECK origin <> 'ai_generation' OR input_snapshot <> '{}'`); `tasks` (enums `task_priority`/`task_status`, título 1–150, descrição ≤2.000, prazo opcional, `completed_at` coerente com `done`, `lock_version`, autor/datas). Índices de listagem/visões/painel.
- **`ai_usage`:** extensão aditiva para `kind='meeting_minute_generation'` com status `accepted|success|error|timeout` (sem alterar kinds/linhas existentes) e índices parciais por usuário/hora e organização/mês.
- **RPCs (`SECURITY DEFINER`, `SET search_path=''`, `EXECUTE` apenas `authenticated`/`service_role`):** `reserve_meeting_minute_generation`, `finalize_meeting_minute_generation`, `get_meeting_minute_usage_summary`, `create_meeting_minute_draft`, `create_meeting_minute_version`, `start_meeting_minute_revision`, `update_meeting_minute_draft`, `approve_meeting_minute`, `delete_meeting_minute`; `create_task`, `update_task`, `update_task_status`, `delete_task`.
- **RLS/grants:** RLS habilitada nas três tabelas; policies `SELECT` para `authenticated` via `is_condominium_member(condominium_id) AND is_org_member(organization_id)`; sem policies/grants de escrita direta (`authenticated`: 63 grants de coluna apenas de `SELECT`; 0 escrita); `anon` sem acesso; `service_role` para manutenção.
- **Auditoria:** triggers `audit_meeting_minute_change`, `audit_meeting_minute_version_change` e `audit_task_change` registram `meeting_minute.created/version_generated/edited/approved/deleted` e `task.created/updated/status_changed/deleted` **sem conteúdo** (apenas IDs/versões/status/origem/contagens/enums/nomes de campos); funções de trigger sem `EXECUTE` para clientes.

## 3. Arquivos criados/modificados

**Criados:**
- `supabase/migrations/20261232000001_create_meeting_minutes_and_tasks_tables.sql` a `20261232000005_set_minute_task_privileges.sql` (5 arquivos)
- `src/lib/minutes/constants.ts`, `src/lib/minutes/guardrails.ts`, `src/lib/tasks/constants.ts`
- `src/lib/validation/date-only.ts`, `src/lib/validation/minute.ts`, `src/lib/validation/task.ts`
- `src/server/minutes/{types,prompts,parser,service}.ts`
- `src/server/tasks/{types,service}.ts`
- `tests/unit/{minutes-validation,minutes-guardrails,minutes-prompts,minutes-parser,minutes-service,tasks-validation,tasks-service}.test.ts`
- Este relatório.

**Modificados:**
- `src/lib/env.ts` e `.env.example` — `MINUTE_USER_HOURLY_LIMIT` (default 5) e `MINUTE_ORG_MONTHLY_LIMIT` (default 50), sem segredos.
- `src/lib/ai/config.ts` — constantes e `getMinuteAiConfig()` (limites 5/50, `maxOutputTokens=6000`, teto de prompt 32.000 chars; modelo existente; timeout 25 s/retry do provedor reutilizados).
- `src/server/audit/events.ts` — constantes `meeting_minute.*` e `task.*`.
- `tests/unit/env.test.ts` e `tests/unit/ai-config.test.ts` — cobertura dos novos parâmetros.
- `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md` — status da E1 (`TESTED`) na tabela §10 e histórico §12.

## 4. Decisões técnicas implementadas (conforme ADR-018/019 e V5 aprovados)

- **Atas (sem RAG):** prompt pt-BR somente com a entrada estruturada; dados não confiáveis/prompt injection; não inventar participantes/votações/decisões; `[A CONFIRMAR]/[A EXPLICAR]`; cautela jurídica; sem aprovar/publicar; saída JSON `title/body/sections/gaps` validada por Zod com extração tolerante e **falha controlada** sem persistir rascunho; lacunas = união JSON + marcadores de corpo/seções (dedupe, máx. 20; ≤200); tema sensível por palavras-chave (reutiliza classificação de comunicados) gravado apenas em `flags.sensitive_topics`; nenhuma consulta a documentos/embeddings (`embedTexts` não é chamado; teste falha se houver `from(...)` inesperado).
- **Limites/consumo:** reserva atômica com advisory lock por organização antes do provedor (`ai_usage.kind='meeting_minute_generation'`), 5/h/usuário e 50/mês/org; bloqueio com mensagem pt-BR e audit `ai.usage_limit_exceeded` sem conteúdo; finalização da própria reserva `accepted`; resumo para UI; falhas/timeouts contam no limite; entrada acima do teto de prompt retorna `VALIDATION_ERROR` antes de consumir limite/chamar provedor (V5-06).
- **Falhas do provedor:** sem fallback; timeout/erro finalizam uso (`error`/`timeout`), auditam `ai.provider_failed` (`feature="meeting_minute"`, `stage="chat"`, `error_code`) sem conteúdo; JSON inválido finaliza `error`/`invalid_response`, audita `stage="parse"` e não persiste ata/versão.
- **Ciclo de vida:** rascunho v1 + versão 1 atômicos; edição manual de rascunho; nova versão IA com lock otimista; revisão de aprovada gera versão `manual_edit` draft preservando a aprovada anterior; aprovação explícita registra autor/data/versão; edição direta de aprovada rejeitada; exclusão com cascata de versões; conflitos retornam `CONFLICT` sem sobrescrever.
- **Tarefas (sem IA):** CRUD/status via RPCs com membership/condomínio/lock; `completed_at` definido em `done` e limpo ao reabrir; exclusão sem lock (V5-12); visões Pendentes/Atrasadas/Concluídas com filtro/prioridade/busca escapada/ordenação/paginação e contagens; atraso com “hoje” em `America/Sao_Paulo` (V5-10); nenhuma chamada a provedor/`ai_usage` no fluxo de tarefas.

## 5. Verificações reais

- **Integração SQL via MCP `supabase-condo` (transação `BEGIN/ROLLBACK`; resultado `T5_E1_OK`; resíduo 0):** matriz T5 executada cobrindo T5-01..T5-04 (RLS de listagem/versões/tarefas e escrita direta negada), T5-05 (anon negado em SELECT/RPC/escrita), T5-06/07/08/09/10 (membership, limites 5/h e org/mês, finalização/status/refinalização, resumo cross-tenant e próprio), T5-11..T5-16 (validações de criação, lock/edição, nova versão, revisão, aprovação explícita/dupla/cross, exclusão/cascata), T5-17/22 (eventos de auditoria presentes e metadata sem sentinelas/chaves de conteúdo), T5-18..T5-21 (tarefas: validações, criação, edição/status, conflito/cross, `completed_at` em `done`/reabertura, exclusão, cascata do condomínio), T5-23 (catálogo: `SECURITY DEFINER`/`search_path=""`, `EXECUTE` só `authenticated`/`service_role`, funções de trigger sem `EXECUTE`), T5-24 (FK composta impedindo org/condomínio divergentes), T5-25 (RLS/visões), T5-26 (`ai_usage` estendido sem acesso a clientes). T5-27..T5-33 complementados por testes unitários/serviço (sem RAG, prompt injection/guardrails, lacunas/decisões, falha/timeout/JSON inválido, tarefas sem IA, conflitos) e serão consolidados em E2–E4 (UI/rotas/painel).
- **Resíduo após rollback:** `meeting_minutes=0`, `meeting_minute_versions=0`, `tasks=0`, `ai_usage kind=meeting_minute_generation=0`, `audit_logs meeting_minute.*/task.*=0`; 1 usuário/1 organização/1 condomínio preservados; 26 migrations aplicadas.
- **Catálogo:** 13 RPCs + 3 funções de trigger `SECURITY DEFINER` com `search_path=""`; 3 policies `SELECT`; 63 grants de coluna `SELECT` para `authenticated`; `anon`/`PUBLIC` sem privilégios; triggers `updated_at`+auditoria (6 triggers); `ai_usage_kind_check`/`ai_usage_kind_status_check` estendidos.
- **`get_advisors` (Supabase):** nas três novas tabelas, apenas avisos esperados/aceitos: 3 `WARN pg_graphql_authenticated_table_exposed` (tabelas com `SELECT` para `authenticated` filtrado por RLS/colunas, mesmo padrão das tabelas existentes), 9 `INFO unindexed_foreign_keys` (FKs pequenas sem índice dedicado, padrão do projeto) e 6 `INFO unused_index` (tabelas recém-criadas, sem dados). Nenhum problema crítico ou de RLS ausente.
- **`npm run format:check`:** sucesso (após normalização de line endings para LF no working tree; sem alteração de conteúdo de arquivos alheios ao escopo).
- **`npm run lint`:** sucesso (0 erros/warnings).
- **`npm run typecheck`:** sucesso.
- **`npm run test:unit`:** **70 arquivos, 460 testes aprovados** (63 arquivos/420 anteriores + 7 novos arquivos/40 novos testes).
- **`npm run build`:** sucesso.

## 6. Limitações e pendências

- Sem UI nesta entrega (E2/E3); sem `OPENAI_API_KEY` local — caminho real OpenAI será validado em produção/homologação pelo PO; testes usam mocks e verificam ausência de chamadas a documentos/embeddings e ao provedor em tarefas.
- `get_advisors` e validação final de observabilidade/consumo consolidados na E4.
- Sem novas dependências; nenhuma alteração de auth/permissões existentes; nenhum item fora do escopo.
