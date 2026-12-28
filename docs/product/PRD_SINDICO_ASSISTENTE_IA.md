
# TRYGG CONDO TECH
## PRD — Síndico Assistente IA

**Versão:** 1.0  
**Status:** Documento-base para validação  
**Produto:** Síndico Assistente IA  
**Modelo de negócio:** Gratuito  
**Responsável pelo produto:** Product Owner — Trygg Condo Tech

---

# 1. Visão do produto

O Síndico Assistente IA é uma plataforma digital que utiliza inteligência artificial para simplificar e profissionalizar a gestão de condomínios.

A solução oferece ao síndico profissional um ambiente centralizado para consultar documentos, obter respostas, produzir comunicados, elaborar atas, organizar tarefas e interagir com um assistente inteligente por meio da aplicação web ou WhatsApp.

A plataforma será oferecida gratuitamente como estratégia de relacionamento, aquisição e geração de valor para síndicos profissionais.

A Trygg Corretora poderá atuar como parceira estratégica na gestão de riscos e proteção patrimonial dos condomínios, sem condicionar o acesso às ferramentas à contratação de seguros.

# 2. Objetivos estratégicos

1. Facilitar o trabalho diário dos síndicos profissionais.
2. Reduzir o tempo gasto em tarefas administrativas e operacionais.
3. Centralizar informações e documentos dos condomínios.
4. Utilizar IA para transformar documentos em conhecimento acessível.
5. Melhorar a comunicação entre síndicos e comunidades condominiais.
6. Construir relacionamento de longo prazo com síndicos profissionais.
7. Criar oportunidades comerciais legítimas para a Trygg Corretora.

# 3. Público-alvo

**Usuário principal:** síndico profissional.

Características:
- Administra um ou vários condomínios.
- Precisa consultar documentos frequentemente.
- Produz comunicados e atas.
- Gerencia demandas e pendências.
- Precisa responder dúvidas de maneira rápida.
- Busca produtividade e profissionalização da gestão.

**Restrição do MVP:** moradores, conselheiros, funcionários e fornecedores não terão contas ou acesso direto à plataforma.

# 4. Proposta de valor

Um assistente de inteligência artificial que conhece os documentos e as particularidades de cada condomínio e ajuda o síndico a trabalhar melhor.

A solução deve permitir que o síndico:
- Faça perguntas sobre documentos do condomínio.
- Gere comunicados profissionais.
- Elabore atas a partir de informações fornecidas.
- Organize tarefas e pendências.
- Consulte informações pelo WhatsApp.
- Administre diferentes condomínios em um único ambiente.

# 5. Escopo funcional do MVP

## 5.1 Cadastro e autenticação

O sistema deverá permitir:
- Cadastro de síndicos.
- Autenticação segura.
- Recuperação de senha.
- Gerenciamento de perfil.
- Associação do usuário a uma organização.
- Administração de múltiplos condomínios.

## 5.2 Gestão de condomínios

O síndico poderá:
- Cadastrar condomínios.
- Editar informações cadastrais.
- Consultar seus condomínios.
- Acessar informações individualizadas.
- Manter documentos e dados separados por condomínio.

## 5.3 White-label

Cada síndico terá uma identidade visual própria.

Requisitos:
- Nome ou identificação profissional.
- Logotipo.
- Cores principais.
- Identidade visual aplicada à experiência do usuário.
- Possibilidade de compartilhar a mesma identidade visual entre os condomínios administrados pelo síndico.

A identidade visual deverá ser configurável sem necessidade de desenvolvimento individualizado.

## 5.4 Gestão documental

O sistema deverá permitir:
- Upload de documentos.
- Associação dos documentos a um condomínio.
- Organização e armazenamento seguro.
- Indexação do conteúdo para consulta por IA.
- Consulta e recuperação de documentos.
- Controle de acesso aos arquivos.
- Exclusão ou substituição de documentos conforme permissões.

Formatos e limites de upload deverão ser definidos durante o detalhamento técnico.

## 5.5 Assistente de IA

O sistema deverá disponibilizar uma interface conversacional.

Funcionalidades:
- Perguntas e respostas em linguagem natural.
- Consulta aos documentos cadastrados.
- Recuperação contextual de informações.
- Respostas fundamentadas nos documentos disponíveis.
- Indicação das fontes utilizadas, quando possível.
- Identificação de ausência de informação.
- Separação do contexto entre condomínios.
- Histórico de conversas.

O assistente não deverá inventar informações nem apresentar interpretações como se fossem determinações legais.

Quando não encontrar informações suficientes, deverá informar essa limitação.

## 5.6 Gerador de comunicados

O síndico poderá solicitar a criação de comunicados utilizando linguagem natural.

Exemplos:
- Avisos de manutenção.
- Comunicados sobre obras.
- Informações sobre interrupção de serviços.
- Avisos sobre regras de convivência.
- Comunicados sobre eventos.
- Orientações aos moradores.

