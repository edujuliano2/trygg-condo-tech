# Requisitos — Incremento 7: Integração com WhatsApp

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 7 — Integração com WhatsApp (Fase 6 do roadmap; PRD §5.9)
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0 (aprovado em 28/12/2026) — §5.9, §6, §7, §8, §9, §10, §11, §12.10, §13, §16.7, §16.8
**Incrementos anteriores:** 1 (Fundação), 2 (Gestão Documental), 3 (Assistente IA/RAG), 4 (Comunicados), 5 (Atas e Tarefas) e 6 (Entrada por Voz) aprovados, entregues e em produção; Design System (ADR-015) aplicado
**Versão deste documento:** 0.1 — rascunho para validação
**Data:** 31/12/2026
**Responsável:** Product Manager
**Status:** ⏸️ **PARKED / DRAFT — PENDING_APPROVAL** — Fase 6 colocada em parking lot (PL-15) por decisão do Product Owner em 31/12/2026; nenhum requisito, decisão ou critério abaixo está aprovado até manifestação explícita do Product Owner

> **Aviso:** tudo abaixo deriva do PRD oficial e das decisões já aprovadas (D-01 a D-70; ADRs 001–020). O que o PRD não define foi proposto como decisão (**D-71 a D-82**) — **nenhuma proposta é tratada como aprovada** até manifestação explícita do Product Owner. Itens dependentes de decisão pendente estão marcados como **provisório**.

---

## PARA O USUÁRIO FINAL — o que muda na prática (explicação didática)

> **Em poucas palavras:** você poderá conversar com o Síndico Assistente IA **pelo WhatsApp**, como conversa com uma pessoa, usando o mesmo conhecimento que já está na plataforma.

**Como vai funcionar, passo a passo:**
1. **Vincular seu WhatsApp (uma vez só).** Na plataforma, em **Configurações → WhatsApp**, você verá um **código de 6 dígitos** que vale por 10 minutos. Abra o WhatsApp, mande esse código para o número oficial do assistente e pronto: seu número fica ligado à sua conta. Só números vinculados são atendidos (proteção para você).
2. **Escolher o condomínio.** Se você administra **um** condomínio, o assistente já entende que é aquele. Se administra **vários**, ele mostra uma lista numerada (“1 – Residencial Aurora, 2 – Edifício Central…”) e você responde o número (ou digita `/condominio 2`). Ele lembra da sua escolha e você pode trocar quando quiser com `/condominio`.
3. **Perguntar o que quiser sobre os documentos daquele condomínio.** Ex.: *“Qual o horário permitido para mudanças?”*, *“O que diz o regimento sobre barulho depois das 22h?”*, *“Teve alguma decisão sobre a piscina na última assembleia?”*. O assistente responde com base **somente nos documentos do condomínio selecionado** e informa a **fonte** (ex.: “Fonte: Regimento Interno, p. 4”). Se não encontrar, ele diz que **não encontrou informações suficientes** — não inventa.
4. **Consultar rapidamente (leitura).** Além de perguntar, você poderá pedir coisas simples como *“minhas tarefas pendentes”* ou *“últimos comunicados aprovados”* — **sem alterar nada** pelo WhatsApp nesta versão (criar, editar, aprovar ou excluir continuam sendo feitos na plataforma web, com mais segurança).
5. **Comandos úteis:** `/ajuda` (mostra o que dá para fazer), `/condominio` (ver/trocar condomínio), `/desvincular` (desliga este WhatsApp da sua conta).
6. **Privacidade.** O WhatsApp só responde a números vinculados por você. Suas conversas ficam **separadas por condomínio e por usuário** (ninguém de outra organização/condomínio vê). Ao vincular, você será avisado de que as mensagens são processadas por IA e guardadas como histórico. O assistente **não publica comunicados**, **não envia mensagens em massa** e **não executa ações sem você**.

**Exemplos de perguntas que funcionam:** sobre regimento interno, atas e deliberações, comunicados aprovados, documentos do condomínio; “quais minhas tarefas pendentes?”; “o que ficou decidido sobre obras?”.

