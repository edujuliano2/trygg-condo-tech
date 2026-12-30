# Registro de Aprovação — Requisitos do Incremento 6 (Entrada por Voz — Ditado)

**Data:** 30/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento aprovado:** `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md`
**Versão aprovada:** 1.0
**Status anterior:** DRAFT / PENDING_APPROVAL
**Status registrado:** APPROVED

## Evidência da aprovação

Em 30/12/2026, o Product Owner respondeu de forma explícita à solicitação de aprovação das decisões propostas D-62 a D-70:

> aprovado

Interpretação registrada:

1. **Requisitos do Incremento 6 (Entrada por Voz / Ditado — PL-14) aprovados** como especificação oficial do incremento transversal priorizado pelo PO após os Incrementos 1–5.
2. **D-62 a D-70 aprovadas conforme recomendação do PM/Engineer:**
   - **D-62** — voz somente em campos de texto livre multilinha: pergunta do Assistente; solicitação de Comunicado (novo + nova versão) e corpo do Comunicado; notas/deliberações e corpo da Ata; descrição de Tarefa; descrição de Documento. Não aplicar em senha, e-mail, OTP, datas, selects, filtros/buscas, números, títulos/campos de uma linha e listas estruturadas (pautas/participantes); digitação sempre disponível;
   - **D-63** — componente reutilizável `VoiceInput` (botão de microfone no campo) com estados ocioso/gravando (timer + cancelar)/processando/inserção editável/erro; **sem envio automático**; limite de **2 min por gravação**; permissão negada/sem suporte → mensagem clara; mobile-first e acessível (WCAG/ADR-015);
   - **D-64** — OpenAI transcrição (SDK instalado): `gpt-4o-mini-transcribe` configurável por `OPENAI_TRANSCRIBE_MODEL` (alternativa `whisper-1`), `language='pt'`, sem fallback;
   - **D-65** — endpoint server-side autenticado (sessão/tenant/limites), MIME whitelist (`webm/ogg/mp4/m4a/mpeg/wav`), tamanho ≤10 MB (~2 min); **áudio processado em memória e descartado** (nunca em Storage/banco/disco/log/auditoria); resposta apenas com o texto; transcrição não persistida;
   - **D-66** — `ai_usage` com `kind='transcription'` (`accepted|success|error|timeout`), provider/model/duração/tokens de áudio quando disponíveis, sem conteúdo; limites configuráveis por env: **20 transcrições/hora/usuário** e **300 minutos/mês por organização**; falhas/timeout contam; bloqueio antes do provedor; custo estimado baixo dentro do teto US$ 50/mês;
   - **D-67** — LGPD/consentimento: aviso visível (“o áudio é enviado para transcrição e não é armazenado”); consentimento no primeiro uso por navegador (persistido localmente); sem conteúdo em log/auditoria; transparência de IA; PL-09/DPA antes de produção com dados reais;
   - **D-68** — texto transcrito editável inserido no campo (append no cursor/fim), sem tradução; múltiplas gravações; respeitar `maxLength` (insere o que couber + aviso); transcrição vazia/inaudível → mensagem amigável; pt-BR;
   - **D-69** — fora do escopo: streaming/tempo real, wake word, comandos por voz, gravação em background, armazenamento/histórico de áudio, diarização, tradução, voz em campos não elegíveis, app nativo, telefonia, WhatsApp/n8n; sem novas dependências de UI;
   - **D-70** — testes com mocks (sem chamadas reais à OpenAI), RTL do componente, integração SQL via MCP (limites/`ai_usage`/auditoria/RLS sem conteúdo, matriz T6, rollback), E2E com mídia/transcrição simuladas, README/env vars (nomes apenas), relatório de homologação; validação real da transcrição em produção pelo PO.

## Limites deste registro

- O escopo do Incremento 6 não foi ampliado; permanecem fora os itens de D-69.
- Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md` (PL-14 atualizado para “em andamento”; PL-01 Sentry; PL-02/03 CI/E2E; PL-04/05 Auth; PL-06 rotação de chaves; PL-07 CSP; PL-08 pg-meta; PL-09 LGPD; PL-12 antivírus; PL-13 órfãos).
- A aprovação dos requisitos **não autoriza por si só a implementação**: o Engineer deve apresentar o planejamento técnico do Incremento 6 (componente `VoiceInput`, endpoint de transcrição, validação de mídia/limites, integração OpenAI transcription, migração aditiva `ai_usage`/RPCs de limite/resumo de minutos, testes/matriz T6, docs do design system) e a implementação depende de autorização explícita do Product Owner (PRD §15; `engineer.md` §3).
- Nenhum código foi escrito, nenhuma dependência foi instalada e nenhuma migration foi executada por este registro.
