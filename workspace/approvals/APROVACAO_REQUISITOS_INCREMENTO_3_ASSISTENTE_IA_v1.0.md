# Registro de Aprovação — Requisitos do Incremento 3 (Assistente de IA e Busca Documental)

**Data:** 29/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento aprovado:** `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md`
**Versão aprovada:** 1.0
**Status anterior:** DRAFT / PENDING_APPROVAL
**Status registrado:** APPROVED

## Evidência da aprovação

Em 29/12/2026, o Product Owner respondeu de forma explícita à solicitação de decisão sobre os requisitos do Incremento 3 e as decisões propostas D-15 a D-24:

> vou usar openai, ok com as recomendações

Interpretação registrada:

1. **Requisitos do Incremento 3 (Assistente de IA e Busca Documental — RAG) aprovados** como especificação oficial do incremento (Fase 3 do roadmap: indexação dos documentos, assistente conversacional com respostas fundamentadas e fontes, abstenção, histórico, isolamento multi-tenant, limites e consumo de IA).
2. **D-15 a D-24 aprovadas conforme recomendação do PM/Engineer:**
   - **D-15** — camada desacoplada de provedor de IA no servidor (chat + embeddings), com **provedor inicial OpenAI** (escolha do PO); chave/credenciais apenas em variáveis de ambiente, nunca no repositório/chat; modelos e parâmetros técnicos definidos no planejamento técnico;
   - **D-16** — indexar apenas PDF, DOCX e TXT; XLSX/PPTX/PNG/JPG ficam armazenados com estado "não indexado";
   - **D-17** — indexação automática após upload/importação (assíncrona com estado visível); substituição reindexa e remove chunks antigos; exclusão remove chunks; falha permite nova tentativa;
   - **D-18** — grounding estrito: responde apenas com base nos documentos indexados do condomínio selecionado, indicando fontes; sem evidência → informa que não encontrou; sem conclusões jurídicas definitivas;
   - **D-19** — conversas privadas do usuário que as criou (por condomínio); usuário pode excluir suas conversas;
   - **D-20** — limites: 20 perguntas/hora por usuário; 300 perguntas/mês por organização; pergunta ≤ 2.000 caracteres; histórico enviado ao modelo ≤ últimas 10 mensagens;
   - **D-21** — histórico mantido indefinidamente no MVP + exclusão manual; política formal de retenção (PL-09) antes de produção com dados reais;
   - **D-22** — registro de consumo em `ai_usage` com metadados por chamada, sem conteúdo de pergunta/resposta;
   - **D-23** — sem fallback automático entre provedores; erro/timeout → mensagem amigável + pergunta preservada para nova tentativa;
   - **D-24** — assistente somente consulta (perguntas e respostas), sem executar ações na plataforma.

## Limites deste registro

- O escopo do Incremento 3 não foi ampliado; permanecem fora: ações executadas pela IA, WhatsApp, comunicados, atas/tarefas, white-label, respostas com conhecimento externo, OCR/visão e indexação de XLSX/PPTX/imagens, fallback entre provedores, fine-tuning e compartilhamento de conversas.
- Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md`.
- A aprovação dos requisitos **não autoriza por si só a implementação**: o Engineer deve apresentar o planejamento técnico do Incremento 3 (verificação de pgvector, modelo de dados/RLS, pipeline de indexação, recuperação/prompt/guardrails, integração OpenAI desacoplada, limites/consumo, testes e matriz de isolamento T3) e a implementação depende de autorização explícita do Product Owner (PRD §15; `engineer.md` §3).
- **Pendência operacional do PO:** configurar `OPENAI_API_KEY` (e eventualmente modelos/limites) nas variáveis de ambiente da Vercel, sem colar o segredo no chat/repositório.
- Nenhum código foi escrito, nenhuma dependência foi instalada e nenhuma migration foi executada por este registro.
