# Requisitos — Gerador de Comunicados

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Módulo:** Gerador de Comunicados
**Fonte exclusiva:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — PRD versão 1.0, status "Documento-base para validação"
**Versão deste documento:** 0.1 — rascunho para validação
**Data:** 28/12/2026
**Responsável:** Product Manager
**Status:** ⛔ **SUBSTITUÍDO** — rascunho consolidado e aprovado em `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 (APPROVED em 30/12/2026; decisões D-25 a D-41). Este arquivo é mantido apenas como histórico das perguntas Q-01 a Q-27.

> **Escopo deste detalhamento:** todo o conteúdo abaixo foi derivado exclusivamente do PRD oficial do Síndico Assistente IA. Nenhum requisito, regra, critério de aceite ou prioridade aqui descrito está aprovado. O que o PRD não especifica foi registrado como pergunta objetiva ao Product Owner (Q-xx) e **não** foi convertido em decisão ou requisito. Nenhum código foi escrito e nenhum arquivo da aplicação foi alterado.

---

## Sumário

1. [O que já está definido no PRD](#1-o-que-já-está-definido-no-prd)
2. [O que ainda não está especificado no PRD — perguntas ao Product Owner](#2-o-que-ainda-não-está-especificado-no-prd--perguntas-ao-product-owner)
3. [Requisitos funcionais (RF)](#3-requisitos-funcionais-rf)
4. [Requisitos não funcionais (RNF)](#4-requisitos-não-funcionais-rnf)
5. [Histórias de usuário e critérios de aceite](#5-histórias-de-usuário-e-critérios-de-aceite)
6. [Regras de negócio](#6-regras-de-negócio)
7. [Tratamento de erros e exceções](#7-tratamento-de-erros-e-exceções)
8. [Dependências técnicas](#8-dependências-técnicas)
9. [Riscos](#9-riscos)
10. [Priorização MoSCoW](#10-priorização-moscow)
11. [Próximos passos e validação](#11-próximos-passos-e-validação)

---

## 1. O que já está definido no PRD

### 1.1 Escopo funcional explícito do Gerador de Comunicados (PRD §5.6)

O PRD define, para o Gerador de Comunicados:

- O síndico poderá solicitar a criação de comunicados **utilizando linguagem natural**.
- Exemplos de comunicados citados: avisos de manutenção, comunicados sobre obras, informações sobre interrupção de serviços, avisos sobre regras de convivência, comunicados sobre eventos e orientações aos moradores.
- Requisitos explícitos:
  - seleção do condomínio;
  - identificação do assunto;
  - geração de texto por IA;
  - possibilidade de edição;
  - possibilidade de gerar uma nova versão;
  - histórico dos comunicados.
- O conteúdo deverá ser **revisado e aprovado pelo síndico antes de qualquer publicação ou envio**.

### 1.2 Definições do PRD que impactam o módulo

| Tema | O que o PRD define | Origem |
|---|---|---|
| Público-alvo e acesso | Usuário principal é o síndico profissional. **Restrição do MVP:** moradores, conselheiros, funcionários e fornecedores não terão contas ou acesso direto à plataforma. | §3 |
| Cadastro e autenticação | Cadastro de síndicos, autenticação segura, recuperação de senha, gerenciamento de perfil, associação do usuário a uma organização e administração de múltiplos condomínios. | §5.1 |
| Gestão de condomínios | Cadastrar, editar, consultar condomínios e acessar informações individualizadas, mantendo documentos e dados separados por condomínio. | §5.2 |
| White-label | Cada síndico terá identidade visual própria (nome ou identificação profissional, logotipo, cores principais), aplicada à experiência do usuário e compartilhável entre condomínios da mesma organização, configurável sem desenvolvimento individualizado. | §5.3, §9.3 |
| Gestão documental | Upload, associação a condomínio, armazenamento seguro, indexação para consulta por IA, consulta, controle de acesso, exclusão/substituição conforme permissões. Formatos e limites de upload serão definidos no detalhamento técnico. | §5.4 |
| Assistente de IA | Interface conversacional com perguntas e respostas em linguagem natural, consulta a documentos, respostas fundamentadas, indicação de fontes quando possível, identificação de ausência de informação, separação de contexto entre condomínios e histórico de conversas. O assistente não deve inventar informações nem apresentar interpretações como determinações legais. | §5.5 |
| Integração com WhatsApp | O assistente deverá estar disponível também pelo WhatsApp, com recebimento de mensagens, identificação do síndico, identificação do condomínio quando necessário, consulta a informações autorizadas, respostas com IA, interação com funcionalidades disponíveis na plataforma e registro de interações relevantes. Tecnologia inicialmente prevista: Evolution API, com orquestração por n8n, em camada desacoplada. | §5.9 |
| Segurança | Autenticação segura; autorização por usuário e organização; isolamento rigoroso dos dados entre organizações; Row Level Security (RLS) no Supabase; proteção de arquivos, credenciais e segredos; registro de eventos relevantes; prevenção contra acesso indevido entre condomínios. | §6 |
| Privacidade e LGPD | Coleta mínima de dados; finalidades claras; controle de acesso; política de retenção e exclusão; tratamento adequado de dados pessoais; transparência sobre utilização de IA; registro de consentimentos quando aplicável. | §6 |
| Desempenho | Interface responsiva; experiência adequada em dispositivos móveis; consultas eficientes; processamento assíncrono para tarefas demoradas; tratamento de erros e indisponibilidade de serviços externos. | §6 |
| Escalabilidade | Arquitetura preparada para múltiplos síndicos e condomínios; separação lógica dos dados; serviços desacoplados; possibilidade de incluir novas funcionalidades sem reconstruir a plataforma. | §6 |
| Observabilidade | Logs de aplicação; monitoramento de erros; registro de consumo de IA; acompanhamento de integrações; indicadores de disponibilidade e utilização. | §6 |
| Arquitetura de referência | Next.js, React, TypeScript; Tailwind CSS e shadcn/ui; Supabase (PostgreSQL, Auth, Storage, RLS, pgvector); API de modelos de IA; n8n; Evolution API; Vercel; Sentry; Git/GitHub. Alterações devem ser justificadas e documentadas pelo responsável técnico. | §7 |
| Modelo de dados conceitual | Entidades inicialmente previstas incluem `organizations`, `users`, `organization_members`, `condominiums`, `announcements`, `audit_logs`, `ai_usage`, entre outras. Relacionamentos, campos, restrições e políticas de segurança serão detalhados na arquitetura técnica. | §8 |
| Regras de negócio | Síndico pode administrar vários condomínios; dados isolados por condomínio; identidade visual compartilhável; acesso somente a dados autorizados; respeito ao condomínio selecionado; IA não consulta documentos de outros condomínios sem autorização; comunicados e atas revisados pelo síndico; IA não cria decisões ou informações factuais inexistentes; plataforma gratuita no modelo inicial; uso não condicionado à contratação de seguros. | §9 |
| Governança da IA | A IA deverá respeitar permissões; usar somente informações acessíveis ao usuário; diferenciar fatos documentados de sugestões; informar quando não encontrar resposta; evitar conclusões jurídicas definitivas; não executar ações externas sem autorização; não publicar comunicados automaticamente; não expor dados de outros condomínios. | §11 |
| Critérios de qualidade e aceite | O MVP só será apto para piloto quando, entre outros critérios gerais, o síndico conseguir gerar e editar comunicados; os dados estiverem isolados; a identidade visual for aplicada; testes de segurança e isolamento multi-tenant forem aprovados; requisitos de LGPD contemplados; erros e eventos relevantes monitorados. | §12 |
| Roadmap indicativo | O Gerador de Comunicados está previsto na Fase 4; a integração com WhatsApp na Fase 6. A sequência e os prazos serão detalhados após validação técnica e priorização. | §13 |
| Validação e piloto | O primeiro piloto envolverá um grupo controlado de síndicos profissionais; indicadores iniciais incluem comunicados e atas gerados, entre outros. Metas de negócio serão definidas e aprovadas separadamente. | §14 |
| Governança de desenvolvimento | Fluxo obrigatório: PO apresenta necessidade → PM detalha requisitos, histórias e critérios → PO revisa e aprova → Engineer analisa arquitetura e implementa/testa → PO valida entrega. Nenhum requisito é aprovado sem autorização explícita do PO; nenhuma funcionalidade é implementada sem requisitos aprovados. | §15 |
| Fora do escopo do MVP | Portal/app para moradores; contas para fornecedores; gestão financeira completa; emissão automática de boletos; controle bancário; folha de pagamento; cotação/contratação automática de seguros; envio indiscriminado de mensagens em massa; marketplace de fornecedores; aplicativo nativo Android/iOS. | §10 |
| Pontos pendentes gerais | Limites de armazenamento; formatos/tamanho de documentos; provedores/modelos de IA; limites de utilização gratuita; retenção de conversas; exclusão de documentos/contas; vinculação/autenticação do WhatsApp; identificação do condomínio em conversas; permissões administrativas e suporte; personalização white-label; custos/limites de consumo; indicadores/metas do piloto. | §16 |

### 1.3 Limite do que está definido para o módulo

O PRD define o **que** o Gerador de Comunicados deve permitir (solicitação em linguagem natural, seleção do condomínio, identificação do assunto, geração por IA, edição, nova versão, histórico e revisão/aprovação antes de publicação ou envio), mas **não especifica** a maioria dos comportamentos de interface, formato, regras de versão, limites, papéis, canais de saída, políticas de dados e tratamento de erros. Esses pontos estão na Seção 2 como perguntas ao Product Owner e **não** foram transformados em requisitos.

---

## 2. O que ainda não está especificado no PRD — perguntas ao Product Owner

Cada ponto não definido recebe uma pergunta objetiva. Nenhuma resposta foi presumida.

### 2.1 Escopo e experiência do usuário

| ID | Ponto não especificado no PRD | Pergunta objetiva ao Product Owner | Impacto no detalhamento |
|---|---|---|---|
| Q-01 | O PRD exige revisão e aprovação do síndico antes de "qualquer publicação ou envio" (§5.6), mas não define se o módulo publica ou envia comunicados nem por quais canais. | O Gerador de Comunicados do MVP deve apenas gerar, editar, aprovar e manter histórico, ou também deve publicar/enviar o comunicado? Se também deve publicar/enviar, por quais canais e para quais destinatários? | Define se existem requisitos de publicação/envio e integrações de canal; sem resposta, publicação/envio não integra os requisitos deste documento. |
| Q-02 | O PRD diz que a solicitação será "utilizando linguagem natural" (§5.6), mas não detalha o formato de entrada. | A solicitação será feita em um único campo de texto livre, em formato de conversa ou por formulário? Pode incluir áudio ou imagem? | Afeta a interface, a validação de entrada e a integração com IA. |
| Q-03 | O PRD exige "identificação do assunto" (§5.6) e cita exemplos, mas não define se a identificação é automática ou informada pelo síndico nem se os exemplos formam um catálogo fechado. | A identificação do assunto deve ser automática pela IA, informada pelo síndico ou confirmada por ele? Os seis assuntos citados no PRD são apenas exemplos ou compõem uma lista fechada de tipos de comunicado? | Define o fluxo de criação e a necessidade de catálogo/taxonomia. |
| Q-04 | O PRD exige "seleção do condomínio" (§5.6) e respeito ao contexto selecionado (§9.5), mas não detalha como a seleção ocorre. | A seleção do condomínio deve ser obrigatória antes da geração? O sistema pode inferir ou sugerir o condomínio, ou deve sempre exigir escolha explícita do síndico? | Define validação de entrada, comportamento em caso de omissão e critérios de aceite. |
| Q-10 | O PRD exige revisão/aprovação antes de publicação ou envio (§5.6), mas não especifica o que o módulo oferece após a aprovação nem em que formato o comunicado fica disponível. | Após a aprovação, o que o módulo deve disponibilizar: visualização do texto, cópia, download, PDF, DOCX ou outro formato? Há necessidade de exportação ou impressão? | Define requisitos de saída e dependências técnicas. |
| Q-11 | O PRD define white-label aplicado à experiência do usuário (§5.3) e regras de personalização estão pendentes (§16.10), mas não diz se isso se aplica ao conteúdo/arquivo do comunicado. | A identidade visual white-label deve ser aplicada apenas à interface do Gerador de Comunicados ou também ao conteúdo/arquivo gerado? O comunicado deve usar a identidade do síndico, a do condomínio ou ambas? Quais são as regras de personalização? | Define o alcance do white-label no módulo e eventuais formatos de saída. |
| Q-12 | O PRD prevê integração com WhatsApp (§5.9) e o roadmap indica a integração na Fase 6, após o Gerador de Comunicados na Fase 4 (§13), mas não é explícito se o gerador precisa funcionar via WhatsApp no MVP. | O Gerador de Comunicados deve estar acessível pelo WhatsApp já no MVP, ou a integração com WhatsApp se limita às funcionalidades então disponíveis na Fase 6 do roadmap? | Define se há dependência de Evolution API/n8n no escopo do MVP do módulo. |
| Q-13 | O PRD não menciona anexos, imagens ou áudio no Gerador de Comunicados. | A solicitação ou o comunicado podem incluir anexos, imagens ou áudio? Se sim, quais formatos e limites? | Define se há requisitos de upload/armazenamento e dependência de Supabase Storage. |

### 2.2 Conteúdo, IA e edição

| ID | Ponto não especificado no PRD | Pergunta objetiva ao Product Owner | Impacto no detalhamento |
|---|---|---|---|
| Q-05 | O PRD define gestão documental e consulta por IA para o assistente (§5.4, §5.5), mas não especifica se o Gerador de Comunicados usa documentos do condomínio como contexto. | A geração de comunicados pode ou deve usar documentos cadastrados no condomínio como contexto, ou deve considerar apenas a solicitação em linguagem natural do síndico? | Define dependência de indexação/RAG (pgvector), regras de consulta e isolamento de contexto. |
| Q-06 | O PRD não detalha a estrutura do comunicado, campos editáveis, limites, idioma ou tom de voz. | Quais campos compõem o comunicado (título, corpo, assunto, outros) e quais são editáveis? Há limite de tamanho, idioma obrigatório e regras de tom/estilo? O síndico poderá escolher o tom? | Define modelo de dados, editor, validações e critérios de aceite. |
| Q-07 | O PRD exige "possibilidade de gerar uma nova versão" e "histórico dos comunicados" (§5.6), mas não define o que é uma versão nem como o histórico de versões funciona. | O que caracteriza "gerar uma nova versão": regerar pela IA, editar manualmente ou ambos? Versões anteriores devem ser preservadas e consultáveis? Há limite de versões por comunicado? | Define regras de versionamento, armazenamento e interface de histórico. |
| Q-14 | Limites de utilização gratuita e custos operacionais/limites de consumo estão pendentes no PRD (§16.4, §16.11). | Quais são os limites de utilização gratuita e de consumo de IA por síndico/condomínio no Gerador de Comunicados? O que deve acontecer ao atingir o limite? | Define regras de uso, tratamento de excedente e requisitos de quotas/limites. |
| Q-15 | Provedores e modelos de IA em produção estão pendentes (§16.3). | Quais provedores e modelos de IA serão usados em produção e há necessidade de fallback ou plano de contingência? | Define integração, contrato, custo, disponibilidade e estratégia de resiliência. |
| Q-19 | O PRD determina que a IA evite conclusões jurídicas definitivas (§11), mas não detalha tratamento de temas sensíveis no gerador. | O gerador deve bloquear, alertar ou apenas deixar sob revisão do síndico pedidos sobre temas jurídicos, financeiros, multas, conflitos ou outros? Quais temas exigem tratamento especial? | Define regras de conteúdo, alertas e critérios de aceite. |
| Q-20 | O PRD exige LGPD e tratamento adequado de dados pessoais (§6), mas não define se o comunicado pode conter dados pessoais. | O comunicado pode conter dados pessoais (nomes, unidades, documentos etc.)? Quais restrições, avisos ou anonimizações são exigidos? | Define regras de conteúdo e requisitos de privacidade. |
| Q-21 | O PRD exige que a IA informe quando não encontrar informações suficientes (§5.5, §11), mas não define como isso é apresentado ao usuário no gerador. | Como o sistema deve apresentar ao síndico a ausência ou insuficiência de informações na geração do comunicado? O síndico pode complementar a solicitação no mesmo fluxo? | Define UX, mensagens e fluxo de exceção. |
| Q-26 | A arquitetura de referência inclui n8n (§7) e a integração WhatsApp prevê orquestração por n8n (§5.9), mas não está definido se a geração de comunicados usa n8n. | A geração de comunicados será orquestrada pelo n8n ou chamada diretamente pela aplicação? | Define dependência técnica e desenho de integração (validar também com o responsável técnico). |

### 2.3 Aprovação, histórico e ciclo de vida

| ID | Ponto não especificado no PRD | Pergunta objetiva ao Product Owner | Impacto no detalhamento |
|---|---|---|---|
| Q-08 | O PRD exige "histórico dos comunicados" (§5.6), mas não define informações exibidas, filtros, ordenação nem política de retenção/exclusão de comunicados. | Quais informações, filtros e ordenação o histórico de comunicados deve oferecer? Qual é o prazo de retenção e a política de exclusão dos comunicados? | Define modelo de dados, telas, consultas e requisitos de retenção. |
| Q-09 | O PRD exige revisão e aprovação do síndico antes de publicação ou envio (§5.6, §9.7), mas não define o mecanismo, os estados, quem aprova nem o que ocorre após edição. | O que caracteriza a revisão e a aprovação do síndico? Deve existir estado explícito do comunicado e registro de autor/data? Outros usuários da organização podem revisar ou aprovar? Um comunicado já aprovado pode ser editado, e isso exige nova aprovação? | Define estados, permissões, histórico de aprovação e critérios de aceite. |
| Q-24 | O PRD prevê política de retenção e exclusão (§6) e cita retenção de conversas e exclusão de documentos/contas (§16.5, §16.6), mas não define retenção/exclusão de comunicados, versões, logs e consumo de IA. | Qual é a política de retenção e exclusão de comunicados, versões, logs e dados de consumo de IA, inclusive quando da exclusão de uma conta ou de um condomínio? | Define regras de ciclo de vida dos dados e requisitos de LGPD/armazenamento. |
| Q-27 | O PRD permite organização com usuários e múltiplos condomínios (§5.1, §9.1), mas não define regras para edição simultânea do mesmo comunicado. | Se mais de um usuário autorizado puder acessar o mesmo comunicado, quais regras devem valer para edição simultânea e aprovação? | Define comportamento de concorrência e integridade do conteúdo. |

### 2.4 Segurança, permissões e operação

| ID | Ponto não especificado no PRD | Pergunta objetiva ao Product Owner | Impacto no detalhamento |
|---|---|---|---|
| Q-16 | O PRD cita perfis de usuário, associação a organização e permissões administrativas pendentes (§5.1, §16.9), mas não detalha papéis e permissões para o gerador. | Quais perfis de usuário existem na organização e quais podem criar, editar, revisar/aprovar e consultar comunicados? Que permissões o suporte terá? | Define matriz de autorização e critérios de aceite de acesso. |
| Q-17 | O PRD exige "registro de eventos relevantes" e observabilidade (§6) e prevê `audit_logs` e `ai_usage` (§8), mas não detalha quais eventos do gerador devem ser registrados. | Quais eventos do Gerador de Comunicados devem ser registrados em `audit_logs` e quais logs/indicadores específicos devem ser monitorados? | Define escopo de auditoria, logs e monitoramento. |
| Q-18 | O PRD exige tratamento de erros e indisponibilidade de serviços externos (§6), mas não define o comportamento esperado em falhas de IA. | Quando a API de IA falhar, exceder o tempo ou retornar conteúdo inválido, o que o sistema deve exibir e permitir (por exemplo: preservar a solicitação, tentar novamente, usar fallback)? | Define tratamento de erros, mensagens e critérios de aceite. |

### 2.5 Qualidade e piloto

| ID | Ponto não especificado no PRD | Pergunta objetiva ao Product Owner | Impacto no detalhamento |
|---|---|---|---|
| Q-22 | O PRD exige interface responsiva e experiência adequada em dispositivos móveis (§6), mas não define requisitos formais de acessibilidade. | Há requisito formal de acessibilidade (por exemplo, nível WCAG) para a interface do Gerador de Comunicados? | Define requisitos não funcionais e critérios de verificação. |
| Q-23 | O PRD não estabelece metas numéricas de desempenho, disponibilidade, escalabilidade ou tempo de resposta. | Quais metas mensuráveis de desempenho, disponibilidade, escalabilidade e tempo de resposta são exigidas para o Gerador de Comunicados? | Permite transformar os RNFs qualitativos em critérios verificáveis. |
| Q-25 | O PRD define indicadores iniciais do piloto (§14), incluindo comunicados e atas gerados, mas as metas definitivas ficam pendentes (§16.12). | Quais indicadores e metas definitivos do piloto se aplicam especificamente ao Gerador de Comunicados? | Define critérios de sucesso e validação do piloto. |

---

## 3. Requisitos funcionais (RF)

> Todos os requisitos abaixo derivam do PRD e permanecem **não aprovados**. Itens não definidos no PRD não foram incluídos como requisito; quando o comportamento depende de decisão do Product Owner, há referência à pergunta correspondente (Q-xx).

| ID | Requisito funcional | Origem no PRD | Perguntas relacionadas | Prioridade |
|---|---|---|---|---|
| RF-01 | Restringir o acesso ao Gerador de Comunicados a usuários autenticados e autorizados da plataforma, vinculados à organização/condomínio, respeitando as permissões definidas. No MVP, moradores, conselheiros, funcionários e fornecedores não terão contas nem acesso direto à plataforma. | §3, §5.1, §9.4 | Q-16 | Must |
| RF-02 | Disponibilizar a seleção do condomínio e manter o comunicado vinculado ao condomínio selecionado, respeitando o contexto escolhido. | §5.6, §9.5 | Q-04 | Must |
| RF-03 | Garantir que comunicados e dados associados permaneçam isolados por condomínio/organização e que o usuário só acesse dados para os quais tenha autorização; impedir a consulta a documentos de outros condomínios sem autorização. | §5.2, §6, §9.2, §9.4, §9.6, §11 | Q-16 | Must |
| RF-04 | Aplicar à experiência do usuário do Gerador de Comunicados a identidade visual white-label configurada, de forma configurável sem desenvolvimento individualizado e compartilhável entre condomínios da mesma organização. | §5.3, §9.3 | Q-11 | Must |
| RF-05 | Permitir que o síndico solicite a criação de comunicados utilizando linguagem natural, contemplando os assuntos exemplificados no PRD: avisos de manutenção, comunicados sobre obras, informações sobre interrupção de serviços, avisos sobre regras de convivência, comunicados sobre eventos e orientações aos moradores. | §5.6 | Q-02, Q-03 | Must |
| RF-06 | Disponibilizar a identificação do assunto do comunicado, conforme o mecanismo que vier a ser definido pelo Product Owner, e associá-la ao comunicado. | §5.6 | Q-03 | Must |
| RF-07 | Gerar o texto do comunicado por IA a partir da solicitação em linguagem natural, no contexto do condomínio selecionado. | §5.6, §9.5 | Q-02, Q-05, Q-06, Q-15 | Must |
| RF-08 | Assegurar que a geração observe a governança da IA: não inventar informações nem criar decisões ou informações factuais inexistentes; distinguir fatos documentados de sugestões; informar quando não houver informações suficientes; evitar conclusões jurídicas definitivas. | §5.5, §9.8, §11 | Q-19, Q-21 | Must |
| RF-09 | Permitir gerar uma nova versão do comunicado. | §5.6 | Q-07 | Must |
| RF-10 | Permitir a edição do comunicado gerado. | §5.6 | Q-06, Q-07 | Must |
| RF-11 | Disponibilizar a revisão do conteúdo pelo síndico e registrar sua aprovação, de modo que nenhum comunicado seja considerado publicado ou enviado sem essa revisão e aprovação. | §5.6, §9.7, §11 | Q-01, Q-09, Q-16 | Must |
| RF-12 | Disponibilizar o histórico dos comunicados, acessível conforme permissões e vinculado ao condomínio. | §5.6, §8, §9.2, §9.4 | Q-08, Q-24 | Must |
| RF-13 | Impedir que a IA aprove, publique comunicados automaticamente ou execute ações externas sem autorização. | §9.7, §11 | Q-01, Q-09 | Must |

**Observação de escopo:** não foi criado requisito funcional de publicação ou envio de comunicados porque o PRD não especifica essa funcionalidade no Gerador de Comunicados; ele apenas condiciona qualquer publicação ou envio à revisão e aprovação do síndico (§5.6, §9.7, §11). Essa definição está registrada em Q-01.

---

## 4. Requisitos não funcionais (RNF)

> Os RNFs abaixo reproduzem requisitos do PRD aplicáveis ao módulo. O PRD não define metas numéricas; onde necessário, há indicação da pergunta ao Product Owner (Q-xx). Nenhum valor foi inventado.

| ID | Categoria | Requisito não funcional | Origem no PRD | Verificação / ponto pendente | Prioridade |
|---|---|---|---|---|---|
| RNF-01 | Segurança e isolamento multi-tenant | Garantir autenticação segura, autorização por usuário e organização, isolamento rigoroso dos dados entre organizações, Row Level Security (RLS) no Supabase, proteção de arquivos, credenciais e segredos, registro de eventos relevantes e prevenção contra acesso indevido entre condomínios. | §6 Segurança, §11 | Testes de segurança e isolamento multi-tenant aprovados (§12.12); matriz de permissões Q-16; eventos auditados Q-17. | Must |
| RNF-02 | Privacidade e LGPD | Assegurar coleta mínima de dados, finalidades claras, controle de acesso, política de retenção e exclusão, tratamento adequado de dados pessoais, transparência sobre utilização de IA e registro de consentimentos quando aplicável. | §6 Privacidade e LGPD, §16.5, §16.6 | Requisitos de LGPD contemplados (§12.13); dados pessoais em comunicados Q-20; política de retenção/exclusão Q-24. | Must |
| RNF-03 | Desempenho e responsividade | Oferecer interface responsiva e experiência adequada em dispositivos móveis, consultas eficientes e processamento assíncrono para tarefas demoradas. | §6 Desempenho | Verificação em dispositivos móveis e uso de processamento assíncrono para tarefas demoradas; metas numéricas Q-23. | Must |
| RNF-04 | Tratamento de erros e disponibilidade | Tratar erros e indisponibilidade de serviços externos. | §6 Desempenho | Cenários de indisponibilidade testados; comportamento detalhado pendente de Q-18. | Must |
| RNF-05 | Escalabilidade e desacoplamento | Manter arquitetura preparada para múltiplos síndicos e condomínios, com separação lógica dos dados, serviços desacoplados e possibilidade de incluir novas funcionalidades sem reconstruir a plataforma. | §6 Escalabilidade | Revisão de arquitetura; metas de escala Q-23; orquestração Q-26. | Must |
| RNF-06 | Observabilidade | Disponibilizar logs de aplicação, monitoramento de erros, registro de consumo de IA, acompanhamento de integrações e indicadores de disponibilidade e utilização. | §6 Observabilidade, §7, §8 | Monitoramento configurado (Sentry previsto em §7); indicadores e eventos específicos Q-17; metas do piloto Q-25. | Must |
| RNF-07 | Governança e segurança da IA | A IA deve respeitar permissões do usuário, utilizar somente informações às quais o usuário tenha acesso, diferenciar fatos documentados de sugestões, informar quando não encontrar resposta, evitar conclusões jurídicas definitivas, não executar ações externas sem autorização, não publicar comunicados automaticamente e não expor dados de outros condomínios. | §11, §9.8 | Testes de governança da IA e revisão de critérios de aceite; temas sensíveis Q-19; apresentação de informação insuficiente Q-21. | Must |
| RNF-08 | Auditoria e registros | Registrar eventos relevantes e manter registros de auditoria e de consumo de IA, conforme entidades `audit_logs` e `ai_usage` inicialmente previstas. | §6 Segurança/Observabilidade, §8 | Eventos e indicadores específicos do gerador Q-17; retenção de logs Q-24. | Must |
| RNF-09 | Configurabilidade de white-label | Permitir que a identidade visual do síndico seja configurada e aplicada à experiência do usuário do gerador sem desenvolvimento individualizado, podendo ser compartilhada entre condomínios da mesma organização. | §5.3, §9.3 | Identidade visual aplicada corretamente (§12.11); regras de personalização e alcance no comunicado Q-11. | Must |

---

## 5. Histórias de usuário e critérios de aceite

> Todas as histórias derivam dos requisitos funcionais e das regras do PRD. Os critérios usam o formato **Given/When/Then** (Dado/Quando/Então). Onde a verificação depende de detalhe não definido no PRD, o critério referencia a pergunta ao Product Owner (Q-xx) e não presume a decisão.

### US-01 — Acessar o gerador com condomínio selecionado e isolamento de dados
**Como** síndico profissional, **quero** acessar o Gerador de Comunicados no contexto de um condomínio selecionado e ter meus dados isolados, **para** produzir comunicados apenas com dados e permissões do condomínio correto.

- **Requisitos relacionados:** RF-01, RF-02, RF-03
- **Prioridade:** Must

```gherkin
Cenário: Acesso com condomínio selecionado
  Dado que o usuário está autenticado e autorizado
  E existe um condomínio selecionado
  Quando o usuário acessa o Gerador de Comunicados
  Então o sistema mantém o condomínio selecionado como contexto do gerador
  E os comunicados exibidos e criados ficam vinculados a esse condomínio

