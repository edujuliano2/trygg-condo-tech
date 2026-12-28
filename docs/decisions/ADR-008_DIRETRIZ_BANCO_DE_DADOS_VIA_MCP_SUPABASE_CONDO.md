# ADR-008 — Operações de banco de dados exclusivamente via MCP `supabase-condo`

**Status:** ✅ **APROVADO** — diretriz do Product Owner em 28/12/2026 (ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`)
**Data:** 28/12/2026
**Incremento:** 1 — Fundação, autenticação, multi-tenant e cadastro de condomínios
**Decisores:** Product Owner (diretriz); Engineer (operacionalização)
**Referências:** `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` §12 (E2); ADR-002; ADR-004; ADR-007; `opencode.json` (`mcp.servers.supabase-condo`)

## Contexto

O plano técnico aprovado previa a verificação de E2 com a CLI do Supabase em ambiente local (`supabase start`, `supabase db reset`, `supabase test db`). O ambiente atual não possui a CLI do Supabase nem Docker instalados. Em 28/12/2026 o Product Owner estabeleceu a diretriz de que **toda operação de banco de dados neste projeto deve ser feita através do MCP `supabase-condo`**, configurado em `opencode.json` como servidor MCP remoto (`http://127.0.0.1:8080/mcp`).

## Decisão

1. Toda operação de banco de dados do projeto — inspeção de schema, DDL, DML e migrations — deve ser executada **exclusivamente** através das ferramentas do MCP `supabase-condo`:
   - DDL e migrations: `apply_migration` (nome em `snake_case`), preservando o conteúdo e a ordem das 4 migrations definidas em ADR-002;
   - Consultas SQL e verificações: `execute_sql`;
   - Inspeção de schema: `list_tables`, `list_migrations`, `list_extensions`;
   - Diagnóstico pós-DDL: `get_advisors` (segurança e performance), `get_logs` quando aplicável;
   - Tipos TypeScript: `generate_typescript_types`;
   - Identificação do projeto-alvo e chaves publicáveis: `get_project_url`, `get_publishable_keys`;
   - Documentação: `search_docs`.
2. É vedado executar alterações de banco fora do MCP `supabase-condo` (scripts manuais, CLI local, SQL Editor do painel, etc.), salvo nova autorização explícita do Product Owner.
3. Segredos e credenciais não são gravados no repositório; a configuração do MCP permanece fora do código da aplicação.
4. Como consequência, o caminho de verificação local de E2 baseado em CLI (`supabase start`/`db reset`/`test db`) é **substituído** pelas verificações via MCP, com resultados registrados pelo Engineer (schema, policies, grants, triggers, funções e matriz de isolamento T-01 a T-19).
5. Antes de qualquer DDL, o Engineer deve confirmar o projeto-alvo via `get_project_url` e reportar qual projeto será alterado; as migrations aplicadas via MCP afetam o banco do projeto conectado ao servidor MCP (não um banco local).

## Consequências

- **Dependência operacional:** E2 depende da disponibilidade do MCP `supabase-condo`. Em 28/12/2026 o endpoint configurado não respondia (`ECONNREFUSED`), o que bloqueia E2 até o servidor MCP voltar a responder e a conexão ser confirmada (`opencode mcp list`).
- E0 e E1 (governança do repositório e scaffold da aplicação) não dependem de banco de dados e não são bloqueados por esta dependência.
- Demais ADRs (ADR-002, ADR-004, ADR-007) permanecem válidas quanto ao conteúdo das migrations, RLS/grants e estratégia de testes; apenas o meio de execução/verificação no banco passa a ser o MCP `supabase-condo`.
- Qualquer mudança futura de infraestrutura de banco (ex.: trocar o servidor MCP, adotar banco local) exige nova decisão do Product Owner, registrada em `docs/decisions/`.