**O que ainda NÃO dá para fazer pelo WhatsApp (nesta versão):** enviar áudios/imagens/documentos, participar de grupos, criar ou aprovar comunicados/atas/tarefas, receber notificações automáticas, nem falar com moradores. Isso continua na plataforma web (e o envio em massa está fora do MVP por decisão de produto — PRD §10).

---

## 1. Objetivo e escopo

### 1.1 Objetivo
Disponibilizar o assistente da plataforma **também pelo WhatsApp**, permitindo que o síndico vinculado **envie mensagens de texto**, **selecione o condomínio** quando necessário, **consulte informações autorizadas** (assistente IA com RAG + consultas de leitura) e receba respostas em pt-BR, com registro das interações, isolamento multi-tenant, segurança e camada de provedor desacoplada (PRD §5.9).

### 1.2 Dentro do escopo
- **Vínculo do número** do síndico à conta (código temporário gerado na plataforma autenticada; confirmação por mensagem no WhatsApp; desvínculo).
- **Identificação do condomínio**: automática quando há um só; lista numerada + comando `/condominio` quando há vários; memória da seleção na conversa.
- **Assistente IA via WhatsApp**: receber pergunta em texto, consultar RAG/documentos indexados do condomínio selecionado (mesma base/guardrails/abstenção do Incremento 3), responder com indicação resumida das fontes.
- **Consultas de leitura** (Should): tarefas pendentes; últimos comunicados/atas aprovados.
- **Registro das interações**: mensagens recebidas/enviadas e eventos relevantes (auditoria) sem conteúdo em logs; consumo de IA registrado (`ai_usage`).
- **Comandos**: `/ajuda`, `/condominio`, `/desvincular`.
- **Camada desacoplada de provedor** (initialmente Evolution API com orquestração por n8n — PRD §5.9/§7), webhook validado e idempotente.
- **Segurança/privacidade**: somente números vinculados; RLS/tenant; limites/rate limit; aviso/consentimento no vínculo; isolamento por condomínio; sem grupos/mídia.
- UI na plataforma para **vincular/desvincular** o WhatsApp (Configurações/Perfil), com estados e acessibilidade do design system.

### 1.3 Fora do escopo deste incremento
- **Ações de escrita** via WhatsApp (criar/editar/excluir condomínio, documento, comunicado, ata, tarefa; aprovar comunicados/atas) — permanecem na plataforma web. *(D-71)*
- **Envio em massa**, broadcast, listas de transmissão, notificações proativas/lembretes (PRD §10) — fora do MVP.
- Mensagens em **grupos**; mídia (áudio/imagem/documento/vídeo/localização); ligações; figurinhas; reações.
- **WhatsApp Cloud API oficial (Meta)**/templates aprovados — provedor inicial: Evolution API (camada desacoplada permite troca futura).
- Criação de conta/provisionamento via WhatsApp; atendimento a moradores/conselheiros/funcionários/fornecedores (PRD §3/§10).
- IA respondendo sobre outros condomínios ou conhecimento externo; envio automático de comunicados.
- Novas funcionalidades de negócio além do assistente/consultas; white-label (Fase 7).
- Política formal LGPD/retenção (PL-09) antes de produção com dados reais.

---

## 2. Decisões propostas para aprovação do Product Owner — **PENDENTES**

> Classificação: **A** = produto (PO); **B** = técnica (Engineer propõe, PO valida); **C** = operacional. Recomendação em cada linha.