Cenário: Isolamento entre condomínios
  Dado que existe um comunicado vinculado ao Condomínio A
  E o usuário está autorizado apenas para o Condomínio B
  Quando o usuário tenta acessar o comunicado do Condomínio A
  Então o sistema nega o acesso e não exibe o conteúdo

Cenário: Restrição de acesso no MVP
  Dado um morador, conselheiro, funcionário ou fornecedor no MVP
  Quando tenta acessar a plataforma
  Então ele não possui conta nem acesso direto ao Gerador de Comunicados

Cenário: Ação sem permissão
  Dado um usuário autenticado sem permissão para criar ou consultar comunicados
  Quando tenta realizar essa ação
  Então o sistema não permite a operação
  E respeita a matriz de permissões a ser definida pelo Product Owner (Q-16)
```

### US-02 — Visualizar o gerador com a identidade visual configurada
**Como** síndico profissional, **quero** que a interface do Gerador de Comunicados use minha identidade visual configurada, **para** que a experiência reflita minha marca profissional e possa ser compartilhada entre meus condomínios.

- **Requisitos relacionados:** RF-04, RNF-09
- **Prioridade:** Must

```gherkin
Cenário: Aplicação da identidade visual configurada
  Dado que a identidade visual do síndico foi configurada com nome ou identificação profissional, logotipo e cores principais
  Quando o Gerador de Comunicados é exibido
  Então a experiência do usuário utiliza a identidade visual configurada

