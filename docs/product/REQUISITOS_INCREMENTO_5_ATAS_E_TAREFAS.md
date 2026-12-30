# Requisitos — Incremento 5: Gerador de Atas e Tarefas

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 5 — Gerador de Atas (reuniões/assembleias) + Tarefas e pendências (Fase 5 do roadmap; PRD §5.7 e §5.8)
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0 (aprovado em 28/12/2026) — §5.7, §5.8, §5.3, §6, §7, §8, §9, §10, §11, §12, §16
**Incrementos anteriores:** 1 (Fundação), 2 (Gestão Documental), 3 (Assistente IA/RAG) e 4 (Gerador de Comunicados) aprovados, entregues e em produção; Design System (ADR-015) aplicado às telas
**Versão deste documento:** 1.0
**Data:** 30/12/2026
**Responsável:** Product Manager
**Status:** ✅ **APPROVED** — aprovado pelo Product Owner em 30/12/2026 (D-42 a D-61 aprovadas conforme recomendação; registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS_v1.0.md`)

> **Aviso:** este documento deriva do PRD oficial e das decisões aprovadas (D-01 a D-61; ADRs 001–017). As decisões **D-42 a D-61 foram aprovadas explicitamente pelo Product Owner em 30/12/2026** (manifestação: “aprovado”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS_v1.0.md`. O início da implementação permanece condicionado ao planejamento técnico do Engineer e à autorização explícita do Product Owner (PRD §15; `engineer.md` §3).

---

## 1. Objetivo e escopo

### 1.1 Objetivo
Entregar a Fase 5 do roadmap com dois módulos integrados ao contexto do condomínio:
1. **Gerador de Atas** — o síndico insere as informações de reunião/assembleia (pautas, deliberações, participantes, notas) e a IA gera um documento estruturado, com edição/revisão, versionamento, aprovação explícita e histórico, sem inventar participantes, votações ou decisões.
2. **Tarefas e pendências** — criar, editar, priorizar, agendar prazo, atualizar status, consultar tarefas pendentes e visualizar concluídas por condomínio.

### 1.2 Dentro do escopo
- **Atas:** formulário estruturado de entrada; geração por IA (OpenAI, camada desacoplada existente) de documento estruturado em pt-BR; guardrails (não inventar participantes/votações/decisões; distinguir fornecido × sugestão; lacunas `[A CONFIRMAR: …]`; cautela jurídica); título + corpo editáveis; nova versão por IA; versões preservadas; estados `draft`/`approved` com aprovação explícita (autor/data); histórico por condomínio com filtros/busca; cópia e impressão/PDF; exclusão com confirmação; auditoria; limites/consumo (`ai_usage`); concorrência otimista.
- **Tarefas:** CRUD por condomínio com título, descrição, prazo, prioridade, status; listas de pendentes/atrasadas/concluídas com filtros/busca/ordenação/paginação; concluir/reabrir; exclusão; permissões `owner`/`member`; RLS; auditoria; concorrência otimista.
- Navegação: habilitar **Atas e reuniões** e **Tarefas** como itens contextuais do condomínio (como Documentos/Assistente/Comunicados) + abas no header do condomínio.
- UI/UX mobile-first no design system (ADR-009/015), acessível, com estados completos; indicadores reais no painel (ex.: tarefas pendentes/atrasadas).
- Auditoria e registro de consumo de IA para atas (sem conteúdo).

### 1.3 Fora do escopo deste incremento
- **Publicação/envio** de atas/comunicados por qualquer canal; **assinatura digital**; exportação DOCX.
- **WhatsApp/Evolution/n8n** (Fase 6); white-label configurável/personalização por organização (Fase 7).
- **IA em tarefas** (criação/atribuição automática, sugestões) — tarefas são manuais neste incremento.
- **Tarefas globais da organização** (sem condomínio) — tarefas sempre vinculadas a um condomínio (D-48).
- Responsável/atribuição a usuários (assignee), comentários, anexos, subtarefas, checklist, recorrência, lembretes/notificações (e-mail/push/calendário), integração com Google/Outlook Calendar.
- **Controle estruturado de presença/votação/quórum** (votos por unidade, presence list com contas) — neste incremento participantes e deliberações são texto fornecido pelo síndico (D-42).
- Edição colaborativa em tempo real; portal do morador; financeiro; itens do PRD §10.
- Política formal LGPD/retenção (PL-09) — antes de produção com dados reais.

---

## 2. Decisões aprovadas pelo Product Owner (D-42 a D-61)

> As decisões **D-42 a D-61 foram aprovadas explicitamente pelo Product Owner em 30/12/2026** (manifestação: “aprovado”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS_v1.0.md`. Classificação: **A** = produto (PO); **B** = técnica (Engineer propõe, PO valida).

| ID | Tema | Proposta | Class. |
|---|---|---|---|
| **D-42** | Entrada da ata (estruturada) | Formulário estruturado (não apenas texto livre): **tipo de reunião** (AGO, AGE, Reunião de Conselho, Reunião Administrativa, Outro — texto livre se Outro), **data** (obrigatória), **hora/local** (opcional), **participantes** (lista textual: nome obrigatório + unidade/cargo opcional; sem contas/convites), **pautas** (lista ordenada de itens), **deliberações/decisões** (texto livre por pauta ou geral), **notas/informações da reunião** (texto livre). Limites propostos: notas ≤8.000 chars; deliberações ≤8.000 chars; pautas ≤50 itens (≤200 chars cada); participantes ≤100 (nome ≤120, papel/unidade ≤80). | A/B |
| **D-43** | Documento gerado (ata) | Estrutura: **título** (sugerido/editável, 1–150), cabeçalho (tipo/data/hora/local quando houver), **participantes**, **pautas**, **deliberações**, **decisões identificadas**, **encerramento**; **corpo** editável até **20.000 caracteres**; pt-BR; tom formal. A IA pode organizar pautas e **identificar decisões a partir das informações fornecidas**, sem criar fatos. | A |
| **D-44** | IA sem invenção / sem RAG | A geração usa **somente as informações fornecidas pelo síndico** — **não consulta documentos do condomínio** (RAG) neste incremento, para evitar introduzir fatos externos. Proibido inventar participantes, votações, decisões ou dados: lacunas viram `[A CONFIRMAR: …]`/lista de lacunas; guardrails jurídicos/financeiros; saída JSON validada com falha controlada (sem persistir rascunho) e solicitação preservada para nova tentativa. | A |
| **D-45** | Ciclo de vida da ata | Mesmo padrão dos comunicados: estados **`draft`/`approved`**, aprovação **explícita** com autor/data; **versões** preservadas (nova versão por IA e edição manual na versão atual); editar aprovada gera nova versão em rascunho; **copiar/imprimir-PDF** (CSS print com nome do condomínio + “Síndico: {nome}” + data) somente para aprovada; exclusão com confirmação; sem publicação/envio; sem assinatura digital; concorrência otimista (`lock_version`). | A/B |
| **D-46** | Histórico de atas | Lista por condomínio com **título, tipo, data da reunião, status, autor, data de atualização**; filtros por tipo/status/período; busca por título; ordenação por data de atualização (desc); paginação. | A |
| **D-47** | Limites/consumo de atas | Registrar em `ai_usage` com **`kind='meeting_minute_generation'`** (`accepted|success|error|timeout`), sem conteúdo; limites configuráveis por env: **5 gerações/hora/usuário** e **50 gerações/mês/organização** (defaults no código), bloqueio antes do provedor com mensagem pt-BR; reservas que falham/timeout contam (padrão existente); OpenAI `gpt-4o-mini`, sem fallback; timeout/retry alinhados ao assistente. | A/B |
| **D-48** | Vínculo da tarefa | Tarefa vinculada a **exatamente um condomínio** da organização (obrigatório). Sem tarefas globais da organização neste incremento. | A |
| **D-49** | Campos da tarefa | **Título** obrigatório (1–150); **descrição** opcional (≤2.000); **prazo** opcional (data, sem hora); **prioridade** `low|medium|high` (default `medium`); **status** `pending|in_progress|done` (default `pending`; ao concluir registrar `completed_at`); autor e datas. Sem responsável/assignee, anexos, comentários, recorrência ou lembretes neste incremento. | A |
| **D-50** | Permissões de tarefas | `owner` e `member` podem criar, editar, atualizar status, excluir e consultar tarefas dos condomínios da própria organização (mesma matriz D-03/D-10); cross-tenant negado + `security.access_denied`. | A |
| **D-51** | Visualização de tarefas | Por condomínio: visões/filtros **Pendentes** (status `pending`/`in_progress`), **Atrasadas** (prazo < hoje e status ≠ done) e **Concluídas**; filtro por prioridade e busca por título; ordenação por prazo/prioridade/atualização; paginação; ação rápida concluir/reabrir acessível. | A |
| **D-52** | Auditoria e IA em tarefas | Eventos `task.created`, `task.updated`, `task.status_changed`, `task.deleted` (sem conteúdo/conteúdo); **sem IA** em tarefas neste incremento. | B |
| **D-53** | Navegação | Habilitar **Tarefas** e **Atas e reuniões** como contextuais do condomínio (como Documentos/Assistente/Comunicados), desabilitados fora do contexto (“Escolha um condomínio”), + abas no header do condomínio. Itens sem funcionalidade (Central de atividades, Ocorrências e riscos, WhatsApp, Equipe e permissões, Configurações) permanecem “Em breve”. | A |
| **D-54** | Painel | Acrescentar indicador real de **tarefas pendentes (e atrasadas)** via RLS (sem novas tabelas além das do incremento); sem metas de piloto. | A |
| **D-55** | UI/UX | Design system (ADR-015), mobile-first, acessível, estados completos; criar/editar tarefa via `Dialog`/`Sheet` ou página dedicada; confirmações acessíveis de exclusão/aprovação; avisos de transparência de IA na ata. | B |
| **D-56** | Sem integrações/notificações | Sem WhatsApp, e-mail, push, calendário ou lembretes automáticos para atas/tarefas neste incremento. | A |
| **D-57** | Retenção/exclusão | Exclusão de ata (com versões) e de tarefa por usuário autorizado, com confirmação e auditoria; cascata ao excluir o condomínio; retenção indefinida no MVP; política formal LGPD (PL-09) antes de produção com dados reais. | A |
| **D-58** | Concorrência | **Atas e tarefas** com concorrência otimista (`lock_version`): se o registro mudou após a abertura, salvar exige recarregar (aviso de conflito, sem sobrescrita silenciosa). | B |
| **D-59** | Aprovação da ata | Aprovação apenas pelo síndico (ação explícita; `owner`/`member` autorizados), registrada em auditoria com autor/data; IA nunca aprova; somente `approved` está apta para cópia/impressão. | A |
| **D-60** | Atas sem RAG / saída IA | Saída JSON estruturada (título, corpo, seções, decisões, lacunas) validada por Zod com extração tolerante; citações de fontes não se aplicam (sem RAG); tema sensível por palavras-chave (não bloqueante); dados pessoais apenas se fornecidos pelo síndico; sem log de conteúdo. | B |
| **D-61** | Fora de escopo confirmado | Sem publicação/envio, sem assinatura digital, sem DOCX, sem controle estruturado de presença/votação/quórum, sem tarefas globais, sem assignee/anexos/comentários/recorrência/notificações, sem edição colaborativa. | A |

> **Decisões já aprovadas que valem aqui:** D-01 a D-41; ADR-008 (banco via MCP `supabase-condo`), ADR-009/015 (UI/UX e design system), D-15 (OpenAI), D-23 (sem fallback), D-10/D-03 (permissões), D-36/D-38 (falha controlada/lacunas).

---

## 3. Requisitos funcionais (RF)

### Atas
| ID | Requisito funcional | PRD | Decisões | Prior. |
|---|---|---|---|---|
| RF-01 | Restringir o gerador de atas a usuários autenticados da organização, com isolamento por condomínio/organização (RLS + validação no servidor). | §5.7, §6, §9.2, §9.4 | D-50 | Must |
| RF-02 | Exigir condomínio selecionado (contexto) e vincular ata/versões a ele. | §5.7, §9.5 | D-42 | Must |
| RF-03 | Disponibilizar formulário estruturado de entrada (tipo, data, hora/local, participantes, pautas, deliberações, notas) com validações/limites. | §5.7 | D-42 | Must |
| RF-04 | Gerar por IA um **documento estruturado** de ata a partir exclusivamente das informações fornecidas, com guardrails: não inventar participantes/votações/decisões, distinguir fornecido × sugestão, marcar `[A CONFIRMAR: …]`/lacunas, evitar conclusões jurídicas definitivas. | §5.7, §9.8, §11 | D-43, D-44, D-60 | Must |
| RF-05 | Permitir editar título/corpo da ata (rascunho), preservando vínculo ao condomínio. | §5.7 | D-43, D-45 | Must |
| RF-06 | Permitir gerar nova versão por IA (reaproveitando a solicitação/dados, ajustáveis), preservando versões anteriores consultáveis. | §5.7 | D-45 | Must |
| RF-07 | Disponibilizar revisão e **aprovação explícita** da ata (autor/data), estados `draft`/`approved`; editar aprovada gera nova versão em rascunho; IA não aprova. | §5.7, §9.7, §11 | D-45, D-59 | Must |
| RF-08 | Disponibilizar histórico de atas por condomínio com título, tipo, data da reunião, status, autor, atualização; filtros (tipo/status/período), busca por título, ordenação e paginação. | §5.7 | D-46 | Must |
| RF-09 | Exibir ata aprovada para visualização, cópia e impressão/PDF (CSS print com condomínio + “Síndico: {nome}” + data); sem publicação/envio. | §5.7, §9.7 | D-45 | Must |
| RF-10 | Permitir excluir ata (com versões) com confirmação e auditoria; cascata ao excluir condomínio. | §6 | D-57 | Must |
| RF-11 | Aplicar limites de geração de atas (5/h/usuário, 50/mês/org, configuráveis) e registrar consumo em `ai_usage` sem conteúdo. | §6, §16.4 | D-47 | Must |
| RF-12 | Registrar auditoria dos eventos de atas/versões sem conteúdo do documento; acesso negado com mensagem genérica + `security.access_denied`. | §6, §8 | D-52, D-50 | Must |
| RF-13 | Tratar falha/timeout/JSON inválido do provedor com mensagem amigável, dados preservados e nova tentativa; sem fallback e sem persistir rascunho inválido. | §6 | D-44, D-47 | Must |
| RF-14 | Controle otimista de edição em atas (conflito → aviso para recarregar). | — | D-45, D-58 | Must |

### Tarefas
| ID | Requisito funcional | PRD | Decisões | Prior. |
|---|---|---|---|---|
| RF-15 | Permitir criar tarefa vinculada a um condomínio com título, descrição, prazo, prioridade e status. | §5.8 | D-48, D-49 | Must |
| RF-16 | Permitir editar tarefa (campos) e atualizar status (pendente → em andamento → concluída; reabrir), registrando `completed_at` e auditoria. | §5.8 | D-49, D-51, D-52 | Must |
| RF-17 | Permitir excluir tarefa com confirmação e auditoria. | §6 | D-57 | Must |
| RF-18 | Consultar tarefas do condomínio em visões **Pendentes**, **Atrasadas** e **Concluídas**, com filtro por prioridade, busca por título, ordenação por prazo/prioridade/atualização e paginação. | §5.8 | D-51 | Must |
| RF-19 | Aplicar autorização/RLS por condomínio/organização e negar acesso cruzado com mensagem genérica + `security.access_denied`. | §6, §9.2, §9.4 | D-50 | Must |
| RF-20 | Controle otimista nas edições de tarefa (conflito → aviso). | — | D-58 | Must |

### Compartilhados
| ID | Requisito funcional | PRD | Decisões | Prior. |
|---|---|---|---|---|
| RF-21 | Habilitar **Tarefas** e **Atas e reuniões** na navegação contextual do condomínio + abas no header do condomínio; manter os demais itens não implementados como “Em breve”. | Briefing design system / PRD | D-53 | Must |
| RF-22 | Exibir indicador real de tarefas pendentes/atrasadas no painel (dados via RLS, sem metas). | §6, §14 | D-54 | Should |
| RF-23 | UI/UX mobile-first e acessível conforme design system: estados completos, confirmações acessíveis, avisos de IA nas atas. | §6, ADR-009/015 | D-55 | Must |

---

## 4. Requisitos não funcionais (RNF)

| ID | Categoria | Requisito | Origem | Prior. |
|---|---|---|---|---|
| RNF-01 | Segurança multi-tenant | RLS e validação no servidor em atas/versões/tarefas; isolamento por organização/condomínio; nunca confiar em IDs do cliente. | §6, §9.2, §9.4 | Must |
| RNF-02 | Privacidade/LGPD/IA | Transparência de IA; não logar conteúdo; aviso de privacidade; retenção/exclusão conforme D-57 e PL-09 antes de dados reais; participantes/dados pessoais só se fornecidos pelo síndico. | §6, §11 | Must |
| RNF-03 | Desempenho/responsividade | Interface responsiva mobile-first (ADR-015); geração com estado de carregamento/timeout (~25 s); listas paginadas/eficientes. | §6 | Must |
| RNF-04 | Erros/disponibilidade | Tratar falha/timeout/limite/JSON inválido sem expor detalhes; preservar dados; sem fallback. | §6 | Must |
| RNF-05 | Escalabilidade/desacoplamento | Reusar camada desacoplada OpenAI, padrões de RLS/RPCs/auditoria e design system existentes. | §6, §7 | Must |
| RNF-06 | Observabilidade | Logs estruturados sem conteúdo; `ai_usage`; auditoria; Sentry quando configurado (PL-01). | §6, ADR-006 | Must |
| RNF-07 | Governança da IA | Guardrails do PRD §11 no prompt/código; testes determinísticos (não inventar, lacunas, prompt injection). | §11 | Must |
| RNF-08 | UI/UX e acessibilidade | Design system (ADR-015), WCAG 2.1 AA como referência, alvos ≥44px, foco, `aria`, pt-BR. | ADR-009/015 | Must |
| RNF-09 | Segredos | `OPENAI_API_KEY` apenas no servidor; nada de segredos em cliente/repo/logs. | §6 | Must |

---

## 5. Histórias de usuário e critérios de aceite (Gherkin)

> Critérios aprovados (D-42 a D-61 aprovadas pelo PO em 30/12/2026).

### US-01 — Gerar ata estruturada a partir das informações da reunião
**Como** síndico autenticado, **quero** informar os dados da reunião e gerar uma ata estruturada, **para** documentar a reunião sem redigir do zero.
- RF-02, RF-03, RF-04 · D-42, D-43, D-44, D-60 · Must
```gherkin
Cenário: Geração com dados fornecidos
  Dado que estou autenticado e com um condomínio selecionado
  Quando preencho tipo de reunião, data, participantes, pautas, deliberações e notas válidas
  E solicito a geração
  Então o sistema gera um documento estruturado por IA usando somente as informações fornecidas
  E salva como rascunho (versão 1) e registra consumo em ai_usage
  E exibe aviso de que o conteúdo foi gerado por IA e precisa de revisão/aprovação

Cenário: Informação ausente
  Dado que não informei participantes ou uma decisão em uma pauta
  Quando gero a ata
  Então a IA não inventa participantes/votações/decisões e marca as lacunas com [A CONFIRMAR: ...]
  E exibe aviso com as lacunas para complemento e nova geração

Cenário: Falha do provedor
  Dado que o provedor falha, excede o tempo ou retorna JSON inválido
  Quando solicito a geração
  Então vejo mensagem amigável com nova tentativa e os dados ficam preservados
  E nenhum rascunho inválido é salvo e nenhuma ata é aprovada
```

### US-02 — Editar, gerar nova versão e aprovar ata
- RF-05, RF-06, RF-07, RF-09, RF-14 · D-45, D-58, D-59 · Must
```gherkin
Cenário: Edição e nova versão
  Dado uma ata em rascunho
  Quando edito título/corpo e salvo
  Então a versão atual é atualizada e o vínculo ao condomínio mantido
  E ao gerar nova versão por IA, a anterior permanece consultável

Cenário: Aprovação explícita
  Dado uma ata em rascunho
  Quando confirmo a revisão e aprovo
  Então o status passa a "aprovado" com autor/data na auditoria
  E a ata fica disponível para visualização, cópia e impressão/PDF

Cenário: Editar aprovada
  Dado uma ata aprovada
  Quando inicio edição
  Então uma nova versão em rascunho é criada, exigindo nova aprovação

Cenário: Conflito
  Dado que a ata foi alterada após eu abri-la
  Quando tento salvar
  Então o sistema avisa e pede para recarregar, sem sobrescrever
```

### US-03 — Histórico de atas por condomínio
- RF-08, RF-10, RF-11, RF-12 · D-46, D-47 · Must
```gherkin
Cenário: Lista e filtros
  Dado que estou no contexto do condomínio
  Quando abro o histórico de atas
  Então vejo título, tipo, data da reunião, status, autor e atualização com filtros/busca/paginação
  E não vejo atas de outros condomínios/organizações

Cenário: Limite excedido
  Dado que atingi o limite de gerações de atas do período
  Quando solicito nova geração
  Então vejo mensagem clara em pt-BR e nenhuma chamada ao provedor é feita
```

### US-04 — Gerenciar tarefas do condomínio
**Como** síndico autenticado, **quero** criar e acompanhar tarefas do condomínio, **para** organizar pendências e prazos.
- RF-15..RF-20 · D-48, D-49, D-50, D-51, D-52, D-58 · Must
```gherkin
Cenário: Criar tarefa
  Dado que estou no contexto do condomínio
  Quando informo título (e opcionalmente descrição, prazo e prioridade)
  Então a tarefa é criada como pendente e aparece na visão Pendentes
  E o evento task.created é registrado na auditoria

Cenário: Atualizar status
  Dado uma tarefa pendente
  Quando altero o status para concluída
  Então a tarefa aparece em Concluídas com completed_at registrado
  E é possível reabri-la

Cenário: Atrasadas
  Dado uma tarefa não concluída com prazo anterior a hoje
  Quando abro a visão Atrasadas
  Então a tarefa aparece sinalizada como atrasada

Cenário: Filtros e busca
  Dado várias tarefas no condomínio
  Quando filtro por prioridade e busco por título
  Então vejo somente as tarefas correspondentes, com ordenação escolhida

Cenário: Isolamento
  Dado uma tarefa de outra organização
  Quando tento acessá-la/alterá-la
  Então o acesso é negado com mensagem genérica e registra security.access_denied
```

### US-05 — Navegação e painel
- RF-21, RF-22 · D-53, D-54 · Must/Should
```gherkin
Cenário: Itens contextuais
  Dado um condomínio no caminho (/condominios/[id]/...)
  Então Atas e reuniões e Tarefas ficam habilitados com aba no header do condomínio
  E fora do condomínio ficam desabilitados ("Escolha um condomínio")
  E itens não implementados permanecem "Em breve"

Cenário: Indicador no painel
  Dado que existem tarefas pendentes/atrasadas
  Então o painel exibe a contagem real
```

---

## 6. Regras de negócio

| ID | Regra | Origem/decisão |
|---|---|---|
| RN-01 | Ata/versões e tarefas sempre vinculadas a exatamente um condomínio da organização do usuário. | D-42, D-48 |
| RN-02 | Somente `owner`/`member` da organização acessam; isolamento por organização/condomínio (RLS). | D-50 |
| RN-03 | IA de atas usa somente os dados fornecidos; não inventa participantes, votações, decisões ou dados; lacunas `[A CONFIRMAR: …]`; sem RAG de documentos. | D-44 |
| RN-04 | IA nunca aprova nem publica; aprovação é explícita do síndico com autor/data; editar aprovada cria nova versão em rascunho. | D-45, D-59 |
| RN-05 | Versões anteriores preservadas; conflito de edição impede sobrescrita silenciosa. | D-45, D-58 |
| RN-06 | Sem publicação/envio, assinatura digital ou DOCX neste incremento. | D-45, D-61 |
| RN-07 | Consumo de atas em `ai_usage` sem conteúdo; auditoria sem conteúdo. | D-47, D-52 |
| RN-08 | Limites de geração aplicados antes de chamar o provedor. | D-47 |
| RN-09 | Tarefas não usam IA neste incremento; status `pending|in_progress|done`; prioridade `low|medium|high`; atrasada = prazo < hoje e status ≠ done. | D-49, D-51, D-52 |
| RN-10 | Tarefa excluída/condomínio excluído: cascata e auditoria. | D-57 |

---

## 7. Tratamento de erros e exceções

| ID | Cenário | Comportamento | Prior. |
|---|---|---|---|
| ER-01 | Campos obrigatórios ausentes/inválidos (ata/tarefa) | Validação Zod + mensagem clara em pt-BR; nenhuma chamada ao provedor | Must |
| ER-02 | Sem condomínio selecionado | Bloquear e orientar selecionar o condomínio | Must |
| ER-03 | Provedor indisponível/timeout | Mensagem amigável, dados preservados, retry; sem fallback; registrar falha | Must |
| ER-04 | JSON inválido da IA | Falha controlada sem persistir rascunho; dados preservados; retry | Must |
| ER-05 | Limite de gerações de atas atingido | Mensagem com período do limite; sem chamada ao provedor | Must |
| ER-06 | Informação insuficiente na ata | Lacunas `[A CONFIRMAR: …]` + aviso; não inventar | Must |
| ER-07 | Acesso a ata/tarefa/condomínio de outra organização | Mensagem genérica + `security.access_denied` | Must |
| ER-08 | Conflito de edição (lock_version) | Aviso para recarregar; não sobrescrever | Must |
| ER-09 | Sessão inválida | Redirecionar para login; nenhum dado exposto | Must |
| ER-10 | Falha ao salvar/aprovar/excluir | Não perder silenciosamente; informar e manter consistência | Must |

---

## 8. Dependências

| ID | Dependência | Situação |
|---|---|---|
| DEP-01 | Incrementos 1–4 e Design System entregues em produção | ✅ |
| DEP-02 | OpenAI + `OPENAI_API_KEY` na Vercel (D-15) e camada `src/server/ai/provider/*` | ✅ reutilizar |
| DEP-03 | `ai_usage` + RPCs/Padrão de consumo e auditoria/RLS (reutilizar padrão dos Incrementos 3/4) | ✅ reutilizar/estender |
| DEP-04 | Aprovação de D-42 a D-61 pelo PO | **Pendente** |
| DEP-05 | Novas migrações via MCP `supabase-condo` (ADR-008): `meeting_minutes`/`meeting_minute_versions`, `tasks`, extensão aditiva de `ai_usage` (`meeting_minute_generation`), RPCs/triggers/RLS/grants | Planejamento técnico |
| DEP-06 | Novas variáveis de ambiente de limites (defaults no código) | Planejamento |
| DEP-07 | PL-09 LGPD/retenção — bloqueia apenas produção com dados reais | Adiado (parking lot) |
| DEP-08 | Sentry/PL-01, CI/E2E PL-02/PL-03 etc. | Adiados (parking lot) |

---

## 9. Riscos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| R5-01 | IA inventar participantes/decisões/votações na ata | Alto | Guardrails (D-44), ausência de RAG, lacunas `[A CONFIRMAR]`, revisão/aprovação obrigatória, testes determinísticos |
| R5-02 | Vazamento entre condomínios (atas/tarefas) | Crítico | RLS + validação no servidor + matriz T5 + testes |
| R5-03 | Aprovação/publicação indevida | Alto | Estados `draft`/`approved`, aprovação explícita, IA sem permissão; auditoria |
| R5-04 | Custo/abuso de geração de atas | Médio | Limites D-47 + `ai_usage` + teto US$ 50/mês na OpenAI |
| R5-05 | Perda de dados na edição concorrente | Médio | Controle otimista (D-58) |
| R5-06 | Textos longos/limites de contexto | Médio | Limites de entrada (D-42) e de saída (D-43); timeout/tratamento de erro |
| R5-07 | LGPD/retenção não formalizada antes de produção com dados reais | Alto | PL-09 antes de produção real |
| R5-08 | Escopo de atas/tarefas ampliar (ex.: votação estruturada, notificações) | Médio | Escopo fechado D-61; melhorias para backlog |

---

## 10. Priorização MoSCoW

**Must:** RF-01 a RF-21, RF-23; RNF-01 a RNF-09; US-01 a US-05; ER-01 a ER-10.
**Should:** RF-22 (indicador no painel); ordenação configurável na lista de atas; filtros adicionais em tarefas (período de prazo/conclusão).
**Could:** modelos/templates de ata; anexar ata aprovada como documento do condomínio (reutilizando Documentos); exportar lista de tarefas; seletor de tom; diff entre versões.
**Won't (fora):** publicação/envio (qualquer canal); WhatsApp/n8n; assinatura digital; DOCX; votação/quórum estruturados; assignee/comentários/anexos/recorrência/lembretes/notificações; tarefas globais; edição colaborativa; IA em tarefas; white-label configurável; portal do morador; financeiro; itens do PRD §10.

---

## 11. Validação e próximos passos

1. ✅ Concluído — Product Owner aprovou **D-42 a D-61** em 30/12/2026 (“aprovado”), com registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS_v1.0.md`.
2. ✅ Concluído — este documento é a **v1.0 APPROVED**.
3. Engineer elabora o **planejamento técnico do Incremento 5** (modelo `meeting_minutes`/`meeting_minute_versions`/`tasks`, RLS/grants/triggers/RPCs, geração via camada OpenAI existente + parser/guardrails, limites/consumo, UI/UX no design system, testes/matriz T5) + ADRs (numeração a partir de ADR-018).
4. Implementação somente após validação do plano e autorização explícita do PO, em entregas pequenas com PR e deploy.
5. Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md`.

---

## 12. Histórico de versões

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 0.1 | 30/12/2026 | Product Manager | Rascunho inicial do Incremento 5 (Gerador de Atas + Tarefas) a partir do PRD §5.7/§5.8/§6/§7/§8/§9/§11/§12/§16; decisões D-42 a D-61 propostas e marcadas como pendentes |
| 1.0 | 30/12/2026 | Product Manager | Aprovado pelo Product Owner em 30/12/2026 (“aprovado”); D-42 a D-61 aprovadas conforme recomendação (registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS_v1.0.md`) |
