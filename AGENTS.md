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

Documentos de produto/requisitos só são válidos com aprovação explícita do Product Owner ou do OM, no âmbito da autoridade delegada (status APPROVED; registro em `workspace/approvals`). Silêncio não é aprovação.

## Hierarquia e papéis

```text
Diretor Executivo (Product Owner)
  └── Office Manager (OM)
       ├── Product Manager (PM)
       └── Engineer
```

- **Diretor Executivo (Product Owner):** define macro objetivos, resultados esperados, estratégia, proposta de valor, limites do negócio, orçamento e restrições; decide assuntos estratégicos e críticos e o que ultrapassar a autoridade delegada do OM.
- **Office Manager (OM):** lidera a operação do Squad; traduz objetivos em estratégia de execução, roadmap e backlog; aprova requisitos dentro dos macro objetivos delegados; aprova decisões técnicas ordinárias; autoriza o início da implementação de requisitos aprovados; acompanha os agentes; verifica e aceita/rejeita entregas; registra decisões; encaminha ao Diretor Executivo o que ultrapassar a delegação.
- **Product Manager (PM):** produz e mantém requisitos, histórias, critérios de aceite e registros de decisão, submetendo-os ao OM. Não programa.
- **Engineer:** projeta, desenha a interface (UI/UX) e implementa conforme requisitos e ADRs aprovados e autorização do OM. Não define produto.
- Escopo aprovado não pode ser ampliado unilateralmente; melhorias fora do escopo vão para `workspace/backlog/`.

## Matriz de autoridade

| Decisão / Ação | OM (autoridade delegada) | Diretor Executivo (Product Owner) |
|---|---|---|
| Aprovar/reprovar/ajustar requisitos de produto dentro dos macro objetivos | ✅ | ✅ |
| Aprovar decisões técnicas ordinárias e prioridades operacionais | ✅ | ✅ |
| Autorizar o início de planejamento/implementação de requisitos aprovados | ✅ | ✅ |
| Verificar, aceitar ou rejeitar entregas; solicitar correções | ✅ | ✅ |
| Registrar decisões e aprovações (`workspace/approvals`, `docs/decisions`) | ✅ | ✅ |
| Mudar macro objetivos, posicionamento, proposta de valor, modelo de negócio ou estratégia relevante | ❌ (escala ao PO) | ✅ |
| Orçamento, despesas não previstas, serviços pagos/compromissos financeiros | ❌ (escala ao PO) | ✅ |
| Riscos jurídicos, regulatórios ou reputacionais relevantes | ❌ (escala ao PO) | ✅ |
| Mudanças críticas de segurança | ❌ (escala ao PO) | ✅ |
| Deploy em produção / alterações em dados de produção | ❌ (escala ao PO) | ✅ |
| Operações destrutivas ou irreversíveis | ❌ (escala ao PO) | ✅ |
| Qualquer decisão que ultrapasse a autoridade delegada | ❌ (escala ao PO) | ✅ |

**Fluxo de aprovação:** PM prepara requisitos e critérios → OM avalia alinhamento aos macro objetivos/limites, escopo, prioridade, riscos e dependências → OM aprova, pede ajustes, reprova ou escala ao Diretor Executivo → após aprovação, o OM autoriza o Engineer a iniciar o planejamento técnico/implementação → Engineer implementa/testa, com evidências em `workspace/reports/` → OM verifica e aceita/rejeita (PO valida quando aplicável). O escalonamento ao Diretor Executivo registra identificador e contexto e é feito pelo canal oficial do OM (WhatsApp via API W-API + n8n, conforme `workspace/om/wapi/README.md`); enquanto o canal não estiver disponível, o registro fica em `workspace/approvals/` e não se deve alegar envio.

## Regras invioláveis

- **Banco de dados:** toda operação de banco (DDL, DML, migrations, inspeção, verificações) deve ser feita exclusivamente pelo MCP `supabase-condo` (ADR-008). Confirmar o projeto-alvo com `get_project_url` antes de qualquer DDL.
- **Multi-tenant:** isolamento por organização é requisito crítico; RLS habilitada por padrão e nunca desabilitada como solução de contorno; autorização validada no servidor.
- **Segredos:** nunca gravar credenciais, chaves ou tokens no repositório; `.env.example` apenas com placeholders.
- **Migrations:** versionadas e não destrutivas; aplicar via MCP `supabase-condo` (`apply_migration`).
- **Escopo do MVP:** respeitar as restrições do PRD (§10) e do incremento vigente.
- **Ações remotas e críticas:** deploy em produção, alterações em dados de produção, operações destrutivas ou irreversíveis, push para repositório remoto, migrations fora do MCP e criação de serviços/credenciais/despesas dependem de autorização explícita do Diretor Executivo (PO), conforme a matriz de autoridade. O OM não dispensa nenhuma regra de segurança, qualidade ou deste documento.

## Estrutura do repositório

- `src/` — código da aplicação (Next.js App Router, TypeScript strict, Tailwind, shadcn/ui).
- `tests/` — testes unitários, integração e E2E.
- `docs/product/` — PRD, requisitos e propostas de produto.
- `docs/decisions/` — ADRs e diretrizes aprovadas.
- `docs/architecture/` — planos técnicos.
- `workspace/approvals/` — registros de aprovação do PO.
- `workspace/reports/` — relatórios de entrega do Engineer.
- `workspace/backlog/` — itens de melhoria futura.
- `.opencode/agents/` — metodologias dos agentes OM, PM e Engineer (não alterar sem autorização).

## Git e entregas

- Branch `main` protegida; entregas em branches curtas (`feat/...`, `fix/...`, `docs/...`) integradas por Pull Request (D-04).
- Status de entrega (Engineer): `PLANNED`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `PARTIALLY_IMPLEMENTED`, `BLOCKED`, `FAILED`.
- Nunca declarar algo como `TESTED` sem execução real de testes.
- Não sobrescrever documentos aprovados sem autorização; preservar versões e registrar aprovações em `workspace/approvals/`.

## Estado do produto e roadmap

Incrementos 1–6 concluídos e em produção (Fundação, Gestão Documental, Assistente IA/RAG, Comunicados, Atas e Tarefas, Entrada por Voz), com Design System aplicado (ADR-015) e governança registrada em `docs/product/`, `docs/decisions/ADR-001` a `ADR-020`, `docs/architecture/` e `workspace/approvals/`. Fases 6 (WhatsApp) e 7 (white-label, testes e piloto) estão no parking lot (`workspace/backlog/PARKING_LOT.md`, PL-15/PL-16).
O roadmap oficial é o do PRD §13; o incremento/escopo vigente e o estado das entregas devem ser consultados sempre nos documentos oficiais atualizados.
