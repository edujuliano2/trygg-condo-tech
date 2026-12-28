# Requisitos — Incremento 1: Fundação, Autenticação, Multi-tenant e Cadastro de Condomínios

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 1 — Fundação técnica, autenticação, multi-tenant e cadastro básico de condomínios
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0, **aprovado pelo Product Owner em 28/12/2026** (registro em `workspace/approvals/APROVACAO_PRD_SINDICO_ASSISTENTE_IA_v1.0.md`)
**Versão deste documento:** 1.0
**Data:** 28/12/2026
**Responsável:** Product Manager
**Status:** ✅ **APPROVED** — aprovado pelo Product Owner em 28/12/2026

> **Aviso de status:** este documento e as decisões D-01 a D-06 foram **aprovados explicitamente pelo Product Owner em 28/12/2026** (manifestação: "ok, tudo aprovado"), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_1_FUNDACAO_v1.0.md`. O início da implementação permanece condicionado ao planejamento técnico do Engineer e à autorização explícita do Product Owner (PRD §15; `engineer.md` §3).

---

## 1. Objetivo e escopo do incremento

### 1.1 Objetivo

Entregar a base do MVP para permitir que síndicos profissionais criem suas contas, acessem a plataforma com autenticação segura, sejam associados a uma organização, administrem múltiplos condomínios e tenham os dados isolados entre organizações e condomínios, conforme PRD §5.1, §5.2, §6 e §9.

### 1.2 Dentro do escopo deste incremento

- Cadastro de síndicos, autenticação segura, recuperação de senha e gerenciamento de perfil (PRD §5.1).
- Associação do usuário a uma organização (PRD §5.1), conforme decisão D-01 aprovada.
- Administração de múltiplos condomínios: cadastrar, editar, consultar e acessar informações individualizadas, mantendo dados separados por condomínio (PRD §5.1, §5.2, §9.1).
- Autorização por usuário/organização, isolamento rigoroso dos dados, RLS no Supabase e prevenção de acesso indevido entre condomínios (PRD §6, §9.2, §9.4).
- Registro de eventos relevantes de autenticação e gestão de condomínios, com observabilidade básica (PRD §6).

### 1.3 Fora do escopo deste incremento

- Gestão documental (upload, armazenamento, indexação, consulta por IA) — Fase 2 do roadmap.
- Assistente de IA e busca documental/RAG — Fase 3.
- Gerador de Comunicados — Fase 4; requisitos próprios ainda **não aprovados**.
- Gerador de atas e tarefas — Fase 5.
- Integração com WhatsApp — Fase 6.
- White-label completo e aplicação da identidade visual — Fase 7.
- Itens fora do escopo do MVP (PRD §10): portal/aplicativo para moradores, contas para fornecedores, gestão financeira completa, boletos, controle bancário, folha de pagamento, cotação/contratação automática de seguros, envio indiscriminado de mensagens em massa, marketplace de fornecedores e aplicativo nativo Android/iOS.
- Exclusão de condomínios: o PRD §5.2 define cadastrar, editar e consultar; exclusão não está prevista neste incremento.
- Gestão de membros/convites de usuários na organização: o PRD §5.1 exige associação do usuário a uma organização, mas não detalha convites/administração de membros; fica fora deste incremento até decisão do Product Owner.

---

## 2. Decisões aprovadas pelo Product Owner

As decisões abaixo foram **aprovadas explicitamente pelo Product Owner em 28/12/2026**. Elas passam a orientar os requisitos, regras de negócio, critérios de aceite e o planejamento técnico do Incremento 1.

| ID | Tema | Decisão aprovada | Impacto nos requisitos |
|---|---|---|---|
| D-01 | Criação de organização no cadastro | Ao concluir o cadastro do síndico, criar automaticamente uma organização inicial e vinculá-lo como `owner`. O nome inicial da organização pode ser derivado do nome do síndico e ajustado posteriormente em configuração própria (fora deste incremento). | RF-05, RN-02, US-01, US-05 |
| D-02 | Métodos de autenticação iniciais | Adotar e-mail e senha via Supabase Auth para cadastro, login, logout e recuperação de senha. Não incluir login social, magic link nem MFA neste incremento. | RF-01, RF-02, RF-03, US-01 a US-03 |
| D-03 | Matriz inicial de papéis e permissões | Papéis iniciais na organização: **`owner`** (Administrador da organização) — tudo o que o `member` pode fazer, além de administrar dados da organização; **`member`** (Usuário da organização) — consultar, cadastrar e editar condomínios da organização, sem administrar organização ou permissões. Não haverá UI de convite/gestão de membros neste incremento; o modelo de dados já nasce preparado para `organization_members`. Suporte interno não terá papel no produto neste incremento. | RF-08, RN-06, US-06, US-07 |
| D-04 | Repositório remoto e política de branches | Repositório privado no GitHub; branch padrão `main` protegida; trabalho em branches curtas (`feat/...`, `fix/...`, `docs/...`); merge via Pull Request com descrição, impacto, testes e riscos; sem push direto na `main`; segredos apenas em variáveis de ambiente; commit inicial com governança e `.gitignore`; nenhum segredo versionado. | Dependência de infraestrutura/processo; não gera RF |
| D-05 | Campos cadastrais mínimos do condomínio | No Incremento 1, o cadastro de condomínio terá **nome** obrigatório (proposta: único por organização) e **endereço** opcional. Demais campos ficam para evolução posterior. | RF-06, RF-07, RN-07, US-05 |
| D-06 | Escopo do gerenciamento de perfil | No Incremento 1, o perfil permite visualizar nome e e-mail, atualizar o nome, alterar a senha autenticado e alterar o e-mail com confirmação. Não inclui avatar, preferências ou exclusão de conta neste incremento. | RF-04, RN-08, US-04 |

**Pendências do PRD §16 relacionadas a este incremento:** permissões administrativas e suporte (§16.9), política de exclusão de documentos e contas (§16.6), limites de armazenamento (§16.1) e custos/limites de consumo (§16.11). O conteúdo oficial de `AGENTS.md` também está pendente (arquivo vazio).

---

## 3. Requisitos funcionais (RF)

| ID | Requisito funcional | Origem no PRD | Decisão relacionada | Prioridade |
|---|---|---|---|---|
| RF-01 | Permitir o cadastro de síndicos com dados de identificação e credenciais, conforme o método de autenticação aprovado (D-02). | §5.1, §6 | D-02 | Must |
| RF-02 | Permitir autenticação segura (login e logout) e manutenção de sessão autenticada, impedindo acesso a áreas protegidas sem sessão válida. | §5.1, §6 | D-02 | Must |
| RF-03 | Permitir recuperação de senha. | §5.1 | D-02 | Must |
| RF-04 | Permitir o gerenciamento do perfil do usuário conforme escopo aprovado em D-06. | §5.1 | D-06 | Must |
| RF-05 | Associar cada síndico cadastrado a uma organização, conforme fluxo aprovado em D-01. | §5.1 | D-01 | Must |
| RF-06 | Permitir cadastrar condomínios vinculados a uma organização à qual o usuário tenha autorização. | §5.2, §9.1 | D-01, D-03, D-05 | Must |
| RF-07 | Permitir consultar a lista de condomínios, editar informações cadastrais e acessar informações individualizadas de cada condomínio, mantendo documentos e dados separados por condomínio. | §5.2, §9.1 | D-03, D-05 | Must |
| RF-08 | Aplicar autorização por usuário, organização e papel, garantindo isolamento dos dados entre organizações e condomínios e impedindo acesso indevido entre condomínios. | §6, §9.2, §9.4, §11 | D-03 | Must |
| RF-09 | Registrar eventos relevantes de autenticação e de gestão de condomínios (cadastro, login, atualização de perfil, criação/edição de condomínio e tentativas de acesso não autorizado), com autor, ação, recurso e data/hora. | §6, §8 (`audit_logs`) | — | Must |

---

## 4. Requisitos não funcionais (RNF)

> O PRD não define metas numéricas para este incremento; os valores serão propostos pelo Engineer no planejamento técnico e validados pelo Product Owner.

| ID | Categoria | Requisito não funcional | Origem no PRD | Prioridade |
|---|---|---|---|---|
| RNF-01 | Segurança multi-tenant | Garantir autenticação segura, autorização por usuário e organização, isolamento rigoroso dos dados entre organizações, Row Level Security (RLS) no Supabase, proteção de credenciais e segredos e prevenção contra acesso indevido entre condomínios. | §6, §9.2, §9.4, §12.12 | Must |
| RNF-02 | Privacidade e LGPD | Aplicar coleta mínima de dados, finalidades claras, controle de acesso, tratamento adequado de dados pessoais e transparência sobre utilização de IA quando aplicável. Políticas de retenção e exclusão deverão ser definidas antes da operação em produção. | §6, §16.5, §16.6 | Must |
| RNF-03 | Desempenho e responsividade | Oferecer interface responsiva, experiência adequada em dispositivos móveis e consultas eficientes. | §6 | Must |
| RNF-04 | Tratamento de erros e disponibilidade | Tratar erros e indisponibilidade de serviços externos (Supabase Auth, banco de dados e demais dependências), sem expor detalhes sensíveis. | §6 | Must |
| RNF-05 | Escalabilidade e desacoplamento | Manter arquitetura preparada para múltiplos síndicos e condomínios, com separação lógica dos dados e serviços desacoplados, permitindo novas funcionalidades sem reconstruir a plataforma. | §6 | Must |
| RNF-06 | Observabilidade | Disponibilizar logs de aplicação, monitoramento de erros e indicadores de disponibilidade e utilização; prever registro de eventos relevantes em `audit_logs`. | §6, §7, §8 | Must |
| RNF-07 | Segurança de autenticação e credenciais | Proteger sessão, senhas e credenciais conforme práticas de autenticação segura; não armazenar segredos no repositório nem expor credenciais no cliente. | §6, `engineer.md` §6 | Must |

---

## 5. Histórias de usuário e critérios de aceite

> Critérios no formato Given/When/Then (Dado/Quando/Então). As decisões D-01 a D-06 foram aprovadas pelo Product Owner em 28/12/2026 e os critérios que dependiam delas passam a ser critérios aprovados.

### US-01 — Cadastrar-me como síndico e receber organização inicial
**Como** síndico profissional, **quero** criar minha conta e ser associado a uma organização, **para** começar a administrar meus condomínios.

- **Requisitos relacionados:** RF-01, RF-05
- **Decisões relacionadas:** D-01, D-02
- **Prioridade:** Must

```gherkin
Cenário: Cadastro válido
  Dado que o visitante informa dados de cadastro válidos
  E o e-mail informado ainda não está cadastrado
  Quando conclui o cadastro
  Então o sistema cria a conta do síndico
  E, conforme D-01, associa o usuário a uma organização inicial com papel owner
  E registra o evento de cadastro para auditoria

