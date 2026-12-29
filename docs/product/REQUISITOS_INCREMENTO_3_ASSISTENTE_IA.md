# Requisitos — Incremento 3: Assistente de IA e Busca Documental

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 3 — Indexação dos documentos + assistente de IA conversacional com busca documental (RAG)
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0, **aprovado pelo Product Owner em 28/12/2026** (§5.5, §6, §7, §8, §9, §10, §11, §12, §16)
**Incrementos anteriores:** Incremento 1 (`REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0 APPROVED, em produção) e Incremento 2 (`REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 APPROVED, em produção — D-07 deixou a indexação/RAG para este incremento)
**Versão deste documento:** 1.0
**Data:** 29/12/2026
**Responsável:** Product Manager
**Status:** ✅ **APPROVED** — aprovado pelo Product Owner em 29/12/2026 (D-15 a D-24 aprovadas conforme recomendação; provedor de IA definido: **OpenAI**; registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`)

> **Aviso:** este documento deriva do PRD oficial e das decisões aprovadas (D-01 a D-14; ADR-001 a ADR-011). As decisões **D-15 a D-24 foram aprovadas explicitamente pelo Product Owner em 29/12/2026** (manifestação: “vou usar openai, ok com as recomendações”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`. O início da implementação permanece condicionado ao planejamento técnico do Engineer e à autorização explícita do Product Owner (PRD §15; `engineer.md` §3).

---

## 1. Objetivo e escopo do incremento

### 1.1 Objetivo

Permitir que o síndico **faça perguntas em linguagem natural sobre os documentos de um condomínio** e receba respostas fundamentadas nos documentos indexados, com indicação das fontes, reconhecendo quando não há informação suficiente e mantendo isolamento rigoroso entre condomínios/organizações — entregando a Fase 3 do roadmap (PRD §5.5, §13).

### 1.2 Dentro do escopo deste incremento

- **Indexação dos documentos** já cadastrados (Incremento 2): extração de texto, fragmentação (chunks), geração de embeddings e armazenamento vetorial (pgvector) com vínculo ao condomínio/documento.
- Estados de indexação do documento (pendente/indexando/indexado/falha) e **reprocessamento** (nova tentativa / reindexação após substituição; remoção dos chunks na exclusão).
- **Interface conversacional** (web, pt-BR): seleção do condomínio, perguntas em linguagem natural, respostas fundamentadas nos documentos indexados do condomínio selecionado, com **indicação das fontes** (documento e trecho/página quando possível).
- **Identificação de ausência de informação**: quando não houver base documental suficiente, o assistente informa a limitação em vez de inventar.
- **Histórico de conversas** e mensagens persistidos por usuário.
- **Isolamento multi-tenant** na recuperação e nas respostas (nunca usar documentos de outro condomínio/organização).
- **Registro de consumo de IA** (`ai_usage`) e limites de uso.
- Auditoria e observabilidade dos eventos relevantes (perguntas, respostas, falhas, acessos negados), sem expor conteúdo sensível em logs.
- UI/UX conforme ADR-009 (estados, acessibilidade, responsividade, pt-BR).

### 1.3 Fora do escopo deste incremento

- **Ações executadas pela IA** (criar/editar condomínio, excluir documento, gerar comunicados/atas, etc.) — o assistente é somente consulta/perguntas e respostas (D-24 aprovada).
- Integração **WhatsApp** / Evolution API / n8n (Fase 6).
- Gerador de comunicados (Fase 4), atas/tarefas (Fase 5), white-label (Fase 7).
- Busca na internet / conhecimento externo aos documentos (respostas fora da base documental) (D-18 aprovada).
- Indexação/RAG de imagens (OCR/visão), planilhas e apresentações (formatos XLSX/PPTX/PNG/JPG continuam armazenáveis, mas não indexáveis nesta versão) (D-16 aprovada).
- Fine-tuning/training, escolha de múltiplos provedores em paralelo, fallback automático entre provedores.
- Compartilhamento de conversas entre usuários, comentários, exportação de conversa.
- Novos formatos de upload, versionamento de documentos, antivírus (parking lot).
- Política definitiva de retenção LGPD (parking lot PL-09) e política formal de retenção de conversas (§16.5) — aplicar o mínimo definido em D-21.

---

## 2. O que já está definido no PRD (não é decisão nova)

| ID | Definição | Origem |
|---|---|---|
| B-01 | Interface conversacional com perguntas e respostas em linguagem natural, consulta aos documentos cadastrados, recuperação contextual, respostas fundamentadas nos documentos disponíveis, indicação das fontes quando possível, identificação de ausência de informação, separação do contexto entre condomínios e histórico de conversas. | PRD §5.5 |
| B-02 | O assistente não deve inventar informações nem apresentar interpretações como se fossem determinações legais; quando não encontrar informações suficientes, deve informar a limitação. | PRD §5.5, §11 |
| B-03 | A IA deve respeitar permissões do usuário, usar somente informações às quais o usuário tem acesso, diferenciar fatos documentados de sugestões, informar quando não encontrar resposta, evitar conclusões jurídicas definitivas, não executar ações externas sem autorização, não publicar comunicados automaticamente e não expor dados de outros condomínios. | PRD §11 |
| B-04 | O assistente deve respeitar o contexto do condomínio selecionado e não consultar documentos de outros condomínios sem autorização; dados de cada condomínio devem permanecer isolados; o usuário só acessa dados autorizados. | PRD §9.2, §9.4, §9.5, §9.6 |
| B-05 | Entidades previstas: `document_chunks` (fragmentos indexados para RAG), `conversations`, `messages`, `ai_usage`. | PRD §8 |
| B-06 | Arquitetura de referência: busca semântica com **pgvector**, API de modelos de IA, Supabase/PostgreSQL, RLS, Next.js/Vercel; serviços desacoplados. | PRD §7 |
| B-07 | Requisitos não funcionais: segurança, LGPD (coleta mínima, finalidades claras, controle de acesso, transparência sobre utilização de IA, retenção/exclusão a definir), desempenho (processamento assíncrono para tarefas demoradas, tratamento de erros e indisponibilidade de serviços externos), escalabilidade, observabilidade (logs, monitoramento de erros, **registro de consumo de IA**, indicadores). | PRD §6 |
| B-08 | Critérios de aceite do MVP: "O assistente responder perguntas com base nos documentos" e "reconhecer quando não possui informações suficientes". | PRD §12.5, §12.6 |
| B-09 | Documentos já são gerenciados (Incremento 2, D-07): upload/armazenamento/consulta/download/substituição/exclusão via bucket privado e RLS; a indexação RAG ficou reservada para este incremento. | D-07; ADR-010/011 |
| B-10 | Registro de eventos relevantes em `audit_logs`; toda operação de banco via MCP `supabase-condo` (agentes); UI/UX conforme ADR-009. | PRD §6; ADR-006; ADR-008; ADR-009 |

**Pontos pendentes no PRD §16 relacionados a este incremento:** §16.3 **provedores e modelos de IA em produção**; §16.4 **limites de utilização gratuita**; §16.5 **política de retenção de conversas**; §16.11 **custos operacionais e limites de consumo**; §16.6 política de exclusão de documentos e contas (PL-09).

---

## 3. Decisões propostas para aprovação do Product Owner

> As decisões abaixo foram **aprovadas explicitamente pelo Product Owner em 29/12/2026** (manifestação: “vou usar openai, ok com as recomendações”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`. Classificação: **A** = decisão de produto (PO); **B** = técnica (Engineer propõe, PO valida); **C** = operacional. **D-15 — provedor escolhido pelo Product Owner: OpenAI** (modelos específicos de chat/embeddings e parâmetros técnicos definidos no planejamento técnico).

| ID | Tema | Proposta | Class. | Impacto |
|---|---|---|---|---|
| **D-15** | Provedor e modelos de IA | **APROVADA:** adotar **camada desacoplada de provedor de IA** no servidor (interfaces para *chat* e *embeddings*), com **provedor inicial OpenAI** (escolha do Product Owner). Chaves/credenciais apenas em variáveis de ambiente (Vercel), nunca no repositório. Modelos específicos (chat e embeddings) e parâmetros técnicos definidos no planejamento técnico. | A | RF-01, RF-03; planejamento/implementação |
| **D-16** | Formatos indexáveis | Indexar apenas documentos com texto extraível: **PDF, DOCX, TXT**. Arquivos **XLSX, PPTX, PNG, JPG** continuam sendo armazenados/baixados, mas ficam com estado **"não indexado"** (não entram no RAG) neste incremento. | A | RF-01, RF-02, Estados de indexação |
| **D-17** | Momento e reprocessamento da indexação | Indexação disparada **após o upload/importação do documento** (processamento assíncrono aceitável, com estado visível). Na **substituição**, o novo arquivo é reindexado e os chunks antigos removidos. Na **exclusão**, todos os chunks são removidos. Falha de indexação permite **nova tentativa** pelo usuário. | B/A | RF-01, RF-02, RF-08, ER |
| **D-18** | Base das respostas (grounding) | O assistente responde **somente com base nos documentos indexados do condomínio selecionado**. Deve indicar as **fontes** (documento; trecho/página quando disponível). Se a recuperação não trouxer evidência suficiente, responde que **não encontrou informações suficientes nos documentos** — sem completar com conhecimento externo. Não emitir conclusões jurídicas definitivas. | A | RF-03, RF-04, RN |
| **D-19** | Conversas e visibilidade | Conversas e mensagens persistidas por condomínio. **Conversas privadas do usuário que as criou** (outros membros da organização não visualizam); o usuário pode **excluir suas próprias conversas**. | A | RF-05, RF-07, RN, RLS |
| **D-20** | Limites de uso gratuito (MVP) | Limites propostos: **20 perguntas/hora por usuário**; **300 perguntas/mês por organização**; limite de tamanho da pergunta (ex.: 2.000 caracteres) e de histórico enviado ao modelo (ex.: últimas 10 mensagens). Ao exceder, mensagem clara em pt-BR. *Valores ajustáveis pelo PO (§16.4/§16.11).* | A | RF-09, ER, custos |
| **D-21** | Retenção de conversas | Manter o histórico indefinidamente no MVP, com exclusão manual pelo usuário (D-19). Política formal de retenção (§16.5) permanece pendência (PL-09) antes de produção com dados reais. | A | RNF LGPD |
| **D-22** | Registro de consumo de IA | Registrar em `ai_usage` metadados por chamada: provedor, modelo, tokens de entrada/saída (quando disponíveis), duração, sucesso/erro, usuário, organização, condomínio e data/hora — **sem armazenar conteúdo de pergunta/resposta nessa tabela**. Conteúdo fica apenas em `messages`. | B | RF-09, RNF-06 |
| **D-23** | Indisponibilidade do provedor | Sem fallback automático para outro provedor neste incremento. Em erro/timeout: mensagem amigável, pergunta preservada para nova tentativa, erro registrado (log/Sentry + `ai_usage` com falha). | B | ER |
| **D-24** | Escopo do assistente | Assistente **somente consulta (perguntas e respostas)** — não executa ações na plataforma (criar/editar/excluir recursos, gerar comunicados/atas) neste incremento. | A | Escopo; RF-03 |

> **Decisões já aprovadas que continuam valendo:** D-01 a D-14, ADR-001 a ADR-011 (em especial ADR-008: banco via MCP `supabase-condo`; ADR-009: UI/UX).

---

## 4. Requisitos funcionais (RF)

| ID | Requisito funcional | Origem no PRD | Decisões | Prioridade |
|---|---|---|---|---|
| RF-01 | Indexar automaticamente os documentos dos formatos indexáveis (D-16) de cada condomínio: extrair texto, fragmentar em chunks, gerar embeddings e armazenar com vínculo ao condomínio/documento (pgvector). | §5.4, §5.5, §7, §8 | D-15, D-16, D-17 | Must |
| RF-02 | Exibir e atualizar o estado de indexação do documento (não indexado / pendente / indexando / indexado / falha), permitindo nova tentativa em caso de falha; reindexar na substituição e remover chunks na exclusão. | §5.5, §6 | D-16, D-17 | Must |
| RF-03 | Disponibilizar interface conversacional (pt-BR) onde o síndico autenticado seleciona um condomínio da sua organização, envia pergunta em linguagem natural e recebe resposta fundamentada **apenas** nos documentos indexados daquele condomínio, com indicação das fontes (documento e trecho/página quando possível). | §5.5, §9.5, §9.6 | D-15, D-18, D-24 | Must |
| RF-04 | Quando não houver evidência suficiente nos documentos, informar explicitamente que não encontrou informações suficientes, sem inventar conteúdo nem usar conhecimento externo. | §5.5, §11 | D-18 | Must |
| RF-05 | Persistir conversas e mensagens por condomínio e exibir o histórico de conversas do usuário; permitir abrir uma conversa existente e continuar a partir dela; permitir excluir conversas do próprio usuário. | §5.5 | D-19, D-21 | Must (exclusão: Must conforme D-19) |
| RF-06 | Garantir isolamento multi-tenant em toda a recuperação e geração: a busca vetorial e o contexto enviado ao modelo consideram somente documentos do condomínio selecionado e acessível ao usuário; nunca dados de outra organização/condomínio. | §6, §9.2, §9.4, §9.6, §11 | D-18 | Must |
| RF-07 | Aplicar autorização/RLS em `conversations`, `messages`, `document_chunks` e `ai_usage`; negar acesso a recursos de outra organização/usuário com mensagem genérica e auditoria `security.access_denied`. | §6, §9.4 | D-19 | Must |
| RF-08 | Registrar auditoria de eventos relevantes (ex.: `ai.question_asked`, `ai.answer_generated`/`ai.answer_abstained`, `ai.provider_failed`, `ai.usage_limit_exceeded`, `document.indexed`/`document.index_failed`, `security.access_denied`) sem conteúdo sensível da conversa/documento nos metadados. | §6, §8 (`audit_logs`) | D-22 | Must |
| RF-09 | Aplicar limites de uso (D-20) e registrar consumo de IA em `ai_usage` (D-22), informando claramente quando o limite for atingido. | §6, §16.4, §16.11 | D-20, D-22 | Must |
| RF-10 | Exibir estados de UI adequados (carregando/gerando resposta, vazio, erro com nova tentativa, sucesso), citações acessíveis (link para o documento via URL assinada), responsividade e acessibilidade (ADR-009). | §6, ADR-009 | — | Must |
| RF-11 | Exibir indicador de consumo/uso (ex.: perguntas restantes no período) ao usuário/organização. | §6, §16.4 | D-20 | Should |
| RF-12 | Exibir/abrir a fonte citada no contexto do documento (nome, trecho/página e link seguro de download do documento). | §5.5 | D-18, D-12 | Should |

---

## 5. Requisitos não funcionais (RNF)

> O PRD não define metas numéricas; valores técnicos (chunk size/overlap, top-k, similaridade mínima, timeouts, dimensões de embedding) serão propostos pelo Engineer no planejamento técnico e validados pelo PO.

| ID | Categoria | Requisito não funcional | Origem | Prioridade |
|---|---|---|---|---|
| RNF-01 | Segurança multi-tenant | Isolamento rigoroso em banco (RLS) e na recuperação vetorial; filtro obrigatório por condomínio/organização no servidor; nunca confiar em IDs do cliente; impedir que trechos de outro condomínio entrem no contexto do modelo. | §6, §9.2, §9.4, §9.6, §11 | Must |
| RNF-02 | Privacidade e LGPD / transparência de IA | Coleta mínima; transparência de que a resposta é gerada por IA e baseada nos documentos; não enviar ao provedor dados além do necessário (pergunta + trechos recuperados); não logar conteúdo sensível; políticas de retenção (PL-09) antes de produção com dados reais. | §6, §11, §16.5 | Must |
| RNF-03 | Desempenho e responsividade | Resposta em tempo aceitável com estado de carregamento; indexação e operações demoradas de forma assíncrona; interface responsiva mobile-first (ADR-009). | §6 | Must |
| RNF-04 | Disponibilidade e erros | Tratar indisponibilidade/timeout/limite do provedor de IA sem expor detalhes sensíveis, preservando a pergunta para nova tentativa (D-23). | §6 | Must |
| RNF-05 | Escalabilidade e desacoplamento | Camada de provedor de IA desacoplada (troca futura de provedor sem reconstruir); modelo preparado para múltiplos condomínios/organizações. | §6, §7 | Must |
| RNF-06 | Observabilidade | Logs estruturados sem conteúdo sensível; registro de consumo de IA (`ai_usage`); monitoramento de erros (Sentry quando configurado); auditoria (RF-08). | §6, §7, ADR-006 | Must |
| RNF-07 | UI/UX e acessibilidade | Seguir ADR-009/`engineer.md` §5.1: tokens neutros, responsividade, acessibilidade (labels, foco, mensagens acessíveis), estados completos, copy pt-BR; citações legíveis e navegáveis por teclado. | ADR-009 | Must |
| RNF-08 | Controle de custo e abuso | Limites de uso (D-20), tamanho máximo de pergunta/histórico, timeout de chamadas ao provedor; registro de consumo para acompanhamento. | §6, §16.4, §16.11 | Must |
| RNF-09 | Proteção de segredos | Chaves do provedor de IA apenas no servidor (variáveis de ambiente), nunca no cliente/repositório/logs; `service_role` apenas no servidor. | §6 | Must |

---

## 6. Histórias de usuário e critérios de aceite

> Critérios no formato Gherkin (Dado/Quando/Então). As decisões D-15 a D-24 foram aprovadas pelo Product Owner em 29/12/2026; os critérios abaixo são critérios aprovados.

### US-01 — Perguntar sobre documentos de um condomínio e receber resposta fundamentada
**Como** síndico autenticado, **quero** fazer perguntas sobre os documentos de um condomínio selecionado, **para** obter respostas rápidas baseadas nos documentos armazenados.
- **Requisitos:** RF-01, RF-03, RF-06 · **Decisões:** D-15, D-18 · **Prioridade:** Must

```gherkin
Cenário: Pergunta com base documental suficiente
  Dado que estou autenticado e seleciono um condomínio da minha organização
  E o condomínio possui documentos indexados
  Quando envio uma pergunta em linguagem natural
  Então o sistema recupera apenas trechos dos documentos desse condomínio
  E gera uma resposta fundamentada nesses trechos, indicando as fontes (documento e trecho/página quando possível)
  E a conversa e as mensagens são persistidas
  E o consumo de IA é registrado em ai_usage
  E o evento correspondente é registrado na auditoria

Cenário: Pergunta sem base documental suficiente
  Dado que os documentos indexados do condomínio não contêm informação suficiente para a pergunta
  Quando envio a pergunta
  Então o assistente informa que não encontrou informações suficientes nos documentos
  E não inventa conteúdo nem usa conhecimento externo
  E registra o evento de resposta sem base (abstenção) e o consumo
```

### US-02 — Reconhecer ausência de informação (grounding)
**Como** responsável pelo produto, **quero** que o assistente admita quando não sabe, **para** evitar respostas inventadas.
- **Requisitos:** RF-03, RF-04 · **Decisões:** D-18 · **Prioridade:** Must

```gherkin
Cenário: Assunto sem relação com documentos do condomínio
  Dado um condomínio com documentos indexados sobre assuntos diversos
  Quando faço uma pergunta sobre tema sem evidência nos documentos
  Então a resposta informa ausência de informação suficiente
  E não apresenta conclusão jurídica definitiva
  E as fontes não são inventadas

Cenário: Condomínio sem documentos indexados
  Dado um condomínio sem documentos indexados
  Quando acesso o assistente desse condomínio
  Então vejo orientação de que é necessário enviar/indexar documentos antes de perguntar
  E não é feita chamada ao provedor de IA
```

### US-03 — Consultar histórico de conversas
**Como** síndico autenticado, **quero** ver minhas conversas anteriores por condomínio, **para** retomar assuntos sem repetir perguntas.
- **Requisitos:** RF-05, RF-07 · **Decisões:** D-19, D-21 · **Prioridade:** Must

```gherkin
Cenário: Histórico próprio
  Dado que já fiz perguntas em um condomínio
  Quando abro o assistente desse condomínio
  Então vejo minhas conversas anteriores com suas mensagens
  E consigo abrir uma conversa e continuar a partir dela

Cenário: Conversa de outro usuário/organização
  Dado que existe conversa de outro usuário ou de outra organização
  Quando tento acessá-la por identificador
  Então o acesso é negado com mensagem genérica
  E registra security.access_denied

Cenário: Excluir conversa própria
  Dado que tenho uma conversa
  Quando confirmo a exclusão
  Então a conversa e suas mensagens são removidas
  E deixam de aparecer no histórico
```

### US-04 — Isolamento entre condomínios nas respostas
**Como** responsável pela plataforma, **quero** que o assistente nunca use documentos de outro condomínio, **para** proteger os dados dos clientes.
- **Requisitos:** RF-06, RF-07 · **Decisões:** D-18 · **Prioridade:** Must

```gherkin
Cenário: Isolamento na recuperação
  Dado um condomínio A (da organização X) e um condomínio B (de outra organização)
  Quando faço uma pergunta no condomínio A cuja resposta existe apenas no condomínio B
  Então a resposta não contém dados do condomínio B
  E a resposta informa ausência de informação suficiente

Cenário: Acesso direto a chunks/conversas alheios
  Dado um registro de document_chunks/conversations de outra organização
  Quando tento consultar/alterar via banco ou API
  Então nenhuma linha é retornada/afetada e a operação direta é negada (42501)
```

### US-05 — Acompanhar indexação dos documentos
**Como** síndico autenticado, **quero** ver se um documento foi indexado e poder tentar novamente, **para** saber se ele já está disponível para perguntas.
- **Requisitos:** RF-01, RF-02 · **Decisões:** D-16, D-17 · **Prioridade:** Must

```gherkin
Cenário: Documento indexado
  Dado que envio um documento em formato indexável (PDF, DOCX ou TXT)
  Quando a indexação conclui
  Então o documento aparece como "indexado"
  E seus chunks passam a ser recuperados pelas perguntas

Cenário: Formato não indexável
  Dado que envio um arquivo XLSX, PPTX, PNG ou JPG
  Quando o upload conclui
  Então o documento permanece armazenado/baixável com estado "não indexado"
  E não é usado nas respostas do assistente

Cenário: Falha de indexação
  Dado que a indexação falhou
  Quando abro o detalhe do documento
  Então vejo o estado de falha com ação de nova tentativa

Cenário: Substituição/exclusão e indexação
  Dado um documento indexado
  Quando substituo o arquivo
  Então os chunks antigos são removidos e o novo arquivo é reindexado
  E quando excluo o documento, todos os seus chunks são removidos
```

### US-06 — Limites de uso e consumo de IA
**Como** responsável pela plataforma, **quero** controlar o uso gratuito da IA, **para** limitar custos e abusos.
- **Requisitos:** RF-09, RF-11 · **Decisões:** D-20, D-22 · **Prioridade:** Must

```gherkin
Cenário: Limite atingido
  Dado que o usuário/organização atingiu o limite de perguntas do período
  Quando tento enviar nova pergunta
  Então o sistema informa o limite atingido com mensagem clara em pt-BR
  E não chama o provedor de IA

Cenário: Consumo registrado
  Dado que envio uma pergunta
  Quando a resposta termina (sucesso ou falha)
  Então um registro é gravado em ai_usage com metadados da chamada, sem conteúdo da pergunta/resposta
```

### US-07 — Indisponibilidade do provedor de IA
**Como** síndico autenticado, **quero** ser avisado quando o assistente estiver indisponível, **para** tentar novamente sem perder a pergunta.
- **Requisitos:** RF-03, RF-10 · **Decisões:** D-23 · **Prioridade:** Must

```gherkin
Cenário: Provedor fora do ar ou timeout
  Dado que o provedor de IA está indisponível ou excede o tempo limite
  Quando envio uma pergunta
  Então vejo mensagem amigável de indisponibilidade temporária, com opção de tentar novamente
  E a pergunta não é perdida
  E o erro é registrado em ai_usage (falha) e nos logs, sem dados sensíveis
```

### US-08 — Auditoria e observabilidade dos eventos de IA
**Como** responsável pela plataforma, **quero** registrar eventos relevantes de IA e documentos, **para** rastrear uso e incidentes de segurança.
- **Requisitos:** RF-08 · **Decisões:** D-22 · **Prioridade:** Must

```gherkin
Cenário: Eventos registrados
  Dado que ocorre pergunta, resposta, abstenção, falha do provedor, limite excedido, indexação (sucesso/falha) ou acesso negado
  Quando o evento acontece
  Então um registro é gravado em audit_logs com autor, ação, recurso, organização/condomínio e data/hora
  E nenhum conteúdo de pergunta, resposta, trecho, chave ou token é gravado nos metadados
```

---

## 7. Regras de negócio

| ID | Regra | Origem/decisão |
|---|---|---|
| RN-01 | O assistente só usa documentos indexados do condomínio selecionado e acessível ao usuário; nunca conhecimento externo nem outros condomínios. | D-18, §9.5, §9.6, §11 |
| RN-02 | Sem evidência suficiente → responder que não encontrou informações suficientes; não inventar fontes; não dar conclusões jurídicas definitivas. | PRD §5.5, §11 |
| RN-03 | Somente PDF, DOCX e TXT são indexáveis; demais formatos ficam "não indexado". | D-16 |
| RN-04 | Conversas são privadas do usuário que as criou, dentro do condomínio/organização; outros membros não acessam. | D-19 |
| RN-05 | Limites de uso por usuário/organização (D-20) aplicados antes de chamar o provedor. | D-20 |
| RN-06 | Consumo de IA registrado em `ai_usage` sem conteúdo de mensagens. | D-22 |
| RN-07 | Chaves de IA e credenciais somente no servidor (variáveis de ambiente); nunca no cliente, repositório ou log. | §6 |
| RN-08 | Ações na plataforma não são executadas pelo assistente neste incremento. | D-24 |
| RN-09 | Eventos de IA/documentos registrados em `audit_logs` sem conteúdo sensível. | D-22, ADR-006 |

---

## 8. Tratamento de erros e exceções

| ID | Cenário | Comportamento esperado | Prioridade |
|---|---|---|---|
| ER-01 | Pergunta vazia, muito longa ou inválida | Validar (Zod) e informar erro claro em pt-BR; nenhuma chamada ao provedor | Must |
| ER-02 | Condomínio sem documentos indexados | Orientar a enviar/indexar documentos; não chamar o provedor | Must |
| ER-03 | Provedor de IA indisponível, erro HTTP ou timeout | Mensagem amigável, pergunta preservada para nova tentativa; registrar falha em `ai_usage`/log (sem segredos) | Must |
| ER-04 | Limite de uso atingido | Informar limite e período; não chamar o provedor | Must |
| ER-05 | Falha na indexação do documento | Estado "falha" visível, ação de nova tentativa, registro em auditoria/log | Must |
| ER-06 | Acesso a conversa/condomínio de outra organização/usuário | Mensagem genérica ("não encontrado") + `security.access_denied` | Must |
| ER-07 | Sessão inválida/expirada | Redirecionar para login; nenhum dado exposto | Must |
| ER-08 | Nenhum trecho relevante recuperado (similaridade abaixo do limiar) | Responder abstenção (não chamar o modelo para inventar) e registrar evento | Must |
| ER-09 | Falha ao salvar mensagem/conversa após resposta | Não perder silenciosamente; registrar erro e informar o usuário | Must |

---

## 9. Dependências

| ID | Dependência | Situação |
|---|---|---|
| DEP-01 | Incrementos 1 e 2 concluídos (auth/RLS/condomínios/documentos/Storage/auditoria) | Entregues e em produção |
| DEP-02 | **Provedor de IA definido (D-15)** + chave/limite de gasto configurados | **Pendente — bloqueia planejamento/implementação** |
| DEP-03 | Extensão **pgvector** disponível no Supabase self-hosted (verificar via `execute_sql` `pg_available_extensions`) | Engineer valida no planejamento |
| DEP-04 | Novas variáveis de ambiente na Vercel (chave do provedor, modelo, limites) — nomes definidos no plano | Depende de D-15 |
| DEP-05 | Migrations/RLS/funções exclusivamente via MCP `supabase-condo` (ADR-008) | Vigente |
| DEP-06 | Decisões D-15 a D-24 aprovadas pelo PO | Pendente |
| DEP-07 | Sentry (PL-01) para monitoramento de erros — integração preparada | Adiado (parking lot) |
| DEP-08 | Política LGPD/retenção (PL-09) e envio de dados a provedor externo (contrato/DPA do provedor escolhido) | Adiado/PO — bloqueia produção com dados reais |

---

## 10. Riscos do incremento

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| RI-01 | Resposta inventada (alucinação) ou fora dos documentos | Alto | Grounding estrito (D-18), limiar de similaridade, resposta de abstenção (ER-08), prompt/guardrails, avaliação com casos de teste |
| RI-02 | Vazamento de dados entre condomínios/organizações via recuperação ou contexto do modelo | Crítico | Filtro obrigatório por condomínio/organização na busca vetorial e RLS; testes de isolamento (matriz T3); revisão de prompts |
| RI-03 | Prompt injection em documentos (instruções embutidas em arquivos) | Médio/Alto | Tratar conteúdo de documentos como dados não confiáveis; instruções do sistema prevalecendo; não executar ações (D-24); registrar decisão no plano |
| RI-04 | Custo descontrolado do provedor de IA | Alto | Limites D-20 + registro `ai_usage` + limite de gasto na conta do provedor; monitoramento |
| RI-05 | Dependência/indisponibilidade do provedor (latência/erro) | Médio | Camada desacoplada, timeouts, mensagens amigáveis, retry (D-23) |
| RI-06 | Envio de dados a provedor externo (LGPD/transparência) | Alto (antes de produção) | Enviar apenas o necessário; transparência ao usuário; DPA/termos do provedor; PL-09 |
| RI-07 | Indexação lenta/falha em documentos grandes | Médio | Processamento assíncrono, estados visíveis, retry, limites de tamanho de arquivo (20 MB já existente) |
| RI-08 | Qualidade da recuperação (chunking/embeddings ruins) gerando respostas pobres | Médio | Estratégia de chunking/limiar definida no plano técnico + casos de teste de avaliação |

---

## 11. Priorização MoSCoW

### Must
RF-01 a RF-10; RNF-01 a RNF-09; US-01 a US-08; ER-01 a ER-09.

### Should
- Streaming da resposta (exibir resposta progressivamente).
- RF-11 indicador de consumo/uso; RF-12 abrir a fonte citada (trecho/página + download seguro).
- Filtro por documento específico na pergunta.
- Feedback do usuário (útil/não útil) — **Could**? avaliado no planejamento.

### Could
- Sugestões de perguntas; exportar conversa; busca por palavra-chave além da semântica.
- Reindexação manual de todos os documentos do condomínio.

### Won't (fora deste incremento)
- Ações executadas pela IA na plataforma (D-24).
- WhatsApp/Evolution/n8n (Fase 6); comunicados (Fase 4); atas/tarefas (Fase 5); white-label (Fase 7).
- Respostas usando conhecimento externo/internet.
- OCR/visão para imagens, indexação de XLSX/PPTX.
- Fallback automático entre provedores; múltiplos provedores simultâneos; fine-tuning.
- Compartilhamento de conversas entre usuários.

---

## 12. Validação e próximos passos

### 12.1 Decisões aprovadas pelo Product Owner
**D-15 a D-24 aprovadas em 29/12/2026** conforme recomendação, com **provedor de IA OpenAI (D-15)** (registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`).

### 12.2 Aprovação dos requisitos
Requisitos do Incremento 3 **APPROVED** pelo Product Owner em 29/12/2026 (versão 1.0).

### 12.3 Próximos passos
1. ✅ Concluído — Product Owner aprovou este documento, D-15 a D-24 e definiu **OpenAI** como provedor inicial. A chave `OPENAI_API_KEY` deve ser configurada na Vercel pelo Product Owner (nunca no repositório/chat).
2. Engineer verifica pgvector e elabora o planejamento técnico do Incremento 3 (modelo de dados/chunks/RLS, pipeline de indexação, estratégia de recuperação/prompt/guardrails, integração do provedor desacoplado OpenAI, limites/consumo, testes e matriz de isolamento T3) + ADRs (numeração a partir de ADR-012).
3. Implementação somente após autorização explícita do PO, em entregas pequenas com PR.
4. Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md` (PL-01 Sentry, PL-02/03 CI/E2E, PL-04/05 Auth, PL-07 CSP, PL-08 pg-meta, PL-09 LGPD, PL-12 antivírus, PL-13 órfãos, etc.).

---

## 13. Histórico de versões

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 0.1 | 29/12/2026 | Product Manager | Rascunho inicial do Incremento 3 (Assistente de IA e Busca Documental) a partir do PRD §5.5/§6/§7/§8/§9/§11/§12/§16; decisões D-15 a D-24 propostas e marcadas como pendentes |
| 1.0 | 29/12/2026 | Product Manager | Aprovado pelo Product Owner em 29/12/2026; D-15 a D-24 aprovadas conforme recomendação; provedor de IA definido: OpenAI (registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`) |
