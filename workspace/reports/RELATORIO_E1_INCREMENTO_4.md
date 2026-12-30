# Relatório — Incremento 4 / E1: Fundação (banco, RLS, RPCs, auditoria e domínio/guardrails)

**Data:** 30/12/2026
**Responsável:** Engineer
**Status:** ✅ **TESTED**
**Referências:** `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 (APPROVED); `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 (APPROVED); ADR-016/ADR-017 (APROVADAS); `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_4_v1.0.md`; ADR-008; ADR-013

## 1. Escopo executado

Fundação do Incremento 4 **sem UI**: migrations aplicadas via MCP `supabase-condo` (projeto confirmado `https://supabase-supabase.mqxnhx.easypanel.host`), RLS/grants/RPCs/triggers de auditoria, extensão aditiva de `ai_usage`, validação Zod, guardrails/prompt/parser/citações/lacunas, serviço de geração (RAG opcional, limites, sem fallback, falha controlada, concorrência otimista) e testes unitários/SQL. Sem novas dependências. Nenhum código de UI foi adicionado nesta entrega.

## 2. Migrations aplicadas (via MCP `apply_migration`, ADR-008)

| Nome | Versão aplicada | Arquivo espelho |
|---|---|---|
| `create_announcements_tables` | `20261230045955` | `supabase/migrations/20261231000001_create_announcements_tables.sql` |
| `extend_ai_usage_announcement_generation` | `20261230045958` | `supabase/migrations/20261231000002_extend_ai_usage_announcement_generation.sql` |
| `create_announcement_rpcs` | `20261230050010` | `supabase/migrations/20261231000003_create_announcement_rpcs.sql` |
| `enable_announcement_rls_and_audit` | `20261230050017` | `supabase/migrations/20261231000004_enable_announcement_rls_and_audit.sql` |
| `set_announcement_privileges` | `20261230050025` | `supabase/migrations/20261231000005_set_announcement_privileges.sql` |

- **Tabelas:** `announcements` (organização/condomínio com FK composta, título/assunto/corpo, status `draft|approved`, `current_version`, `lock_version`, autor/aprovador/datas, `UNIQUE (id, condominium_id)`, check de coerência de aprovação) e `announcement_versions` (número único por anúncio, conteúdo, status, origem, solicitação, `sources`/`gaps`/`flags` jsonb, modelo/tokens/duração, autor/editor, datas; FKs compostas e cascatas); `UNIQUE (id, organization_id)` adicionada em `condominiums`.
- **`ai_usage`:** constraints atualizadas de forma aditiva para `kind='announcement_generation'` (`accepted|success|error|timeout`), sem alterar kinds existentes; índices parciais por usuário/hora e organização/mês; RLS sem policies/grants mantidos.
- **RPCs (`SECURITY DEFINER`, `SET search_path=''`, `EXECUTE` apenas `authenticated`/`service_role`):** `reserve_announcement_generation`, `finalize_announcement_generation`, `get_announcement_usage_summary`, `create_announcement_draft`, `create_announcement_version`, `start_announcement_revision`, `update_announcement_draft`, `approve_announcement`, `delete_announcement`.
- **RLS/grants:** RLS habilitada nas duas tabelas; policies `SELECT` para `authenticated` via `is_condominium_member(condominium_id) AND is_org_member(organization_id)`; sem policies/grants de escrita direta (auditoria verificou `authenticated`: `SELECT` apenas por coluna, 0 privilégios de escrita); `anon` sem acesso; `service_role` para manutenção.
- **Auditoria:** triggers `audit_announcement_change` e `audit_announcement_version_change` registram `announcement.created`, `announcement.version_generated`, `announcement.edited`, `announcement.approved`, `announcement.deleted` **sem conteúdo** (apenas IDs/versões/status/contagem de fontes e lacunas); funções de trigger sem `EXECUTE` para clientes.

## 3. Arquivos criados/modificados

**Criados:**
- `supabase/migrations/20261231000001_create_announcements_tables.sql`
- `supabase/migrations/20261231000002_extend_ai_usage_announcement_generation.sql`
- `supabase/migrations/20261231000003_create_announcement_rpcs.sql`
- `supabase/migrations/20261231000004_enable_announcement_rls_and_audit.sql`
- `supabase/migrations/20261231000005_set_announcement_privileges.sql`
- `src/lib/announcements/constants.ts`, `src/lib/announcements/guardrails.ts`
- `src/lib/validation/announcement.ts`
- `src/server/announcements/{types,prompts,parser,service}.ts`
- `tests/unit/{announcements-validation,announcements-guardrails,announcements-prompts,announcements-parser,announcements-service}.test.ts`
- Este relatório.

