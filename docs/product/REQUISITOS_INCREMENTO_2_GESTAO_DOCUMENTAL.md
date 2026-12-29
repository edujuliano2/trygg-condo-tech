# Requisitos — Incremento 2: Gestão Documental

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 2 — Gestão documental (upload, armazenamento seguro, consulta, substituição/exclusão e permissões por condomínio)
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0, **aprovado pelo Product Owner em 28/12/2026**
**Documento anterior:** `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md` — v1.0 (APPROVED, entregue e em produção)
**Versão deste documento:** 1.0
**Data:** 29/12/2026
**Responsável:** Product Manager
**Status:** ✅ **APPROVED** — aprovado pelo Product Owner em 29/12/2026 (D-07 a D-14 aprovadas; registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md`)

> **Aviso:** este documento deriva do PRD oficial (§5.4, §5.2, §6, §7, §8, §9, §11 e §16) e das decisões aprovadas (D-01 a D-06, ADRs 001–009). As decisões **D-07 a D-14 foram aprovadas explicitamente pelo Product Owner em 29/12/2026** (manifestação: “pode seguir, com as suas recomendaçoes para d7 e d14”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md`. O início da implementação permanece condicionado ao planejamento técnico do Engineer e à autorização explícita do Product Owner (PRD §15; `engineer.md` §3).

---

## 1. Objetivo e escopo do incremento

### 1.1 Objetivo

Permitir que o síndico profissional **armazene, organize e recupere os documentos de cada condomínio** com segurança e isolamento entre organizações/condomínios, entregando a parte de **gestão documental** da Fase 2 do roadmap (PRD §5.4, §13), pré-requisito para o Assistente de IA (Fase 3).

### 1.2 Dentro do escopo deste incremento

- Upload de documentos (com validação de formato/tamanho).
- Associação obrigatória de cada documento a **um condomínio** da organização do usuário.
- Armazenamento seguro em bucket privado (Supabase Storage) com acesso controlado.
- Metadados mínimos do documento (título/descrição, arquivo, autor, datas).
- Listagem e consulta dos documentos de um condomínio.
- Recuperação/download seguro do arquivo (URL assinada de curta duração).
- Substituição de documento (novo arquivo para o mesmo documento).
- Exclusão de documento conforme permissões.
- Controle de acesso por usuário/organização/condomínio (RLS + Storage) e auditoria dos eventos.
- Estados de UI (carregando, vazio, erro, sucesso), responsividade e acessibilidade conforme ADR-009.

### 1.3 Fora do escopo deste incremento

- **Indexação para IA / RAG** (extração de texto, chunks, embeddings, pgvector, busca semântica) — Fase 3, conforme D-07 aprovada e à definição do provedor de IA (PRD §16.3).
- Assistente de IA conversacional (Fase 3).
- Gerador de comunicados (Fase 4), atas/tarefas (Fase 5), WhatsApp (Fase 6).
- White-label / identidade visual (Fase 7).
- Categorias/tags, versionamento/histórico de versões, compartilhamento externo de documentos, aprovação de documentos, antivírus/scan de malware (D-09, D-11 e D-13 aprovadas).
- Portal/aplicativo para moradores, contas de fornecedores e demais itens do PRD §10.
- Exclusão de condomínios, convites/gestão de membros, avatar/preferências de conta (fora desde o Incremento 1).
- Política definitiva de retenção/exclusão LGPD de documentos e contas (PRD §16.6) — permanece pendência (parking lot PL-09); aplicar o mínimo definido em D-11.

---

## 2. O que já está definido no PRD (não é decisão nova)

| ID | Definição | Origem |
|---|---|---|
| B-01 | O sistema deve permitir upload de documentos, associação a um condomínio, organização e armazenamento seguro, consulta e recuperação, controle de acesso aos arquivos e exclusão ou substituição conforme permissões. | PRD §5.4 |
| B-02 | Formatos e limites de upload devem ser definidos no detalhamento (técnico/produto). | PRD §5.4, §16.1, §16.2 |
| B-03 | Documentos e dados devem ficar separados por condomínio; dados de cada condomínio isolados (organização/condomínio). | PRD §5.2, §9.2 |
| B-04 | O usuário só acessa dados para os quais tem autorização; o assistente/IA só usa informações autorizadas. | PRD §9.4, §11 |
| B-05 | Arquitetura de referência: arquivos em **Supabase Storage**; segurança por **RLS**; dados em PostgreSQL/Supabase. | PRD §7, §8 (`condominium_documents`) |
| B-06 | Requisitos não funcionais: segurança, LGPD (coleta mínima, controle de acesso, retenção/exclusão a definir), desempenho (interface responsiva, processamento assíncrono para tarefas demoradas, tratamento de erros/indisponibilidade de serviços externos), escalabilidade, observabilidade (logs, monitoramento de erros, indicadores). | PRD §6 |
| B-07 | Registro de eventos relevantes em `audit_logs` (autor, ação, recurso, organização/condomínio, data/hora), sem segredos/dados sensíveis desnecessários. | PRD §6, §8; ADR-006 |
| B-08 | Papéis e permissões: `owner` e `member` (D-03 aprovada); `member` gerencia condomínios da organização; administração da organização é `owner`. | D-03 (Incremento 1) |
| B-09 | Critério de aceite do MVP: "Conseguir cadastrar e consultar documentos". | PRD §12.4 |
| B-10 | Entidade conceitual `condominium_documents`; `document_chunks` relacionada a RAG (Fase 3). | PRD §8 |

**Pontos pendentes no PRD §16 relacionados a este incremento:** §16.1 limites de armazenamento por síndico/condomínio; §16.2 formatos e tamanho máximo; §16.3 provedores/modelos de IA (afeta indexação); §16.6 política de exclusão de documentos e contas; §16.9 permissões administrativas e suporte; §16.11 custos operacionais e limites de consumo.

---

## 3. Decisões propostas para aprovação do Product Owner

> As decisões abaixo foram **aprovadas explicitamente pelo Product Owner em 29/12/2026** (manifestação: “pode seguir, com as suas recomendaçoes para d7 e d14”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md`. Classificação: **A** = decisão de produto (PO); **B** = técnica (Engineer propõe, PO valida); **C** = operacional.

| ID | Tema | Proposta | Class. | Impacto |
|---|---|---|---|---|
| **D-07** | Escopo da indexação para IA | **Não** incluir indexação/RAG (extração de texto, chunks, embeddings, pgvector) no Incremento 2. Entregar apenas upload/armazenamento/consulta/download/substituição/exclusão. A indexação vai para o Incremento 3 (Assistente IA), quando o provedor/modelo de IA for definido (§16.3). Deixar o modelo preparado (tabela `condominium_documents`) para evolução. | A | RF-01..RF-10; escopo/realidade do incremento |
| **D-08** | Formatos e limites de upload | Aceitar: **PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG/JPEG**. Tamanho máximo por arquivo: **20 MB**. Limite total de armazenamento por organização: **5 GB** (proposta — PRD §16.1). Rejeitar demais formatos/tamanhos com mensagem clara. | A | RF-01, RN-01, ER-01/ER-02; UX |
| **D-09** | Metadados e organização | Cada documento pertence a **exatamente um condomínio**. Campos: **título** (obrigatório; padrão = nome do arquivo; máx. 150) e **descrição** (opcional; máx. 500); arquivo (nome original, tipo, tamanho), autor do upload e datas. Sem categorias/tags/favoritos neste incremento. | A | RF-01, RF-02, RN-02 |
| **D-10** | Permissões sobre documentos | `owner` e `member` podem enviar, consultar, baixar, substituir e excluir documentos dos condomínios da própria organização (mesma matriz de D-03 para condomínios). Acesso a condomínio/documento de outra organização é negado (mensagem genérica + auditoria). | A | RF-03, RF-06, RF-07, RN-04, RN-06 |
| **D-11** | Substituição e exclusão | **Substituição:** enviar um novo arquivo para o mesmo documento (atualiza arquivo/metadados do arquivo; **sem histórico de versões**) e registra auditoria. **Exclusão:** remove o registro e o arquivo do Storage (**hard delete**), com confirmação explícita na UI e auditoria. | A | RF-04, RF-05, RN-03, ER-04 |
| **D-12** | Acesso aos arquivos | Bucket **privado** (sem URL pública). Download/visualização somente por **URL assinada de curta duração** (proposta: 60 s) gerada no servidor após validação de sessão/tenant. | B | RF-03, RNF-01 |
| **D-13** | Validação do upload | Validar extensão + MIME declarado + assinatura binária (magic bytes) quando aplicável; rejeitar conteúdo divergente. **Sem** antivírus/scan de malware neste incremento (registrar no backlog). | B | RF-01, ER-01/ER-03 |
| **D-14** | Eventos de auditoria | Registrar em `audit_logs`: `document.uploaded`, `document.replaced`, `document.deleted`, `document.downloaded` (sem URL/segredo) e `security.access_denied` / `security.role_denied`; metadados sem conteúdo do arquivo. Implementação pelo Engineer conforme ADR-006. | B | RF-08, RNF-06 |

> **Decisões já aprovadas que continuam valendo:** D-01 a D-06 (Incremento 1), D-04 (PR/branches), ADR-008 (toda operação de banco via MCP `supabase-condo`), ADR-009 (UI/UX — responsividade, acessibilidade, estados).

---

## 4. Requisitos funcionais (RF)

| ID | Requisito funcional | Origem no PRD | Decisões | Prioridade |
|---|---|---|---|---|
| RF-01 | Permitir upload de documentos por condomínio, com validação de formato, tamanho e conteúdo conforme D-08/D-13, exibindo progresso/estado e mensagens de erro claras. | §5.4 | D-08, D-13 | Must |
| RF-02 | Associar cada documento a exatamente um condomínio (obrigatório) e registrar metadados mínimos (título, descrição, arquivo, autor, datas) conforme D-09. | §5.4 | D-09 | Must |
| RF-03 | Permitir listar/consultar os documentos de um condomínio (com título, tipo/tamanho, data, autor) e recuperar/baixar o arquivo por URL assinada de curta duração, após validação de autorização. | §5.4 | D-10, D-12 | Must |
| RF-04 | Permitir substituir o arquivo de um documento existente (mesmo documento, sem histórico de versões), atualizando metadados do arquivo e registrando auditoria. | §5.4 | D-10, D-11 | Must |
| RF-05 | Permitir excluir um documento (registro + arquivo no Storage), com confirmação explícita e registro de auditoria. | §5.4 | D-10, D-11 | Must |
| RF-06 | Aplicar autorização por usuário/organização/condomínio em todas as operações de documentos e arquivos, impedindo acesso indevido entre organizações/condomínios (RLS + Storage). | §6, §9.2, §9.4 | D-10 | Must |
| RF-07 | Negar acesso a documento/condomínio de outra organização com mensagem genérica e registrar tentativa de acesso negada para auditoria. | §6, §9.4, §11 | D-10, D-14 | Must |
| RF-08 | Registrar eventos relevantes de documentos (upload, substituição, exclusão, download e acessos negados) em `audit_logs`, sem armazenar conteúdo do arquivo ou segredos. | §6, §8 (`audit_logs`) | D-14 | Must |
| RF-09 | Aplicar os limites de formato, tamanho por arquivo e armazenamento total da organização, informando claramente quando um limite for atingido. | §5.4, §16.1, §16.2 | D-08 | Must |
| RF-10 | Exibir estados de carregamento, vazio, erro e sucesso nas telas de documentos, com confirmação de ações destrutivas e feedback acessível (ADR-009). | §6 (desempenho/UX), ADR-009 | — | Must |

---

## 5. Requisitos não funcionais (RNF)

> O PRD não define metas numéricas; valores técnicos (timeouts, tamanho de página, tempo de URL assinada) serão propostos pelo Engineer e validados pelo PO.

| ID | Categoria | Requisito não funcional | Origem | Prioridade |
|---|---|---|---|---|
| RNF-01 | Segurança multi-tenant | Isolamento rigoroso por organização/condomínio em banco (RLS) e Storage; bucket privado; validação de sessão e tenant no servidor; URL assinada de curta duração (D-12); nunca confiar em IDs vindos do cliente. | §6, §9.2, §9.4; ADR-004 | Must |
| RNF-02 | Privacidade e LGPD | Coleta mínima de metadados; não armazenar dados pessoais desnecessários; exclusão efetiva do arquivo no Storage (D-11); política formal de retenção/exclusão permanece pendência (PL-09) antes de produção com dados reais. | §6 | Must |
| RNF-03 | Desempenho e responsividade | Interface responsiva mobile-first; uploads não bloqueantes com feedback; listagens eficientes/paginadas; processamento pesado assíncrono quando aplicável. | §6 | Must |
| RNF-04 | Tratamento de erros e disponibilidade | Tratar indisponibilidade/erro do Supabase Storage e do banco sem expor detalhes sensíveis; permitir nova tentativa; mensagens em pt-BR. | §6 | Must |
| RNF-05 | Escalabilidade e desacoplamento | Modelo preparado para múltiplos condomínios/organizações e para indexação futura (Fase 3) sem reconstrução; serviços desacoplados. | §6 | Must |
| RNF-06 | Observabilidade | Logs estruturados sem conteúdo sensível; monitoramento de erros (Sentry quando configurado); auditoria em `audit_logs` (RF-08). | §6; ADR-006 | Must |
| RNF-07 | UI/UX e acessibilidade | Seguir ADR-009/`engineer.md` §5.1: tokens neutros, responsividade, acessibilidade (labels, foco, erros acessíveis), estados completos, copy pt-BR. | ADR-009; §6 | Must |
| RNF-08 | Proteção de credenciais e segredos | Nenhum segredo no repositório; service role apenas no servidor; URLs assinadas nunca persistidas em log/auditoria. | §6; ADR-001 | Must |

---

## 6. Histórias de usuário e critérios de aceite

> Critérios no formato Gherkin (Dado/Quando/Então). As decisões D-07 a D-14 foram aprovadas pelo Product Owner em 29/12/2026; os critérios abaixo são critérios aprovados.

### US-01 — Enviar documento para um condomínio
**Como** síndico autenticado, **quero** enviar documentos para um condomínio, **para** mantê-los armazenados e disponíveis para consulta.
- **Requisitos:** RF-01, RF-02, RF-09 · **Decisões:** D-08, D-09, D-13 · **Prioridade:** Must

```gherkin
Cenário: Upload válido
  Dado que estou autenticado e seleciono um condomínio da minha organização
  E informo um arquivo em formato permitido dentro do limite de tamanho
  Quando confirmo o envio
  Então o documento é gravado no condomínio selecionado com os metadados mínimos
  E aparece na lista de documentos do condomínio
  E o evento document.uploaded é registrado na auditoria

Cenário: Formato ou tamanho inválido
  Dado que seleciono um arquivo de formato não permitido ou acima do limite
  Quando tento enviar
  Então o sistema rejeita o upload com mensagem clara em pt-BR
  E nenhum registro ou arquivo é criado

Cenário: Limite de armazenamento da organização atingido
  Dado que o total armazenado da organização já atingiu o limite
  Quando tento enviar novo arquivo que excederia o limite
  Então o sistema impede o envio com mensagem específica
  E nenhum arquivo é gravado

Cenário: Condomínio de outra organização
  Dado que tento enviar documento para um condomínio ao qual não tenho autorização
  Quando envio a requisição
  Então o sistema nega o acesso com mensagem genérica
  E registra security.access_denied
```

### US-02 — Consultar documentos de um condomínio
**Como** síndico autenticado, **quero** listar e consultar os documentos de um condomínio, **para** encontrar rapidamente o que preciso.
- **Requisitos:** RF-02, RF-03, RF-06 · **Decisões:** D-09, D-10 · **Prioridade:** Must

```gherkin
Cenário: Listagem autorizada
  Dado que tenho autorização sobre o condomínio
  Quando acesso a lista de documentos
  Então vejo os documentos do condomínio com título, tipo, tamanho e data
  E não vejo documentos de outros condomínios ou organizações

Cenário: Condomínio sem documentos
  Dado que o condomínio não possui documentos
  Quando acesso a lista
  Então vejo o estado vazio com orientação para enviar o primeiro documento

Cenário: Listagem de condomínio de outra organização
  Dado que tento listar documentos de um condomínio de outra organização
  Quando faço a requisição
  Então o acesso é negado sem revelar existência de dados
```

### US-03 — Recuperar/baixar documento com segurança
**Como** síndico autenticado, **quero** abrir ou baixar um documento do condomínio, **para** utilizá-lo no meu trabalho.
- **Requisitos:** RF-03, RF-06, RF-08 · **Decisões:** D-10, D-12 · **Prioridade:** Must

```gherkin
Cenário: Download autorizado
  Dado que tenho autorização sobre o documento
  Quando solicito o download
  Então o sistema gera uma URL assinada de curta duração
  E o arquivo é entregue apenas por essa URL
  E o evento document.downloaded é registrado na auditoria (sem a URL)

Cenário: Acesso a documento de outra organização
  Dado que tento baixar um documento de outra organização
  Quando faço a requisição
  Então o sistema nega o acesso com mensagem genérica
  E registra security.access_denied
```

### US-04 — Substituir documento
**Como** síndico autenticado, **quero** substituir o arquivo de um documento existente, **para** manter a versão correta armazenada.
- **Requisitos:** RF-04, RF-08, RF-09 · **Decisões:** D-10, D-11, D-13 · **Prioridade:** Must

```gherkin
Cenário: Substituição válida
  Dado que tenho autorização sobre o documento
  E envio um novo arquivo válido para o mesmo documento
  Quando confirmo a substituição
  Então o arquivo anterior é removido e o novo arquivo passa a ser o vigente
  E os metadados do arquivo são atualizados
  E o evento document.replaced é registrado na auditoria

Cenário: Substituição com arquivo inválido
  Dado que envio arquivo fora do formato/tamanho permitido
  Quando confirmo
  Então a substituição é rejeitada com mensagem clara
  E o arquivo anterior permanece inalterado
```

### US-05 — Excluir documento
**Como** síndico autenticado, **quero** excluir um documento, **para** remover arquivos que não são mais necessários.
- **Requisitos:** RF-05, RF-08 · **Decisões:** D-10, D-11 · **Prioridade:** Must

```gherkin
Cenário: Exclusão confirmada
  Dado que tenho autorização sobre o documento
  E confirmo explicitamente a exclusão
  Quando a ação é executada
  Então o registro e o arquivo no Storage são removidos
  E o documento deixa de aparecer na listagem
  E o evento document.deleted é registrado na auditoria

Cenário: Exclusão não confirmada
  Dado que abro a confirmação de exclusão
  Quando cancelo
  Então nenhuma alteração é feita

Cenário: Exclusão de documento de outra organização
  Dado que tento excluir documento de outra organização
  Quando faço a requisição
  Então o acesso é negado com mensagem genérica
  E registra security.access_denied
```

### US-06 — Isolamento e permissões respeitados
**Como** responsável pela plataforma, **quero** que documentos e arquivos respeitem o isolamento entre organizações e condomínios, **para** proteger os dados dos clientes.
- **Requisitos:** RF-06, RF-07 · **Decisões:** D-10 · **Prioridade:** Must

```gherkin
Cenário: RLS no banco
  Dado um documento do condomínio da organização A
  Quando um usuário da organização B consulta ou altera o registro
  Então nenhuma linha é retornada/afetada
  E a operação direta no banco é negada (42501)

Cenário: URLs assinadas não permitem acesso cruzado
  Dado que não tenho autorização sobre o condomínio
  Quando tento obter URL assinada do documento
  Então o sistema nega a geração da URL

Cenário: Member da mesma organização
  Dado que sou member da organização do condomínio
  Quando envio, consulto ou substituo documentos do condomínio
  Então a operação é permitida (D-03/D-10)
```

### US-07 — Auditoria dos eventos de documentos
**Como** responsável pela plataforma, **quero** registrar os eventos relevantes de documentos, **para** rastrear uso e tentativas de acesso indevido.
- **Requisitos:** RF-08 · **Decisões:** D-14 · **Prioridade:** Must

```gherkin
Cenário: Eventos de documentos
  Dado que realizo upload, substituição, exclusão ou download de documento
  Quando a operação é concluída
  Então um registro é gravado em audit_logs com autor, ação, recurso, organização/condomínio e data/hora
  E nenhum conteúdo do arquivo, URL assinada ou segredo é gravado
```

---

## 7. Regras de negócio

| ID | Regra | Origem/decisão |
|---|---|---|
| RN-01 | Somente formatos e tamanhos aprovados são aceitos; o arquivo deve corresponder ao tipo declarado. | D-08, D-13 |
| RN-02 | Todo documento pertence a exatamente um condomínio existente da organização do usuário; título obrigatório (máx. 150) e descrição opcional (máx. 500). | D-09 |
| RN-03 | Substituição mantém o mesmo documento e não guarda histórico de versões; exclusão remove registro e arquivo (hard delete). | D-11 |
| RN-04 | `owner` e `member` têm as mesmas permissões sobre documentos da própria organização; nenhuma organização/condomínio acessa dados de outro. | D-10, D-03 |
| RN-05 | O bucket é privado; nenhum arquivo é público; acesso apenas por URL assinada de curta duração gerada após autorização no servidor. | D-12, §6 |
| RN-06 | Acesso negado responde com mensagem genérica (não revela existência do recurso) e gera auditoria. | §11, D-14 |
| RN-07 | O armazenamento total da organização e o tamanho por arquivo respeitam os limites aprovados. | D-08 |
| RN-08 | Nenhum conteúdo de arquivo ou dado sensível é gravado em logs/auditoria. | §6, ADR-006 |

---

## 8. Tratamento de erros e exceções

| ID | Cenário | Comportamento esperado | Prioridade |
|---|---|---|---|
| ER-01 | Formato não permitido | Rejeitar com mensagem clara em pt-BR listando os formatos aceitos; nenhum arquivo/registro criado | Must |
| ER-02 | Arquivo acima do tamanho máximo ou limite da organização excedido | Rejeitar com mensagem específica | Must |
| ER-03 | Conteúdo do arquivo divergente do tipo declarado | Rejeitar upload com mensagem clara | Must |
| ER-04 | Falha no Storage durante upload/substituição | Não deixar registro órfão; mensagem de erro com possibilidade de nova tentativa; registrar log/monitoramento | Must |
| ER-05 | Documento ou condomínio inexistente ou de outra organização | Mensagem genérica ("Documento não encontrado.") + auditoria `security.access_denied` | Must |
| ER-06 | Sessão inválida/expirada | Redirecionar para login; nenhum dado exposto | Must |
| ER-07 | Exclusão falha parcialmente (arquivo/registro) | Garantir consistência (ordem/estratégia definida no planejamento técnico), registrar log e informar erro | Must |
| ER-08 | Indisponibilidade do Supabase Storage | Mensagem de indisponibilidade temporária, sem expor detalhes técnicos; log/observabilidade | Must |

---

## 9. Dependências

| ID | Dependência | Situação |
|---|---|---|
| DEP-01 | Incremento 1 concluído (auth/sessão/perfil, multi-tenant/RLS, condomínios, auditoria, UI base) | Entregue e em produção |
| DEP-02 | Supabase Storage habilitado/configurado no stack self-hosted (bucket privado + policies) | **Verificar com o Engineer** no planejamento técnico (não validado neste documento) |
| DEP-03 | Migrations/RLS/Storage e verificações de banco exclusivamente via MCP `supabase-condo` (ADR-008) | Vigente |
| DEP-04 | Definições de D-07 a D-14 aprovadas pelo Product Owner | Pendente |
| DEP-05 | Limites/custos de armazenamento no stack e no Vercel (upload de arquivos grandes em Server Actions/Route Handlers — verificar limites de body) | Engineer valida no planejamento |
| DEP-06 | Sentry (PL-01) para monitoramento de erros — integração preparada, ativa quando houver DSN | Adiado (parking lot) |
| DEP-07 | Política LGPD de retenção/exclusão (PL-09) | Adiada — não bloqueia o incremento local/homologação; bloqueia produção com dados reais |

---

## 10. Riscos do incremento

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| RD-01 | Vazamento entre organizações/condomínios via documento ou URL | Crítico | RLS + validação no servidor + bucket privado/URLs assinadas + testes de isolamento (matriz T-01 a T-12) |
| RD-02 | Bucket/policies do Storage configurados incorretamente (público) | Crítico | Checklist de configuração + teste de acesso anônimo negado + revisão no PR |
| RD-03 | Limites de payload do Vercel/Next (Server Action) excedidos por uploads | Médio | Definir estratégia técnica (Route Handler/upload direto com URL assinada) no planejamento |
| RD-04 | Registro órfão se Storage falhar no meio da operação | Médio | Ordem de operações/compensação definida no plano técnico; testes de falha |
| RD-05 | Crescimento de armazenamento/custos sem limite efetivo | Médio | Cota por organização (D-08) + monitoramento |
| RD-06 | Arquivo malicioso (malware) armazenado | Médio | Validação de tipo/assinatura binária (D-13); antivírus fora do escopo (backlog) |
| RD-07 | LGPD/retenção não definida antes de produção | Alto (antes de produção) | Manter PL-09; não usar dados reais de titulares antes da política |

---

## 11. Priorização MoSCoW

### Must
RF-01 a RF-10; RNF-01 a RNF-08; US-01 a US-07; ER-01 a ER-08.

### Should
- Busca/filtro simples por título na listagem de documentos.
- Indicador de uso de armazenamento da organização na UI.
- Paginação/ordenação configurável da listagem.

### Could
- Categorias/tags e favoritos em documentos.
- Pré-visualização de PDF/imagem na tela.

### Won't (fora deste incremento)
- Indexação/RAG, embeddings, busca semântica (Incremento 3 — ver D-07).
- Versionamento/histórico de versões de documentos.
- Antivírus/scan de malware.
- Compartilhamento externo de documentos (links públicos).
- Aprovação/fluxo de revisão de documentos.
- Edição colaborativa, comentários.

---

## 12. Validação e próximos passos

### 12.1 Decisões aprovadas pelo Product Owner
D-07 a D-14 **aprovadas em 29/12/2026** conforme recomendação do PM/Engineer (seção 3), registradas em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md`.

### 12.2 Aprovação dos requisitos
Requisitos do Incremento 2 **APPROVED** pelo Product Owner em 29/12/2026 (versão 1.0).

### 12.3 Próximos passos
1. ✅ Concluído — Product Owner aprovou este documento e as decisões D-07 a D-14 em 29/12/2026.
2. Engineer elabora o planejamento técnico do Incremento 2 (modelo de dados, bucket/policies do Storage, estratégia de upload, RLS, testes) e ADRs aplicáveis.
3. Implementação em entregas pequenas (proposta inicial: E1 banco/Storage/RLS; E2 upload/listagem/download; E3 substituição/exclusão; E4 auditoria/observabilidade/ajustes), cada uma com PR e autorização do PO.
4. Itens adiados (Sentry, CI avançado, E2E, LGPD etc.) permanecem em `workspace/backlog/PARKING_LOT.md`.

---

## 13. Histórico de versões

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 0.1 | 29/12/2026 | Product Manager | Rascunho inicial do Incremento 2 (Gestão Documental) a partir do PRD §5.4/§6/§7/§8/§9/§16; decisões D-07 a D-14 propostas e marcadas como pendentes |
| 1.0 | 29/12/2026 | Product Manager | Aprovado pelo Product Owner em 29/12/2026; D-07 a D-14 aprovadas conforme recomendação (registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md`) |
