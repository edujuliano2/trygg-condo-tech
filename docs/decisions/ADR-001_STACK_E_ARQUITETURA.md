# ADR-001 — Stack e arquitetura da aplicação (Incremento 1)

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1 — Fundação, autenticação, multi-tenant e cadastro de condomínios
**Decisores:** Engineer (proposta); aprovação de implementação: Product Owner
**Referências:** PRD v1.0 §7, §15; `docs/product/REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0 (APPROVED), RNF-05; D-04; `engineer.md` §5

## Contexto

O repositório está vazio de aplicação (`src/` sem arquivos, sem `package.json`, sem commits). O Incremento 1 precisa estabelecer a fundação técnica do Síndico Assistente IA conforme a arquitetura de referência do PRD §7: Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Supabase (Auth, PostgreSQL, RLS), Vercel, Sentry e Git/GitHub. O incremento não inclui documentos, IA/RAG, pgvector, Storage, n8n, Evolution API/WhatsApp nem white-label (RN-10).

## Decisão

1. **Aplicação única Next.js com App Router**, em TypeScript estrito, usando `src/`.
   - Versão: utilizar a versão estável vigente na data da implementação, fixada em `package.json` (sem `latest` flutuante). Se a versão adotada for Next.js ≥ 16, o arquivo de interceptação de requisições será `src/proxy.ts` (substituto de `middleware.ts`); caso contrário, `src/middleware.ts`. A decisão de versão será registrada no PR de scaffold.
   - React Server Components por padrão; Client Components apenas onde há interatividade (formulários, menus).
2. **Mutações e leitura protegida no servidor**:
   - Server Components para leitura autenticada.
   - Server Actions para formulários (cadastro, login, logout, recuperação/redefinição de senha, perfil, condomínios), com validação no servidor via Zod.
   - Route Handler apenas para `/auth/callback` (troca de código PKCE por sessão) e para futuros endpoints que precisem de HTTP puro; nenhuma API REST própria é criada neste incremento.
3. **Supabase como backend** (Auth + PostgreSQL + RLS), acessado via `@supabase/supabase-js` + `@supabase/ssr`, com três clientes isolados:
   - **Cliente browser** (`src/lib/supabase/browser.ts`): chave anônima; usado apenas quando estritamente necessário em Client Components.
   - **Cliente servidor user-scoped** (`src/lib/supabase/server.ts`): lê/escreve cookies via `next/headers`, respeita RLS com o JWT do usuário; usado em Server Components, Server Actions e Route Handlers para todas as operações de negócio.
   - **Cliente administrativo** (`src/lib/supabase/admin.ts`): `SUPABASE_SERVICE_ROLE_KEY`, marcado com `import 'server-only'`, usado exclusivamente onde necessário no servidor (escrita de eventos de auditoria de sessão/segurança; nenhuma exposição ao cliente).
4. **Autenticação** por e-mail/senha via Supabase Auth (D-02), sessão em cookies gerenciados por `@supabase/ssr`; validação de identidade sempre com `auth.getUser()` no servidor (nunca confiar em `getSession()` no servidor).
5. **Interface**: Tailwind CSS + shadcn/ui, componentes acessíveis e responsivos (RNF-03), textos em português do Brasil.
6. **Validação e formulários**: Zod para esquemas compartilhados; React Hook Form + `@hookform/resolvers` para formulários client-side com validação progressiva; o servidor sempre revalida.
7. **Observabilidade**: `@sentry/nextjs` (client/server/edge) + logger estruturado próprio no servidor (JSON) + tabela `audit_logs`. Sem APM adicional neste incremento.
8. **Testes e qualidade** (detalhados na ADR-007): ESLint, Prettier, TypeScript strict, Vitest, React Testing Library, Playwright, pgTAP via Supabase CLI, GitHub Actions.
9. **Hospedagem e versionamento**: Vercel (preview por PR; produção somente com autorização explícita) e GitHub privado com `main` protegida (D-04).
10. **Dependências não instaladas neste incremento**: nenhum pacote de IA, pgvector, n8n, Evolution API, biblioteca de white-label, Upload/Storage; supabase-js, SSR, zod, RHF, Sentry, shadcn/ui e ferramentas de teste são as únicas previstas.
11. **Separação de camadas no código**:
    - `src/app/**`: rotas, páginas, layouts, Server Actions e Route Handlers.
    - `src/components/**`: componentes de UI (shadcn/ui em `components/ui`, componentes de domínio).
    - `src/lib/**`: clientes Supabase, validação, ambiente, erros, logger, utilitários.
    - `src/server/**`: regras de servidor reutilizáveis (contexto de autenticação, autorização de papel, auditoria, serviços de condomínio/perfil).
    - O cliente nunca recebe `SUPABASE_SERVICE_ROLE_KEY` nem decide organização/tenant.

### Variáveis de ambiente previstas

| Variável | Escopo | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Cliente/servidor | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente/servidor | Chave anônima (pública) |
| `SUPABASE_SERVICE_ROLE_KEY` | Somente servidor | Cliente administrativo (auditoria); nunca `NEXT_PUBLIC_` |
| `APP_URL` | Somente servidor | Construção de URLs de redirecionamento (callback) |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | Servidor/cliente | Sentry |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | CI/build | Upload de source maps (segredo no CI) |

Validação de ambiente com Zod em `src/lib/env.ts` (módulos separados cliente/servidor; falha explícita na inicialização se variável obrigatória ausente). `.env.example` versionado apenas com placeholders; `.env.local` ignorado pelo `.gitignore`.

## Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Next.js App Router + Supabase SSR | Alinhado ao PRD; cookies httpOnly gerenciados no servidor; menos código de API; RLS como defesa em profundidade | Acoplamento ao ecossistema Next/Vercel; detalhes de versão (cookies assíncronos, `proxy.ts`) | **Adotada** |
| SPA (Vite) + API separada | Simplicidade de front | Exige API própria e mais superfície de segurança; foge da referência do PRD | Rejeitada |
| Next.js Pages Router | Maturidade | Rota legada; menos alinhado ao estado atual do ecossistema | Rejeitada |
| Auth.js + Postgres próprio | Controle total | Contraria D-02/PRD (Supabase Auth); mais esforço de segurança | Rejeitada |

## Consequências

- Positivas: menor superfície de ataque (Server Actions + RLS), entrega mais rápida da fundação, alinhamento ao PRD e às decisões aprovadas, uma única base de código.
- Negativas/limitações: dependência de serviços Supabase/Vercel/Sentry; Server Actions exigem cuidado com validação e autorização no servidor (não são “API pública”); testes E2E dependem de Supabase local (Docker).
- Segurança: nenhuma operação de negócio usa o cliente administrativo; RLS permanece habilitada em todas as tabelas de tenant (ADR-004).

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Versão do Next.js introduzir mudanças de API (cookies/middleware) | Fixar versão; validar no PR de scaffold; registrar decisão |
| Vazamento da service role no bundle cliente | `import 'server-only'`; variável sem prefixo `NEXT_PUBLIC_`; revisão de bundle no CI |
| Lógica de autorização apenas no middleware | Middleware/proxy é apenas otimização de UX; autorização é revalidada em layout, Server Actions e RLS |
| Dependências desnecessárias | Lista fechada de dependências no PR de scaffold; qualquer inclusão exige justificativa no PR |
