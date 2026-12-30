# Síndico Assistente IA — Trygg Condo Tech

Plataforma SaaS multi-tenant para síndicos profissionais administrarem múltiplos condomínios em um único ambiente, com isolamento rigoroso de dados entre organizações.

## Incremento atual — Incrementos 1 (Fundação), 2 (Gestão Documental), 3 (Assistente de IA e RAG), 4 (Gerador de Comunicados), 5 (Gerador de Atas e Tarefas) e 6 (Entrada por Voz / Ditado)

Escopo aprovado do Incremento 1 (ver `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md`):

- Cadastro de síndicos, login, logout e recuperação de senha (e-mail/senha via Supabase Auth).
- Organização inicial criada automaticamente no cadastro, com o usuário vinculado como `owner`.
- Perfil: visualizar nome/e-mail, atualizar nome, alterar senha autenticado e alterar e-mail com confirmação.
- Condomínios: listar, cadastrar, consultar e editar (nome obrigatório e único por organização; endereço opcional).
- Isolamento multi-tenant com Row Level Security (RLS) e validação de autorização no servidor.
- Auditoria de eventos relevantes (`audit_logs`) e observabilidade (logs JSON e Sentry).

Escopo aprovado do Incremento 2 — Gestão Documental (ver `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` e `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md`):

- Upload de documentos por condomínio (PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG/JPEG; máx. 20 MB/arquivo; cota 5 GiB/organização) com validação de extensão, MIME e magic bytes.
- Bucket privado `condominium-documents` no Supabase Storage; upload direto via URL assinada de upload; download somente por URL assinada de 60 s gerada no servidor após autorização.
- Listagem paginada, detalhe, substituição do arquivo (sem histórico de versões) e exclusão definitiva (registro + arquivo) com confirmação.
- Isolamento multi-tenant em banco (RLS em `condominium_documents`) e Storage (policies por caminho `org/condomínio/documento/uuid.ext`).
- Auditoria: `document.uploaded`, `document.replaced`, `document.deleted` (triggers atômicos), `document.downloaded` e `security.access_denied` (aplicação via service_role), sem conteúdo/URL assinada.

Escopo aprovado do Incremento 3 — Assistente de IA e Busca Documental (RAG) (ver `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` e `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md`):

- Indexação automática e assíncrona dos documentos em **PDF, DOCX e TXT** (pgvector 1536 dimensões, chunking ~1.000 chars/overlap 150; limites 300 páginas/300k chars/300 chunks) com estados visíveis (`não indexado`/`pendente`/`indexando`/`indexado`/`falha`) e nova tentativa; XLSX/PPTX/PNG/JPG permanecem apenas armazenados (D-16).
- Assistente conversacional em pt-BR por condomínio: respostas fundamentadas **somente** nos documentos indexados do condomínio selecionado, com citações (documento, página/trecho e download seguro de 60 s), abstenção explícita quando não há evidência, guardrails contra prompt injection e sem ações na plataforma (D-18/D-24).
- Histórico de conversas **privado por usuário** (D-19/D-21), exclusão manual com confirmação e mensagens imutáveis.
- Limites de uso D-20 (20 perguntas/hora/usuário; 300 perguntas/mês/organização; pergunta ≤ 2.000 caracteres; histórico ≤ 10 mensagens) e registro de consumo em `ai_usage` sem conteúdo (D-22).
- Provedor **OpenAI** (D-15) via camada desacoplada: chat `gpt-4o-mini` e embeddings `text-embedding-3-small` (configuráveis por env); sem fallback automático; sem chave o assistente degrada de forma controlada (`AI_NOT_CONFIGURED`/`provider_not_configured`).
- Isolamento multi-tenant em banco/RLS (`document_chunks`, `conversations`, `messages`, `ai_usage` + RPCs `SECURITY definer`/`INVOKER` com filtro de condomínio); auditoria `document.indexed`/`document.index_failed` (trigger) e `ai.question_asked`, `ai.answer_generated`, `ai.answer_abstained`, `ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied` (aplicação), sem conteúdo sensível.

Escopo aprovado do Incremento 4 — Gerador de Comunicados (ver `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md` e `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md`):

