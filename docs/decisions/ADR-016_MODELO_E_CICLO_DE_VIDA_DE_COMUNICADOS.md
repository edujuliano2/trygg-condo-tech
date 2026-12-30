# ADR-016 — Modelo e ciclo de vida de comunicados (`announcements`/`announcement_versions`, estados, versionamento, aprovação, concorrência e RLS)

**Status:** ✅ **APROVADO** pelo Product Owner em 30/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_4_v1.0.md` (implementação E1–E4 e deploy via Vercel autorizados)
**Data:** 30/12/2026
**Incremento:** 4 — Gerador de Comunicados
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §5.6, §6, §7, §8, §9, §11; `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 APPROVED (D-25 a D-41, RF-01 a RF-16, US-01 a US-05, RN-01 a RN-09); ADR-002, ADR-004, ADR-006, ADR-008, ADR-009, ADR-013, ADR-015; `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 PROPOSTO (§2–§4, §7–§10)

## Contexto

O Incremento 4 exige gerar, editar, versionar, aprovar e consultar comunicados por condomínio, com isolamento multi-tenant rigoroso, auditoria sem conteúdo e aprovação humana explícita (D-32/D-35/D-40). A verificação read-only de 30/12/2026 via MCP `supabase-condo` confirmou PostgreSQL 15.8, 16 migrations aplicadas, `ai_usage`/`audit_logs`/`condominiums`/helpers existentes e **ausência** de `announcements`/`announcement_versions`. O PRD §8 cita `announcements` como tabela prevista; o rascunho v0.1 foi substituído pela v1.0 aprovada (D-25 a D-41).

D-30 define versões preservadas e edição de aprovado gerando nova versão em rascunho; D-32 define `draft`/`approved` e aprovação explícita com autor/data; D-35 permite `owner`/`member` da própria organização com cross-tenant negado + auditoria; D-40 define exclusão com confirmação/cascata e concorrência otimista.

## Decisão

### 1. Tabelas

- **`public.announcements`** (comunicado e versão atual): `id uuid pk`; `organization_id uuid not null` e `condominium_id uuid not null` com **FK composta** `(condominium_id, organization_id) → condominiums(id, organization_id) ON DELETE CASCADE` (adicionado `UNIQUE (id, organization_id)` em `condominiums`, não destrutivo); `title` (1–150, obrigatório); `subject` (1–100, texto livre com 6 exemplos do PRD + “Outro” na UI — D-27); `body` (1–10.000); `status` (`draft|approved`, default `draft`); `current_version` (int ≥1, default 1); `lock_version` (int ≥1, default 1 — concorrência otimista); `created_by`/`created_by_name` (snapshot); `approved_by`/`approved_by_name`/`approved_at`/`approved_version`; `created_at`/`updated_at`; `UNIQUE (id, condominium_id)` (alvo da FK composta das versões); check de consistência `draft` sem aprovação vs `approved` com `approved_at` e `approved_version = current_version`. Índices por `(condominium_id, updated_at desc)`, `(condominium_id, status, updated_at desc)`, `(organization_id, status)`, `(condominium_id, subject)`.
- **`public.announcement_versions`**: `id uuid pk`; `announcement_id` + `condominium_id` + `organization_id` com **FK composta** `(announcement_id, condominium_id) → announcements(id, condominium_id) ON DELETE CASCADE` e `(condominium_id, organization_id) → condominiums(id, organization_id) ON DELETE CASCADE`; `version_number` (int ≥1; `UNIQUE (announcement_id, version_number)`); `title`/`subject`/`body` (mesmos limites); `status` (`draft|approved`; espelha o status da versão atual e preserva o histórico); `origin` (`ai_generation|manual_edit`); `solicitation` (≤2.000; obrigatória quando `origin='ai_generation'`); `sources jsonb` (array de citações validadas: `index`, `document_id`, `document_title`, `page_number`, `chunk_index`, `excerpt` ≤300; sem URL); `gaps jsonb` (array de lacunas `[A CONFIRMAR: ...]`); `flags jsonb` (ex.: `{ "sensitive_topics": [...] }`); `provider`/`model`/`input_tokens`/`output_tokens`/`duration_ms`; `author_id`/`author_name`; `updated_by`/`updated_by_name`; `created_at`/`updated_at`. Checks de tipo `jsonb` (`array`/`object`). Índices por `(announcement_id, version_number desc)` e `(condominium_id, created_at desc)`.
- **`public.ai_usage`** (extensão aditiva): incluir `kind='announcement_generation'` com status `accepted|success|error|timeout` nas constraints existentes (sem alterar linhas) e índices parciais `(user_id, created_at desc)` e `(organization_id, created_at desc)` para o novo kind; sem conteúdo.
- Sem anexos, conteúdo binário ou publicação neste incremento. Retenção indefinida no MVP (D-40); exclusão remove anúncio e versões em cascata; exclusão do condomínio remove tudo.

### 2. Estados, aprovação e versionamento

- **Estados:** `draft` (rascunho editável) e `approved` (final após aprovação explícita do síndico). **A IA nunca aprova nem publica** (D-32); o fluxo de geração só cria/atualiza rascunhos.
- **Criação:** versão 1 (`origin='ai_generation'`, `status='draft'`) + `announcements` v1 `draft` na mesma transação.
- **Edição de rascunho:** atualiza `announcements` e a **versão atual** (mesmo número), `origin='manual_edit'`, `updated_by`/`updated_at`, mantendo `draft`; `lock_version+1`.
- **Nova versão por IA:** cria `version_number = current_version + 1` em `draft`, preserva anteriores; se o comunicado estava `approved`, volta a `draft` e limpa `approved_*` (nova aprovação obrigatória); versão anterior permanece `approved` no histórico.
- **Editar aprovado:** `start_announcement_revision` cria nova versão `draft` copiando o conteúdo aprovado (`origin='manual_edit'`), atualiza `current_version`/status e limpa aprovação; não há edição direta de versão aprovada.
- **Aprovação:** ação explícita do síndico (`approve_announcement`) somente em `draft`, registrando `approved_by = auth.uid()`, `approved_by_name`, `approved_at = now()`, `approved_version = current_version`; versão atual marcada `approved`; trigger audita `announcement.approved`.
- **Exclusão:** confirmação na UI; `delete_announcement` remove anúncio e versões (cascata); trigger audita `announcement.deleted` sem conteúdo.
- **Concorrência otimista (D-40):** `lock_version` incrementado em toda mutação; RPCs recebem `expectedLockVersion`; divergência retorna `{ ok: false, reason: "conflict", current_lock_version, updated_at }` sem sobrescrita; UI orienta recarregar. `UNIQUE (announcement_id, version_number)` evita duplicidade de versões concorrentes. Sem edição colaborativa em tempo real.

### 3. Acesso: RLS, grants e RPCs

- **RLS habilitada** em `announcements` e `announcement_versions`; policy `SELECT` para `authenticated` com `is_condominium_member(condominium_id) AND is_org_member(organization_id)`; **sem** policies/grants de escrita para `authenticated`/`anon` (escritas somente por RPCs `SECURITY DEFINER` e `service_role`); sem acesso `anon`.
- **Grants por coluna:** apenas `SELECT` nas colunas necessárias à leitura pela UI para `authenticated`; `REVOKE ALL` de `PUBLIC`/`anon`/`authenticated` antes dos grants; `service_role` conforme padrão.
- **RPCs** (`SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` somente `authenticated`/`service_role`, validação de `auth.uid()`/membership/condomínio/limites/JSON):
  - `create_announcement_draft(...)` — cria anúncio + versão 1;
  - `create_announcement_version(...)` — nova versão por IA (lock/versão/limpa aprovação);
  - `start_announcement_revision(...)` — cópia de aprovado para novo rascunho;
  - `update_announcement_draft(...)` — edição manual de rascunho (lock; rejeita `approved`);
  - `approve_announcement(...)` — aprovação explícita (lock; registra autor/data/versão; rejeita não-draft);
  - `delete_announcement(...)` — exclusão com cascata;
  - `reserve_announcement_generation`, `finalize_announcement_generation`, `get_announcement_usage_summary` — limites/consumo do kind `announcement_generation` (ver ADR-017).
- **Leituras** (lista/filtros/busca paginada/versões) usam SELECT direto sob RLS (sem RPC de leitura dedicada); filtros por status/assunto e busca por título (ILIKE com escape) ordenados por `updated_at desc`.
- **Cross-tenant:** RPCs/consultas não encontram registros de outra organização; páginas/Server Actions retornam mensagem genérica + `security.access_denied`.

### 4. Auditoria (triggers, sem conteúdo)

- Triggers `SECURITY DEFINER` (`search_path=''`) em `announcements`/`announcement_versions` registram: `announcement.created`, `announcement.version_generated`, `announcement.edited`, `announcement.approved`, `announcement.deleted`.
- Metadata permitida apenas IDs/números/status/origem/contagens (ex.: `{ "version": 2, "status": "draft" }`, `{ "sources_count": 3, "gaps_count": 1 }`); **nunca** título, assunto, corpo, solicitação, fontes, excertos ou lacunas.
- A aplicação não duplica esses eventos via `writeAuditLog`; eventos de falha do provedor/limite/negação de acesso continuam na aplicação (`ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied`), sem conteúdo.
- Catálogo em `src/server/audit/events.ts` recebe as constantes `announcement.*`.

### 5. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| `announcements` + `announcement_versions` com RLS SELECT e escritas via RPCs `SECURITY DEFINER` | Isolamento, aprovação/concorrência centralizadas, cliente não forja status/aprovador, auditável | Mais RPCs/triggers | **Adotada** |
| Escritas diretas via RLS (`INSERT/UPDATE/DELETE`) | Menos funções SQL | Cliente poderia forjar `approved`/autoria/versão; concorrência e auditoria fragmentadas | Rejeitada |
| Guardar apenas versão atual (sem tabela de versões) | Simples | Viola D-30 (histórico consultável) e rastreabilidade | Rejeitada |
| Controle de concorrência por `updated_at` | Menos uma coluna | Precisão/relógio e empates; menos determinístico | Rejeitada (`lock_version` monotônico) |
| Aprovação automática pela IA | Fluxo curto | Viola D-32/PRD §11 e revisão obrigatória | Rejeitada |
| `organization_id` apenas derivado por join | Menos redundância | RLS/consultas mais complexas; menos defesa em profundidade | Rejeitada (FK composta garante consistência) |

### 6. Consequências

- Novas migrations via MCP `supabase-condo` (ADR-008), aditivas e não destrutivas: criação das tabelas/constraints/índices, extensão de `ai_usage`, RPCs, RLS/triggers/grants.
- `condominiums` ganha `UNIQUE (id, organization_id)` para integridade composta (sem alterar dados).
- Exclusão de condomínio/organização continua em cascata; auditoria de cascata pode registrar ator nulo (padrão existente).
- A UI precisa de estados de conflito, de rascunho/aprovado e de versões; aprovação sempre explícita; sem publicação/envio.
- Testar matriz T4-01..T4-30 (RLS/isolamento, grants, RPCs, lock, auditoria sem conteúdo, cascatas) em transações com rollback via MCP.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Vazamento entre organizações/condomínios | RLS + FK composta + membership em todas as RPCs + T4 + validação no servidor |
| Aprovação/publicação indevida | RPC dedicada e explícita, sem permissão para IA, check de estado/lock, sem canal de envio |
| Sobrescrita concorrente | `lock_version` + conflito explícito + unique de versão |
| Auditoria expor conteúdo | Triggers só com metadados não textuais/contagens + testes T4-18 |
| Cliente forjar status/autor | Sem grants de escrita direta; funções validam `auth.uid()`/membership; status derivado nas RPCs |
| Versões duplicadas/perdidas | Unique `(announcement_id, version_number)` + transação atômica + lock |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 (APPROVED)
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_4_GERADOR_COMUNICADOS_v1.0.md`
- `docs/architecture/PLANO_TECNICO_INCREMENTO_4_GERADOR_COMUNICADOS.md` v1.0 PROPOSTO
- ADR-002, ADR-004, ADR-006, ADR-008, ADR-009, ADR-013, ADR-015
