# Registro de Aprovação — Plano Técnico do Incremento 6 (Entrada por Voz / Ditado) — v1.0

**Data:** 30/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documentos aprovados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0
- `docs/decisions/ADR-020_ENTRADA_POR_VOZ_CAPTURA_TRANSCRICAO_LIMITES_PRIVACIDADE.md` v1.0

**Status registrado:** APPROVED

## Evidência da aprovação

Em 30/12/2026, o Product Owner respondeu de forma explícita (“pode seguir”) à solicitação de validação/execução do planejamento técnico do Incremento 6, da ADR-020, dos pontos V6-01 a V6-11 e da autorização de implementação E1–E3 e publicação em produção.

Interpretação registrada:

1. **Plano técnico do Incremento 6** (`docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0) **APROVADO** integralmente.
2. **ADR-020 APROVADA** (entrada por voz: captura, endpoint de transcrição, provedor/modelo OpenAI, limites/consumo em `ai_usage` e privacidade/não retenção).
3. **V6-01 a V6-11 aprovados conforme recomendação do Engineer:**
   - **V6-01** — teto técnico de **4.000.000 bytes (~4 MB)** de áudio no cliente e no servidor, mantendo o limite de 2 minutos e bitrate ~64 kbps (compatível com o limite de payload da Vercel; diferença em relação ao valor literal de 10 MB de D-65 formalmente aceita);
   - **V6-02** — modelo default `gpt-4o-mini-transcribe` via `OPENAI_TRANSCRIBE_MODEL` (alternativa configurável por env; sem alteração silenciosa de D-64);
   - **V6-03** — negociação de MIME/fallback `audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` (Safari/iOS) e bitrate ~64 kbps mono; whitelist webm/ogg/mp4/m4a/mpeg/wav;
   - **V6-04** — timeout do provedor 45 s com retry único e `maxDuration=60` na rota Node.js;
   - **V6-05** — consentimento no primeiro uso por navegador em `localStorage` (`trygg:voice-consent:v1`), com fallback em memória por página se indisponível;
   - **V6-06** — endpoint exige `condominiumId` validado no servidor (membership/org; âncora de `ai_usage`); `/design-system` usa `demoMode` simulado sem rede/consumo;
   - **V6-07** — sem novo `StatCard` para consumo neste incremento (RPC `get_transcription_usage_summary` disponível; bloqueio exibe limite/período);
   - **V6-08** — `duration_ms` = duração do áudio (validada 500–120.000 ms; reconciliação com `usage.seconds` quando disponível); `input_tokens`/`output_tokens` quando disponíveis; falhas/timeout contam;
   - **V6-09** — transcrição vazia/inaudível → HTTP 422 (`empty_transcription`), `ai_usage` finalizado como `error`, auditoria `ai.provider_failed`, nada inserido;
   - **V6-10** — aplicar também em descrição de Documento (≤500 caracteres) com inserção parcial + aviso; título/arquivo e demais campos de uma linha sem ditado;
   - **V6-11** — sem novas dependências (`MediaRecorder` nativo + ícones `lucide-react`), sem persistência de áudio/transcrição, sem streaming/diarização/tradução/comandos, digitação sempre preservada e sem auto-submit.
4. **Implementação E1–E3** do Incremento 6 e **publicação em produção via Vercel AUTORIZADAS**, com branches/commits/PRs/merge squash conforme fluxo aprovado, execução real dos testes e registro de relatórios em `workspace/reports/` (relatório consolidado `RELATORIO_E3_HOMOLOGACAO_INCREMENTO_6.md`).
5. **Escopo mantido:** somente D-62 a D-70. Permanecem fora de escopo transcrição em tempo real/streaming, wake word, comandos por voz/ações, gravação em segundo plano, armazenamento/histórico de áudios ou transcrições, diarização, tradução, voz em campos não elegíveis, app nativo, telefonia, WhatsApp/Evolution/n8n, white-label e novas dependências de UI. Não alterar PRD, requisitos aprovados, conteúdo aprovado de ADRs (apenas status), approvals existentes, `AGENTS.md` e `.opencode/agents/*`.
6. **Banco de dados:** operações exclusivamente via MCP `supabase-condo` (ADR-008), migrations `snake_case` aditivas/não destrutivas (extensão de `ai_usage` e RPCs de `transcription`), testes SQL em transações com rollback e limpeza; sem segredos no repositório/logs. Nenhuma nova tabela/coluna; nenhuma alteração destrutiva em RLS/auth/tabelas existentes.

## Limites deste registro

- A aprovação não amplia escopo nem autoriza itens fora de D-62 a D-70.
- A validação real da transcrição OpenAI em produção/homologação (incluindo Safari/iOS) permanece sob responsabilidade do PO/PM (sem chave local; testes locais com mocks).
- PL-09 (LGPD/DPA/retenção) permanece no `workspace/backlog/PARKING_LOT.md` e bloqueia apenas produção com dados reais; avisos/consentimento são exibidos desde este incremento.
- E2E autenticado permanece condicional a usuário descartável/CI (`ENABLE_E2E=true`), conforme limitações já registradas.
