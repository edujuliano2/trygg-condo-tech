# Registro de Aprovação — `AGENTS.md` v1.0

**Data:** 28/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documento aprovado:** `AGENTS.md` v1.0 (conteúdo proposto em `docs/product/PROPOSTA_AGENTS_MD_v1.0.md`)
**Status anterior:** DRAFT / PENDING_APPROVAL (proposta)
**Status registrado:** APPROVED

## Evidência da aprovação

Em 28/12/2026, o Product Owner respondeu à apresentação da proposta de conteúdo do `AGENTS.md` com:

> texto aprovado seguir para proxima etapa

Interpretação registrada:

1. O conteúdo proposto em `docs/product/PROPOSTA_AGENTS_MD_v1.0.md` foi aprovado como texto oficial do `AGENTS.md`.
2. O `AGENTS.md` foi preenchido com o conteúdo aprovado (v1.0), encerrando a pendência DEP-04 / V-08.
3. O texto não amplia escopo nem altera requisitos, ADRs ou decisões já aprovadas — consolida as regras já aprovadas e registradas.

## Conteúdo consolidado pelo `AGENTS.md` v1.0

- Fontes oficiais e hierarquia documental (PRD, requisitos, ADRs, plano, approvals, reports).
- Papéis e fluxo de decisão (PO, PM, Engineer) e regra de que silêncio não é aprovação.
- Regras invioláveis: banco de dados exclusivamente via MCP `supabase-condo` (ADR-008); isolamento multi-tenant/RLS; proibição de segredos no repositório; migrations versionadas via MCP; escopo do MVP; ações remotas apenas com autorização do PO.
- Estrutura de diretórios e fluxo Git (main protegida, PR, D-04).
- Status de entrega do Engineer e incremento vigente.

## Limites deste registro

- Nenhum requisito, escopo ou ADR foi alterado por esta aprovação.
- Alterações futuras no `AGENTS.md` exigem nova aprovação explícita do Product Owner.