Cenário: Compartilhamento entre condomínios da mesma organização
  Dado que o síndico optou por compartilhar a mesma identidade visual entre condomínios de uma mesma organização
  Quando acessa o Gerador de Comunicados em um desses condomínios
  Então a identidade visual compartilhada é aplicada

Cenário: Configuração sem desenvolvimento individualizado
  Dado que a identidade visual foi configurada sem desenvolvimento individualizado
  Quando o Gerador de Comunicados é exibido
  Então os elementos configurados são aplicados conforme as regras de personalização a serem definidas pelo Product Owner (Q-11)
```

### US-03 — Solicitar comunicado em linguagem natural
**Como** síndico profissional, **quero** solicitar a criação de comunicados utilizando linguagem natural, **para** gerar textos sobre os assuntos do meu condomínio sem redigir do zero.

- **Requisitos relacionados:** RF-05, RF-06
- **Prioridade:** Must

```gherkin
Cenário: Solicitação em linguagem natural
  Dado que há um condomínio selecionado
  Quando o síndico informa uma solicitação de criação de comunicado utilizando linguagem natural
  Então o sistema recebe a solicitação
  E a mantém vinculada ao condomínio selecionado

Cenário: Assuntos exemplificados no PRD
  Dado que há um condomínio selecionado
  Quando o síndico solicita a criação de comunicado sobre aviso de manutenção, comunicado sobre obras, informação sobre interrupção de serviços, aviso sobre regras de convivência, comunicado sobre eventos ou orientação aos moradores
  Então o sistema permite a solicitação e a geração correspondente