Cenário: Cadastro com e-mail já existente
  Dado que já existe uma conta cadastrada com o e-mail informado
  Quando o visitante tenta concluir o cadastro com esse e-mail
  Então o sistema impede a criação de conta duplicada
  E exibe mensagem de erro adequada, sem expor dados da conta existente

Cenário: Dados inválidos no cadastro
  Dado que o visitante informa e-mail inválido ou senha que não atende à política de segurança definida
  Quando tenta concluir o cadastro
  Então o sistema exibe mensagens de validação nos campos correspondentes
  E não cria a conta

Cenário: Falha no provisionamento da organização
  Dado que o cadastro é válido
  E ocorre falha ao criar a associação do usuário à organização inicial
  Quando o sistema conclui o processamento
  Então o cadastro não pode resultar em usuário sem associação válida
  E o sistema informa o erro e permite nova tentativa
```

### US-02 — Autenticar-me e encerrar sessão
**Como** síndico cadastrado, **quero** entrar e sair da plataforma com segurança, **para** acessar meus condomínios apenas quando autenticado.

- **Requisitos relacionados:** RF-02
- **Decisões relacionadas:** D-02
- **Prioridade:** Must

```gherkin
Cenário: Login com credenciais válidas
  Dado que existe um síndico cadastrado com e-mail e senha válidos
  Quando ele informa as credenciais corretas
  Então o sistema estabelece uma sessão autenticada
  E permite o acesso às áreas protegidas
  E registra o evento de login

