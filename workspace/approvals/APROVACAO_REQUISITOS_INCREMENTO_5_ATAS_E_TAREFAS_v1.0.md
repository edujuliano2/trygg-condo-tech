# Registro de Aprovação — Requisitos do Incremento 5 (Gerador de Atas e Tarefas)

**Data:** 30/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento aprovado:** `docs/product/REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS.md`
**Versão aprovada:** 1.0
**Status anterior:** DRAFT / PENDING_APPROVAL
**Status registrado:** APPROVED

## Evidência da aprovação

Em 30/12/2026, o Product Owner respondeu de forma explícita à solicitação de aprovação das decisões propostas D-42 a D-61:

> aprovado

Interpretação registrada:

1. **Requisitos do Incremento 5 (Gerador de Atas + Tarefas e pendências) aprovados** como especificação oficial do incremento (Fase 5 do roadmap; PRD §5.7 e §5.8).
2. **D-42 a D-61 aprovadas conforme recomendação do PM/Engineer:**
   - **D-42** — entrada estruturada da ata (tipo de reunião, data obrigatória, hora/local opcional, participantes em lista textual, pautas em lista ordenada, deliberações/decisões, notas; limites propostos);
   - **D-43** — documento gerado: título 1–150 + corpo ≤20.000 chars, seções (cabeçalho, participantes, pautas, deliberações, decisões identificadas, encerramento), pt-BR, tom formal;
   - **D-44** — IA usa somente as informações fornecidas (sem RAG/documentos neste incremento); não inventa participantes/votações/decisões; lacunas `[A CONFIRMAR: …]`; saída JSON validada com falha controlada sem persistir rascunho;
   - **D-45** — ciclo `draft`/`approved`, versões preservadas, nova versão por IA, edição de aprovada gera nova versão em rascunho, cópia/impressão-PDF somente aprovada, exclusão com confirmação, concorrência otimista (`lock_version`);
   - **D-46** — histórico de atas por condomínio com filtros/busca/paginação;
   - **D-47** — consumo em `ai_usage` com `kind='meeting_minute_generation'`; limites configuráveis 5/h/usuário e 50/mês/org; OpenAI `gpt-4o-mini`, sem fallback;
   - **D-48** — tarefa vinculada a exatamente um condomínio (sem tarefas globais);
   - **D-49** — campos da tarefa: título (1–150), descrição opcional (≤2.000), prazo opcional (data), prioridade `low|medium|high`, status `pending|in_progress|done`; sem responsável/anexos/comentários/recorrência/lembretes;
   - **D-50** — permissões `owner`/`member` por organização; cross-tenant negado + auditoria;
   - **D-51** — visões Pendentes/Atrasadas/Concluídas, filtro prioridade, busca por título, ordenação, paginação, concluir/reabrir;
   - **D-52** — auditoria de tarefas sem conteúdo; sem IA em tarefas neste incremento;
   - **D-53** — habilitar Tarefas e Atas e reuniões como contextuais do condomínio + abas no header; demais itens “Em breve”;
   - **D-54** — indicador real de tarefas pendentes/atrasadas no painel via RLS;
   - **D-55** — UI/UX no design system (ADR-015), mobile-first, acessível;
   - **D-56** — sem integrações/notificações (WhatsApp, e-mail, push, calendário/lembretes);
   - **D-57** — exclusão com confirmação e cascata; retenção indefinida no MVP; PL-09 antes de produção com dados reais;
   - **D-58** — concorrência otimista (`lock_version`) em atas e tarefas;
   - **D-59** — aprovação explícita da ata com autor/data; IA nunca aprova;
   - **D-60** — saída JSON validada, sem RAG, tema sensível não bloqueante, dados pessoais só se fornecidos, sem log de conteúdo;
   - **D-61** — fora do escopo: publicação/envio, assinatura digital, DOCX, presença/votação/quórum estruturados, tarefas globais, assignee/anexos/comentários/recorrência/notificações, edição colaborativa.

## Decisão relacionada registrada no mesmo dia (avaliação de voz)
- A pedido do PO, foi avaliada a inclusão de **entrada por voz (ditado)** em campos de texto; o PO escolheu a **Opção A**: manter o Incremento 5 sem voz e tratar a entrada por voz como **incremento transversal posterior**, registrado como **PL-14** em `workspace/backlog/PARKING_LOT.md` (campos de texto livre; transcrição OpenAI; não armazenar áudio; consentimento LGPD; limites/consumo `ai_usage kind='transcription'`; digitação sempre alternativa).

## Limites deste registro

- O escopo do Incremento 5 não foi ampliado; entrada por voz não integra este incremento (PL-14).
- Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md` (PL-01 Sentry; PL-02/03 CI/E2E; PL-04/05 Auth; PL-06 rotação de chaves; PL-07 CSP; PL-08 pg-meta; PL-09 LGPD; PL-12 antivírus; PL-13 órfãos; PL-14 voz).
- A aprovação dos requisitos **não autoriza por si só a implementação**: o Engineer deve apresentar o planejamento técnico do Incremento 5 (modelo `meeting_minutes`/`meeting_minute_versions`/`tasks`, RLS/grants/triggers/RPCs, geração via camada OpenAI existente + parser/guardrails, limites/consumo, UI/UX no design system, matriz de testes T5) e a implementação depende de autorização explícita do Product Owner (PRD §15; `engineer.md` §3).
- Nenhum código foi escrito, nenhuma dependência foi instalada e nenhuma migration foi executada por este registro.