Requisitos:
- Seleção do condomínio.
- Identificação do assunto.
- Geração de texto por IA.
- Possibilidade de edição.
- Possibilidade de gerar uma nova versão.
- Histórico dos comunicados.

O conteúdo deverá ser revisado e aprovado pelo síndico antes de qualquer publicação ou envio.

## 5.7 Gerador de atas

O sistema deverá auxiliar na elaboração de atas de reuniões e assembleias.

Funcionalidades:
- Inserção de informações da reunião.
- Organização de pautas.
- Registro de deliberações.
- Identificação de decisões.
- Geração de documento estruturado.
- Edição e revisão pelo síndico.
- Armazenamento do histórico.

A IA deverá distinguir informações fornecidas de informações não disponíveis, sem inventar participantes, votações ou decisões.

## 5.8 Tarefas e pendências

O sistema deverá permitir:
- Criar tarefas.
- Informar título e descrição.
- Associar tarefas a condomínios.
- Definir prazos.
- Definir prioridade.
- Atualizar status.
- Consultar tarefas pendentes.
- Visualizar tarefas concluídas.

## 5.9 Integração com WhatsApp

O assistente deverá estar disponível também pelo WhatsApp.

Requisitos:
- Receber mensagens.
- Identificar o síndico.
- Identificar o condomínio relacionado à solicitação, quando necessário.
- Consultar informações autorizadas.
- Responder utilizando IA.
- Permitir interação com funcionalidades disponíveis na plataforma.
- Registrar interações relevantes.

A integração deverá utilizar uma camada desacoplada para permitir a substituição futura do provedor.

Tecnologia inicialmente prevista: Evolution API, com orquestração por n8n.

# 6. Requisitos não funcionais

## Segurança
- Autenticação segura.
- Autorização por usuário e organização.
- Isolamento rigoroso dos dados entre organizações.
- Row Level Security (RLS) no Supabase.
- Proteção de arquivos.
- Proteção de credenciais e segredos.
- Registro de eventos relevantes.
- Prevenção contra acesso indevido entre condomínios.

## Privacidade e LGPD
- Coleta mínima de dados.
- Finalidades claras para utilização das informações.
- Controle de acesso.
- Política de retenção e exclusão.
- Tratamento adequado de dados pessoais.
- Transparência sobre utilização de IA.
- Registro de consentimentos quando aplicável.

## Desempenho
- Interface responsiva.
- Experiência adequada em dispositivos móveis.
- Consultas eficientes.
- Processamento assíncrono para tarefas demoradas.
- Tratamento de erros e indisponibilidade de serviços externos.

## Escalabilidade
- Arquitetura preparada para múltiplos síndicos e condomínios.
- Separação lógica dos dados.
- Serviços desacoplados.
- Possibilidade de inclusão de novas funcionalidades sem reconstruir a plataforma.

## Observabilidade
- Logs de aplicação.
- Monitoramento de erros.
- Registro de consumo de IA.
- Acompanhamento de integrações.
- Indicadores de disponibilidade e utilização.

# 7. Arquitetura tecnológica de referência

| Camada | Tecnologia |
|---|---|
| Front-end | Next.js, React, TypeScript |
| Interface | Tailwind CSS e shadcn/ui |
| Backend e banco | Supabase |
| Banco de dados | PostgreSQL |
| Autenticação | Supabase Auth |
| Arquivos | Supabase Storage |
| Segurança de dados | RLS |
| Busca semântica | pgvector |
| Inteligência artificial | API de modelos de IA |
| Orquestração | n8n |
| WhatsApp | Evolution API |
| Hospedagem | Vercel |
| Monitoramento | Sentry |
| Versionamento | Git/GitHub |

A arquitetura é uma referência tecnológica. Alterações deverão ser justificadas e documentadas pelo responsável técnico.

# 8. Modelo de dados conceitual

Entidades inicialmente previstas:

- organizations: organizações ou estruturas de gestão.
- users: usuários e seus perfis.
- organization_members: associação entre usuários e organizações.
- condominiums: condomínios administrados.
- condominium_documents: documentos.
- document_chunks: fragmentos indexados para RAG.
- conversations: conversas.
- messages: mensagens.
- announcements: comunicados.
- meeting_minutes: atas.
- tasks: tarefas.
- whatsapp_integrations: configurações de integração.
- ai_usage: consumo de IA.
- audit_logs: registros de auditoria.

Os relacionamentos, campos, restrições e políticas de segurança deverão ser detalhados na arquitetura técnica.

# 9. Regras de negócio fundamentais

1. Um síndico poderá administrar vários condomínios.
2. Os dados de cada condomínio deverão permanecer isolados.
3. A identidade visual poderá ser compartilhada entre os condomínios de uma mesma organização.
4. O usuário só poderá acessar dados para os quais tenha autorização.
5. O assistente deverá respeitar o contexto do condomínio selecionado.
6. O assistente não poderá consultar documentos de outros condomínios sem autorização.
7. Comunicados e atas deverão passar pela revisão do síndico.
8. A IA não poderá criar decisões ou informações factuais inexistentes.
9. A plataforma será gratuita no modelo inicial.
10. O uso da plataforma não poderá ser condicionado à contratação de seguros.