Cenário: Login com credenciais inválidas
  Dado que o usuário informa e-mail ou senha incorretos
  Quando tenta autenticar-se
  Então o sistema nega o acesso com mensagem genérica de credenciais inválidas
  E não revela qual dado está incorreto
  E não cria sessão autenticada

Cenário: Acesso a área protegida sem sessão
  Dado que não existe sessão autenticada válida
  Quando o usuário tenta acessar uma área protegida
  Então o sistema impede o acesso
  E não exibe dados de usuários, organizações ou condomínios

Cenário: Logout
  Dado que o usuário possui uma sessão autenticada
  Quando ele encerra a sessão
  Então a sessão é encerrada
  E novas tentativas de acesso à área protegida são bloqueadas até nova autenticação
```

### US-03 — Recuperar minha senha
**Como** síndico cadastrado, **quero** recuperar o acesso à minha conta, **para** voltar a usar a plataforma caso esqueça minha senha.

- **Requisitos relacionados:** RF-03
- **Decisões relacionadas:** D-02
- **Prioridade:** Must

```gherkin
Cenário: Solicitação de recuperação para e-mail cadastrado
  Dado que existe uma conta cadastrada com o e-mail informado
  Quando o usuário solicita a recuperação de senha
  Então o sistema envia as instruções de recuperação para o e-mail cadastrado
  E informa que, se o e-mail estiver cadastrado, as instruções serão enviadas