| ID | Tema | Proposta | Class. |
|---|---|---|---|
| **D-71** | Escopo funcional do canal | Apenas **mensagens de texto, conversa 1:1**. **Must:** Assistente IA (RAG nos documentos indexados do condomínio, com fontes resumidas e abstenção) + seleção de condomínio. **Should:** consultas de leitura — tarefas pendentes e últimos comunicados/atas aprovados. **Won't/fora:** qualquer ação de escrita (criar/editar/excluir/aprovar), publicação/envio de comunicados, mensagens em massa, notificações proativas. | A |
| **D-72** | Vinculação/autenticação (§16.7) | Vínculo iniciado **na plataforma autenticada** (seção “WhatsApp” em Configurações/Perfil): o usuário gera **código numérico de 6 dígitos**, uso único, **expira em 10 min**, máximo 5 tentativas. Envia o código ao número oficial do assistente no WhatsApp → cria o vínculo **número ↔ usuário** (1 número = 1 usuário; usuário pode ter 1 número vinculado por vez — novo vínculo substitui o anterior). **Sem** criação de conta/provisionamento via WhatsApp; número não vinculado recebe apenas orientação. Desvínculo pela plataforma ou comando `/desvincular`. | A |
| **D-73** | Identificação do condomínio (§16.8) | Com **1 condomínio** na organização → seleção automática. Com **vários** → o bot apresenta **lista numerada** e aguarda a escolha (`1..N`) ou comando `/condominio N`; a seleção é **lembrada na conversa** e pode ser trocada com `/condominio`. Sem inferência silenciosa por palavra-chave; sempre escopo explícito do condomínio selecionado. | A |
| **D-74** | Arquitetura/provedor desacoplado | **Camada desacoplada** `WhatsAppProvider` com implementação inicial **Evolution API** (instância dedicada + número dedicado) e **orquestração pelo n8n** conforme PRD §5.9/§7: webhook do provedor → n8n (normalização/idempotência) → endpoint interno autenticado da aplicação (`/api/whatsapp/inbound`, segredo compartilhado) → regras de negócio (vínculo/condomínio/assistente/consultas) → resposta devolvida ao n8n → envio pelo provedor. Troca futura de provedor sem reescrever regras. *(Requer provisionamento — ver D-81.)* | B/A |
| **D-75** | Mensagens, limites e comportamento | Processar apenas **texto** de números **vinculados**; grupos/mídia/desconhecidos → resposta automática orientando (sem IA). Mensagem do síndico limitada a **2.000 caracteres**; respostas longas divididas em partes (respeitando limite do WhatsApp ~4.096 chars). Perguntas ao assistente **consomem os mesmos limites do assistente (D-20: 20/h/usuário; 300/mês/org)** e são registradas em `ai_usage` indicando origem WhatsApp (sem conteúdo). Mensagens muito longas/fora de escopo → resposta clara. | A/B |
| **D-76** | Registro de interações e auditoria | Persistir vínculos (`whatsapp_integrations`/links) e mensagens trocadas (direção, conteúdo, tipo, datas, vínculo/usuário/condomínio) sob **RLS** (somente o próprio usuário/organização); eventos auditados sem conteúdo (`whatsapp.linked`, `whatsapp.unlinked`, `whatsapp.message_received`, `whatsapp.message_replied`, `whatsapp.provider_failed`, `ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied`); logs/serviços sem conteúdo de mensagens; retenção conforme PL-09. | B |
| **D-77** | Segurança do canal | Webhook validado (segredo/token/HMAC do provedor), **idempotência** por id de mensagem (sem respostas duplicadas), rate limit por número, validação estrita de payload, vínculo define usuário/organização e o condomínio escolhido deve pertencer à organização do usuário; número não vinculado não recebe dados nem IA; `/desvincular` revoga imediatamente; cross-tenant impossível e auditado. | B |
| **D-78** | LGPD e consentimento | No ato do vínculo (plataforma), aviso de que as mensagens são **processadas por IA** e **armazenadas como histórico** do assistente; consentimento explícito para vincular; comando `/desvincular` disponível; conteúdo acessível apenas ao próprio usuário/organização (RLS); não usar conteúdo para treinamento; PL-09/DPA antes de produção com dados reais. | A |
| **D-79** | Tom e formato das respostas no WhatsApp | Texto simples (sem markdown/tabelas), pt-BR, mensagens curtas e objetivas; citações resumidas (ex.: “Fonte: Regimento Interno, p. 4”); abstenção quando sem base documental (mesmos guardrails do assistente); **não** enviar comunicados nem executar ações; `/ajuda` explica o que dá para fazer; indisponibilidade do provedor/IA → mensagem amigável e registro de falha; nunca expor dados de outro condomínio/tenant. | A/B |
| **D-80** | Fora de escopo confirmado | Sem envio em massa/broadcast/notificações; sem grupos; sem mídia/áudio; sem ações de escrita; sem criação de conta via WhatsApp; sem WhatsApp Cloud API oficial/templates Meta (provedor inicial Evolution API); sem atendimento a moradores/terceiros; sem portal do morador; sem IA sobre outros condomínios/conhecimento externo. | A |
| **D-81** | Provisionamento/infra (V7) | Necessário o PO/infra disponibilizar: **instância Evolution API** (URL, API key, nome da instância) + **número de WhatsApp dedicado** (preferencialmente de teste/homologação) e acesso ao **n8n** (workspace/credenciais) para os workflows. Segredos apenas em Vercel/n8n (nunca no repositório/chat). Sem esses acessos, E1 (banco + adapter + simulador) pode avançar com mocks, mas a homologação real do canal fica bloqueada. | C/A |
| **D-82** | Testes/observabilidade/QA | Unitários com mocks (parser de comando, vínculo/código, seleção de condomínio, limites, webhook auth/idempotência, adapter Evolution/n8n sem rede real); SQL via MCP (RLS/isolamento/RPCs/limites/auditoria, matriz T7, rollback); E2E com **webhook simulado** (sem WhatsApp real); validação real em homologação com número dedicado pelo PO; logs/`ai_usage` sem conteúdo; README/env vars (nomes apenas); relatório de homologação; deploy. | B |

