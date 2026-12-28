# Proposta — Conteúdo do `AGENTS.md` (v1.0)

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Data:** 28/12/2026
**Autoria:** Product Manager
**Status:** ✅ **APPROVED** pelo Product Owner em 28/12/2026 — conteúdo registrado em `AGENTS.md` (v1.0); aprovação em `workspace/approvals/APROVACAO_AGENTS_MD_v1.0.md`.
**Referências:** PRD v1.0; `REQUISITOS_INCREMENTO_1_FUNDACAO.md` v1.0 (APPROVED); ADR-001 a ADR-008; `PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` v1.0 (APROVADO)

## Para que serve o `AGENTS.md`

O `AGENTS.md` é o **arquivo de instruções de governança do projeto lido automaticamente por todos os agentes de IA** (PM, Engineer e futuros agentes) a cada sessão. Ele é o primeiro documento consultado pelo Engineer antes de qualquer implementação (`engineer.md` §2) e hoje está vazio (pendência DEP-04 / V-08).

Na prática ele evita que cada agente precise redescobrir: o que é o produto, onde estão as fontes oficiais, quem aprova o quê, quais regras são invioláveis e quais são as diretrizes específicas deste repositório.

## Conteúdo proposto para `AGENTS.md`

```markdown
# AGENTS.md — Síndico Assistente IA (Trygg Condo Tech)

Este repositório contém o Síndico Assistente IA, produto SaaS multi-tenant para síndicos profissionais (Trygg Condo Tech).
Idioma padrão da documentação e da comunicação: português do Brasil.

## Fontes oficiais (consultar antes de qualquer trabalho)

1. `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — visão de produto e escopo do MVP (aprovado pelo PO).
2. `docs/product/` — requisitos e histórias aprovados (verificar status APPROVED no próprio documento).
3. `docs/decisions/` — ADRs aprovadas (decisões técnicas e diretrizes).
4. `docs/architecture/` — plano técnico do incremento vigente.
5. `workspace/approvals/` — registros de aprovação do Product Owner.
6. `workspace/reports/` — relatórios de entrega do Engineer.

Documentos de produto/requisitos só são válidos com aprovação explícita do Product Owner (status APPROVED). Silêncio não é aprovação.

## Papéis e fluxo de decisão

- **Product Owner (PO):** aprova requisitos, decisões de produto, escopo e autoriza implementação/deploy.
- **Product Manager (PM):** produz e mantém requisitos, histórias, critérios de aceite e registros de decisão. Não programa.
- **Engineer:** projeta e implementa conforme requisitos e ADRs aprovados. Não define produto.
- Escopo aprovado não pode ser ampliado unilateralmente; melhorias fora do escopo vão para `workspace/backlog/`.

## Regras invioláveis

- **Banco de dados:** toda operação de banco (DDL, DML, migrations, inspeção, verificações) deve ser feita exclusivamente pelo MCP `supabase-condo` (ADR-008). Confirmar o projeto-alvo com `get_project_url` antes de qualquer DDL.
- **Multi-tenant:** isolamento por organização é requisito crítico; RLS habilitada por padrão e nunca desabilitada como solução de contorno; autorização validada no servidor.
- **Segredos:** nunca gravar credenciais, chaves ou tokens no repositório; `.env.example` apenas com placeholders.
- **Migrations:** versionadas e não destrutivas; aplicar via MCP `supabase-condo` (`apply_migration`).
- **Escopo do MVP:** respeitar as restrições do PRD (§10) e do incremento vigente.
- **Ações remotas:** deploy, push para repositório remoto, migrations fora do MCP, criação de serviços/credenciais e alterações em produção dependem de autorização explícita do PO.

## Estrutura do repositório

- `src/` — código da aplicação (Next.js App Router, TypeScript strict, Tailwind, shadcn/ui).
- `tests/` — testes unitários, integração e E2E.
- `docs/product/` — PRD, requisitos e propostas de produto.
- `docs/decisions/` — ADRs e diretrizes aprovadas.
- `docs/architecture/` — planos técnicos.
- `workspace/approvals/` — registros de aprovação do PO.
- `workspace/reports/` — relatórios de entrega do Engineer.
- `workspace/backlog/` — itens de melhoria futura.
- `.opencode/agents/` — metodologias dos agentes PM e Engineer (não alterar sem autorização).

## Git e entregas

- Branch `main` protegida; entregas em branches curtas (`feat/...`, `fix/...`, `docs/...`) integradas por Pull Request (D-04).
- Status de entrega (Engineer): `PLANNED`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `PARTIALLY_IMPLEMENTED`, `BLOCKED`, `FAILED`.
- Nunca declarar algo como `TESTED` sem execução real de testes.
- Não sobrescrever documentos aprovados sem autorização; preservar versões e registrar aprovações em `workspace/approvals/`.

## Incremento vigente

Incremento 1 — Fundação, autenticação, multi-tenant e cadastro de condomínios.
Ver `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` e `docs/decisions/ADR-001` a `ADR-008`.
```

## Próximo passo

Se o Product Owner aprovar, o conteúdo acima será registrado em `AGENTS.md` (v1.0) e este registro de proposta será arquivado em `workspace/approvals/`.