Cenário: Token de recuperação inválido ou expirado
  Dado que o usuário acessa a recuperação com token inválido ou expirado
  Quando tenta definir nova senha
  Então o sistema não altera a senha
  E informa que o token é inválido ou expirado
  E permite solicitar novo envio

Cenário: Redefinição de senha com token válido
  Dado que o usuário possui token de recuperação válido
  Quando define uma nova senha que atende à política de segurança
  Então a senha é atualizada
  E o usuário pode autenticar-se com a nova senha
```

### US-04 — Gerenciar meu perfil
**Como** síndico autenticado, **quero** visualizar e atualizar meus dados de perfil, **para** manter minhas informações corretas.

- **Requisitos relacionados:** RF-04
- **Decisões relacionadas:** D-06
- **Prioridade:** Must

```gherkin
Cenário: Visualização do perfil
  Dado que o usuário está autenticado
  Quando acessa seu perfil
  Então o sistema exibe os dados de perfil previstos em D-06 (nome e e-mail)
  E não exibe senha ou credenciais

Cenário: Atualização do nome
  Dado que o usuário está autenticado
  Quando atualiza seu nome com dados válidos
  Então o sistema salva a alteração
  E registra o evento de atualização de perfil

Cenário: Alteração de e-mail exige confirmação
  Dado que o usuário está autenticado
  Quando solicita alteração do e-mail
  Então o sistema exige confirmação antes de efetivar a alteração
  E não permite acesso com o novo e-mail antes da confirmação

Cenário: Alteração de senha autenticado
  Dado que o usuário está autenticado
  Quando altera sua senha informando a senha atual e uma nova senha válida
  Então o sistema atualiza a senha
  E registra o evento de alteração de senha

Cenário: Dados inválidos na atualização de perfil
  Dado que o usuário informa dados inválidos
  Quando tenta salvar o perfil
  Então o sistema exibe mensagens de validação
  E não aplica a alteração
```

### US-05 — Administrar múltiplos condomínios
**Como** síndico profissional, **quero** cadastrar, consultar e editar condomínios da minha organização, **para** administrar vários condomínios em um único ambiente.

- **Requisitos relacionados:** RF-06, RF-07
- **Decisões relacionadas:** D-01, D-03, D-05
- **Prioridade:** Must

```gherkin
Cenário: Cadastro de condomínio
  Dado que o usuário está autenticado e pertence a uma organização
  Quando informa os dados de um novo condomínio com o campo nome preenchido
  Então o sistema cria o condomínio vinculado à organização do usuário
  E o condomínio passa a ser exibido na lista de condomínios autorizados

Cenário: Validação de campos obrigatórios do condomínio
  Dado que o usuário está cadastrando um condomínio
  Quando deixa o campo nome vazio
  Então o sistema exibe erro de validação
  E não cria o condomínio

Cenário: Nome duplicado na mesma organização
  Dado que já existe um condomínio com o mesmo nome na organização
  Quando o usuário tenta cadastrar outro condomínio com esse nome
  Então o sistema impede a duplicidade conforme D-05
  E exibe mensagem de validação

Cenário: Listagem de condomínios autorizados
  Dado que o usuário está autenticado e vinculado a uma organização
  Quando acessa a lista de condomínios
  Então o sistema exibe somente os condomínios da(s) organização(ões) às quais o usuário tem autorização

