# Registro de Aprovação — Requisitos do Incremento 4 (Gerador de Comunicados)

**Data:** 30/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento aprovado:** `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md`
**Versão aprovada:** 1.0
**Status anterior:** DRAFT / PENDING_APPROVAL
**Status registrado:** APPROVED

## Evidência da aprovação

Em 30/12/2026, o Product Owner respondeu de forma explícita à solicitação de aprovação das decisões propostas D-25 a D-41:

> aprovadas

Interpretação registrada:

1. **Requisitos do Incremento 4 (Gerador de Comunicados) aprovados** como especificação oficial do incremento (Fase 4 do roadmap; PRD §5.6), substituindo o rascunho `docs/product/REQUISITOS_GERADOR_COMUNICADOS.md` (v0.1), mantido como histórico.
2. **D-25 a D-41 aprovadas conforme recomendação do PM/Engineer:**
   - **D-25** — sem publicação/envio neste incremento; saída = visualização, cópia e impressão/PDF; sem DOCX;
   - **D-26** — solicitação em campo único de texto livre pt-BR (≤2.000 caracteres); sem áudio/imagem;
   - **D-27** — condomínio obrigatório (seleção explícita/contexto); assunto sugerido pela IA e confirmável/editável (6 exemplos do PRD + “Outro”);
   - **D-28** — usar documentos indexados do condomínio como contexto quando houver (RAG existente, com fontes); sem docs, gerar somente da solicitação; nunca outro condomínio;
   - **D-29** — título (1–150) + corpo (até 10.000); pt-BR; tom formal institucional; sem seletor de tom;
   - **D-30** — nova versão = nova geração por IA (solicitação ajustável), preservando versões anteriores; edição manual na versão atual; editar aprovado gera nova versão em rascunho;
   - **D-31** — histórico por condomínio (título, assunto, status, autor, datas; filtros/busca; ordenação por atualização);
   - **D-32** — estados `draft`/`approved`; aprovação explícita com autor/data; IA não aprova/publica;
   - **D-33** — white-label no conteúdo/PDF fora deste incremento (Fase 7); comunicado com nome do condomínio e identificação do síndico;
   - **D-34** — OpenAI (`OPENAI_CHAT_MODEL`, `gpt-4o-mini`) + embeddings existentes; sem fallback; limites configuráveis 10 gerações/hora/usuário e 100 gerações/mês/org; consumo em `ai_usage` sem conteúdo;
   - **D-35** — `owner`/`member` criam/editam/aprovam/consultam/excluem comunicados da própria organização; cross-tenant negado + auditoria; eventos `announcement.*` etc. sem conteúdo;
   - **D-36** — falha/timeout do provedor: mensagem amigável, solicitação preservada, retry, sem fallback;
   - **D-37** — temas sensíveis (aviso não bloqueante) e dados pessoais (só se inseridos pelo síndico; aviso de privacidade/transparência; sem log de conteúdo);
   - **D-38** — informação insuficiente: IA não inventa; lacunas `[A CONFIRMAR: …]` + aviso para complementar e gerar nova versão;
   - **D-39** — acessibilidade pelo design system (WCAG 2.1 AA como referência; Q-22 segue decisão do PO); timeouts do assistente; sem metas numéricas formais;
   - **D-40** — retenção indefinida no MVP; exclusão com confirmação/cascata; indicador real no painel; concorrência otimista (aviso de conflito, sem sobrescrita silenciosa);
   - **D-41** — WhatsApp/n8n e anexos/imagens/áudio fora deste incremento.

## Limites deste registro

- O escopo do Incremento 4 não foi ampliado; permanecem fora publicação/envio em canais, WhatsApp, anexos/áudio, white-label no conteúdo/PDF, edição colaborativa em tempo real, portal do morador, financeiro e demais itens do PRD §10.
- Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md` (PL-09 LGPD antes de produção com dados reais; PL-01 Sentry; PL-02/03 CI/E2E; PL-04/05 Auth; PL-06 rotação de chaves; PL-07 CSP; PL-08 pg-meta; PL-12 antivírus; PL-13 órfãos etc.).
- A aprovação dos requisitos **não autoriza por si só a implementação**: o Engineer deve apresentar o planejamento técnico do Incremento 4 (modelo `announcements`/`announcement_versions`, RLS/grants/triggers, RPCs de limite/consumo, integração ao RAG e à camada OpenAI existentes, guardrails, UI/UX no design system, matriz de testes T4) e a implementação depende de autorização explícita do Product Owner (PRD §15; `engineer.md` §3).
- Nenhum código foi escrito, nenhuma dependência foi instalada e nenhuma migration foi executada por este registro.