Cenário: Identificação do assunto
  Dado que uma solicitação de comunicado foi recebida
  Quando o sistema processa a solicitação
  Então o assunto identificado é associado ao comunicado
  E o mecanismo de identificação segue a definição do Product Owner (Q-03)
```

### US-04 — Gerar texto por IA sem inventar informações
**Como** síndico profissional, **quero** que o sistema gere o texto do comunicado por IA com base na minha solicitação e no contexto do condomínio, **para** obter uma minuta profissional sem informações inventadas.

- **Requisitos relacionados:** RF-07, RF-08, RF-13
- **Prioridade:** Must

```gherkin
Cenário: Geração de texto por IA
  Dado que há um condomínio selecionado
  E existe uma solicitação de comunicado em linguagem natural
  Quando o sistema gera o texto do comunicado
  Então o texto é gerado por IA
  E fica associado ao condomínio selecionado e à solicitação

Cenário: Isolamento de contexto na geração
  Dado que existem dados ou documentos de outro condomínio
  Quando o texto do comunicado é gerado para o condomínio selecionado
  Então a geração não consulta nem expõe dados de outros condomínios sem autorização

Cenário: Informação insuficiente
  Dado que a solicitação não contém informações suficientes para o comunicado
  Quando o texto é gerado
  Então a IA informa a ausência ou insuficiência de informação
  E não cria informação factual inexistente

