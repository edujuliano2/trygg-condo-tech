# Requisitos — Incremento 4: Gerador de Comunicados

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 4 — Gerador de Comunicados (Fase 4 do roadmap; PRD §5.6)
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0 (aprovado em 28/12/2026) — §5.3, §5.6, §6, §7, §8, §9, §10, §11, §12, §16
**Documento-base consolidado:** `docs/product/REQUISITOS_GERADOR_COMUNICADOS.md` v0.1 (rascunho com perguntas Q-01 a Q-27) — este documento consolida aquele rascunho e propõe decisões para cada pergunta
**Incrementos anteriores:** 1 (Fundação), 2 (Gestão Documental) e 3 (Assistente IA/RAG) aprovados, entregues e em produção; Design System (ADR-015) aplicado às telas
**Versão deste documento:** 1.0
**Data:** 30/12/2026
**Responsável:** Product Manager
**Status:** ✅ **APPROVED** — aprovado pelo Product Owner em 30/12/2026 (D-25 a D-41 aprovadas conforme recomendação; registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS_v1.0.md`)

> **Aviso:** este documento deriva do PRD oficial, das decisões aprovadas (D-01 a D-24; ADRs 001–015) e consolida as respostas às perguntas Q-01 a Q-27 do documento-base `REQUISITOS_GERADOR_COMUNICADOS.md` (v0.1, substituído). As decisões **D-25 a D-41 foram aprovadas explicitamente pelo Product Owner em 30/12/2026** (manifestação: “aprovadas”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS_v1.0.md`. O início da implementação permanece condicionado ao planejamento técnico do Engineer e à autorização explícita do Product Owner (PRD §15; `engineer.md` §3).

---

## 1. Objetivo e escopo

### 1.1 Objetivo
Permitir que o síndico profissional **gere, edite, revise, aprove e consulte o histórico de comunicados** por condomínio, usando linguagem natural e IA (OpenAI, provedor já aprovado em D-15), com governança da IA (não inventar informações, não aprovar/publicar automaticamente), isolamento multi-tenant e integração ao design system e ao assistente documental existentes.

### 1.2 Dentro do escopo
- Seleção obrigatória do condomínio (contexto) e isolamento por condomínio/organização.
- Solicitação em linguagem natural (campo de texto livre, pt-BR) com identificação do assunto (sugerida pela IA e confirmável/editável).
- Geração de texto por IA (OpenAI `gpt-4o-mini`, camada desacoplada existente) com uso opcional dos **documentos indexados do condomínio** como contexto (RAG existente), separando fato documentado (com fonte) de sugestões de redação.
- Guardrails da IA (PRD §11): não inventar fatos/decisões; informar/registrar lacunas quando faltar informação; evitar conclusões jurídicas definitivas; não publicar nem aprovar automaticamente; não usar dados de outros condomínios.
- Edição do comunicado, geração de **nova versão** e preservação do histórico de versões.
- **Revisão e aprovação explícita pelo síndico** (estados e registro de autor/data); comunicado aprovado não é editável sem gerar nova versão em rascunho e nova aprovação.
- Histórico de comunicados por condomínio (lista, filtros, busca, detalhe, versões).
- Apresentação do comunicado aprovado para visualização, cópia e impressão/salvamento em PDF (via impressão do navegador).
- Auditoria (`audit_logs`), registro de consumo de IA (`ai_usage`) e limites de uso.
- UI/UX mobile-first conforme ADR-009/ADR-015 (design system), com estados completos e acessibilidade (WCAG 2.1 AA como referência).

### 1.3 Fora do escopo deste incremento
- **Publicação/envio** do comunicado (e-mail, WhatsApp, portal do morador, SMS, push) — o módulo apenas gera/aprova/exporta (D-25).
- Integração WhatsApp/Evolution/n8n (Fase 6) — D-41.
- Anexos, imagens ou áudio na solicitação/comunicado (D-41).
- Personalização **white-label** configurável por organização e aplicação ao conteúdo/PDF do comunicado (Fase 7) — D-33.
- Exportação em DOCX, assinatura digital, agendamento, modelos/templates gerenciáveis, seletor de tom de voz, edição colaborativa em tempo real.
- Gerador de atas/tarefas (Fase 5), Identidade visual configurável (Fase 7), portal do morador, financeiro e demais itens do PRD §10.
- Política formal LGPD/retenção (PL-09) — antes de produção com dados reais.

---

## 2. Decisões aprovadas (respostas ao documento-base Q-01 a Q-27)

> As decisões **D-25 a D-41 foram aprovadas explicitamente pelo Product Owner em 30/12/2026** (manifestação: “aprovadas”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS_v1.0.md`. Classificação: **A** = produto (PO); **B** = técnica (Engineer propõe, PO valida).

| ID | Q(s) | Proposta | Class. |
|---|---|---|---|
| **D-25** | Q-01, Q-10 | **Sem publicação/envio** por canais externos neste incremento. Após aprovação: visualização do texto final, **copiar texto** e **imprimir/salvar em PDF** (CSS de impressão, sem lib nova). DOCX fora do escopo. | A |
| **D-26** | Q-02 | Solicitação em **campo único de texto livre** (textarea, pt-BR, multi-linha), limite **2.000 caracteres**; sem áudio/imagem. | A/B |
| **D-27** | Q-03, Q-04 | **Condomínio obrigatório** (seleção explícita/contexto da rota; sem inferência). **Assunto**: sugerido pela IA e **confirmável/editável** pelo síndico; os seis exemplos do PRD + “Outro” (não é catálogo fechado). | A |
| **D-28** | Q-05 | **Usar documentos indexados do condomínio** (RAG existente) como contexto quando existirem, citando as fontes usadas; diferenciar fato documentado de sugestão de redação; sem documentos indexados, gerar apenas a partir da solicitação (sem inventar). Nunca usar documentos de outro condomínio. | A |
| **D-29** | Q-06 | Estrutura: **título** (obrigatório, 1–150) e **corpo** (obrigatório, até 10.000 caracteres); idioma pt-BR; tom **formal, claro e institucional** (sem seletor de tom neste incremento). | A |
| **D-30** | Q-07 | **Nova versão** = nova geração por IA a partir da mesma solicitação (que pode ser complementada antes de gerar), preservando as versões anteriores (número, autor, data, status, conteúdo) consultáveis. Edição manual atua na versão atual (rascunho). Editar comunicado aprovado gera nova versão em rascunho, exigindo nova aprovação. Sem limite prático de versões no MVP. | A |
| **D-31** | Q-08 | Histórico por condomínio com **título, assunto, status (rascunho/aprovado), autor, data de criação/atualização**; filtro por status/assunto e busca por título; ordenação por atualização (desc). | A |
| **D-32** | Q-09 | Estados: **`draft` (rascunho)** e **`approved` (aprovado)**. Aprovação é **explícita** (ação do síndico) com registro de **autor e data**; somente `approved` é considerado final; edição após aprovação volta a rascunho (nova versão). IA não aprova nem publica. | A |
| **D-33** | Q-10, Q-11 | White-label no conteúdo/PDF **não** neste incremento (Fase 7). O comunicado exibe cabeçalho/assinatura textual com **nome do condomínio** e **identificação do síndico** (nome do perfil); a interface usa o design system atual (ADR-015). | A |
| **D-34** | Q-14, Q-15 | Provedor **OpenAI** (D-15) com `OPENAI_CHAT_MODEL` (`gpt-4o-mini`) e embeddings existentes (`text-embedding-3-small`); sem fallback (D-23). Limites propostos, configuráveis por env: **10 gerações/hora por usuário** e **100 gerações/mês por organização**; ao exceder, mensagem clara e nenhuma chamada ao provedor. Consumo registrado em `ai_usage` (sem conteúdo). | A/B |
| **D-35** | Q-16, Q-17 | Permissões: **`owner` e `member`** podem criar, editar, aprovar, consultar e excluir comunicados dos condomínios da própria organização (mesma matriz D-03/D-10); cross-tenant negado com mensagem genérica + auditoria. Eventos auditados: `announcement.created`, `announcement.version_generated`, `announcement.edited`, `announcement.approved`, `announcement.deleted`, `ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied` — sem conteúdo do comunicado nos metadados; consumo em `ai_usage`. | A/B |
| **D-36** | Q-18 | Falha/timeout do provedor: mensagem amigável em pt-BR, **solicitação preservada** para nova tentativa, sem fallback automático, sem aprovação/publicação; falha registrada em `ai_usage` e logs (sem segredos/conteúdo). | B |
| **D-37** | Q-19, Q-20 | Temas sensíveis: guardrails no prompt (evitar conclusões jurídicas definitivas, não criar decisões), revisão obrigatória do síndico e **aviso não bloqueante** no editor quando o pedido envolver tema jurídico/financeiro/multas/conflitos. Dados pessoais: podem constar se inseridos pelo síndico; a IA não inventa dados pessoais; exibir aviso de privacidade/transparência de IA; não gravar conteúdo em logs/auditoria. | A |
| **D-38** | Q-21 | Informação insuficiente: a IA **não inventa**; o rascunho usa marcadores `[A CONFIRMAR: …]` nos dados ausentes e exibe aviso com a lista de lacunas; o síndico complementa a solicitação e gera nova versão. | A |
| **D-39** | Q-22, Q-23 | Acessibilidade: seguir ADR-009/ADR-015 (WCAG 2.1 AA como referência técnica; requisito formal Q-22 segue decisão do PO). Sem metas numéricas formais neste incremento; usar timeouts do assistente (ex.: 25 s) e registrar tempos em `ai_usage`/logs. | B |
| **D-40** | Q-24, Q-25, Q-27 | Retenção indefinida no MVP; **exclusão** de comunicado (com versões) por usuário autorizado com confirmação; exclusão do condomínio em cascata; política LGPD formal (PL-09) antes de produção com dados reais. Piloto: indicador real de comunicados gerados/aprovados no painel (sem metas definitivas — §16.12). Concorrência: **sem edição colaborativa**; controle otimista — se o comunicado foi alterado após a abertura, salvar exige recarregar (aviso de conflito). | A/B |
| **D-41** | Q-12, Q-13, Q-26 | WhatsApp fora deste incremento (Fase 6); **sem anexos/imagens/áudio**; geração **direta pela aplicação** (sem n8n), usando a camada desacoplada de provedor já existente. | A |

> **Decisões já aprovadas que valem aqui:** D-01 a D-24; ADR-008 (banco via MCP `supabase-condo`), ADR-009/015 (UI/UX e design system), D-15 (OpenAI), D-23 (sem fallback), D-10/D-03 (permissões).

---

## 3. Requisitos funcionais (RF)

| ID | Requisito funcional | PRD | Decisões | Prior. |
|---|---|---|---|---|
| RF-01 | Restringir o gerador a usuários autenticados da organização, com isolamento por condomínio/organização (RLS + validação no servidor). | §3, §6, §9.2, §9.4 | D-35 | Must |
| RF-02 | Exigir condomínio selecionado (contexto) e vincular comunicado e versões a ele. | §5.6, §9.5 | D-27 | Must |
| RF-03 | Permitir solicitar comunicado em linguagem natural (campo único, pt-BR, ≤2.000 chars), com assunto sugerido pela IA e confirmável/editável, usando opcionalmente documentos indexados do condomínio como contexto (com fontes). | §5.6, §5.5, §9.5 | D-26, D-27, D-28 | Must |
| RF-04 | Gerar texto por IA (OpenAI) com guardrails: não inventar fatos/decisões, diferenciar fato documentado de sugestão, marcar lacunas `[A CONFIRMAR: …]`, evitar conclusões jurídicas definitivas, não usar outros condomínios. | §5.6, §9.8, §11 | D-28, D-37, D-38 | Must |
| RF-05 | Permitir editar título/corpo do comunicado (rascunho), preservando o vínculo ao condomínio. | §5.6 | D-29, D-30 | Must |
| RF-06 | Permitir gerar nova versão por IA a partir da solicitação, preservando versões anteriores consultáveis (número, autor, data, status). | §5.6 | D-30 | Must |
| RF-07 | Disponibilizar revisão e **aprovação explícita** do síndico com registro de autor/data; estados `draft`/`approved`; editar aprovado gera nova versão em rascunho; IA não aprova/publica. | §5.6, §9.7, §11 | D-32 | Must |
| RF-08 | Disponibilizar histórico de comunicados por condomínio com título, assunto, status, autor, datas; filtros por status/assunto e busca por título. | §5.6, §8 | D-31 | Must |
| RF-09 | Exibir comunicado aprovado para visualização, cópia e impressão/salvamento em PDF (CSS de impressão), com nome do condomínio e identificação do síndico; sem publicação/envio. | §5.6 | D-25, D-33 | Must |
| RF-10 | Permitir excluir comunicado (com versões) com confirmação e auditoria; cascata ao excluir condomínio. | §6 | D-40 | Must |
| RF-11 | Aplicar limites de uso (10/h/usuário; 100/mês/org, configuráveis) e registrar consumo em `ai_usage` sem conteúdo. | §6, §16.4, §16.11 | D-34 | Must |
| RF-12 | Registrar auditoria dos eventos do gerador sem conteúdo do comunicado; acesso negado com mensagem genérica + `security.access_denied`. | §6, §8 | D-35 | Must |
| RF-13 | Tratar falha/timeout do provedor com mensagem amigável, solicitação preservada e nova tentativa; sem fallback. | §6 | D-36 | Must |
| RF-14 | UI/UX mobile-first conforme design system (ADR-009/015): estados carregando/vazio/erro/sucesso, editor acessível, avisos de IA/tema sensível/LGPD, confirmação de aprovação e exclusão. | §6, ADR-009/015 | D-37, D-39 | Must |
| RF-15 | Controle otimista de edição: se o comunicado/versão mudou após a abertura, impedir sobrescrita silenciosa e orientar recarregar. | — | D-40 | Must |
| RF-16 | Indicador real de comunicados (gerados/aprovados) no painel, se disponível sem mudança de DB além das novas tabelas. | §6, §14 | D-40 | Should |

---

## 4. Requisitos não funcionais (RNF)

| ID | Categoria | Requisito | Origem | Prior. |
|---|---|---|---|---|
| RNF-01 | Segurança multi-tenant | RLS e validação no servidor em comunicados/versões; isolamento por organização/condomínio; bucket/URLs não aplicáveis; nunca confiar em IDs do cliente. | §6, §9.2, §9.4 | Must |
| RNF-02 | Privacidade/LGPD/IA | Transparência de IA; não logar conteúdo; aviso de privacidade; retenção/exclusão conforme D-40 e PL-09 antes de produção com dados reais; dados pessoais só se inseridos pelo síndico (D-37). | §6, §11 | Must |
| RNF-03 | Desempenho/responsividade | Interface responsiva mobile-first (ADR-009/015); geração com estado de carregamento e timeout (ex.: 25 s); consultas eficientes/paginadas. | §6 | Must |
| RNF-04 | Erros/disponibilidade | Tratar falha/timeout/limite do provedor sem expor detalhes; preservar solicitação; sem fallback (D-23/D-36). | §6 | Must |
| RNF-05 | Escalabilidade/desacoplamento | Reusar camada desacoplada de provedor (OpenAI) e RAG existente; modelo de comunicados/versões preparado para múltiplos condomínios. | §6, §7 | Must |
| RNF-06 | Observabilidade | Logs estruturados sem conteúdo; `ai_usage`; auditoria (`audit_logs`); Sentry quando configurado (PL-01). | §6, ADR-006 | Must |
| RNF-07 | Governança da IA | Guardrails do PRD §11 no prompt/código; testes determinísticos de grounding/abstenção/lacunas/prompt injection. | §11 | Must |
| RNF-08 | UI/UX e acessibilidade | Design system (ADR-015), WCAG 2.1 AA como referência, alvos ≥44px, foco, `aria`, pt-BR. | ADR-009/015 | Must |
| RNF-09 | Segredos | `OPENAI_API_KEY` apenas no servidor; nunca no cliente/repo/logs; service role apenas no servidor. | §6 | Must |

---

## 5. Histórias de usuário e critérios de aceite (Gherkin)

> Critérios aprovados (D-25 a D-41 aprovadas pelo PO em 30/12/2026).

### US-01 — Solicitar e gerar comunicado
**Como** síndico autenticado, **quero** descrever em linguagem natural o comunicado que preciso para um condomínio, **para** obter um rascunho profissional sem escrever do zero.
- RF-02, RF-03, RF-04 · D-26, D-27, D-28, D-37, D-38 · Must
```gherkin
Cenário: Geração com solicitação válida
  Dado que estou autenticado e com um condomínio selecionado
  Quando informo uma solicitação em linguagem natural (até 2.000 caracteres)
  Então o sistema sugere o assunto (confirmável/editável)
  E gera título e corpo por IA no contexto do condomínio
  E uso apenas documentos indexados desse condomínio como contexto, citando fontes quando usados
  E o comunicado é salvo como rascunho (versão 1) e o consumo é registrado em ai_usage

Cenário: Informação insuficiente
  Dado que a solicitação não contém dados essenciais (data, horário etc.)
  Quando gero o comunicado
  Então a IA não inventa os dados e marca as lacunas com [A CONFIRMAR: ...]
  E exibe aviso com as lacunas para o síndico complementar

Cenário: Falha do provedor
  Dado que o provedor de IA falha ou excede o tempo limite
  Quando solicito a geração
  Então vejo mensagem amigável com opção de tentar novamente
  E a solicitação é preservada
  E nenhum comunicado é aprovado/publicado
```

### US-02 — Editar e gerar nova versão
- RF-05, RF-06, RF-15 · D-29, D-30 · Must
```gherkin
Cenário: Edição de rascunho
  Dado um comunicado em rascunho
  Quando edito título/corpo e salvo
  Então o conteúdo da versão atual é atualizado, mantendo condomínio e histórico de versões

Cenário: Nova versão por IA
  Dado um comunicado existente
  Quando solicito uma nova versão (podendo ajustar a solicitação)
  Então uma nova versão é gerada e passa a ser a atual (rascunho)
  E as versões anteriores permanecem consultáveis

Cenário: Conflito de edição
  Dado que o comunicado foi alterado por outro usuário após eu abri-lo
  Quando tento salvar
  Então o sistema não sobrescreve silenciosamente e pede para recarregar
```

### US-03 — Revisar e aprovar
- RF-07, RF-09 · D-25, D-32, D-33 · Must
```gherkin
Cenário: Aprovação explícita
  Dado um comunicado em rascunho
  Quando confirmo a revisão e aprovo
  Então o status passa a "aprovado" com autor e data registrados na auditoria
  E o comunicado fica disponível para visualização, cópia e impressão/PDF

Cenário: Edição após aprovação
  Dado um comunicado aprovado
  Quando inicio uma edição
  Então uma nova versão em rascunho é criada e o status deixa de ser aprovado até nova aprovação

Cenário: IA não aprova
  Dado que o texto foi gerado por IA e não houve aprovação do síndico
  Então o comunicado não é considerado aprovado nem disponível como final
```

### US-04 — Histórico por condomínio
- RF-08, RF-10, RF-12 · D-31, D-40 · Must
```gherkin
Cenário: Lista do condomínio
  Dado que estou no contexto do condomínio
  Quando abro o histórico de comunicados
  Então vejo título, assunto, status, autor e datas, com filtros/busca e ordenação por atualização
  E não vejo comunicados de outros condomínios/organizações

Cenário: Exclusão
  Dado um comunicado da minha organização
  Quando confirmo a exclusão
  Então o comunicado e suas versões são removidos e o evento é auditado

Cenário: Acesso cruzado
  Dado um comunicado de outra organização
  Quando tento acessá-lo
  Então o acesso é negado com mensagem genérica e registra security.access_denied
```

### US-05 — Limites, transparência e temas sensíveis
- RF-11, RF-14 · D-34, D-37, D-39 · Must
```gherkin
Cenário: Limite excedido
  Dado que atingi o limite de gerações do período
  Quando solicito nova geração
  Então vejo mensagem clara em pt-BR e nenhuma chamada ao provedor é feita

Cenário: Tema sensível
  Dado que a solicitação envolve tema jurídico/financeiro/multa/conflito
  Quando o rascunho é exibido
  Então vejo aviso não bloqueante orientando a revisão do síndico e o texto evita conclusões jurídicas definitivas

Cenário: Transparência de IA
  Dado que estou no gerador
  Então vejo aviso de que o texto foi gerado por IA e precisa de revisão/aprovação humana antes de qualquer uso
```

---

## 6. Regras de negócio

| ID | Regra | Origem/decisão |
|---|---|---|
| RN-01 | Comunicado/versões sempre vinculados a exatamente um condomínio da organização do usuário. | D-27 |
| RN-02 | Somente `owner` e `member` da organização acessam o gerador; dados isolados por organização/condomínio (RLS). | D-35, §9 |
| RN-03 | IA não inventa fatos, decisões ou dados; lacunas viram `[A CONFIRMAR: …]`; fatos documentados são diferenciados de sugestões; evita conclusões jurídicas definitivas. | D-37, D-38, §11 |
| RN-04 | IA nunca aprova nem publica; aprovação é explicitamente do síndico, com autor/data; editar aprovado exige nova versão/rascunho e nova aprovação. | D-32 |
| RN-05 | Versões anteriores são preservadas e consultáveis; nenhuma sobrescrita silenciosa em conflito de edição. | D-30, D-40 |
| RN-06 | Sem publicação/envio neste incremento; saída = visualização, cópia e impressão/PDF. | D-25 |
| RN-07 | Consumo de IA registrado em `ai_usage` sem conteúdo; auditoria sem conteúdo do comunicado. | D-34, D-35 |
| RN-08 | Limites de geração aplicados antes de chamar o provedor. | D-34 |
| RN-09 | Sem anexos/áudio/WhatsApp/n8n; provedor direto via camada desacoplada. | D-41 |

---

## 7. Tratamento de erros e exceções

| ID | Cenário | Comportamento | Prior. |
|---|---|---|---|
| ER-01 | Solicitação vazia/curta/longa (>2.000) | Validação Zod + mensagem clara; sem chamada ao provedor | Must |
| ER-02 | Sem condomínio selecionado | Bloquear geração e orientar selecionar o condomínio | Must |
| ER-03 | Provedor indisponível/timeout/erro | Mensagem amigável, solicitação preservada, retry; sem fallback; registrar falha | Must |
| ER-04 | Limite de gerações atingido | Mensagem com período do limite; sem chamada ao provedor | Must |
| ER-05 | Informação insuficiente | Rascunho com `[A CONFIRMAR: …]` + aviso de lacunas (não inventar) | Must |
| ER-06 | Acesso a comunicado/condomínio de outra organização | Mensagem genérica + `security.access_denied` | Must |
| ER-07 | Conflito de edição | Aviso de alteração concorrente; exige recarregar; não sobrescreve | Must |
| ER-08 | Sessão inválida | Redirecionar para login; nenhum dado exposto | Must |
| ER-09 | Falha ao salvar versão/aprovação | Não perder silenciosamente; informar e manter estado consistente | Must |

---

## 8. Dependências

| ID | Dependência | Situação |
|---|---|---|
| DEP-01 | Incrementos 1–3 e Design System entregues em produção | ✅ |
| DEP-02 | OpenAI + `OPENAI_API_KEY` na Vercel (D-15) | ✅ configurada |
| DEP-03 | RAG existente (`document_chunks`, `match_document_chunks`, `ai_usage`, auditoria) | ✅ reutilizar |
| DEP-04 | Aprovação de D-25 a D-41 pelo PO | **Pendente** |
| DEP-05 | Novas migrações via MCP `supabase-condo` (ADR-008): `announcements`/`announcement_versions`, RLS/grants/triggers, RPCs (`reserve`/`log` de geração ou integração ao `ai_usage` existente) | Planejamento técnico |
| DEP-06 | Novas variáveis de ambiente (limites configuráveis; modelos já existentes) | Planejamento |
| DEP-07 | PL-09 LGPD/retenção — bloqueia apenas produção com dados reais | Adiado (parking lot) |
| DEP-08 | Sentry/PL-01, CI/E2E PL-02/PL-03, etc. | Adiados (parking lot) |

---

## 9. Riscos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| R4-01 | IA inventar dados/decisões no comunicado | Alto | Guardrails (D-37/D-38), lacunas `[A CONFIRMAR]`, revisão/aprovação obrigatória, testes determinísticos |
| R4-02 | Vazamento entre condomínios no contexto RAG | Crítico | Filtro + RLS reutilizados do Incremento 3; matriz de isolamento T4; testes |
| R4-03 | Aprovação/publicação indevida | Alto | Estados `draft`/`approved`, aprovação explícita, IA sem permissão de aprovar/publicar; auditoria |
| R4-04 | Prompt injection via documentos/contexto | Médio/Alto | Tratar conteúdo como dados não confiáveis; não executar ações; testes |
| R4-05 | Custo/abuso de geração | Médio | Limites D-34 + `ai_usage` + limite de gasto US$ 50/mês na OpenAI |
| R4-06 | Edição concorrente sobrescrevendo conteúdo | Médio | Controle otimista (D-40) |
| R4-07 | Conteúdo sensível/legal inadequado | Médio/Alto | Aviso de tema sensível + revisão humana obrigatória |
| R4-08 | LGPD/retenção não formalizada antes de produção com dados reais | Alto | PL-09 antes de produção real |

---

## 10. Priorização MoSCoW

**Must:** RF-01 a RF-15; RNF-01 a RNF-09; US-01 a US-05; ER-01 a ER-09.
**Should:** RF-16 (indicador no painel); copiar/baixar também a partir da lista; filtros adicionais (autor/período).
**Could:** modelos/templates reutilizáveis; seletor de tom; exportação DOCX; agendamento/lembrete interno; comparação visual de versões (diff).
**Won't (fora):** publicação/envio automático ou em canais (D-25); WhatsApp/n8n (D-41); anexos/áudio; white-label no conteúdo/PDF (Fase 7); aprovação automática pela IA; edição colaborativa em tempo real; portal do morador; financeiro; itens do PRD §10.

---

## 11. Validação e próximos passos

1. ✅ Concluído — Product Owner aprovou **D-25 a D-41** em 30/12/2026 (“aprovadas”), com registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS_v1.0.md`.
2. ✅ Concluído — este documento é a **v1.0 APPROVED**, substituindo o rascunho `REQUISITOS_GERADOR_COMUNICADOS.md`.
3. Engineer elabora o **planejamento técnico do Incremento 4** (modelo `announcements`/`announcement_versions`, RLS/grants/triggers, RPCs de limite/consumo, integração ao RAG e à camada OpenAI existentes, guardrails/prompt, UI/UX no design system, testes/matriz T4) + ADRs (numeração a partir de ADR-016).
4. Implementação somente após validação do plano e autorização explícita do PO, em entregas pequenas com PR e deploy.
5. Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md`.

---

## 12. Histórico de versões

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 0.1 | 30/12/2026 | Product Manager | Consolidação do rascunho `REQUISITOS_GERADOR_COMUNICADOS.md` (Q-01 a Q-27) em proposta de requisitos do Incremento 4, com decisões D-25 a D-41 propostas e marcadas como pendentes |
| 1.0 | 30/12/2026 | Product Manager | Aprovado pelo Product Owner em 30/12/2026 (“aprovadas”); D-25 a D-41 aprovadas conforme recomendação (registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS_v1.0.md`); substitui o rascunho `REQUISITOS_GERADOR_COMUNICADOS.md` |