> **Decisões já aprovadas que valem aqui:** D-01 a D-70; ADR-008 (banco via MCP `supabase-condo`), ADR-009/015 (UI/UX e design system), D-15 (OpenAI), D-23 (sem fallback), D-20 (limites do assistente), D-36/D-38 (falha controlada/lacunas).

---

## 3. Requisitos funcionais (RF)

| ID | Requisito funcional | PRD | Decisões | Prior. |
|---|---|---|---|---|
| RF-01 | Permitir ao usuário autenticado gerar código temporário de vínculo (6 dígitos, uso único, 10 min, máx. 5 tentativas) e vincular seu número de WhatsApp via mensagem ao número oficial; permitir desvincular (plataforma ou `/desvincular`). | §5.9 | D-72 | Must |
| RF-02 | Receber mensagens de texto do WhatsApp via provedor/orquestração (webhook validado e idempotente) e responder apenas a números vinculados; desconhecidos/grupos/mídia recebem orientação sem processamento de IA. | §5.9, §6 | D-74, D-75, D-77 | Must |
| RF-03 | Selecionar automaticamente o condomínio quando o usuário tem um só; quando tem vários, apresentar lista numerada e aceitar escolha (`1..N`/`/condominio N`), lembrando a seleção e permitindo troca com `/condominio`. | §5.9, §9.5 | D-73 | Must |
| RF-04 | Encaminhar a pergunta ao Assistente IA (RAG existente) restrita aos documentos indexados do condomínio selecionado, com guardrails, abstenção e indicação resumida das fontes. | §5.9, §5.5, §11 | D-71, D-73, D-79 | Must |
| RF-05 | Responder a comandos básicos: `/ajuda`, `/condominio`, `/desvincular`. | §5.9 | D-72, D-79 | Must |
| RF-06 | Consultas de leitura via WhatsApp: listar/consultar tarefas pendentes do condomínio selecionado e últimos comunicados/atas aprovados (resumo). | §5.9 | D-71 | Should |
| RF-07 | Aplicar limites/rate limit (limites do assistente D-20 por usuário/org + limite de mensagens por número) e registrar consumo em `ai_usage` com origem WhatsApp, sem conteúdo. | §6, §16.4 | D-75, D-76 | Must |
| RF-08 | Persistir links e mensagens trocadas sob RLS, isoladas por usuário/organização/condomínio, e registrar auditoria dos eventos do canal sem conteúdo em metadados. | §5.9, §6 | D-76, D-78 | Must |
| RF-09 | Garantir isolamento multi-tenant em todo o fluxo (vínculo define usuário/org; condomínio precisa pertencer à org; nunca dados de outro condomínio/tenant; cross-tenant negado + auditoria). | §6, §9.2, §9.4, §9.6, §11 | D-77 | Must |
| RF-10 | Exibir na plataforma (Configurações/Perfil) a seção WhatsApp: status do vínculo, gerar código, instruções passo a passo, aviso LGPD/consentimento, desvincular — no design system (mobile-first, acessível). | §5.9, §6 | D-72, D-78 | Must |
| RF-11 | Tratar falhas/indisponibilidade do provedor (Evolution/n8n) ou da IA com registro de falha e mensagem amigável quando cabível, sem travar o fluxo nem expor detalhes. | §6 | D-79 | Must |
| RF-12 | Formatar respostas em texto simples (sem markdown/tabelas), dividir mensagens longas em partes e citar fontes de forma resumida. | §5.9 | D-79 | Must |
| RF-13 | Indicador/uso de WhatsApp na plataforma (ex.: número vinculado e data) e documentação de ajuda (`/ajuda`) e README. | §5.9, §6 | D-71, D-79 | Should |

