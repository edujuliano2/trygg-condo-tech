# Síndico Assistente IA — Trygg Condo Tech

Plataforma SaaS multi-tenant para síndicos profissionais administrarem múltiplos condomínios em um único ambiente, com isolamento rigoroso de dados entre organizações.

## Incremento atual — Incremento 1: Fundação

Escopo aprovado (ver `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md`):

- Cadastro de síndicos, login, logout e recuperação de senha (e-mail/senha via Supabase Auth).
- Organização inicial criada automaticamente no cadastro, com o usuário vinculado como `owner`.
- Perfil: visualizar nome/e-mail, atualizar nome, alterar senha autenticado e alterar e-mail com confirmação.
- Condomínios: listar, cadastrar, consultar e editar (nome obrigatório e único por organização; endereço opcional).
- Isolamento multi-tenant com Row Level Security (RLS) e validação de autorização no servidor.
- Auditoria de eventos relevantes (`audit_logs`) e observabilidade básica (logs JSON e Sentry).

Fora do escopo deste incremento: documentos/Storage, IA/RAG/pgvector, comunicados, atas, tarefas, WhatsApp/Evolution/n8n, white-label, portal do morador, financeiro e exclusão de condomínios.

## Stack

- Next.js (App Router) + React + TypeScript strict
- Tailwind CSS + shadcn/ui
- Supabase (Auth, PostgreSQL, RLS) via `@supabase/supabase-js` e `@supabase/ssr`
- Zod + React Hook Form
- Vitest + React Testing Library + Playwright + pgTAP (via MCP `supabase-condo` neste ambiente)
- Sentry + logs estruturados em JSON
- Vercel (deploy somente com autorização) e GitHub (PR + branch `main` protegida)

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

### Variáveis de ambiente

Todas as variáveis previstas estão em `.env.example` (apenas placeholders):

| Variável                                            | Escopo           | Uso                                                        |
| --------------------------------------------------- | ---------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                          | Cliente/servidor | URL do projeto Supabase                                    |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                     | Cliente/servidor | Chave anônima pública                                      |
| `SUPABASE_SERVICE_ROLE_KEY`                         | Somente servidor | Cliente administrativo (auditoria); nunca expor no cliente |
| `APP_URL`                                           | Somente servidor | URLs de redirecionamento/callback                          |
| `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN`             | Cliente/servidor | Sentry                                                     |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | CI/build         | Upload de source maps                                      |

A validação de ambiente fica em `src/lib/env.ts`.

## Scripts

| Comando                   | Descrição                                                           |
| ------------------------- | ------------------------------------------------------------------- |
| `npm run dev`             | Inicia o servidor de desenvolvimento Next.js                        |
| `npm run build`           | Build de produção                                                   |
| `npm run start`           | Inicia o build de produção                                          |
| `npm run lint`            | ESLint (flat config)                                                |
| `npm run typecheck`       | TypeScript (`tsc --noEmit`)                                         |
| `npm run test:unit`       | Testes unitários (Vitest)                                           |
| `npm run test:unit:watch` | Testes unitários em modo watch                                      |
| `npm run test:e2e`        | Testes E2E (Playwright; requer Supabase local/ambiente configurado) |
| `npm run format`          | Formatação com Prettier                                             |
| `npm run format:check`    | Verificação de formatação                                           |

## Estrutura do projeto

```
src/
  app/            Rotas, layouts, páginas, Server Actions e Route Handlers (App Router)
  components/     Componentes de UI (ui/ = shadcn/ui) e componentes de domínio
  lib/            Clientes Supabase, validação, ambiente, erros, logger, utilitários
  server/         Contexto de autenticação, autorização, auditoria e serviços
tests/
  unit/           Testes unitários e de componentes (Vitest)
  integration/    Testes de integração (Supabase)
  e2e/            Testes E2E (Playwright)
docs/
  product/        PRD e requisitos aprovados
  architecture/   Plano técnico
  decisions/      ADRs
workspace/
  approvals/      Registros de aprovação do Product Owner
  reports/        Relatórios de entrega do Engineer
```

## Banco de dados e migrations

Diretriz vigente (`docs/decisions/ADR-008_DIRETRIZ_BANCO_DE_DADOS_VIA_MCP_SUPABASE_CONDO.md`): toda operação de banco de dados (inspeção, DDL, DML e migrations) deve ser executada exclusivamente pelo MCP `supabase-condo`. É vedado usar CLI/scripts manuais/SQL externo. Nenhuma migration é aplicada em projeto remoto/produção sem autorização explícita do Product Owner.

## Documentação

- PRD: `docs/product/PRD_SINDICO_ASSISTENTE_IA.md`
- Requisitos do Incremento 1: `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md`
- Plano técnico: `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md`
- ADRs: `docs/decisions/ADR-001...` a `ADR-008...`
- Aprovações: `workspace/approvals/`
- Relatórios de entrega: `workspace/reports/`

## Segurança

- Nunca versione segredos; `.env.local` está no `.gitignore`.
- `SUPABASE_SERVICE_ROLE_KEY` é somente servidor (sem prefixo `NEXT_PUBLIC_`) e seu uso é restrito ao módulo de auditoria.
- Toda autorização é validada no servidor e reforçada por RLS (default deny).
- Nunca confie em identificadores de organização/tenant enviados pelo cliente.
