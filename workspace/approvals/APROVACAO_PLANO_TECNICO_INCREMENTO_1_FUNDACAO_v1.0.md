# Registro de Aprovação — Planejamento Técnico do Incremento 1 (Fundação) e ADRs 001–007

**Data:** 28/12/2026
**Aprovador:** Product Owner — Trygg Condo Tech
**Documentos aprovados:**
- `docs/architecture/PLANO_TECNICO_INCREMENTO_1_FUNDACAO.md` — v1.0
- `docs/decisions/ADR-001_STACK_E_ARQUITETURA.md`
- `docs/decisions/ADR-002_MODELO_DE_DADOS_E_MIGRATIONS.md`
- `docs/decisions/ADR-003_PROVISIONAMENTO_ORGANIZACAO.md`
- `docs/decisions/ADR-004_RLS_ISOLAMENTO_MULTI_TENANT.md`
- `docs/decisions/ADR-005_AUTENTICACAO_SESSAO_E_PERFIL.md`
- `docs/decisions/ADR-006_AUDITORIA_E_OBSERVABILIDADE.md`
- `docs/decisions/ADR-007_TESTES_E_CI.md`

**Status anterior:** PROPOSTO (aguardando validação do Product Owner)
**Status registrado:** APROVADO

## Evidência da aprovação

Em 28/12/2026, o Product Owner respondeu de forma explícita à solicitação de validação do planejamento técnico, das ADRs e das decisões mínimas V-01, V-02, V-03, V-08 e V-09:

> pode seguir

E, em seguida, reforçou uma diretriz específica do projeto:

> pode seguir, reforçando que nesse projeto toda parte de banco de dados deve seguir com o mcp supabase-condo

## Interpretação registrada

1. **Planejamento técnico do Incremento 1 aprovado** (v1.0) e **ADRs 001–007 aprovadas**.
2. **Decisões mínimas aprovadas conforme recomendação do Engineer:**
   - **V-01** — confirmação de e-mail no cadastro habilitada, com tela `/cadastro/verifique-email` e login somente após confirmação;
   - **V-02** — política de senha: mínimo 8 caracteres com minúscula, maiúscula e dígito; sem símbolo obrigatório; proteção de senhas vazadas se disponível;
   - **V-03** — alteração de e-mail com confirmação nos dois endereços (Secure Email Change);
   - **V-09** — provisionamento de repositório privado GitHub + branch protection, projeto Supabase, Vercel, Sentry e credenciais: Engineer prepara checklist; criação/credenciais dependem de autorização e acesso do Product Owner.
3. **V-08 (`AGENTS.md`) permanece pendente:** o conteúdo oficial do `AGENTS.md` (hoje vazio — DEP-04) ainda não foi fornecido pelo Product Owner/PM. Não foi transformado em decisão aprovada.
4. **Etapa 3 (implementação) autorizada**, iniciando por **E0 (governança técnica do repositório)** e **E1 (scaffold da aplicação)**, conforme a sequência do plano técnico.
5. **Diretriz adicional obrigatória:** toda operação de banco de dados neste projeto deve ser feita através do MCP `supabase-condo` — registrada em `docs/decisions/ADR-008_DIRETRIZ_BANCO_DE_DADOS_VIA_MCP_SUPABASE_CONDO.md`.

## Limites deste registro

- O escopo aprovado do Incremento 1 não foi ampliado (permanecem fora: documentos/Storage, IA/RAG/pgvector, comunicados, atas, tarefas, WhatsApp/n8n, white-label, portal do morador, financeiro, exclusão de condomínios, UI de convites/membros, login social/MFA, avatar/preferências/exclusão de conta).
- Pontos não incluídos no conjunto mínimo (**V-04, V-05, V-06, V-07, V-10, V-11, V-12, V-13**) não foram decididos neste registro; permanecem como recomendações do Engineer, não bloqueando o início (V-06, V-07 e V-13 bloqueiam produção/deploy).
- Ações remotas que dependem de acesso/credenciais do Product Owner (criação do repositório privado GitHub e branch protection, projetos Supabase/Vercel/Sentry, deploy, execução de migrations fora do MCP `supabase-condo`) continuam dependendo de autorização explícita.
- **Disponibilidade do MCP `supabase-condo`:** em verificações realizadas em 28/12/2026 durante este registro, o endpoint configurado em `opencode.json` (`http://127.0.0.1:8080/mcp`) não estava acessível (`ECONNREFUSED`). Isso **não bloqueia E0/E1**, mas **bloqueia E2 (banco de dados)** até o servidor MCP estar operacional e o projeto-alvo ser confirmado.
- Nenhum código de aplicação foi criado por este registro.