Cenário: Consulta individualizada
  Dado que existe um condomínio cadastrado em uma organização à qual o usuário tem acesso
  Quando o usuário acessa os detalhes desse condomínio
  Então o sistema exibe suas informações individuais
  E mantém os dados separados dos demais condomínios

Cenário: Edição de condomínio
  Dado que o usuário tem permissão de edição sobre o condomínio
  Quando atualiza suas informações cadastrais com dados válidos
  Então o sistema salva as alterações
  E registra o evento de edição na auditoria
```

### US-06 — Ter isolamento e permissões respeitados
**Como** Product Owner/usuário do produto, **quero** que os dados sejam isolados por organização/condomínio e que as permissões sejam respeitadas, **para** que nenhum usuário acesse dados de outro condomínio ou organização indevidamente.

- **Requisitos relacionados:** RF-08, RNF-01
- **Decisões relacionadas:** D-03
- **Prioridade:** Must

```gherkin
Cenário: Acesso a condomínio de outra organização por identificador direto
  Dado que o usuário pertence apenas à Organização A
  E existe um condomínio vinculado à Organização B
  Quando o usuário tenta acessar ou editar esse condomínio informando o identificador diretamente
  Então o sistema nega a operação no servidor
  E não exibe nem altera os dados
  E registra a tentativa na auditoria

Cenário: Manipulação de identificadores enviados pelo cliente
  Dado que o usuário pertence apenas à Organização A
  Quando envia uma requisição com identificador de organização ou condomínio ao qual não tem autorização
  Então o sistema valida o vínculo no servidor e rejeita a operação
  E não confia apenas no identificador enviado pelo front-end

Cenário: Políticas de RLS no banco
  Dado que um usuário autenticado da Organização A acessa diretamente os dados via API do banco
  Quando tenta consultar ou alterar registros da Organização B
  Então as políticas de RLS impedem a operação

Cenário: Permissões por papel
  Dado que o usuário tem papel member na organização
  Quando tenta realizar operação restrita ao papel owner
  Então o sistema nega a operação
  E registra a tentativa na auditoria

Cenário: Acesso à lista de condomínios de outra organização
  Dado que existem condomínios nas Organizações A e B
  E o usuário pertence apenas à Organização A
  Quando consulta a lista de condomínios
  Então o sistema exibe apenas condomínios da Organização A
```

### US-07 — Registrar eventos relevantes para auditoria
**Como** responsável pela plataforma, **quero** que eventos relevantes de autenticação e gestão de condomínios sejam registrados, **para** permitir auditoria e investigação de acessos indevidos.

- **Requisitos relacionados:** RF-09, RNF-06
- **Prioridade:** Must

```gherkin
Cenário: Registro de eventos de autenticação
  Dado que o usuário realiza cadastro, login ou atualização de perfil
  Quando a operação é concluída
  Então o sistema registra o evento em audit_logs com autor, ação, recurso e data/hora
  E não registra senhas ou tokens em texto legível

Cenário: Registro de eventos de condomínios
  Dado que o usuário cria ou edita um condomínio
  Quando a operação é concluída
  Então o sistema registra o evento em audit_logs com autor, ação, recurso, organização/condomínio e data/hora

Cenário: Registro de tentativa de acesso não autorizado
  Dado que o usuário tenta acessar ou alterar dados de outro condomínio ou organização
  Quando a operação é negada
  Então o sistema registra o evento de tentativa na auditoria, sem permitir a operação