---

## 4. Requisitos não funcionais (RNF)

| ID | Categoria | Requisito | Prior. |
|---|---|---|---|
| RNF-01 | Segurança/isolamento | Webhook autenticado/assinado, idempotente; vínculo por código temporário; RLS/tenant rigorosos; segredos só no servidor/n8n/Vercel; número não vinculado sem dados/IA. | Must |
| RNF-02 | Privacidade/LGPD | Aviso/consentimento no vínculo; histórico acessível apenas ao próprio usuário/org (RLS); sem conteúdo em logs/auditoria/`ai_usage`; não treinar com dados; PL-09/DPA antes de produção com dados reais. | Must |
| RNF-03 | Desempenho/responsividade | Resposta em tempo aceitável com timeout; processamento assíncrono/idempotente quando necessário; mensagens divididas; UI da seção WhatsApp responsiva. | Must |
| RNF-04 | Erros/disponibilidade | Falhas do provedor/IA tratadas sem perder mensagens; retry/idempotência; mensagem amigável; sem fallback de provedor de IA (D-23). | Must |
| RNF-05 | Escalabilidade/desacoplamento | Camada `WhatsAppProvider` desacoplada; reutilizar RAG/limites/auditoria existentes; preparado para múltiplos usuários/condomínios; pronto para trocar provedor. | Must |
| RNF-06 | Observabilidade | Logs estruturados sem conteúdo; eventos de auditoria; `ai_usage`; Sentry quando configurado (PL-01). | Must |
| RNF-07 | Governança da IA | Mesmos guardrails do assistente (sem inventar, com abstenção, sem dados de outros condomínios, sem ações externas, sem publicar). | Must |
| RNF-08 | UI/UX e acessibilidade | Seção WhatsApp no design system (ADR-015), WCAG 2.1 AA como referência, pt-BR, estados completos. | Must |

---

## 5. Histórias de usuário e critérios de aceite (Gherkin)

> Critérios **provisórios** até aprovação de D-71 a D-82.

### US-01 — Vincular meu WhatsApp à minha conta
**Como** síndico autenticado, **quero** vincular meu número de WhatsApp à minha conta, **para** usar o assistente pelo celular com segurança.
- RF-01, RF-10 · D-72, D-78 · Must
```gherkin
Cenário: Gerar código e vincular
  Dado que estou autenticado na plataforma
  Quando abro Configurações → WhatsApp e gero o código de 6 dígitos
  E envio o código ao número oficial do assistente pelo WhatsApp
  Então meu número fica vinculado à minha conta/organização
  E vejo o status "vinculado" na plataforma

Cenário: Código inválido/expirado
  Dado um código expirado ou incorreto (após 5 tentativas)
  Quando envio a mensagem
  Então o vínculo não é criado e recebo orientação para gerar novo código

Cenário: Número não vinculado
  Dado um número que não está vinculado
  Quando envia mensagem ao assistente
  Então recebo apenas orientação para vincular pela plataforma, sem dados nem IA

Cenário: Desvincular
  Dado que meu número está vinculado
  Quando desvinculo pela plataforma ou envio /desvincular
  Então o vínculo é revogado e novas mensagens recebem apenas orientação
```