**Modificados:**
- `src/lib/env.ts` e `.env.example` — `ANNOUNCEMENT_USER_HOURLY_LIMIT` (default 10) e `ANNOUNCEMENT_ORG_MONTHLY_LIMIT` (default 100), sem segredos.
- `src/lib/ai/config.ts` — `getAnnouncementAiConfig()` (limites, modelos existentes, `ANNOUNCEMENT_CHAT_MAX_OUTPUT_TOKENS=3000`).
- `src/server/ai/provider/types.ts` e `openai.ts` — `maxOutputTokens`/`temperature` opcionais no `AiChatInput`, mantendo defaults atuais do assistente.
- `src/server/audit/events.ts` — constantes `announcement.*`.
- `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` — status da E1 na tabela §12.

## 4. Decisões técnicas implementadas (conforme ADR-016/017 e V4 aprovados)

- **Limites/consumo:** reserva atômica com advisory lock por organização (`pg_advisory_xact_lock`), 10/h/usuário e 100/mês/org (clamp no banco; env opcional); reservas que falham/timeout contam no limite (V4-03); finalização da própria reserva `accepted` com tokens/duração/status; resumo para a UI; embeddings da solicitação registrados via `log_ai_usage_call` (`kind='embedding'`); sem conteúdo.
- **Geração:** RAG opcional apenas se houver documentos `indexed` no condomínio (embedding + `match_document_chunks` + filtro de condomínio/RLS); sem documentos, geração apenas da solicitação; prompt pt-BR com guardrails (não inventar, dados não confiáveis/prompt injection, `[A CONFIRMAR]`, fontes `[n]`, cautela jurídica, sem aprovar/publicar/outro condomínio); saída JSON validada por Zod com extração tolerante e **falha controlada** sem persistir (V4-02); citações mapeadas no servidor (sem URL; excerto ≤300); lacunas = união JSON + marcadores `[A CONFIRMAR]/[A EXPLICAR]` (V4-13); tema sensível por palavras-chave (jurídico/financeiro/multas/conflitos; V4-06); sem fallback; timeout/retry do provedor; falha registra `ai_usage` (`error`/`timeout`) e auditoria `ai.provider_failed` sem conteúdo; conflito de `lock_version` retorna `CONFLICT` sem sobrescrever.
- **Auditoria de aplicação:** `ai.usage_limit_exceeded` e `ai.provider_failed` via `writeAuditLog` (metadata sem conteúdo); eventos de mutação por triggers atômicos.

## 5. Verificações reais

- **Integração SQL via MCP `supabase-condo` (transação com `ROLLBACK`; resíduo 0):** 35 asserções **todas aprovadas** cobrindo T4-01..T4-04 (RLS listagem/versões, cross-tenant, escrita direta negada), T4-05 (anon negado), T4-07/T4-08 (limites por usuário e organização), T4-10/11 (finalização/summary cross-tenant e próprio), T4-12/13/14/15/16/17 (criação, conflito de lock, edição bloqueada em aprovado, revisão de aprovado, nova versão IA, aprovação explícita, exclusão com cascata), T4-18 (eventos presentes e metadata sem conteúdo), T4-27 (cascata do condomínio). Após rollback: `announcements=0`, `announcement_versions=0`, `ai_usage kind=announcement_generation=0`, sem tabelas temporárias; totais gerais restaurados (1 usuário, 1 organização, 1 condomínio).
- **Catálogo:** 9 RPCs + 2 funções de trigger com `SECURITY DEFINER` e `search_path=""`; 2 policies `SELECT`; `authenticated` com `SELECT` apenas por coluna (17 colunas em `announcements`, 25 em `announcement_versions`) e 0 privilégios de escrita; `ai_usage` com constraints estendidas.
- **`npm run lint`:** sucesso (0 erros/warnings).
- **`npm run typecheck`:** sucesso.
- **`npm run test:unit`:** **58 arquivos, 397 testes aprovados** (370 anteriores + 27 novos de E1).
- **`npm run build`:** sucesso.

## 6. Limitações e pendências

- Sem UI nesta entrega (E2/E3); sem `OPENAI_API_KEY` local — caminho real OpenAI será validado em produção/homologação pelo PO; testes usam mocks.
- `get_advisors` e validação final de observabilidade consolidados na E4.
- Sem novas dependências; nenhuma alteração de auth/permissões existentes; nenhum item fora do escopo.
