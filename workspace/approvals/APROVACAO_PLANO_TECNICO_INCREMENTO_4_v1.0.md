# Registro de Aprovação — Plano Técnico do Incremento 4 (Gerador de Comunicados) — v1.0

**Data:** 30/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documentos aprovados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0
- `docs/decisions/ADR-016_MODELO_E_CICLO_DE_VIDA_DE_COMUNICADOS.md` v1.0
- `docs/decisions/ADR-017_GERACAO_DE_COMUNICADOS_POR_IA.md` v1.0

**Status registrado:** APPROVED

## Evidência da aprovação

Em 30/12/2026, o Product Owner respondeu de forma explícita (“sim”) à solicitação de validação do plano técnico do Incremento 4, das ADRs 016/017, dos pontos V4-01 a V4-14 e da autorização de implementação E1–E4 e publicação em produção.

Interpretação registrada:

1. **Plano técnico do Incremento 4** (`docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0) **APROVADO** integralmente.
2. **ADR-016 e ADR-017 APROVADAS** (modelo/ciclo de vida de comunicados; geração por IA/RAG/guardrails/limites/consumo em `ai_usage`).
3. **V4-01 a V4-14 aprovados conforme recomendação do Engineer:**
   - **V4-01** — assunto: 6 exemplos do PRD + “Outro” (texto livre ≤100) confirmável/editável;
   - **V4-02** — saída JSON inválida do modelo: falha controlada sem persistir rascunho, com solicitação preservada e retry;
   - **V4-03** — reservas que falham/timeout contam no limite (mesma semântica de `reserve_ai_question`);
   - **V4-04** — `ai_usage` com novo `kind='announcement_generation'` e status `accepted|success|error|timeout`; embeddings seguem `kind='embedding'`;
   - **V4-05** — status por versão (`draft`/`approved`) e limpeza da aprovação ao criar nova versão (versão anterior aprovada preservada no histórico);
   - **V4-06** — tema sensível por palavras-chave (jurídico/financeiro/multas/conflitos), aviso não bloqueante, sem registrar conteúdo;
   - **V4-07** — cabeçalho de impressão: nome do condomínio + “Síndico: {nome do perfil}” + data (endereço opcional);
   - **V4-08** — 5º `StatCard` “Comunicados” no painel via leitura RLS (RF-16 Should), sem nova tabela/RPC além das criadas;
   - **V4-09** — “Nova versão por IA” em `Sheet` no detalhe, com solicitação pré-preenchida/editável;
   - **V4-10** — cascata de condomínio pode gerar `announcement.deleted` com ator nulo (padrão dos triggers existentes);
   - **V4-11** — cópia/impressão somente para comunicado `approved`;
   - **V4-12** — limites configuráveis por env (`ANNOUNCEMENT_USER_HOURLY_LIMIT=10`, `ANNOUNCEMENT_ORG_MONTHLY_LIMIT=100`) com defaults no código (env opcional na Vercel);
   - **V4-13** — lacunas = união das `gaps` do JSON + marcadores `[A CONFIRMAR: …]` extraídos do corpo (deduplicadas; limite de itens conforme plano);
   - **V4-14** — avisos de transparência de IA/privacidade/LGPD desde já; política formal LGPD/retenção (PL-09) permanece no parking lot antes de produção com dados reais.
4. **Implementação E1–E4** do Incremento 4 e **publicação em produção via Vercel AUTORIZADAS**, com branches/commits/PRs/merge squash conforme fluxo aprovado, execução real dos testes e registro de relatórios em `workspace/reports/`.
5. **Escopo mantido:** somente D-25 a D-41. Permanecem fora de escopo publicação/envio em canais, WhatsApp/Evolution/n8n, anexos/imagens/áudio, white-label no conteúdo/PDF (Fase 7), DOCX, aprovação automática pela IA, edição colaborativa em tempo real, portal do morador, financeiro e demais itens do PRD §10. Não alterar PRD, requisitos aprovados, conteúdo de ADRs (apenas status), approvals existentes, `AGENTS.md` e `.opencode/agents/*`.
6. **Banco de dados:** operações exclusivamente via MCP `supabase-condo` (ADR-008), migrations `snake_case` aditivas/não destrutivas, testes SQL em transações com rollback e limpeza; sem segredos no repositório/logs.

## Limites deste registro

- A aprovação não amplia escopo nem autoriza itens fora de D-25 a D-41.
- A validação da OpenAI real em produção/homologação permanece sob responsabilidade do PO/PM (sem chave local; testes locais com mocks).
- PL-09 (LGPD/retenção) permanece no `workspace/backlog/PARKING_LOT.md` e bloqueia apenas produção com dados reais; avisos de transparência/privacidade são exibidos desde este incremento.