### US-02 — Escolher o condomínio no WhatsApp
- RF-03 · D-73 · Must
```gherkin
Cenário: Um condomínio
  Dado que minha organização tem um único condomínio
  Quando envio uma pergunta
  Então o assistente usa automaticamente esse condomínio como contexto

Cenário: Vários condomínios
  Dado que minha organização tem vários condomínios
  Quando envio uma pergunta sem condomínio selecionado
  Então recebo a lista numerada de condomínios e escolho por número ou /condominio N
  E o assistente lembra da escolha na conversa e permite troca com /condominio

Cenário: Condomínio de outra organização
  Dado que tento selecionar condomínio ao qual não tenho autorização
  Então o acesso é negado com mensagem genérica e registra security.access_denied
```

### US-03 — Perguntar ao assistente pelo WhatsApp
- RF-04, RF-05, RF-07, RF-12 · D-71, D-79, D-75 · Must
```gherkin
Cenário: Pergunta com base documental
  Dado que meu número está vinculado e há condomínio selecionado com documentos indexados
  Quando envio uma pergunta em texto
  Então recebo resposta em pt-BR baseada somente nos documentos desse condomínio
  E com indicação resumida da fonte (ex.: "Fonte: Regimento Interno, p. 4")
  E a interação é registrada (mensagens/histórico e ai_usage com origem WhatsApp)

Cenário: Sem base documental
  Dado uma pergunta sem evidência nos documentos do condomínio
  Quando envio a pergunta
  Então recebo que não encontrei informações suficientes, sem inventar conteúdo

Cenário: Limite atingido / falha do provedor
  Dado que atingi o limite do assistente ou o provedor falhou
  Quando envio a pergunta
  Então recebo mensagem clara em pt-BR (limite/indisponibilidade) e posso tentar novamente
```

### US-04 — Consultas de leitura e comandos
- RF-05, RF-06, RF-12 · D-71, D-79 · Should (comandos: Must)
```gherkin
Cenário: Ajuda e comandos
  Dado que meu número está vinculado
  Quando envio /ajuda
  Então recebo a lista do que é possível fazer pelo WhatsApp nesta versão

Cenário: Consultar tarefas pendentes
  Dado que há condomínio selecionado
  Quando peço minhas tarefas pendentes
  Então recebo uma lista resumida das tarefas pendentes/atrasadas do condomínio

Cenário: Tentativa de ação de escrita
  Dado que peço para "criar um comunicado" ou "excluir um documento" pelo WhatsApp
  Então o assistente informa que ações de alteração devem ser feitas na plataforma web
```

### US-05 — Segurança, privacidade e idempotência
- RF-02, RF-08, RF-09, RF-11 · D-74, D-76, D-77, D-78 · Must
```gherkin
Cenário: Webhook falsificado ou duplicado
  Dado um request sem assinatura/segredo válido ou com id de mensagem já processado
  Quando chega ao endpoint
  Então é rejeitado/ignorado sem executar IA e sem resposta duplicada

Cenário: Isolamento de histórico
  Dado o histórico de mensagens de outro usuário/organização
  Quando tento acessá-lo (plataforma/banco)
  Então o acesso é negado (RLS) e auditado

Cenário: Grupo/mídia/desconhecido
  Dado mensagem em grupo, mídia ou número não vinculado
  Então não há processamento de IA; apenas orientação quando aplicável
```

---

## 6. Regras de negócio