- Geração de comunicados em pt-BR por condomínio a partir de solicitação em linguagem natural (1–2.000 caracteres), com RAG **opcional** sobre documentos indexados do condomínio (fontes citadas) e guardrails: não inventar fatos/dados, `[A CONFIRMAR: …]`/lacunas, cautela em temas sensíveis, prompt injection tratado como dado não confiável, sem aprovar/publicar.
- Edição de rascunho com concorrência otimista (`lock_version`), geração de novas versões preservando o histórico, aprovação **explícita** pelo síndico (autor/data), bloqueio de edição direta de aprovado (gera nova versão em rascunho), exclusão com confirmação/cascata.
- Histórico por condomínio com busca por título, filtros por status/assunto, paginação, tabela desktop/lista mobile; versões consultáveis (`?versao=N`); cópia do texto e impressão/PDF via CSS `@media print` (cabeçalho: nome do condomínio + síndico + data) somente para `approved`; sem publicação/envio.
- Banco: `announcements`/`announcement_versions` com RLS SELECT por membership/condomínio, grants apenas de leitura por coluna, escritas somente por RPCs `SECURITY DEFINER`, triggers de auditoria (`announcement.created`, `announcement.version_generated`, `announcement.edited`, `announcement.approved`, `announcement.deleted`) sem conteúdo; `ai_usage` estendido com `kind='announcement_generation'`.
- Limites configuráveis por env: 10 gerações/hora/usuário e 100 gerações/mês/organização (defaults no código); provedor OpenAI existente (`gpt-4o-mini` + embeddings), sem fallback; falhas/timeouts preservam a solicitação e não persistem rascunho; consumo em `ai_usage` sem conteúdo.

Fora do escopo: publicação/envio de comunicados (e-mail/WhatsApp/portal/SMS/push), integração WhatsApp/Evolution/n8n, anexos/imagens/áudio, white-label no conteúdo/PDF (Fase 7), DOCX, aprovação automática pela IA, ações executadas pela IA (D-24), respostas com conhecimento externo/internet, OCR/visão e indexação de XLSX/PPTX/PNG/JPG, fallback entre provedores, streaming da resposta, fine-tuning, compartilhamento de conversas, antivírus/scan de malware, white-label, portal do morador, financeiro e exclusão de condomínios.

Escopo aprovado do Incremento 5 — Gerador de Atas e Tarefas (ver `docs/product/REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS.md` e `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md`):

- **Gerador de Atas:** formulário estruturado (tipo de reunião com “Outro” coerente, data obrigatória, hora/local opcionais, participantes, pautas ordenadas, deliberações e notas), geração por IA **sem RAG/documentos** usando somente as informações fornecidas, guardrails (não inventar participantes/votações/decisões, `[A CONFIRMAR]`/lacunas, cautela jurídica/financeira, prompt injection tratado como dado não confiável, sem aprovar/publicar), edição de título/corpo, novas versões por IA com dados pré-preenchidos, versões preservadas, aprovação **explícita** (autor/data), bloqueio de edição direta de aprovada (nova versão em rascunho), histórico por condomínio com filtros/busca/paginação, cópia e impressão/PDF somente para aprovada (condomínio + “Síndico: {nome}” + data da reunião + “Aprovada em {data}”), exclusão com confirmação e cascata.
- **Tarefas e pendências:** CRUD manual por condomínio (título 1–150, descrição ≤2.000, prazo opcional, prioridade `low|medium|high`, status `pending|in_progress|done`, `completed_at`, `lock_version`), visões Pendentes/Atrasadas/Concluídas com contagens reais, filtro por prioridade, busca por título, ordenação (prazo/prioridade/atualização), paginação, ações Iniciar/Concluir/Reabrir, edição/exclusão com confirmação e atraso calculado com “hoje” em `America/Sao_Paulo`; **sem IA** em tarefas.
- **Banco/segurança:** `meeting_minutes`, `meeting_minute_versions` e `tasks` com FKs compostas (`condominiums(id, organization_id)`), RLS `SELECT` por membership/condomínio, `authenticated` apenas `SELECT` por coluna, escritas somente por RPCs `SECURITY DEFINER` (`search_path = ''`), triggers de auditoria sem conteúdo (`meeting_minute.*`, `task.*`), `ai_usage` estendido com `kind='meeting_minute_generation'` (5/h/usuário e 50/mês/org; env opcional `MINUTE_*` com defaults no código); concorrência otimista em atas/tarefas (exclusão de tarefa sem lock).
- **Navegação/painel:** **Atas e reuniões** e **Tarefas** como itens contextuais do condomínio + abas no header; 6º `StatCard` “Tarefas” no painel (pendentes + em andamento; dica com atrasadas) via leitura RLS.
- Fora do escopo do Incremento 5: publicação/envio de atas/comunicados, assinatura digital, DOCX, WhatsApp/Evolution/n8n, white-label configurável (Fase 7), IA em tarefas, tarefas globais, responsável/assignee, anexos, comentários, subtarefas, checklist, recorrência, lembretes/notificações, calendário Google/Outlook, presença/votação/quórum estruturados, edição colaborativa em tempo real, portal do morador, financeiro e **entrada por voz (PL-14)**.

