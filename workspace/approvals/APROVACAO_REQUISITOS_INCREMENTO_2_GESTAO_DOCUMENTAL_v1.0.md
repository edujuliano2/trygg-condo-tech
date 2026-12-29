# Registro de Aprovação — Requisitos do Incremento 2 (Gestão Documental)

**Data:** 29/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento aprovado:** `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md`
**Versão aprovada:** 1.0
**Status anterior:** DRAFT / PENDING_APPROVAL
**Status registrado:** APPROVED

## Evidência da aprovação

Em 29/12/2026, o Product Owner respondeu de forma explícita à solicitação de validação do documento de requisitos do Incremento 2 e das decisões propostas D-07 a D-14:

> pode seguir, com as suas recomendaçoes para d7 e d14

Interpretação registrada:

1. **Requisitos do Incremento 2 (Gestão Documental) aprovados** como especificação oficial do incremento (Fase 2 restante do roadmap: upload, associação a condomínio, armazenamento seguro, consulta/download, substituição, exclusão, controle de acesso e auditoria).
2. **Decisões D-07 a D-14 aprovadas conforme recomendação do PM/Engineer:**
   - **D-07** — indexação/RAG (extração de texto, chunks, embeddings, pgvector) **não** entra no Incremento 2; fica para o Incremento 3 (Assistente IA), quando o provedor de IA for definido (§16.3);
   - **D-08** — formatos aceitos PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG/JPEG; 20 MB por arquivo; 5 GB por organização;
   - **D-09** — cada documento em exatamente 1 condomínio; título obrigatório (padrão = nome do arquivo, máx. 150) e descrição opcional (máx. 500); sem categorias/tags;
   - **D-10** — `owner` e `member` podem enviar, consultar, baixar, substituir e excluir documentos do próprio condomínio; cross-tenant negado com mensagem genérica + auditoria;
   - **D-11** — substituição = novo arquivo no mesmo documento, sem histórico de versões; exclusão = hard delete (registro + arquivo) com confirmação e auditoria;
   - **D-12** — bucket privado; download somente por URL assinada de curta duração (proposta: 60 s) gerada no servidor;
   - **D-13** — validação de extensão + MIME + assinatura binária (magic bytes); sem antivírus neste incremento;
   - **D-14** — auditoria: `document.uploaded`, `document.replaced`, `document.deleted`, `document.downloaded` e `security.access_denied`/`security.role_denied`, sem conteúdo do arquivo ou URL assinada.

## Limites deste registro

- O escopo do Incremento 2 não foi ampliado; permanecem fora indexação/RAG, IA conversacional, comunicados, atas/tarefas, WhatsApp, white-label, categorias/tags, versionamento, compartilhamento externo e antivírus.
- Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md` (Sentry, CI avançado, E2E, LGPD/retenção PL-09 etc.).
- A aprovação dos requisitos **não autoriza por si só a implementação**: o Engineer deve apresentar o planejamento técnico do Incremento 2 (arquitetura, modelo de dados, bucket/policies do Storage, estratégia de upload, RLS, segurança e testes) e a implementação depende de autorização explícita do Product Owner (PRD §15; `engineer.md` §3).
- Nenhum código foi escrito, nenhuma dependência foi instalada e nenhuma migration foi executada por este registro.