Cenário: Proteção contra decisões e fatos inexistentes
  Dado que a solicitação não contém determinada decisão ou informação factual
  Quando o texto é gerado
  Então a IA não cria decisões ou informações factuais inexistentes

Cenário: Distinção entre fatos e sugestões
  Dado que a IA apresente conteúdo documentado e conteúdo sugerido
  Quando o conteúdo é exibido ao síndico
  Então fatos documentados são diferenciados de sugestões

Cenário: Evitar conclusões jurídicas definitivas
  Dado que a solicitação envolva tema jurídico
  Quando o texto é gerado
  Então a IA evita apresentar conclusões jurídicas definitivas

Cenário: Indisponibilidade do serviço de IA
  Dado que o serviço de IA está indisponível, excede o tempo ou retorna conteúdo inválido
  Quando o síndico solicita a geração
  Então o sistema trata o erro e a indisponibilidade do serviço externo
  E não trata o comunicado como aprovado nem como publicado automaticamente
  E o comportamento específico de mensagem, nova tentativa e preservação da solicitação segue a definição do Product Owner (Q-18)
```

### US-05 — Editar o comunicado gerado
**Como** síndico profissional, **quero** editar o comunicado gerado, **para** ajustar o conteúdo antes da revisão e aprovação.

- **Requisitos relacionados:** RF-10
- **Prioridade:** Must

```gherkin
Cenário: Edição do comunicado
  Dado que existe um comunicado gerado
  Quando o síndico edita o comunicado
  Então o sistema permite a edição
  E mantém o comunicado editado associado ao mesmo condomínio

Cenário: Edição não equivale a aprovação
  Dado que o síndico editou o comunicado
  E não realizou a aprovação explícita prevista no PRD
  Quando se verifica a situação do comunicado
  Então o comunicado não é considerado aprovado pelo síndico
```

### US-06 — Gerar uma nova versão do comunicado
**Como** síndico profissional, **quero** gerar uma nova versão do comunicado, **para** obter uma alternativa de texto para o mesmo comunicado.

- **Requisitos relacionados:** RF-09
- **Prioridade:** Must

```gherkin
Cenário: Geração de nova versão
  Dado que existe um comunicado gerado no condomínio selecionado
  Quando o síndico solicita uma nova versão do comunicado
  Então o sistema gera uma nova versão do texto por IA associada ao mesmo comunicado e condomínio
  E as regras de preservação e consulta de versões anteriores seguem a definição do Product Owner (Q-07)

Cenário: Nova versão no contexto correto
  Dado que há um condomínio selecionado
  Quando uma nova versão é gerada
  Então ela utiliza o contexto do condomínio selecionado
  E não utiliza dados de outros condomínios sem autorização
```

### US-07 — Revisar e aprovar o comunicado
**Como** síndico profissional, **quero** revisar o conteúdo e aprová-lo explicitamente, **para** garantir que nenhum comunicado seja publicado ou enviado sem minha revisão e aprovação.

- **Requisitos relacionados:** RF-11, RF-13
- **Prioridade:** Must

```gherkin
Cenário: Revisão e aprovação pelo síndico
  Dado que existe um comunicado gerado ou editado
  Quando o síndico realiza a revisão e aprova explicitamente o comunicado
  Então o sistema registra a aprovação do síndico associada ao comunicado
  E a forma de registro e os estados seguem a definição do Product Owner (Q-09)

Cenário: Comunicado sem aprovação não está apto a publicação ou envio
  Dado que o comunicado não foi revisado e aprovado pelo síndico
  Quando se avalia sua situação para publicação ou envio
  Então o comunicado não é considerado apto para publicação ou envio

Cenário: IA não aprova em nome do síndico
  Dado que o texto foi gerado pela IA
  E não houve revisão e aprovação do síndico
  Quando se verifica a situação do comunicado
  Então o comunicado não é considerado aprovado