Escopo aprovado do Incremento 6 — Entrada por Voz / Ditado (ver `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md`, `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` e ADR-020):

- **Componente `VoiceInput`:** botão de microfone integrado a campos de texto livre multilinha (`MediaRecorder` nativo com negociação `webm/opus` → `ogg` → `mp4` fallback, mono ~64 kbps), timer/parar/cancelar/auto-stop 2 min, estados acessíveis, inserção editável no cursor/fim respeitando `maxLength` (parcial + aviso), múltiplas gravações, **sem envio automático** do formulário; digitação sempre disponível.
- **Campos elegíveis (9 em 8 arquivos):** pergunta do Assistente; solicitação de Comunicado (novo + nova versão) e corpo do Comunicado; deliberações/notas e corpo da Ata; descrição de Tarefa; descrição de Documento (≤500). Campos de uma linha/sensíveis/estruturados permanecem sem ditado.
- **Endpoint `POST /api/transcriptions`:** Route Handler Node.js (`maxDuration=60`) autenticado; valida sessão/organização/condomínio, multipart `file` + `condominiumId` + `durationMs`, MIME whitelist (`webm/ogg/mp4/m4a/mpeg/wav`), assinatura básica de container, teto técnico **4.000.000 bytes (~4 MB)** compatível com o limite de payload da Vercel, duração 500–120.000 ms; transcrição OpenAI (`gpt-4o-mini-transcribe` via `OPENAI_TRANSCRIBE_MODEL`, `language='pt'`, sem prompt/stream/diarização/fallback, timeout 45 s); resposta `200 { text }` apenas; erros padronizados em pt-BR.
- **Privacidade/LGPD:** áudio processado em memória e descartado; transcrição não persistida; `ai_usage` (`kind='transcription'`, 20/h/usuário e 300 min/mês/org configuráveis) e auditoria/logs sem conteúdo; consentimento no primeiro uso por navegador (`Dialog` + `localStorage` `trygg:voice-consent:v1` com fallback em memória); aviso “O áudio é enviado para transcrição e não é armazenado”; PL-09/DPA antes de produção com dados reais.
- **Limites/consumo:** RPCs `reserve_transcription`/`finalize_transcription`/`get_transcription_usage_summary` (`SECURITY DEFINER`, `search_path=''`, advisory lock por organização; falhas/timeout contam; bloqueio antes do provedor); `duration_ms` = duração do áudio, tokens quando disponíveis; sem novas tabelas/colunas e sem novas dependências.
- **Fora do escopo (D-69):** transcrição em tempo real/streaming, wake word, comandos por voz, gravação em segundo plano, armazenamento/histórico de áudio/transcrição, diarização, tradução, voz em campos não elegíveis, app nativo/telefonia, WhatsApp/Evolution/n8n, white-label.

### Rotas de documentos

- `/condominios/[id]/documentos` — lista paginada de documentos do condomínio (com estado de indexação).
- `/condominios/[id]/documentos/novo` — envio de documento.
- `/condominios/[id]/documentos/[documentId]` — detalhe, download, indexação (estado/retry), substituir e excluir.
- `/condominios/[id]/documentos/[documentId]/substituir` — substituição do arquivo (reindexa o novo arquivo).

### Rotas do assistente

- `/condominios/[id]/assistente` — assistente de IA do condomínio (perguntas, respostas com fontes, histórico próprio e indicador de consumo); `?conversa=<id>` abre uma conversa existente.

### Rotas de comunicados