| ID | Regra | Decisão |
|---|---|---|
| RN-01 | Somente números vinculados têm acesso ao assistente; vínculo por código temporário gerado na plataforma autenticada (1 número = 1 usuário). | D-72 |
| RN-02 | O condomínio do contexto deve pertencer à organização do usuário; seleção explícita quando houver vários; troca via `/condominio`. | D-73 |
| RN-03 | Respostas usam somente documentos indexados do condomínio selecionado (RAG/guardrails do assistente), com abstenção e fontes resumidas; nunca dados de outro condomínio/tenant. | D-71, D-79 |
| RN-04 | WhatsApp não executa ações de escrita, não publica comunicados e não envia mensagens em massa/notificações. | D-71, D-80 |
| RN-05 | Mensagens do assistente consomem os limites do assistente (D-20) e são registradas em `ai_usage` com origem WhatsApp, sem conteúdo. | D-75 |
| RN-06 | Interações são persistidas sob RLS (usuário/org/condomínio) para histórico; auditoria/log sem conteúdo. | D-76 |
| RN-07 | Webhook idempotente e autenticado; rate limit por número; grupos/mídia/desconhecidos não processados por IA. | D-77 |
| RN-08 | Aviso/consentimento LGPD no vínculo; `/desvincular` revoga o acesso; PL-09 antes de produção com dados reais. | D-78 |
| RN-09 | Provedor desacoplado (Evolution API inicial + n8n); segredos somente em servidor/n8n/Vercel. | D-74, D-81 |

---

## 7. Tratamento de erros e exceções

| ID | Cenário | Comportamento | Prior. |
|---|---|---|---|
| ER-01 | Número não vinculado | Orientação para vincular na plataforma (sem dados/IA) | Must |
| ER-02 | Código inválido/expirado/tentativas excedidas | Mensagem clara; gerar novo código na plataforma | Must |
| ER-03 | Mensagem em grupo/mídia/tipo não suportado | Não processar por IA; orientar quando possível | Must |
| ER-04 | Mensagem vazia/muito longa (>2.000 chars) | Resposta clara; sem chamada ao provedor | Must |
| ER-05 | Sem condomínio selecionado e vários disponíveis | Enviar lista numerada e aguardar escolha | Must |
| ER-06 | Condomínio inválido/de outra organização | Mensagem genérica + `security.access_denied` | Must |
| ER-07 | Limite do assistente/rate limit atingido | Mensagem clara com período/limite; sem chamada ao provedor de IA | Must |
| ER-08 | Falha/timeout do provedor de IA | Mensagem amigável; falha registrada; permitir nova tentativa | Must |
| ER-09 | Falha/idempotência do webhook/provedor WhatsApp | Rejeitar/ignorar duplicado; registrar `whatsapp.provider_failed`; não travar | Must |
| ER-10 | Falha ao persistir mensagem | Não enviar resposta inconsistente; registrar erro e tentar novamente | Must |
| ER-11 | Sessão/segredo do webhook inválido | HTTP 401/403 sem processamento | Must |

---

## 8. Dependências

| ID | Dependência | Situação |
|---|---|---|
| DEP-01 | Incrementos 1–6 e Design System entregues em produção | ✅ |
| DEP-02 | Assistente IA/RAG, limites D-20, auditoria/`ai_usage`, RLS e design system existentes | ✅ reutilizar |
| DEP-03 | **Evolution API** (instância/URL/API key/número dedicado) e **n8n** (workspace/credenciais) | **Pendente — PO/infra (D-81)** |
| DEP-04 | Aprovação de D-71 a D-82 pelo PO | **Pendente** |
| DEP-05 | Novas migrações aditivas via MCP `supabase-condo` (ADR-008): vínculos e mensagens WhatsApp, RLS/grants/RPCs/triggers | Planejamento técnico |
| DEP-06 | Segredos de ambiente (Vercel/n8n): chave do webhook interno, Evolution API key/instância, número oficial — nomes definidos no plano; nunca no repo/chat | Planejamento |
| DEP-07 | PL-09 (LGPD/DPA) antes de produção com dados reais | Adiado (parking lot) |
| DEP-08 | PL-01 Sentry, PL-02/03 CI/E2E etc. | Adiados (parking lot) |