```

---

## 6. Regras de negócio

| ID | Regra de negócio | Origem / decisão | Prioridade |
|---|---|---|---|
| RN-01 | O cadastro de síndico exige e-mail válido e único e senha que atenda à política de segurança definida. | §5.1, §6 | Must |
| RN-02 | Todo síndico cadastrado deve estar associado a uma organização. Pela decisão D-01 aprovada, o cadastro cria automaticamente uma organização inicial e vincula o usuário como `owner`. | §5.1, D-01 (aprovada) | Must |
| RN-03 | Um síndico poderá administrar vários condomínios. | §9.1 | Must |
| RN-04 | Os dados de cada condomínio deverão permanecer isolados; o usuário só poderá acessar dados para os quais tenha autorização; não será permitido acesso entre organizações ou condomínios sem autorização. | §5.2, §9.2, §9.4 | Must |
| RN-05 | No MVP, moradores, conselheiros, funcionários e fornecedores não terão contas nem acesso direto à plataforma. | §3 | Must |
| RN-06 | Matriz inicial aprovada (D-03): `owner` administra dados da organização, membros e condomínios; `member` consulta, cadastra e edita condomínios da organização, sem administrar organização ou permissões. Não haverá UI de convites/gestão de membros neste incremento. | §5.1, §16.9, D-03 (aprovada) | Must |
| RN-07 | Campos cadastrais aprovados (D-05): nome obrigatório e único por organização; endereço opcional. Demais campos ficam para evolução posterior. | §5.2, D-05 (aprovada) | Must |
| RN-08 | Perfil no incremento 1 (decisão D-06 aprovada): visualizar nome e e-mail, alterar nome, alterar senha autenticado e alterar e-mail com confirmação. Avatar, preferências e exclusão de conta ficam fora. | §5.1, D-06 (aprovada) | Must |
| RN-09 | Exclusão de condomínio não faz parte deste incremento; o PRD §5.2 define cadastro, edição e consulta. | §5.2 | Must |
| RN-10 | Os módulos de documentos, IA/RAG, comunicados, atas, tarefas, WhatsApp e white-label não fazem parte deste incremento e não devem ser implementados antecipadamente. | PRD §5 e §13 | Must |
| RN-11 | A plataforma será gratuita no modelo inicial e o uso não poderá ser condicionado à contratação de seguros. | §9.9, §9.10 | Must |
| RN-12 | Eventos relevantes de autenticação e gestão de condomínios devem ser registrados em `audit_logs`, sem armazenar senhas ou tokens em texto legível. | §6, §8 | Must |
| RN-13 | Nenhuma parte deste documento está aprovada até autorização explícita do Product Owner; nenhuma funcionalidade pode ser implementada sem requisitos aprovados. | §15 | Must |

---

## 7. Tratamento de erros e exceções

| ID | Situação | Comportamento proposto | Observação |
|---|---|---|---|
| ER-01 | Cadastro com e-mail já existente | Impedir duplicidade e exibir mensagem adequada sem expor dados da conta existente. | — |
| ER-02 | E-mail inválido ou senha fora da política mínima | Exibir erro de validação no campo e não criar a conta. | Política de senha a detalhar no planejamento técnico. |
| ER-03 | Login com credenciais inválidas | Negar acesso com mensagem genérica, sem indicar qual dado está incorreto, sem criar sessão. | — |
| ER-04 | Acesso a área protegida sem sessão ou com sessão expirada | Bloquear acesso e redirecionar para autenticação, sem exibir dados protegidos. | — |
| ER-05 | Tentativa de acesso ou alteração de dados de outra organização/condomínio | Negar a operação no servidor, não exibir dados, registrar tentativa na auditoria. | Teste obrigatório de isolamento multi-tenant. |
| ER-06 | Token de recuperação de senha inválido ou expirado | Não alterar a senha; informar invalidez/expiração e permitir solicitar novo envio. | — |
| ER-07 | Falha no envio de e-mail de recuperação ou indisponibilidade do provedor de autenticação | Informar falha de forma clara, sem criar acesso alternativo; permitir nova tentativa posterior. | Detalhamento técnico no plano do Engineer. |
| ER-08 | Erro de validação ou falha ao salvar/editar condomínio | Exibir mensagem de erro, não confirmar sucesso e não aplicar alteração parcial. | — |
| ER-09 | Usuário sem permissão tenta executar operação restrita | Negar a operação e registrar tentativa na auditoria. | Depende da matriz D-03. |
| ER-10 | Falha no provisionamento da organização durante o cadastro | Não concluir o cadastro com usuário sem associação válida; informar erro e permitir nova tentativa. | Depende de D-01; comportamento transacional a detalhar pelo Engineer. |

---

## 8. Dependências

| ID | Dependência | Tipo | Observação |
|---|---|---|---|
| DEP-01 | PRD v1.0 aprovado pelo Product Owner | Produto | Registrado em `workspace/approvals/APROVACAO_PRD_SINDICO_ASSISTENTE_IA_v1.0.md` |
| DEP-02 | Aprovação explícita deste documento pelo Product Owner | Governança | Aprovada em 28/12/2026 — `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_1_FUNDACAO_v1.0.md` |
| DEP-03 | Validação das propostas D-01 a D-06 | Produto | Aprovadas pelo Product Owner em 28/12/2026 |
| DEP-04 | Conteúdo oficial do `AGENTS.md` | Governança | Arquivo atual está vazio |
| DEP-05 | Planejamento técnico e ADRs do Engineer | Engenharia | Stack, modelo de dados, migrations, RLS e testes |
| DEP-06 | Projeto Supabase (Auth, PostgreSQL, RLS) configurado | Infraestrutura | Ainda inexistente |
| DEP-07 | Aplicação Next.js/React/TypeScript/Tailwind/shadcn | Engenharia | Ainda inexistente |
| DEP-08 | Repositório remoto GitHub e política de branches (D-04) | Processo/infraestrutura | Aprovada pelo Product Owner em 28/12/2026 |
| DEP-09 | Monitoramento de erros e logs (Sentry e observabilidade) | Infraestrutura | Referência do PRD §7 |
| DEP-10 | Políticas de retenção/exclusão e requisitos LGPD | Jurídico/compliance | PRD §16.5, §16.6; necessário antes de produção |
| DEP-11 | Ambiente de testes e CI, incluindo testes de isolamento multi-tenant | Qualidade | Critério de aceite do MVP (PRD §12.12) |

---

## 9. Riscos do incremento

| ID | Risco | Impacto | Mitigação proposta |
|---|---|---|---|
| RI-01 | Implementação iniciar ou mudança de escopo ocorrer sem aprovação explícita do Product Owner | Retrabalho e violação do processo | Alterações de escopo exigem aprovação explícita do Product Owner (PRD §15); implementação somente após planejamento técnico e autorização |
| RI-02 | Vazamento ou acesso cruzado entre organizações/condomínios (IDOR) | Crítico | Validar autorização no servidor, RLS em todas as tabelas de tenant e testes explícitos de acesso cruzado |
| RI-03 | RLS ausente, permissiva ou desabilitada | Crítico | Default deny; políticas por operação; testes automatizados; proibição de desabilitar RLS |
| RI-04 | Falhas de sessão/autenticação (cookies inseguros, exposição de tokens, senhas fracas) | Alto | Usar Supabase Auth com cookies httpOnly; política de senha; não logar segredos; revisão de segurança |
| RI-05 | Falha no provisionamento de organização (D-01) gerar usuário sem associação válida | Médio | Detalhar fluxo transacional de cadastro no planejamento técnico e testar o cenário de falha |
| RI-06 | Matriz de papéis/permissões aprovada ser implementada de forma permissiva demais | Alto | Aplicar menor privilégio conforme D-03 e cobrir com testes de autorização |
| RI-07 | Escopo do incremento crescer com módulos de fases posteriores (documentos, IA, comunicados, white-label) | Médio | Respeitar o escopo declarado na Seção 1; mudanças exigem aprovação do Product Owner |
| RI-08 | Segredos ou credenciais expostos por `.gitignore` vazio/configuração inadequada | Alto | Preencher `.gitignore`; segredos apenas em variáveis de ambiente; revisão antes do commit |
| RI-09 | Requisitos de LGPD (retenção/exclusão) ainda pendentes | Alto | Coleta mínima desde já; não armazenar dados desnecessários; definir políticas antes de produção |
| RI-10 | Dependência de e-mail/Supabase Auth para cadastro e recuperação de senha | Médio | Tratar indisponibilidade com mensagens claras; monitorar falhas; documentar comportamento no plano técnico |
| RI-11 | Auditoria registrar dados sensíveis em excesso | Médio | Não registrar senhas/tokens; limitar metadados ao necessário e definir retenção de logs |

---

## 10. Priorização MoSCoW

### Must — obrigatório neste incremento

| ID | Item |
|---|---|
| RF-01 | Cadastro de síndico |
| RF-02 | Autenticação (login/logout) e sessão |
| RF-03 | Recuperação de senha |
| RF-04 | Gerenciamento de perfil |
| RF-05 | Associação do usuário a uma organização |
| RF-06 | Cadastro de condomínios |
| RF-07 | Consulta, edição e informações individualizadas de condomínios |
| RF-08 | Isolamento e autorização por organização/condomínio |
| RF-09 | Registro de eventos relevantes de autenticação e gestão de condomínios |
| RNF-01 | Segurança multi-tenant e RLS |
| RNF-02 | Privacidade e LGPD |
| RNF-03 | Desempenho e responsividade |
| RNF-04 | Tratamento de erros e disponibilidade |
| RNF-05 | Escalabilidade e desacoplamento |
| RNF-06 | Observabilidade |
| RNF-07 | Segurança de autenticação e credenciais |

### Should e Could

Nenhum item foi classificado como Should ou Could neste incremento; itens não definidos dependem de decisão do Product Owner e não foram antecipados.

### Won't — fora deste incremento

| Item | Motivo |
|---|---|
| Gestão documental (upload, armazenamento, indexação) | Fase 2 do roadmap |
| Assistente de IA e busca documental/RAG | Fase 3 |
| Gerador de Comunicados | Fase 4; requisitos próprios não aprovados |
| Gerador de atas e tarefas | Fase 5 |
| Integração com WhatsApp | Fase 6 |
| White-label e identidade visual | Fase 7 |
| Portal/aplicativo para moradores | Fora do escopo do MVP (PRD §10) |
| Contas para fornecedores | Fora do escopo do MVP (PRD §10) |
| Gestão financeira completa, boletos, controle bancário, folha de pagamento | Fora do escopo do MVP (PRD §10) |
| Cotação/contratação automática de seguros e marketplace de fornecedores | Fora do escopo do MVP (PRD §10) |
| Envio indiscriminado de mensagens em massa | Fora do escopo do MVP (PRD §10) |
| Aplicativo nativo Android/iOS | Fora do escopo do MVP (PRD §10) |
| Exclusão de condomínios | Não prevista no PRD §5.2 para este incremento |
| UI de convites/gestão de membros da organização | Não detalhada no PRD §5.1; fora até decisão do Product Owner |

---

## 11. Validação e próximos passos

### 11.1 Decisões aprovadas pelo Product Owner

- [x] **D-01** — Criação automática de organização inicial no cadastro do síndico, com vínculo como `owner`. (aprovada em 28/12/2026)
- [x] **D-02** — Autenticação inicial por e-mail e senha via Supabase Auth, sem login social/MFA neste incremento. (aprovada em 28/12/2026)
- [x] **D-03** — Matriz inicial de papéis: `owner` e `member`, sem UI de convites/gestão de membros neste incremento. (aprovada em 28/12/2026)
- [x] **D-04** — Repositório privado no GitHub, `main` protegida e merge via Pull Request. (aprovada em 28/12/2026)
- [x] **D-05** — Campos mínimos do condomínio: nome obrigatório e único por organização; endereço opcional. (aprovada em 28/12/2026)
- [x] **D-06** — Escopo do perfil: nome, e-mail com confirmação e alteração de senha autenticado. (aprovada em 28/12/2026)

### 11.2 Aprovação dos requisitos

- [x] O Product Owner aprovou este documento como especificação do Incremento 1 em 28/12/2026 (manifestação: "ok, tudo aprovado"), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_1_FUNDACAO_v1.0.md`.

### 11.3 Próximos passos

1. O Engineer elabora o planejamento técnico do Incremento 1: arquitetura, estrutura de pastas, modelo de dados, migrations, políticas RLS, estratégia de autenticação, observabilidade e testes de isolamento multi-tenant.
2. O Engineer registra as decisões técnicas em ADRs, conforme `docs/decisions/`.
3. Somente após autorização explícita do Product Owner o Engineer inicia a implementação, executa os testes e documenta os resultados.
4. O Product Owner valida a entrega antes de considerar o incremento concluído.

---

## 12. Histórico de versões

| Versão | Data | Status | Descrição |
|---|---|---|---|
| 0.1 | 28/12/2026 | DRAFT / PENDING_APPROVAL | Proposta inicial de requisitos do Incremento 1, com decisões D-01 a D-06 propostas para validação. |
| 1.0 | 28/12/2026 | APPROVED | Documento e decisões D-01 a D-06 aprovados explicitamente pelo Product Owner. Sem alteração de escopo em relação à versão 0.1. |

---

**Fim do documento.** Documento **aprovado pelo Product Owner em 28/12/2026**. A implementação permanece condicionada ao planejamento técnico do Engineer e à autorização explícita do Product Owner.