```

### US-08 — Consultar o histórico de comunicados
**Como** síndico profissional, **quero** consultar o histórico dos comunicados do condomínio, **para** recuperar conteúdos já criados e acompanhar o que foi produzido.

- **Requisitos relacionados:** RF-12
- **Prioridade:** Must

```gherkin
Cenário: Consulta do histórico por condomínio
  Dado que há um condomínio selecionado
  E existem comunicados vinculados a ele
  Quando o síndico consulta o histórico de comunicados
  Então o sistema exibe os comunicados vinculados ao condomínio selecionado
  E respeita as permissões de acesso do usuário

Cenário: Isolamento do histórico
  Dado que existem comunicados vinculados a outro condomínio
  Quando o síndico consulta o histórico do condomínio selecionado
  Então o sistema não exibe comunicados de outro condomínio sem autorização

Cenário: Comunicado disponível no histórico
  Dado que um comunicado foi gerado ou editado no condomínio selecionado
  Quando o síndico retorna ao histórico
  Então o comunicado está disponível no histórico do condomínio
  E as informações, filtros e ordenação seguem a definição do Product Owner (Q-08)
```

### US-09 — Manter controle sobre ações da IA
**Como** síndico profissional, **quero** que a IA nunca publique comunicados automaticamente nem execute ações externas sem minha autorização, **para** manter o controle sobre o que é divulgado.

- **Requisitos relacionados:** RF-13
- **Prioridade:** Must

```gherkin
Cenário: Geração não publica automaticamente
  Dado que o sistema gerou um comunicado ou uma nova versão por IA
  Quando a geração é concluída
  Então nenhuma publicação automática de comunicado é realizada
  E nenhuma ação externa é executada sem autorização

Cenário: Ação externa sem autorização é impedida
  Dado que não houve autorização para uma ação externa
  Quando o sistema é solicitado a executá-la
  Então o sistema não executa a ação externa