---

## 9. Riscos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| R7-01 | Acesso não autorizado via WhatsApp (número trocado/forjado) | Crítico | Vínculo por código temporário, webhook autenticado, validação de número/tenant, idempotência, auditoria |
| R7-02 | Vazamento de dados entre condomínios/tenants nas respostas | Crítico | RAG restrito ao condomínio selecionado + membership/RLS; matriz T7; logs sem conteúdo |
| R7-03 | Webhook falsificado/replay/duplicidade | Alto | Segredo/assinatura, verificação de origem, idempotência por id de mensagem |
| R7-04 | Abuso/custo (mensagens em massa, loop) | Médio | Rate limit por número + limites D-20; `ai_usage`; teto US$ 50/mês |
| R7-05 | Indisponibilidade Evolution/n8n/IA | Médio | Tratamento de erro, retry/idempotência, mensagem amigável; camada desacoplada |
| R7-06 | LGPD/histórico de mensagens sem política formal | Alto (antes de produção com dados reais) | Aviso/consentimento, RLS, PL-09/DPA antes de dados reais |
| R7-07 | Dependência de infraestrutura não provisionada (Evolution/número/n8n) | Alto (bloqueia homologação real) | D-81: PO/infra provisiona; E1 pode avançar com simulador/mocks |
| R7-08 | Confusão de contexto em múltiplos condomínios | Médio | Lista numerada/`/condominio`, seleção lembrada e exibida nas respostas |
| R7-09 | Mudança de provedor/API do WhatsApp | Médio | Camada desacoplada `WhatsAppProvider` (PRD §5.9) |

---

## 10. Priorização MoSCoW

**Must:** RF-01 a RF-05, RF-07 a RF-12; RNF-01 a RNF-08; US-01 a US-05; ER-01 a ER-11.
**Should:** RF-06 (consultas de leitura: tarefas pendentes/comunicados/atas aprovados), RF-13 (indicador/uso + docs), notificação de boas-vindas no vínculo.
**Could:** ações de escrita via WhatsApp (criar tarefa) em fase futura; preferências de notificação; resumo diário.
**Won't (fora):** envio em massa/broadcast/notificações proativas; grupos; mídia/áudio; criação de conta via WhatsApp; WhatsApp Cloud API oficial/templates Meta; atendimento a moradores/terceiros; portal do morador; IA sobre outros condomínios/conhecimento externo; white-label configurável.

---

## 11. Validação e próximos passos

1. **Product Owner decide D-71 a D-82** — destaques: D-71 (escopo: Assistente + consultas de leitura, sem ações de escrita), D-72 (vínculo por código de 6 dígitos, 1 número = 1 usuário), D-73 (seleção do condomínio: automática com 1, lista numerada/`/condominio` com vários), D-74 (Evolution API + n8n com camada desacoplada), D-75 (só texto; limites do assistente D-20), D-78 (LGPD/consentimento), **D-81 (provisionamento Evolution/número/n8n — bloqueia homologação real)**.
2. Após aprovação explícita: documento vira **v1.0 APPROVED**, registrado em `workspace/approvals/`.
3. Engineer elabora o **planejamento técnico do Incremento 7** (modelo de vínculos/mensagens + RLS/RPCs/triggers, endpoint interno/webhook, adapter Evolution + workflows n8n, comandos/identificação de condomínio, integração ao assistente/limites/auditoria, UI da seção WhatsApp, testes/matriz T7) + ADRs (numeração a partir de ADR-021).
4. Implementação somente após validação do plano e autorização explícita do PO, em entregas pequenas com PR e deploy.
5. Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md`.

---

## 12. Histórico de versões

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 0.1 | 31/12/2026 | Product Manager | Rascunho inicial do Incremento 7 (Integração com WhatsApp — Fase 6) a partir do PRD §5.9/§6/§7/§8/§9/§11/§12.10/§16.7/§16.8; decisões D-71 a D-82 propostas e marcadas como pendentes; inclui seção didática para o usuário final |
