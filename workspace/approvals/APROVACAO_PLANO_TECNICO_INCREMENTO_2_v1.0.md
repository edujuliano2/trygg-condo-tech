# Registro de Aprovação — Planejamento Técnico do Incremento 2 (Gestão Documental)

**Data:** 29/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documentos aprovados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` — versão 1.0
- `docs/decisions/ADR-010_ARMAZENAMENTO_E_GESTAO_DOCUMENTAL.md` — versão proposta
- `docs/decisions/ADR-011_UPLOAD_DOCUMENTOS_E_LIMITES.md` — versão proposta
- Pontos de validação **V2-01 a V2-12** — aprovados conforme recomendação do Engineer
**Requisitos de referência:** `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 (APPROVED em 29/12/2026; D-07 a D-14 aprovadas)

## Evidência da aprovação

Em 29/12/2026, após apresentação do planejamento técnico do Incremento 2, das ADRs 010/011 e dos pontos V2, o Product Owner questionou o significado de ADRs e, em seguida, respondeu de forma explícita:

> “o que sao adrs? ... ok, tudo aprovado, pode seguir e publicar em producao via vercel”

Interpretação registrada pelo Engineer:

1. **Plano técnico do Incremento 2** (`PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0) **APROVADO**.
2. **ADR-010** (armazenamento/bucket/policies/RLS/URLs assinadas/auditoria) e **ADR-011** (upload direto/limites/validação D-13/quotas D-08) **APROVADAS**.
3. **V2-01 a V2-12 aprovados conforme recomendação do Engineer:**
   - V2-01: plano e ADRs 010/011 aprovados;
   - V2-02: upload direto com URL assinada de upload + confirmação no servidor;
   - V2-03: bucket `condominium-documents` privado e convenção `{organization_id}/{condominium_id}/{document_id}/{object_uuid}.{ext}`;
   - V2-04: download com URL assinada de 60 s; upload com expiração ≤ 10 min;
   - V2-05: snapshot `uploaded_by_name` para exibir autor sem ampliar a RLS de `users`;
   - V2-06: título padrão = nome do arquivo truncado em 150 caracteres;
   - V2-07: antivírus/scan de malware fora do escopo (D-13) — item a registrar no parking lot;
   - V2-08: política LGPD/retenção (PL-09) permanece pendente; bloqueia produção com dados reais de titulares;
   - V2-09: CORS do Storage e permissão de escrita no schema `storage` via MCP devem ser verificados na E1; se exigirem ação fora do MCP/ADR-008, parar e reportar ao PO;
   - V2-10: itens Should (busca/filtro, indicador de uso, paginação) fora do Must; implementar apenas se priorizado;
   - V2-11: Sentry/CI avançado/E2E/V-02/V-03 permanecem no parking lot;
   - V2-12: limites em base binária — 20 MB = 20.971.520 bytes; 5 GiB = 5.368.709.120 bytes.
4. **Implementação do Incremento 2 (entregas E1 a E4) autorizada**, seguindo o plano técnico aprovado, as ADRs 010/011, D-07 a D-14, ADR-008 (toda operação de banco/Storage config via MCP `supabase-condo`) e ADR-009 (UI/UX).
5. **Publicação em produção via Vercel autorizada** após merges autorizados em `main` (auto-deploy Vercel; projeto `trygg-condo-tech`; verificação de deploy READY e rotas públicas).

## Limites e fora de escopo

- Permanecem fora: indexação/RAG/embeddings/pgvector (D-07), antivírus (D-13), histórico de versões, categorias/tags, compartilhamento externo, white-label e demais fases do PRD.
- A aprovação não autoriza alterações fora do escopo aprovado nem operações de banco fora do MCP `supabase-condo`; se criação de bucket/policies/CORS exigir ação fora do MCP, o Engineer deve parar e reportar.
- Pendências do parking lot permanecem (`workspace/backlog/PARKING_LOT.md`): Sentry (PL-01), CI avançado/pgTAP/E2E (PL-02/PL-03), V-02/V-03 Auth (PL-04/PL-05), rotação de chaves (PL-06), CSP (PL-07), pg-meta auth (PL-08), LGPD/retenção (PL-09), SMTP de produção (PL-10); acrescentar antivírus/scan de malware e limpeza de objetos órfãos do Storage como itens de backlog.
- A aprovação dos requisitos e do plano não altera PRD, requisitos aprovados, ADRs 001–009, `AGENTS.md` nem `.opencode/agents/*`.