```

---

## 6. Regras de negócio

| ID | Regra de negócio | Origem no PRD | Prioridade |
|---|---|---|---|
| RN-01 | No MVP, o usuário principal é o síndico profissional; moradores, conselheiros, funcionários e fornecedores não terão contas nem acesso direto à plataforma. | §3 | Must |
| RN-02 | Um síndico poderá administrar vários condomínios. | §9.1 | Must |
| RN-03 | Os dados de cada condomínio deverão permanecer isolados; o usuário só poderá acessar dados para os quais tenha autorização; o assistente não poderá consultar documentos de outros condomínios sem autorização. | §9.2, §9.4, §9.6, §5.2 | Must |
| RN-04 | O assistente e a geração deverão respeitar o contexto do condomínio selecionado. | §9.5 | Must |
| RN-05 | Os comunicados deverão passar pela revisão do síndico; o conteúdo deverá ser revisado e aprovado pelo síndico antes de qualquer publicação ou envio. | §5.6, §9.7 | Must |
| RN-06 | A IA não poderá criar decisões ou informações factuais inexistentes. | §9.8, §11 | Must |
| RN-07 | A IA deverá diferenciar fatos documentados de sugestões; informar quando não encontrar uma resposta; evitar conclusões jurídicas definitivas; não executar ações externas sem autorização; não publicar comunicados automaticamente; não expor dados de outros condomínios. | §11 | Must |
| RN-08 | A IA deverá respeitar as permissões do usuário e utilizar somente informações às quais o usuário tenha acesso. | §11 | Must |
| RN-09 | A identidade visual poderá ser compartilhada entre os condomínios de uma mesma organização e deverá ser configurável sem necessidade de desenvolvimento individualizado. | §9.3, §5.3 | Must |
| RN-10 | A plataforma será gratuita no modelo inicial. | §9.9 | Must |
| RN-11 | O uso da plataforma não poderá ser condicionado à contratação de seguros. | §9.10 | Must |
| RN-12 | O escopo do MVP exclui os itens listados no PRD §10 (portal/aplicativo para moradores, contas para fornecedores, gestão financeira completa, emissão automática de boletos, controle bancário, folha de pagamento, cotação/contratação automática de seguros, envio indiscriminado de mensagens em massa, marketplace de fornecedores e aplicativo nativo Android/iOS); nenhum deles pode ser incorporado ao Gerador de Comunicados. | §10 | Must |
| RN-13 | A geração de texto por IA não substitui a revisão e a aprovação do síndico. | §5.6, §9.7, §11 | Must |
| RN-14 | Os comunicados devem ser mantidos no histórico, vinculados ao condomínio e acessíveis conforme permissões. | §5.6, §9.4 | Must |
| RN-15 | Nenhum requisito poderá ser considerado aprovado sem autorização explícita do Product Owner; nenhuma funcionalidade poderá ser implementada sem requisitos aprovados; alterações de escopo deverão ser documentadas. | §15 | Must |

---

## 7. Tratamento de erros e exceções

> O PRD exige tratamento de erros e indisponibilidade de serviços externos (§6) e estabelece condutas da IA quando não há informação suficiente ou quando há risco de criar conteúdo inexistente (§5.5, §9.8, §11). Os comportamentos de detalhe não definidos no PRD permanecem como perguntas ao Product Owner.

| ID | Situação de erro ou exceção | Comportamento exigido pelo PRD | Ponto em aberto / pergunta ao PO |
|---|---|---|---|
| ER-01 | Serviço de IA indisponível, com erro ou excedendo tempo de resposta | Tratar erros e indisponibilidade de serviços externos (§6); não tratar o comunicado como aprovado sem o síndico (§5.6, §9.7); não publicar automaticamente nem criar informação inexistente (§9.8, §11). | Mensagem exibida, possibilidade de nova tentativa, preservação da solicitação e eventual fallback — Q-18. |
| ER-02 | Solicitação sem informações suficientes para gerar o comunicado | A IA deve informar a limitação/ausência de informação e não inventar informações ou decisões (§5.5, §9.8, §11). | Como apresentar a insuficiência e se o síndico pode complementar a solicitação no mesmo fluxo — Q-21. |
| ER-03 | Assunto do comunicado não identificado ou solicitação ambígua | O PRD exige a identificação do assunto (§5.6), mas não define o comportamento quando isso não ocorre. | Mecanismo de identificação e conduta em caso de ambiguidade — Q-03 e Q-02. |
| ER-04 | Tentativa de acesso a comunicado/dados de outro condomínio ou organização sem autorização | Os dados devem permanecer isolados; o usuário só acessa dados autorizados; a IA não pode expor dados de outros condomínios nem consultar documentos de outros condomínios sem autorização (§6, §9.2, §9.4, §9.6, §11). | Eventos de auditoria e detalhes de permissão — Q-16 e Q-17. |
| ER-05 | Tentativa de publicação ou envio sem revisão/aprovação do síndico, ou publicação automática pela IA | O conteúdo deve ser revisado e aprovado pelo síndico antes de qualquer publicação ou envio (§5.6, §9.7); a IA não deve publicar comunicados automaticamente nem executar ações externas sem autorização (§11). | Se o módulo terá publicação/envio e como será o mecanismo de aprovação — Q-01 e Q-09. |
| ER-06 | Pedido ou conteúdo com tema jurídico ou sensível | A IA deve evitar conclusões jurídicas definitivas (§11); o conteúdo deve passar por revisão do síndico (§5.6, §9.7). | Necessidade de bloqueio, alerta ou tratamento especial e quais temas — Q-19. |
| ER-07 | Conteúdo com dados pessoais | O PRD exige tratamento adequado de dados pessoais, coleta mínima e controle de acesso (§6). | Se o comunicado pode conter dados pessoais e quais restrições/avisos aplicar — Q-20. |
| ER-08 | Limite de utilização gratuita ou de consumo de IA atingido | Os limites de utilização gratuita e de custos/consumo estão pendentes no PRD (§16.4, §16.11). | Quais são os limites e qual o comportamento ao atingi-los — Q-14. |
| ER-09 | Falha em registro de eventos/consumo de IA ou monitoramento | O PRD exige logs, monitoramento de erros, registro de consumo de IA e acompanhamento de integrações (§6). | Quais eventos do gerador registrar e monitorar — Q-17. |
| ER-10 | Edição simultânea do mesmo comunicado por mais de um usuário autorizado | O PRD não especifica o comportamento. | Regras de concorrência e aprovação — Q-27. |

---

## 8. Dependências técnicas

| ID | Dependência | Origem no PRD | Observação / ponto em aberto |
|---|---|---|---|
| DEP-01 | Autenticação de usuários (Supabase Auth) e cadastro/autenticação segura | §5.1, §7 | Necessária para RF-01 e RNF-01. |
| DEP-02 | Modelo de organizações, usuários, associação organização-usuário e condomínios (`organizations`, `users`, `organization_members`, `condominiums`) | §5.1, §5.2, §8 | Base para multi-condomínio, seleção de condomínio e isolamento (RF-02, RF-03). Relacionamentos e campos serão detalhados na arquitetura (§8). |
| DEP-03 | Segurança de dados com Row Level Security (RLS) no Supabase/PostgreSQL | §6, §7, §12.12 | Obrigatória para isolamento multi-tenant e prevenção de acesso indevido entre condomínios. |
| DEP-04 | API de modelos de IA | §5.6, §7 | Dependência de RF-07. Provedores/modelos em produção e fallback pendentes (§16.3, Q-15). |
| DEP-05 | Armazenamento de comunicados e histórico (`announcements`) | §5.6, §8 | Campos, relacionamentos, restrições e políticas de segurança serão detalhados na arquitetura técnica (§8); regras de versão e retenção pendentes (Q-07, Q-08, Q-24). |
| DEP-06 | Configuração de identidade visual white-label | §5.3, §9.3, §16.10 | Dependência de RF-04/RNF-09; regras de personalização e alcance no comunicado pendentes (Q-11). |
| DEP-07 | Front-end Next.js, React, TypeScript, Tailwind CSS e shadcn/ui | §7 | Base da interface responsiva e adequada a dispositivos móveis (§6). |
| DEP-08 | Backend e banco Supabase/PostgreSQL | §7 | Base de dados, autenticação e segurança (RLS). |
| DEP-09 | Supabase Storage | §7 | Dependência condicional: somente se anexos/arquivos forem aprovados para o gerador (Q-13). |
| DEP-10 | Busca semântica com pgvector e gestão documental | §5.4, §5.5, §7 | Dependência condicional: somente se o Gerador de Comunicados usar documentos do condomínio como contexto (Q-05). |
| DEP-11 | Orquestração com n8n | §7, §5.9 | Uso no gerador não está definido (Q-26); integração WhatsApp prevista na arquitetura para a Fase 6 do roadmap (§13). |
| DEP-12 | Integração WhatsApp com Evolution API em camada desacoplada | §5.9, §7, §13 | Condicional ao escopo do MVP do módulo (Q-12); roadmap indicativo posiciona a integração na Fase 6. |
| DEP-13 | Observabilidade e monitoramento: logs, Sentry, `audit_logs`, `ai_usage` | §6, §7, §8 | Dependência de RNF-01, RNF-06 e RNF-08; eventos e indicadores específicos pendentes (Q-17). |
| DEP-14 | Processamento assíncrono para tarefas demoradas | §6 | Mecanismo técnico não definido no PRD; deverá ser detalhado na arquitetura. |
| DEP-15 | Hospedagem na Vercel e versionamento Git/GitHub | §7 | Infraestrutura de referência do PRD. |
| DEP-16 | Políticas de privacidade, retenção e exclusão (LGPD) | §6, §16.5, §16.6 | Dependência de RNF-02; dados pessoais no comunicado (Q-20) e retenção/exclusão (Q-24) pendentes. |
| DEP-17 | Detalhamento da arquitetura e do modelo de dados | §7, §8 | Relacionamentos, campos, restrições e políticas de segurança deverão ser detalhados na arquitetura técnica; alterações na arquitetura de referência devem ser justificadas e documentadas pelo responsável técnico. |
| DEP-18 | Processo de governança e aprovação do Product Owner | §15 | Nenhuma funcionalidade poderá ser implementada sem requisitos aprovados; fluxo obrigatório de análise, aprovação, desenvolvimento, testes e validação. |

---

## 9. Riscos

> Riscos identificados a partir das definições, restrições e lacunas do PRD. As mitigações são encaminhamentos propostos para validação e não constituem requisitos aprovados.

| ID | Risco | Origem no PRD | Impacto potencial | Mitigação / encaminhamento proposto |
|---|---|---|---|---|
| R-01 | IA gerar informações factuais inexistentes ou criar decisões não existentes | §5.5, §9.8, §11 | Alto — conteúdo incorreto pode ser divulgado | Aplicar as regras de governança da IA (RF-08, RNF-07), manter revisão obrigatória do síndico (RF-11) e definir critérios de aceite para respostas sem informação suficiente (Q-21). |
| R-02 | IA publicar comunicado automaticamente ou executar ação externa sem autorização | §11 | Alto — perda de controle sobre a comunicação | Impedir por requisito (RF-13), exigir aprovação do síndico antes de publicação/envio e confirmar escopo de publicação/envio com o PO (Q-01, Q-09). |
| R-03 | Conclusões jurídicas definitivas ou conteúdo sensível inadequado | §5.5, §11 | Alto — exposição do síndico e do condomínio | Aplicar RNF-07, revisão obrigatória pelo síndico e definir com o PO quais temas exigem alerta ou tratamento especial (Q-19). |
| R-04 | Acesso cruzado ou exposição de dados entre condomínios ou organizações | §6, §9.2, §9.4, §9.6, §11, §12.12 | Crítico — violação de isolamento e privacidade | Implementar autorização por usuário/organização e RLS (RNF-01, RF-03), aprovar testes de isolamento multi-tenant (§12.12) e definir matriz de permissões (Q-16). |
| R-05 | Escopo funcional indefinido gerar retrabalho ou interpretações divergentes | §5.6, §16 | Alto — atraso e retrabalho | Não iniciar desenvolvimento antes das definições do PO; responder às perguntas Q-01 a Q-09 e demais Q-xx aplicáveis; registrar alterações de escopo (§15). |
| R-06 | Provedores/modelos de IA e limites de utilização gratuita/custos não definidos | §16.3, §16.4, §16.11 | Médio/Alto — custo e disponibilidade imprevisíveis | Definir provedores/modelos e limites com o PO (Q-14, Q-15); registrar consumo de IA (`ai_usage`, RNF-06/RNF-08). |
| R-07 | Indisponibilidade ou erro do serviço de IA | §6 | Médio — interrupção da geração de comunicados | Tratar erros e indisponibilidade (RNF-04), evitar publicação automática e definir comportamento de nova tentativa/fallback (Q-18). |
| R-08 | Desempenho inadequado em dispositivos móveis ou em consultas e tarefas demoradas | §6 | Médio — má experiência do usuário | Interface responsiva e processamento assíncrono para tarefas demoradas (RNF-03); definir metas mensuráveis com o PO (Q-23). |
| R-09 | Regras de white-label indefinidas gerarem aplicação incorreta ou divergente no gerador | §5.3, §16.10 | Médio — inconsistência de identidade visual | Confirmar regras de personalização e se o white-label alcança o conteúdo do comunicado (Q-11); validar aplicação correta (§12.11). |
| R-10 | LGPD: retenção, exclusão, dados pessoais em comunicados e consentimento não detalhados | §6, §16.5, §16.6 | Alto — risco de conformidade | Definir política de retenção/exclusão e regras de dados pessoais com o PO (Q-20, Q-24); aplicar RNF-02. |
| R-11 | Papéis, permissões administrativas e suporte não definidos | §16.9 | Médio/Alto — acesso indevido ou dificuldade operacional | Definir matriz de papéis e permissões com o PO (Q-16); aplicar autorização por usuário e organização (RNF-01). |
| R-12 | Ambiguidade sobre disponibilidade do gerador via WhatsApp | §5.9, §13 | Médio — escopo e integração mal dimensionados | Confirmar com o PO se o gerador deve funcionar via WhatsApp no MVP (Q-12); manter a integração condicionada à decisão. |
| R-13 | Modelo de dados e relacionamentos de comunicados/histórico ainda não detalhados | §8 | Médio — retrabalho de arquitetura e perda de rastreabilidade | Detalhar `announcements`, relacionamentos, campos e restrições na arquitetura técnica; confirmar versionamento e histórico (Q-07, Q-08, Q-24). |
| R-14 | Idioma, estrutura e regras de estilo do comunicado não especificados | §5.6 | Médio — critérios de aceite subjetivos | Definir com o PO estrutura, limites, idioma e regras de estilo (Q-06); manter revisão do síndico. |
| R-15 | Implementação antes da aprovação formal dos requisitos | §15 | Alto — retrabalho e descumprimento do processo | Manter o status "não aprovado" até validação explícita do Product Owner; nenhuma funcionalidade sem requisitos aprovados. |

---

## 10. Priorização MoSCoW

> A priorização abaixo reflete exclusivamente o que o PRD define como escopo do MVP e regras aplicáveis ao módulo. Todos os itens listados como Must são requisitos explícitos do PRD ou regras de segurança/governança obrigatórias. **Nada está aprovado.**

### 10.1 Must — obrigatório no MVP

| ID | Requisito | Origem no PRD |
|---|---|---|
| RF-01 | Acesso restrito a usuários autenticados e autorizados; sem contas para moradores, conselheiros, funcionários e fornecedores no MVP | §3, §5.1, §9.4 |
| RF-02 | Seleção do condomínio e contexto do condomínio selecionado | §5.6, §9.5 |
| RF-03 | Isolamento de dados por condomínio/organização e autorização de acesso | §5.2, §6, §9.2, §9.4, §9.6 |
| RF-04 | Aplicação da identidade visual white-label à experiência do usuário | §5.3, §9.3 |
| RF-05 | Solicitação de comunicados em linguagem natural, incluindo os assuntos exemplificados | §5.6 |
| RF-06 | Identificação do assunto do comunicado | §5.6 |
| RF-07 | Geração de texto por IA no contexto do condomínio selecionado | §5.6, §9.5 |
| RF-08 | Salvaguardas de geração: não inventar informações/decisões, diferenciar fatos de sugestões, informar informação insuficiente, evitar conclusões jurídicas definitivas | §5.5, §9.8, §11 |
| RF-09 | Possibilidade de gerar uma nova versão do comunicado | §5.6 |
| RF-10 | Possibilidade de edição do comunicado gerado | §5.6 |
| RF-11 | Revisão e aprovação pelo síndico antes de qualquer publicação ou envio | §5.6, §9.7, §11 |
| RF-12 | Histórico dos comunicados vinculado ao condomínio | §5.6, §8 |
| RF-13 | Vedação de aprovação automática pela IA, publicação automática e ações externas sem autorização | §9.7, §11 |
| RNF-01 | Segurança, autorização, RLS e isolamento multi-tenant | §6, §11 |
| RNF-02 | Privacidade e LGPD | §6 |
| RNF-03 | Interface responsiva, experiência mobile, consultas eficientes e processamento assíncrono | §6 |
| RNF-04 | Tratamento de erros e indisponibilidade de serviços externos | §6 |
| RNF-05 | Escalabilidade e desacoplamento | §6 |
| RNF-06 | Observabilidade: logs, monitoramento de erros, consumo de IA, integrações e indicadores | §6 |
| RNF-07 | Governança e segurança da IA | §11, §9.8 |
| RNF-08 | Auditoria e registros de eventos relevantes e consumo de IA | §6, §8 |
| RNF-09 | White-label configurável e aplicado sem desenvolvimento individualizado | §5.3, §9.3 |

### 10.2 Should — não identificado no PRD

**Nenhum requisito foi classificado como Should pelo PRD para o Gerador de Comunicados.** Itens não especificados nas perguntas Q-xx não foram promovidos a Should; permanecem como decisões pendentes do Product Owner.

### 10.3 Could — não identificado no PRD

**Nenhum requisito foi classificado como Could pelo PRD para o Gerador de Comunicados.**

### 10.4 Won't — fora do escopo desta versão (PRD §10 e vedações do §11)

| Item | Motivo no PRD |
|---|---|
| Publicação automática de comunicados pela IA | Vedada pela governança da IA (§11); publicação depende de revisão e aprovação do síndico (§5.6, §9.7) |
| Aprovação automática de comunicados pela IA | A revisão e aprovação são atribuições do síndico (§5.6, §9.7) |
| Portal ou aplicativo para moradores | Fora do escopo do MVP (§10) |
| Contas para fornecedores | Fora do escopo do MVP (§10) |
| Gestão financeira condominial completa | Fora do escopo do MVP (§10) |
| Emissão automática de boletos | Fora do escopo do MVP (§10) |
| Controle bancário | Fora do escopo do MVP (§10) |
| Gestão de folha de pagamento | Fora do escopo do MVP (§10) |
| Cotação automática de seguros | Fora do escopo do MVP (§10) |
| Contratação automática de seguros | Fora do escopo do MVP (§10) |
| Envio indiscriminado de mensagens em massa | Fora do escopo do MVP (§10) |
| Marketplace de fornecedores | Fora do escopo do MVP (§10) |
| Aplicativo nativo Android ou iOS | Fora do escopo do MVP (§10) |

**Não classificado como Must/Should/Could/Won't:** a existência de publicação ou envio de comunicados **pelo módulo** não está definida no PRD. Por isso não foi incluída como requisito nem priorizada; permanece como pergunta Q-01 ao Product Owner.

---

## 11. Próximos passos e validação

1. **Validação do Product Owner:** responder às perguntas Q-01 a Q-27 antes do detalhamento técnico e da implementação das partes correspondentes. Perguntas com maior impacto no escopo inicial: Q-01 (publicação/envio), Q-02 (formato da solicitação), Q-03 (identificação do assunto), Q-04 (seleção do condomínio), Q-06 (estrutura/limites/idioma/tom), Q-07 (nova versão), Q-08 (histórico), Q-09 (revisão/aprovação), Q-14 (limites de uso/consumo), Q-15 (provedores/modelos de IA), Q-16 (permissões) e Q-18 (falhas de IA).
2. **Sem desenvolvimento até aprovação:** conforme o PRD §15, nenhum requisito poderá ser considerado aprovado sem autorização explícita do Product Owner e nenhuma funcionalidade poderá ser implementada sem requisitos aprovados.
3. **Após as respostas:** atualizar este documento, registrar as decisões do Product Owner e submeter a versão revisada para validação explícita.
4. **Após aprovação dos requisitos:** acionar o Engineer para análise de arquitetura e planejamento da implementação; detalhar modelo de dados, integrações e políticas de segurança na arquitetura técnica (§7, §8).
5. **Nenhum código foi escrito e nenhum arquivo da aplicação foi alterado.** Este documento permanece em **rascunho não aprovado**.