- `/condominios/[id]/comunicados` — lista/histórico de comunicados do condomínio (busca por título, filtros por status/assunto, paginação).
- `/condominios/[id]/comunicados/novo` — solicitação em linguagem natural para geração de rascunho por IA.
- `/condominios/[id]/comunicados/[announcementId]` — detalhe/editor/revisão, fontes consultadas, lacunas, aviso de tema sensível, aprovação explícita, nova versão por IA, exclusão e histórico de versões (`?versao=<n>`).
- `/condominios/[id]/comunicados/[announcementId]/imprimir` — vista de impressão/PDF (somente comunicado aprovado; nome do condomínio, síndico e data).

### Rotas de atas

- `/condominios/[id]/atas` — histórico de atas do condomínio (busca por título, filtros tipo/status/período, paginação).
- `/condominios/[id]/atas/nova` — formulário estruturado da reunião para geração de rascunho por IA (sem consulta a documentos).
- `/condominios/[id]/atas/[minuteId]` — detalhe/editor/revisão, seções estruturadas, lacunas, aviso de tema sensível, aprovação explícita, nova versão por IA, exclusão e histórico de versões (`?versao=<n>`).
- `/condominios/[id]/atas/[minuteId]/imprimir` — vista de impressão/PDF (somente ata aprovada; condomínio, síndico, data da reunião e “Aprovada em {data}”).

### Rotas de tarefas

- `/condominios/[id]/tarefas` — tarefas do condomínio com visões Pendentes/Atrasadas/Concluídas, filtro de prioridade, busca, ordenação, paginação, criação/edição em `Dialog`, ações Iniciar/Concluir/Reabrir e exclusão.

### Endpoint de transcrição (voz)

- `POST /api/transcriptions` — endpoint autenticado usado pelo componente `VoiceInput` (multipart `file` + `condominiumId` + `durationMs`; retorna `{ "text": "..." }`; áudio/transcrição não são persistidos). O componente é documentado em `docs/design/DESIGN_SYSTEM.md` (§11) e demonstrado no `/design-system` em `demoMode` (sem microfone/rede/consumo).

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript strict
- Tailwind CSS 4 + shadcn/ui
- Supabase (Auth, PostgreSQL, RLS) via `@supabase/supabase-js` e `@supabase/ssr`
- Zod + React Hook Form
- Vitest + React Testing Library + Playwright + pgTAP (execução de banco via MCP `supabase-condo`)
- Sentry (`@sentry/nextjs`, opcional por DSN) + logs estruturados em JSON
- Supabase Storage (bucket privado `condominium-documents`) com URLs assinadas de upload/download
- pgvector 0.8.0 (schema `extensions`) + OpenAI (SDK oficial `openai`) + extração `unpdf` / `mammoth`
- Vercel (deploy somente com autorização do PO) e GitHub (PR + branch `main` protegida)
- GitHub Actions (CI)

Versões fixadas em `package.json` (sem `latest` flutuante).

## Pré-requisitos

- Node.js >= 20.9 (desenvolvido/testado com Node 24)
- npm

## Setup local

```bash
npm install
cp .env.example .env.local
# Preencha .env.local com as credenciais do seu ambiente (nunca versione esse arquivo)
npm run dev
```

A aplicação sobe em `http://localhost:3000`.

### Variáveis de ambiente (apenas nomes em `.env.example`)

