# Registro de Aprovação — Planejamento Técnico do Incremento 3 (Assistente de IA e Busca Documental — RAG)

**Data:** 29/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documentos aprovados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` — versão 1.0
- `docs/decisions/ADR-012_INDEXACAO_DOCUMENTAL_E_BUSCA_VETORIAL.md` — PROPOSTO (aprovada)
- `docs/decisions/ADR-013_INTEGRACAO_PROVEDOR_IA_GUARDRAILS_LIMITES.md` — PROPOSTO (aprovada)
- `docs/decisions/ADR-014_ASSISTENTE_CONVERSACIONAL_CONVERSAS_PRIVACIDADE.md` — PROPOSTO (aprovada)
- Pontos de validação **V3-01 a V3-14** — aprovados conforme recomendação do Engineer, com os ajustes do PO abaixo
**Requisitos de referência:** `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` v1.0 (APPROVED em 29/12/2026; D-15 a D-24 aprovadas; provedor OpenAI — D-15)
**Planejamento (PR):** PR #14 (`docs/plano-tecnico-incremento-3`, commit `2e7f99f`)

## Evidência da aprovação

Em 29/12/2026, após apresentação do planejamento técnico do Incremento 3 (PR #14), das ADRs 012/013/014 e dos pontos V3-01 a V3-14, o Product Owner respondeu de forma explícita:

> “usar gpt-4o-mini, gasto mensal 50 dolares, o restante aprovado”

Interpretação registrada pelo Engineer:

1. **Plano técnico do Incremento 3** (`PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` v1.0) **APROVADO**.
2. **ADR-012** (pgvector/indexação/busca vetorial/RLS/indexação assíncrona), **ADR-013** (provedor OpenAI/guardrails/limites/consumo) e **ADR-014** (conversas/mensagens privadas por usuário) **APROVADAS**.
3. **Definições/ajustes do Product Owner:**
   - **Provedor OpenAI (D-15)** mantido; **modelo de chat definido pelo PO: `gpt-4o-mini`** (substitui a recomendação inicial `gpt-6-luna`);
   - **Embeddings:** `text-embedding-3-small` (1536 dimensões), conforme plano;
   - **Limite de gasto mensal definido pelo PO: US$ 50** na conta OpenAI (barreira de custo na conta do provedor; a aplicação mantém os limites D-20: 20 perguntas/hora/usuário e 300 perguntas/mês/organização);
   - **`OPENAI_API_KEY` configurada na Vercel** pelo PM como variável *sensitive* (produção/preview/development), junto com `OPENAI_CHAT_MODEL=gpt-4o-mini` e `OPENAI_EMBEDDING_MODEL=text-embedding-3-small` (o valor da chave não é registrado, lido nem impresso neste documento/repositório; no ambiente local não há a chave — testes usam mocks e o caminho real OpenAI será validado em produção/homologação).
4. **V3-01 a V3-14 aprovados conforme recomendação do Engineer**, com os ajustes do PO acima:
   - V3-01: plano + ADRs 012/013/014 aprovados;
   - V3-02: modelos definidos pelo PO (`gpt-4o-mini` + `text-embedding-3-small`); `OPENAI_API_KEY` configurada na Vercel; limite de gasto US$ 50/mês na conta OpenAI;
   - V3-03: parâmetros aprovados — chunk ~1.000 chars/overlap 150; máx. 300 páginas/300k chars/300 chunks; top-k 8; similaridade mínima 0,30; dimensão 1536;
   - V3-04: limites D-20 configuráveis por env (defaults 20/h/usuário, 300/mês/org, pergunta ≤ 2.000 chars, histórico ≤ 10 mensagens);
   - V3-05: indexação assíncrona via `after()` do Next 16 com retry manual e `maxDuration = 60`; sem fila dedicada;
   - V3-06: novas dependências aprovadas — `openai`, `unpdf`, `mammoth` (instalação na implementação; sem novas dependências de UI);
   - V3-07: conversas privadas do usuário, mensagens imutáveis, exclusão com confirmação (D-19/D-21);
   - V3-08: itens Should RF-11 (indicador de consumo) e RF-12 (abrir fonte citada via download seguro) incluídos na E3;
   - V3-09: **sem streaming** neste incremento (resposta completa com estado “Gerando resposta…”);
   - V3-10: contexto = últimas 10 mensagens + trechos recuperados da pergunta atual;
   - V3-11: envio de pergunta + trechos à OpenAI com transparência de IA na UI; DPA/LGPD/retenção (PL-09) permanece pendência do PO antes de produção com dados reais;
   - V3-12: **publicação em produção via Vercel autorizada** após os merges em `main`;
   - V3-13: reindexação retroativa não necessária (banco com 0 documentos na aprovação);
   - V3-14: `list_tables`/`list_extensions` continuam falhando (PL-08); introspecção via `execute_sql`.
5. **Implementação do Incremento 3 (entregas E1 a E4) autorizada**, seguindo o plano técnico aprovado, as ADRs 012/013/014, D-15 a D-24, ADR-008 (toda operação de banco, inclusive extensão/tabelas/policies/RPCs, exclusivamente via MCP `supabase-condo`) e ADR-009 (UI/UX).
6. **Publicação em produção via Vercel autorizada** após merges autorizados em `main` (auto-deploy Vercel; projeto `trygg-condo-tech`; verificação de deploy READY e rotas públicas).

## Limites e fora de escopo

- Permanecem fora do escopo do Incremento 3: ações executadas pela IA (D-24), WhatsApp/Evolution/n8n (Fase 6), gerador de comunicados (Fase 4), atas/tarefas (Fase 5), white-label (Fase 7), respostas com conhecimento externo/internet (D-18), OCR/visão e indexação de XLSX/PPTX/PNG/JPG (D-16), fallback automático entre provedores (D-23), fine-tuning, streaming, compartilhamento/exportação de conversas, versionamento de documentos e antivírus.
- A aprovação não autoriza alterações fora do escopo aprovado nem operações de banco fora do MCP `supabase-condo`.
- Pendências do parking lot permanecem (`workspace/backlog/PARKING_LOT.md`): Sentry (PL-01), CI avançado/pgTAP/E2E (PL-02/PL-03), V-02/V-03 Auth (PL-04/PL-05), rotação de chaves (PL-06), CSP (PL-07), pg-meta auth (PL-08), LGPD/retenção (PL-09), SMTP de produção (PL-10), antivírus (PL-12), limpeza de órfãos (PL-13); CORS do Storage (Incremento 2) continua a confirmar antes do teste funcional de upload pelo navegador.
- A aprovação não altera PRD, requisitos aprovados, conteúdo aprovado das ADRs 001–011, `AGENTS.md` nem `.opencode/agents/*`. Nenhum segredo foi solicitado, lido, gravado ou impresso.
