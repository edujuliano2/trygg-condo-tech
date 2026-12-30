# Registro de Aprovação — Plano Técnico do Incremento 5 (Gerador de Atas e Tarefas) — v1.0

**Data:** 30/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documentos aprovados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0
- `docs/decisions/ADR-018_ATAS_MODELO_CICLO_DE_VIDA_E_GERACAO_POR_IA.md` v1.0
- `docs/decisions/ADR-019_TAREFAS_MODELO_RLS_STATUS_E_CONCORRENCIA.md` v1.0

**Status registrado:** APPROVED

## Evidência da aprovação

Em 30/12/2026, o Product Owner respondeu de forma explícita (“aprovado”) à solicitação de validação/execução do planejamento técnico do Incremento 5, das ADRs 018/019, dos pontos V5-01 a V5-15 e da autorização de implementação E1–E4 e publicação em produção.

Interpretação registrada:

1. **Plano técnico do Incremento 5** (`docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md` v1.0) **APROVADO** integralmente.
2. **ADR-018 e ADR-019 APROVADAS** (modelo/ciclo de vida/geração por IA sem RAG de atas; modelo/RLS/status/concorrência de tarefas).
3. **V5-01 a V5-15 aprovados conforme recomendação do Engineer:**
   - **V5-01** — tipo “Outro” coerente (texto 1–80) e mínimo de 1 pauta não vazia (além do máximo de 50);
   - **V5-02** — hora `time` (`HH:MM`) e local ≤200 opcionais; data da reunião `date` obrigatória;
   - **V5-03** — `input_snapshot` por versão (sob RLS; nunca em logs/auditoria/`ai_usage`) para pré-preencher nova versão;
   - **V5-04** — saída JSON estruturada (`sections` + `gaps`) validada por Zod com extração tolerante; JSON inválido = falha controlada sem persistir rascunho;
   - **V5-05** — estrutura de `sections` (strings/arrays) e `decisions` apenas identificadas a partir das deliberações/notas fornecidas;
   - **V5-06** — `maxOutputTokens` ~6.000 e timeout 25 s para até 20.000 caracteres; erro de validação amigável antes do provedor se a entrada exceder o teto de contexto;
   - **V5-07** — limites via env opcional `MINUTE_USER_HOURLY_LIMIT=5`/`MINUTE_ORG_MONTHLY_LIMIT=50` com defaults no código; reservas que falham/timeout contam no limite;
   - **V5-08** — cabeçalho de impressão: nome do condomínio + “Síndico: {nome do perfil}” + data da reunião + “Aprovada em {data}”;
   - **V5-09** — tema sensível por palavras-chave (jurídico/financeiro/multas/conflitos), aviso não bloqueante, sem log de conteúdo;
   - **V5-10** — “Atrasadas” com data de hoje em `America/Sao_Paulo`; `due_date` sem hora;
   - **V5-11** — enums `task_priority` (`low|medium|high`) e `task_status` (`pending|in_progress|done`); `completed_at` obrigatório em `done` e nulo fora;
   - **V5-12** — exclusão de tarefa valida membership sem `lock_version`; edições/status com lock;
   - **V5-13** — 6º `StatCard` “Tarefas” no painel (pendentes + em andamento; dica com atrasadas) via RLS, sem metas;
   - **V5-14** — entrada por voz fora do Incremento 5 (PL-14; incremento transversal posterior);
   - **V5-15** — sem RAG nas atas (D-44) e sem IA nas tarefas (D-52), com testes de ausência de chamadas a documentos/embeddings e ao provedor;
4. **Implementação E1–E4** do Incremento 5 e **publicação em produção via Vercel AUTORIZADAS**, com branches/commits/PRs/merge squash conforme fluxo aprovado, execução real dos testes e registro de relatórios em `workspace/reports/` (relatório consolidado `RELATORIO_E4_HOMOLOGACAO_INCREMENTO_5.md`).
5. **Escopo mantido:** somente D-42 a D-61. Permanecem fora de escopo publicação/envio, assinatura digital, DOCX, WhatsApp/Evolution/n8n, white-label configurável (Fase 7), IA em tarefas, tarefas globais da organização, responsável/assignee, anexos, comentários, subtarefas, checklist, recorrência, lembretes/notificações, calendário Google/Outlook, presença/votação/quórum estruturados, edição colaborativa em tempo real, portal do morador, financeiro, itens do PRD §10 e entrada por voz (PL-14). Não alterar PRD, requisitos aprovados, conteúdo aprovado de ADRs (apenas status), approvals existentes, `AGENTS.md` e `.opencode/agents/*`.
6. **Banco de dados:** operações exclusivamente via MCP `supabase-condo` (ADR-008), 5 migrations `snake_case` aditivas/não destrutivas (`create_meeting_minutes_and_tasks_tables`, `extend_ai_usage_meeting_minute_generation`, `create_meeting_minute_and_task_rpcs`, `enable_minute_task_rls_and_audit`, `set_minute_task_privileges`), testes SQL em transações com rollback e limpeza; sem segredos no repositório/logs.
7. **Dependências:** sem novas dependências previstas; reutilização da camada OpenAI, do design system e dos padrões de RLS/RPCs/auditoria existentes.

## Limites deste registro

- A aprovação não amplia escopo nem autoriza itens fora de D-42 a D-61.
- A validação da OpenAI real em produção/homologação permanece sob responsabilidade do PO/PM (sem chave local; testes locais com mocks).
- PL-09 (LGPD/retenção) permanece no `workspace/backlog/PARKING_LOT.md` e bloqueia apenas produção com dados reais; avisos de transparência/privacidade são exibidos desde este incremento.
- E2E autenticado permanece condicional a usuário descartável/CI (`ENABLE_E2E=true`), conforme limitações já registradas.