| Variável                                            | Escopo           | Uso                                                                                                                                                                                                        |
| --------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                          | Cliente/servidor | URL do projeto Supabase                                                                                                                                                                                    |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                     | Cliente/servidor | Chave anônima pública                                                                                                                                                                                      |
| `SUPABASE_SERVICE_ROLE_KEY`                         | Somente servidor | Cliente administrativo (auditoria). Opcional para execução local; sem ela o módulo de auditoria degrada de forma controlada (log `audit_write_failed`, sem quebrar páginas/ações). Nunca expor no cliente. |
| `APP_URL`                                           | Somente servidor | URL pública usada em redirects/callbacks de e-mail                                                                                                                                                         |
| `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN`             | Cliente/servidor | Sentry (opcional; integração só é inicializada se o DSN existir)                                                                                                                                           |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | CI/build         | Upload de source maps (opcional; build funciona sem eles)                                                                                                                                                  |
| `OPENAI_API_KEY`                                    | Somente servidor | Chave da OpenAI (Incremento 3). Configurada na Vercel como variável _sensitive_; nunca versionar/expor. Ausente → `AI_NOT_CONFIGURED`/`provider_not_configured` (degradação controlada).                   |
| `OPENAI_CHAT_MODEL`                                 | Somente servidor | Modelo de chat (opcional; default `gpt-4o-mini`, escolha do PO)                                                                                                                                            |
| `OPENAI_EMBEDDING_MODEL`                            | Somente servidor | Modelo de embeddings (opcional; default `text-embedding-3-small`, 1536 dimensões)                                                                                                                          |
| `AI_USER_HOURLY_LIMIT`                              | Somente servidor | Limite de perguntas por usuário/hora (opcional; default 20 — D-20)                                                                                                                                         |
| `AI_ORG_MONTHLY_LIMIT`                              | Somente servidor | Limite de perguntas por organização/mês (opcional; default 300 — D-20)                                                                                                                                     |
| `AI_RETRIEVAL_TOP_K`                                | Somente servidor | Quantidade de trechos recuperados (opcional; default 8; 1–20)                                                                                                                                              |
| `AI_RETRIEVAL_MIN_SIMILARITY`                       | Somente servidor | Limiar de similaridade cosseno para abstenção (opcional; default 0.30; 0–1)                                                                                                                                |
| `ANNOUNCEMENT_USER_HOURLY_LIMIT`                    | Somente servidor | Limite de gerações de comunicados por usuário/hora (opcional; default 10 — D-34)                                                                                                                           |
| `ANNOUNCEMENT_ORG_MONTHLY_LIMIT`                    | Somente servidor | Limite de gerações de comunicados por organização/mês (opcional; default 100 — D-34)                                                                                                                       |
| `MINUTE_USER_HOURLY_LIMIT`                          | Somente servidor | Limite de gerações de atas por usuário/hora (opcional; default 5 — D-47)                                                                                                                                   |
| `MINUTE_ORG_MONTHLY_LIMIT`                          | Somente servidor | Limite de gerações de atas por organização/mês (opcional; default 50 — D-47)                                                                                                                               |
| `OPENAI_TRANSCRIBE_MODEL`                           | Somente servidor | Modelo de transcrição OpenAI (opcional; default `gpt-4o-mini-transcribe` — D-64)                                                                                                                           |
| `TRANSCRIPTION_USER_HOURLY_LIMIT`                   | Somente servidor | Limite de transcrições por usuário/hora (opcional; default 20 — D-66)                                                                                                                                      |
| `TRANSCRIPTION_ORG_MONTHLY_MINUTES`                 | Somente servidor | Limite de minutos de transcrição por organização/mês (opcional; default 300 — D-66)                                                                                                                        |

A validação de ambiente fica em `src/lib/env.ts` (escopos cliente/servidor; mensagens citam apenas nomes de variáveis). **Nunca versione segredos reais**; `.env.local` está no `.gitignore`.

## Scripts