# 10. Fora do escopo do MVP

Não fazem parte da primeira versão:

- Portal ou aplicativo para moradores.
- Contas para fornecedores.
- Gestão financeira condominial completa.
- Emissão automática de boletos.
- Controle bancário.
- Gestão de folha de pagamento.
- Cotação automática de seguros.
- Contratação automática de seguros.
- Envio indiscriminado de mensagens em massa.
- Marketplace de fornecedores.
- Aplicativo nativo Android ou iOS.

Esses itens poderão ser avaliados em versões futuras, mediante priorização e aprovação.

# 11. Segurança e governança da IA

A IA deverá:
- Respeitar as permissões do usuário.
- Utilizar somente informações às quais o usuário tenha acesso.
- Diferenciar fatos documentados de sugestões.
- Informar quando não encontrar uma resposta.
- Evitar conclusões jurídicas definitivas.
- Não executar ações externas sem autorização.
- Não publicar comunicados automaticamente.
- Não expor dados de outros condomínios.

# 12. Critérios de qualidade e aceite do produto

O MVP somente poderá ser considerado apto para piloto quando:

1. O síndico conseguir cadastrar e acessar sua conta.
2. Conseguir administrar mais de um condomínio.
3. Os dados estiverem isolados corretamente.
4. Conseguir cadastrar e consultar documentos.
5. O assistente responder perguntas com base nos documentos.
6. O assistente reconhecer quando não possui informações suficientes.
7. Conseguir gerar e editar comunicados.
8. Conseguir gerar e editar atas.
9. Conseguir administrar tarefas.
10. Conseguir interagir pelo WhatsApp.
11. A identidade visual configurada for aplicada corretamente.
12. Os testes de segurança e isolamento multi-tenant forem aprovados.
13. Os requisitos de LGPD estiverem contemplados.
14. Os erros e eventos relevantes forem monitorados.

# 13. Roadmap indicativo

| Fase | Entrega |
|---|---|
| 1 | Fundação técnica, autenticação e multi-tenant |
| 2 | Cadastro de condomínios e gestão documental |
| 3 | Assistente IA e busca documental |
| 4 | Gerador de comunicados |
| 5 | Gerador de atas e tarefas |
| 6 | Integração com WhatsApp |
| 7 | White-label, testes e piloto |

A sequência e os prazos deverão ser detalhados após validação técnica e priorização.

# 14. Estratégia de validação

O primeiro piloto deverá envolver um grupo controlado de síndicos profissionais.

Indicadores iniciais propostos:
- Número de síndicos cadastrados.
- Número de condomínios cadastrados.
- Usuários ativos mensalmente.
- Frequência de utilização do assistente.
- Quantidade de documentos cadastrados.
- Comunicados e atas gerados.
- Satisfação dos síndicos.
- Oportunidades comerciais originadas pelo relacionamento.

Metas de negócio serão definidas e aprovadas separadamente.

# 15. Governança do desenvolvimento

O desenvolvimento deverá seguir este fluxo:

1. Product Owner apresenta uma necessidade.
2. PM analisa e detalha os requisitos.
3. PM documenta histórias e critérios de aceite.
4. Product Owner revisa e aprova.
5. Engineer analisa a arquitetura e planeja a implementação.
6. Engineer desenvolve.
7. Engineer executa testes e documenta resultados.
8. Product Owner valida a entrega.

Regras obrigatórias:
- Nenhum requisito poderá ser considerado aprovado sem autorização explícita do Product Owner.
- Nenhuma funcionalidade poderá ser implementada sem requisitos aprovados.
- Alterações de escopo deverão ser documentadas.
- Mudanças arquiteturais deverão ser justificadas.
- Testes não executados não poderão ser declarados como aprovados.
- Nenhuma alteração em produção poderá ocorrer sem autorização.

# 16. Pontos pendentes de decisão

Os itens abaixo precisam de detalhamento antes da implementação das funcionalidades correspondentes:

1. Limites de armazenamento por síndico e condomínio.
2. Formatos e tamanho máximo de documentos.
3. Provedores e modelos de IA em produção.
4. Limites de utilização gratuita.
5. Política de retenção de conversas.
6. Política de exclusão de documentos e contas.
7. Processo de vinculação e autenticação do WhatsApp.
8. Regras de identificação do condomínio nas conversas.
9. Permissões administrativas e suporte.
10. Regras de personalização do white-label.
11. Custos operacionais e limites de consumo.
12. Indicadores e metas definitivas do piloto.

---

**FIM DO DOCUMENTO**

Este PRD é a referência inicial do produto. Decisões pendentes não devem ser inventadas pelos agentes. Devem ser apresentadas ao Product Owner para aprovação.
