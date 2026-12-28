## Descrição

<!-- O que foi alterado e por quê. Referencie requisitos/ADRs/entregas (ex.: E3, US-01, ADR-005). -->

## Impacto

<!-- Áreas afetadas: autenticação, isolamento multi-tenant, banco, UI, observabilidade, CI, dependências. -->

## Testes

<!-- Liste os comandos executados e os resultados reais. Não marque como executado algo que não foi rodado. -->

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm run test:unit`
- [ ] `npm run build`
- [ ] Testes de banco (pgTAP via MCP `supabase-condo`, quando aplicável)
- [ ] Testes de integração (quando aplicável)
- [ ] Testes E2E (quando aplicável)

## Riscos e rollback

<!-- Riscos técnicos, impactos em dados/segurança multi-tenant, migrações e como reverter. -->

## Checklist

- [ ] Escopo alinhado aos requisitos aprovados e ADRs (sem funcionalidades fora do escopo)
- [ ] Isolamento multi-tenant respeitado (validação no servidor + RLS; nenhuma confiança em IDs do cliente)
- [ ] Nenhum segredo, credencial ou `.env` real versionado
- [ ] Nenhuma migration aplicada em produção/remoto sem autorização explícita do Product Owner
- [ ] Operações de banco executadas exclusivamente via MCP `supabase-condo` (ADR-008)
- [ ] Documentação/relatório atualizados quando aplicável