| Comando                   | Descrição                                                                    |
| ------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`             | Inicia o servidor de desenvolvimento Next.js                                 |
| `npm run build`           | Build de produção                                                            |
| `npm run start`           | Inicia o build de produção                                                   |
| `npm run lint`            | ESLint (flat config)                                                         |
| `npm run typecheck`       | TypeScript (`tsc --noEmit`)                                                  |
| `npm run test:unit`       | Testes unitários/componentes (Vitest)                                        |
| `npm run test:unit:watch` | Testes unitários em modo watch                                               |
| `npm run test:e2e`        | Testes E2E (Playwright; requer ambiente configurado e suíte em `tests/e2e/`) |
| `npm run format`          | Formatação com Prettier                                                      |
| `npm run format:check`    | Verificação de formatação                                                    |

## Testes e qualidade

- **Unitários/componentes:** `tests/unit/*.test.{ts,tsx}` — validação Zod (auth, perfil, condomínios), mapeamento de erros, logger, utilitários, `getAuthContext`/`requireOrgRole`, serviços, Server Actions, telas/formulários em jsdom/RTL e scrubbing do Sentry.
- **Banco (pgTAP):** arquivos em `supabase/tests/database/`; a execução/verificação deste ambiente segue o ADR-008 (operações de banco exclusivamente via MCP `supabase-condo`). No CI há job condicional descrito abaixo.
- **Integração/E2E:** `tests/e2e/` (Playwright) — depende de stack Supabase local/acessível, Inbucket/Mailpit para e-mails e navegadores instalados.

## CI (GitHub Actions)

Workflow em `.github/workflows/ci.yml` (pull requests e push na `main`):

- **`quality` (sempre executado):** `npm ci` → `format:check` → `lint` → `typecheck` → `test:unit` → `build`, sem necessidade de segredos ou credenciais de produção.
- **`database` (condicional):** preparado para `supabase/setup-cli` + `supabase start`/`db reset`/`test db` (pgTAP). Habilitar definindo a variável de repositório `ENABLE_SUPABASE_LOCAL_TESTS=true` após validar `supabase/config.toml` e os testes pgTAP no runner com Docker.
- **`e2e` (condicional):** preparado para instalar Chromium e rodar `npm run test:e2e`. Habilitar definindo `ENABLE_E2E=true` após existir suíte E2E e ambiente Supabase/Inbucket disponível no runner.

Nenhum job faz deploy ou usa credenciais de produção.

## Estrutura do projeto

```
src/
  app/            Rotas, layouts, páginas, Server Actions e Route Handlers (App Router)
  components/     Componentes de UI (ui/ = shadcn/ui) e componentes de domínio
  lib/            Clientes Supabase, validação, ambiente, erros, logger, Sentry/scrub, utilitários
  server/         Contexto de autenticação, autorização, auditoria e serviços
tests/
  unit/           Testes unitários e de componentes (Vitest)
  integration/    Reservado para testes de integração
  e2e/            Reservado para testes E2E (Playwright)
docs/
  product/        PRD e requisitos aprovados
  architecture/   Plano técnico
  decisions/      ADRs
workspace/
  approvals/      Registros de aprovação do Product Owner
  reports/        Relatórios de entrega do Engineer
```

## Segurança

- Nunca versione segredos; `.env.local` está no `.gitignore`; `.env.example` contém apenas placeholders.
- `SUPABASE_SERVICE_ROLE_KEY` é somente servidor (sem prefixo `NEXT_PUBLIC_`) e seu uso é restrito ao módulo de auditoria (`src/server/audit/audit-logger.ts`, `server-only`).
- Toda autorização é validada no servidor e reforçada por RLS (default deny). Nunca confie em identificadores de organização/tenant enviados pelo cliente.
- Headers de segurança configurados em `next.config.ts` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS em produção; `poweredByHeader: false`).
- Sentry: integração opcional por DSN, inicializada apenas se configurada; `dataCollection` sem PII/segredos e scrubbing em `beforeSend`/`beforeSendTransaction`/`beforeBreadcrumb` (`src/lib/sentry-scrub.ts`); `tracesSampleRate` 0,1 em produção e 1,0 em desenvolvimento.

## Gest?o documental (Incremento 2) ? decis?es principais

- **Banco:** `public.condominium_documents` (RLS + grants por coluna; helpers `is_condominium_member` e `can_access_condominium_path`; trigger de cota 5 GiB; triggers de auditoria).
- **Storage:** bucket privado `condominium-documents` (20 MB/arquivo, MIME D-08) e policies em `storage.objects` para `authenticated` por caminho `{organization_id}/{condominium_id}/{document_id}/{object_uuid}.{ext}`; sem policies para `anon`/buckets.
- **Upload:** `prepare` (valida??o/quota/URL assinada) ? upload direto do navegador ao Storage ? `confirm` (valida??o de objeto/tamanho/MIME/magic bytes + INSERT; compensa??o remove objeto em falha).
- **Download:** Server Action autenticada gera URL assinada de 60 s (nunca persistida/logada) e audita `document.downloaded`.
- **Substitui??o/exclus?o:** novo arquivo em novo caminho ? UPDATE + remo??o best-effort do antigo; exclus?o com confirma??o ? DELETE ? remo??o best-effort do objeto.
- **Testes:** unit?rios/componentes (Vitest/RTL) e verifica??es SQL via MCP `supabase-condo` (transa??es com rollback); E2E/Storage HTTP real dependem de ambiente com browsers/Inbucket/credenciais de teste (parking lot).

## Assistente de IA e busca documental (Incremento 3) — decisões principais

- **Banco (pgvector):** extensão `vector` 0.8.0 em `extensions`; `public.document_chunks` (`embedding vector(1536)`, índice HNSW cosseno, FK composta documento/condomínio com cascade, RLS SELECT por `is_condominium_member`; escrita somente via RPCs `SECURITY DEFINER`); colunas de indexação em `condominium_documents` (`indexing_status`, `indexing_error`, `indexing_started_at`, `indexed_at`; sem grant de update para clientes; trigger define/reinicia estado e audita `document.indexed`/`document.index_failed`).
- **Assistente:** `conversations` e `messages` privadas do usuário (`user_id = auth.uid() AND is_condominium_member`), mensagens imutáveis; `ai_usage` sem conteúdo (D-22) e sem acesso direto (RPCs `reserve_ai_question`, `log_ai_usage_call`, `get_ai_usage_summary`).
- **Busca:** RPC `match_document_chunks` (`SECURITY INVOKER`, `search_path = ''`) com filtro explícito de condomínio + membership + join em documentos `indexed`; similaridade cosseno, top-k e limiar configuráveis; nunca retorna chunks de outro condomínio.
- **Indexação assíncrona:** confirmação de upload/substituição agenda via `after()` do Next 16 (cliente user-scoped com JWT capturado; `maxDuration = 60`); claim atômico → download do Storage privado → extração (`unpdf`/`mammoth`/TXT) → chunking → embeddings em lotes de 64 → chunks → `finish_document_indexing`; falha limpa chunks parciais e marca `failed` com código seguro e retry manual (inclusive `indexing` stale > 10 min).
- **Fluxo da pergunta:** validação/tenant/conversa → exige documentos indexados → reserva de limite D-20 → embedding → busca vetorial → sem trechos = abstenção fixa sem chamar o chat → senão prompt pt-BR com guardrails + trechos delimitados + últimas 10 mensagens → `gpt-4o-mini` → citações mapeadas no servidor (apenas marcadores válidos; sem URL) → persistência → `ai_usage` + auditoria sem conteúdo; falha do provedor mantém a pergunta no formulário (D-23), sem fallback de provedor.
- **UI/UX:** `AssistantChat`, `ConversationList`, `CitationList` (trecho expansível + “Abrir documento” via URL assinada de 60 s), estados de carregamento/gerando/vazio/erro/limite, aviso de transparência de IA, acessibilidade e layout responsivo; estados de indexação na lista/detalhe de documentos com retry e auto-refresh leve (ADR-009).
- **Testes/homologação:** unitários/componentes (Vitest/RTL) incluindo suíte de avaliação determinística com mocks (grounding, abstenção, citações, prompt injection, isolamento, limites) e verificações SQL via MCP `supabase-condo` em transações com rollback (matriz T3-01..T3-22). O caminho real da OpenAI e a extração real de PDF/DOCX em produção/homologação dependem de `OPENAI_API_KEY` configurada na Vercel; E2E/browsers permanecem no parking lot.

## Gerador de comunicados (Incremento 4) — decisões principais

- **Banco/RLS:** `public.announcements` e `public.announcement_versions` com FKs compostas (`condominiums(id, organization_id)`), `lock_version`, status `draft|approved` por versão, único `(announcement_id, version_number)`; RLS `SELECT` por `is_condominium_member` + `is_org_member`; `authenticated` recebe apenas `SELECT` por coluna (escritas somente por RPCs `SECURITY DEFINER` com `search_path = ''`); `anon` negado; `service_role` para manutenção.
- **RPCs:** `reserve_announcement_generation`/`finalize_announcement_generation`/`get_announcement_usage_summary` (limites/consumo com advisory lock por organização; `ai_usage.kind='announcement_generation'`, sem conteúdo) e `create_announcement_draft`, `create_announcement_version`, `start_announcement_revision`, `update_announcement_draft`, `approve_announcement`, `delete_announcement` (lock otimista, aprovação explícita, cascata).
- **Auditoria:** triggers registram `announcement.created`, `announcement.version_generated`, `announcement.edited`, `announcement.approved`, `announcement.deleted` sem título/assunto/corpo/solicitação/fontes/lacunas; aplicação registra `ai.provider_failed`, `ai.usage_limit_exceeded` e `security.access_denied` sem conteúdo.
- **IA/RAG/guardrails:** camada OpenAI existente (`gpt-4o-mini`/`text-embedding-3-small`) sem fallback; RAG opcional via `match_document_chunks` (filtro de condomínio + RLS); sem documentos indexados gera apenas da solicitação; saída JSON validada por Zod com extração tolerante e falha controlada (não persiste rascunho inválido); citações `[n]` mapeadas no servidor (sem URL); lacunas unem `gaps` + marcadores `[A CONFIRMAR]/[A EXPLICAR]`; tema sensível por palavras-chave com aviso não bloqueante; timeouts/retry alinhados ao assistente.
- **UI/UX:** rotas de lista/novo/detalhe/impressão no design system, mobile-first, avisos de IA/LGPD, `Sheet` para nova versão, `Dialog` para aprovação/exclusão/edição de aprovado, histórico de versões consultável, cópia via Clipboard API e impressão via CSS `@media print`; item/aba **Comunicados** contextuais no condomínio; 5º `StatCard` “Comunicados” no painel (leitura RLS).
- **Testes/homologação:** unitários/RTL/ações (mocks do provedor, sem OpenAI local), avaliação determinística (grounding, lacunas, prompt injection, tema sensível, sem documentos, saída inválida) e matriz T4 via MCP `supabase-condo` em transação com rollback (35 asserções aprovadas, resíduo 0). O caminho real da OpenAI e a homologação em produção dependem de `OPENAI_API_KEY` configurada na Vercel.

## Banco de dados e migrations

Diretriz vigente (`docs/decisions/ADR-008_DIRETRIZ_BANCO_DE_DADOS_VIA_MCP_SUPABASE_CONDO.md`): toda operação de banco de dados (inspeção, DDL, DML e migrations) deve ser executada exclusivamente pelo MCP `supabase-condo`. É vedado usar CLI/scripts manuais/SQL externo. Nenhuma migration é aplicada em projeto remoto/produção sem autorização explícita do Product Owner. Migrations versionadas em `supabase/migrations/`.

## Deploy (Vercel) — somente com autorização do Product Owner

- Projeto Vercel `trygg-condo-tech` linkado ao repositório GitHub (branch de produção `main`); deploy/merge/deploy em produção dependem de autorização explícita do PO.
- Variáveis de ambiente configuradas no painel da Vercel (nomes): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_URL`; opcionais: `SUPABASE_SERVICE_ROLE_KEY` (auditoria completa), `OPENAI_API_KEY` (sensitive), `OPENAI_CHAT_MODEL`, `OPENAI_EMBEDDING_MODEL`, `AI_USER_HOURLY_LIMIT`, `AI_ORG_MONTHLY_LIMIT`, `AI_RETRIEVAL_TOP_K`, `AI_RETRIEVAL_MIN_SIMILARITY`, `ANNOUNCEMENT_USER_HOURLY_LIMIT`, `ANNOUNCEMENT_ORG_MONTHLY_LIMIT`, `MINUTE_USER_HOURLY_LIMIT`, `MINUTE_ORG_MONTHLY_LIMIT`, `OPENAI_TRANSCRIBE_MODEL`, `TRANSCRIPTION_USER_HOURLY_LIMIT`, `TRANSCRIPTION_ORG_MONTHLY_MINUTES` e `NEXT_PUBLIC_SENTRY_DSN`/`SENTRY_DSN` (+ `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` para source maps). Valores não são versionados.
- Configuração do Supabase Auth (confirmação de e-mail, política de senha, Secure Email Change, URLs de redirect/SMTP) é feita no projeto Supabase, nunca no repositório.

## Documentação

- PRD: `docs/product/PRD_SINDICO_ASSISTENTE_IA.md`
- Requisitos do Incremento 1: `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md`
- Plano técnico: `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md`
- Requisitos do Incremento 2: `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` — Plano: `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md`
- Requisitos do Incremento 3: `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` — Plano: `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md`
- Requisitos do Incremento 4: `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md` — Plano: `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md`
- Requisitos do Incremento 5: `docs/product/REQUISITOS_INCREMENTO_5_ATAS_E_TAREFAS.md` — Plano: `docs/architecture/PLANO_TECNICO_INCREMENTO_5_ATAS_E_TAREFAS.md`
- Requisitos do Incremento 6: `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` — Plano: `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md`
- ADRs: `docs/decisions/ADR-001...` a `ADR-020...`
- Aprovações: `workspace/approvals/`
- Relatórios de entrega e homologação: `workspace/reports/`
