# Plano Técnico — Incremento 2: Gestão Documental

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Versão do plano:** 1.0 (aprovada)
**Data:** 29/12/2026
**Autoria:** Engineer
**Status:** ✅ **APROVADO** pelo Product Owner em 29/12/2026 — planejamento técnico validado, ADRs 010/011 aprovadas, V2-01 a V2-12 aprovados conforme recomendação do Engineer e implementação do Incremento 2 (E1–E4) + publicação em produção via Vercel autorizadas (registro em `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_2_v1.0.md`).

### Fontes consultadas

| Fonte | Situação |
|---|---|
| `AGENTS.md` | v1.0 aprovado |
| `.opencode/agents/engineer.md` | Metodologia obrigatória (inclui §5.1 UI/UX) |
| `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` | v1.0 aprovado — §5.4, §6, §7, §8, §9.2, §9.4, §12.4, §13, §16 |
| `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` | v1.0 **APPROVED** (D-07 a D-14 aprovadas) |
| `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md` | Registro de aprovação do PO em 29/12/2026 |
| `workspace/backlog/PARKING_LOT.md` | Itens adiados (PL-01…PL-11) |
| `docs/decisions/ADR-001` a `ADR-009` | Incremento 1 aprovado (inclui ADR-008 — banco via MCP `supabase-condo`; ADR-009 — UI/UX) |
| `docs/decisions/ADR-010`, `ADR-011` | Criadas neste planejamento (status **PROPOSTO**) |
| Repositório / produção | Incremento 1 entregue; `main` em `0667fd1`; E6 mergeado; `SUPABASE_SERVICE_ROLE_KEY` configurada na Vercel; `condominium_documents`/bucket ainda inexistentes |

### Escopo respeitado

Dentro (D-07 a D-14): upload de documentos por condomínio, armazenamento privado, metadados mínimos, listagem/consulta, download por URL assinada, substituição, exclusão (hard delete), permissões/isolamento multi-tenant, auditoria e UI/UX. Fora: indexação/RAG/pgvector (D-07), antivírus (D-13), histórico de versões, categorias/tags, compartilhamento externo, white-label, portal do morador e demais fases do PRD (§10).

---

## 1. Resumo executivo da arquitetura

```
Navegador (React/Next App Router)
  │ ① prep/confirm (Server Actions, JSON leve)
  │ ② upload direto do arquivo (PUT/POST para URL assinada de upload) ──┐
  ▼                                                                      │
Next.js (Vercel) — Server Actions / Server Components / RLS            │
  │  auth.getUser() + getAuthContext → organização/condomínio           │
  │  validação Zod + regras D-08/D-09/D-13 + quota                      │
  │  cliente Supabase user-scoped (JWT do usuário)                      │
  ▼                                                                      ▼
PostgreSQL (public.*)                                       Supabase Storage (bucket privado)
  condominium_documents + RLS/helpers/triggers          condominium-documents
  condominiums, organizations, organization_members       path: {org}/{condo}/{doc}/{uuid}.{ext}
  audit_logs (triggers + app service_role)               policies em storage.objects
  │                                                                      │
  └──── ③ download: server action valida tenant → createSignedUrl(60 s) ─┘
```

- **Banco:** nova tabela `public.condominium_documents` (RLS + grants por coluna + helpers/triggers/auditoria/quota).
- **Storage:** bucket privado `condominium-documents`, policies em `storage.objects` integradas aos helpers/RLS por caminho `org/condominio/documento/objeto.ext`.
- **Upload:** URL assinada de upload + upload direto do navegador ao Storage + confirmação no servidor (evita limite de 1 MB de Server Actions e ~4,5 MB de Vercel; D-08 = 20 MB).
- **Download:** URL assinada de 60 s gerada no servidor após validação de sessão/tenant (D-12); nunca bucket público.
- **Substituição/exclusão:** operações ordenadas para evitar registro/arquivo órfão (D-11), com compensação e log/Sentry.
- **Auditoria:** triggers atômicos para upload/replace/delete; aplicação (`service_role`) para download e `security.access_denied`/`role_denied` (D-14/ADR-006).
- **UI/UX:** rotas `/condominios/[id]/documentos` (lista), `/novo` (envio), `/[documentId]` (detalhe/ações); ADR-009/`engineer.md` §5.1.

---

## 2. Verificações read-only de viabilidade (29/12/2026)

Todas as consultas de banco foram feitas via **MCP `supabase-condo`** (ADR-008), somente leitura (`execute_sql`), sem DDL/DML/buckets. Projeto confirmado com `get_project_url`: **`https://supabase-supabase.mqxnhx.easypanel.host`**.

| Verificação | Resultado real |
|---|---|
| Projeto-alvo (`get_project_url`) | `https://supabase-supabase.mqxnhx.easypanel.host` (stack self-hosted; PostgreSQL 15.8; sessão MCP `supabase_admin` superuser) |
| `list_tables` / `list_extensions` (MCP) | **Falham** — `PgMetaDatabaseError: password authentication failed for user "supabase_read_only_user"` (limitação conhecida PL-08). Introspecção feita via `execute_sql` com `information_schema`/`pg_catalog` |
| Schema `storage` | **Existe**; tabelas `storage.buckets`, `storage.objects` (e auxiliares `migrations`, `s3_multipart_uploads`, etc.) presentes |
| Storage API (HTTP público, leitura) | `GET https://supabase-supabase.mqxnhx.easypanel.host/storage/v1/version` → **200**, versão **1.48.26** |
| Buckets existentes | **0 buckets** (`select count(*) from storage.buckets` → 0; `GET /storage/v1/bucket` com anon → 200 `[]`) |
| Objetos existentes | **0 objetos** em `storage.objects` |
| Policies em `storage.objects`/`buckets` | **0 policies** (`pg_policies`); RLS habilitada em todas as tabelas `storage.*` (`relrowsecurity = true`, owner `supabase_storage_admin`) |
| Acesso público a objeto | `GET /storage/v1/object/public/condominium-documents/probe` → **400** com corpo `404 Bucket not found` (serviço responde; bucket ainda não existe) |
| Grants padrão em `storage.buckets`/`storage.objects` | Privilégios amplos padrão do Supabase para `anon`/`authenticated`/`service_role`; RLS sem policies = default deny. Será adicionada policy apenas em `storage.objects` para `authenticated` do bucket do projeto; `storage.buckets` permanece sem policies de cliente |
| Colunas relevantes | `storage.buckets`: `id`, `name`, `public`, `file_size_limit`, `allowed_mime_types`, `type`, timestamps; `storage.objects`: `id`, `bucket_id`, `name`, `owner`, `metadata`, `path_tokens`, timestamps, `version` |
| Funções `storage` | `storage.foldername`, `storage.filename`, `storage.extension`, `storage.can_insert_object`, etc. disponíveis |
| `@supabase/storage-js` (instalado) | Expõe `createSignedUploadUrl`, `uploadToSignedUrl`, `createSignedUrl` (com `expiresIn`/`download`), `remove` — compatível com a estratégia |
| Migrations do projeto | 5 migrations do Incremento 1 presentes; **nenhuma nova aplicada** |
| Tabelas `public` atuais | `users`, `organizations`, `organization_members`, `condominiums`, `audit_logs`; `condominium_documents` **não existe** |
| Extensões | `pg_graphql`, `pg_net`, `pg_stat_statements`, `pgcrypto`, `pgjwt`, `plpgsql`, `supabase_vault`, `uuid-ossp` (sem pgvector; D-07) |
| **Next.js 16 — Server Actions** | Documentação local do pacote: limite padrão de body **1 MB** (`experimental.serverActions.bodySizeLimit`, configurável). Inadequado para 20 MB |
| **Vercel Functions — payload** | Limite de requisição/resposta de aproximadamente **4,5 MB** na plataforma (limite vigente na data do planejamento; revalidar no projeto na implementação). Inadequado para 20 MB |
| **CORS do Storage** | Não acessível pela inspeção SQL/HTTP read-only (configuração do serviço/EasyPanel). **Pendência operacional da E1:** confirmar/configurar origens permitidas (`https://trygg-condo-tech.vercel.app`, `http://localhost:3000`) para upload direto; sem CORS o navegador falha no PUT/POST direto (ER-08) |
| Escrita no schema `storage` via MCP | Não testada (proibido alterar nesta tarefa). Sessão MCP é `supabase_admin` (superuser) e tabelas `storage` são de `supabase_storage_admin`; criar bucket/policies via migration deve ser validado na E1. Se o ambiente impedir, registrar bloqueio e pedir decisão do PO (ADR-008 veda caminho fora do MCP) |

**Conclusão de viabilidade:** Supabase Storage **disponível e operacional** (API 1.48.26, schema/RLS presentes, sem buckets/policies ainda). A estratégia de **upload direto com URL assinada** é necessária e viável para 20 MB; a criação do bucket/policies e a verificação de CORS ficam para a E1 após autorização.

---

## 3. Arquitetura da gestão documental

### 3.1 Componentes

| Camada | Responsabilidade | Arquivos previstos (E1–E4) |
|---|---|---|
| UI (App Router) | Lista, envio, detalhe, ações (baixar/substituir/excluir), estados/feedback | `src/app/(app)/condominios/[id]/documentos/{page.tsx,loading.tsx,actions.ts}`, `.../documentos/novo/{page.tsx,loading.tsx}`, `.../documentos/[documentId]/{page.tsx,loading.tsx,not-found.tsx}`, `src/components/documents/*` |
| Validação | Zod de metadados/arquivo, extensão/MIME, magic bytes, limites, path/nome | `src/lib/validation/document.ts`, `src/lib/documents/file-types.ts` (whitelist/MIME/magic bytes) |
| Serviços de servidor | Contexto/auth, escopo tenant, CRUD `condominium_documents`, quota, geração de path, Storage (URL assinada upload/download, info, remoção, leitura de bytes iniciais), auditoria | `src/server/documents/service.ts`, `src/server/documents/storage.ts`, `src/server/documents/audit.ts` (ou extensão de `audit/events.ts`) |
| Clientes Supabase | `createSupabaseServerClient` (user-scoped, RLS) para banco/Storage; `writeAuditLog` (service_role) para auditoria de aplicação | já existentes (E1/E3) |
| Banco (PostgreSQL) | Tabela, helpers, triggers, RLS, grants, quota, auditoria | `supabase/migrations/2026122900000{1..5}_*.sql` (propostas na §4/§6) |
| Storage | Bucket privado + policies em `storage.objects` | migration de Storage (MCP `apply_migration`) na E1 |
| Observabilidade | Logs estruturados sem PII/URL; Sentry quando DSN configurado; erros mapeados em pt-BR | `src/lib/errors.ts`, `src/lib/logger.ts` (já existentes; extensão de códigos) |

### 3.2 Fluxos

1. **Upload (US-01 / RF-01/02/09):**
   - UI valida arquivo local (extensão, tamanho ≤ 20 MB, magic bytes iniciais); usuário informa título (padrão = nome do arquivo, máx. 150) e descrição (opcional, ≤ 500);
   - `prepareDocumentUploadAction`: sessão → valida condomínio da organização (user-scoped/RLS) → valida metadados/arquivo/quota → gera `document_id`/path → `createSignedUploadUrl` → retorna URL/token de upload (curta duração) + path;
   - navegador faz upload direto ao Storage (`uploadToSignedUrl`); estado “Enviando…” e bloqueio de duplo envio;
   - `confirmDocumentUploadAction`: revalida sessão/tenant/quota/metadados → verifica objeto no Storage (existência, tamanho real, MIME) → valida magic bytes do conteúdo armazenado → insere `condominium_documents` (trigger audita `document.uploaded`) → retorna sucesso;
   - falha em qualquer etapa: remove objeto enviado (best effort), nenhum registro criado, mensagem clara; Storage/indisponibilidade → ER-08 + log/Sentry.
2. **Listagem/consulta (US-02 / RF-02/03):** Server Component `/condominios/[id]/documentos` valida sessão/contexto, valida UUID do condomínio, confirma que o condomínio pertence à organização do contexto (query escopada/RLS; se não → `notFound()` genérico + `security.access_denied`), lista documentos do condomínio (`ORDER BY created_at DESC`; paginação futura/Should), exibe título, tipo, tamanho, data, autor (`uploaded_by_name`; “Você” quando for o próprio usuário pode ser destacado). Acesso a condomínio de outro tenant não revela existência.
3. **Download (US-03 / RF-03/08):** botão/Server Action `requestDocumentDownloadAction(documentId/condominiumId)` → sessão/contexto → busca documento escopado por id + condomínio da organização (RLS) → se não encontrado: “Documento não encontrado.” + `security.access_denied`; se encontrado: `createSignedUrl(path, 60, { download: originalFilename })` → registra `document.downloaded` (sem URL/conteúdo) → retorna URL ao cliente (abertura/download; `no-store`); URL expira em 60 s e nunca é logada/auditada.
4. **Substituição (US-04 / RF-04):** `prepareDocumentReplaceAction` valida documento existente no tenant + novo arquivo (D-08/D-13) + quota descontando tamanho atual → URL assinada de upload em novo caminho; upload direto; `confirmDocumentReplaceAction` valida objeto/magic bytes/tamanho → atualiza registro (mesmo `document_id`; atualiza `storage_path`, `original_filename`, `mime_type`, `size_bytes`, `updated_at`; trigger audita `document.replaced`) → remove objeto antigo (best effort; falha logada). Em qualquer falha o arquivo/registro anterior permanece.
5. **Exclusão (US-05 / RF-05):** UI com confirmação explícita (painel/diálogo inline acessível; cancelar não altera nada) → `deleteDocumentAction`: sessão/contexto → busca documento escopado → `DELETE` no banco (trigger audita `document.deleted`) → `storage.remove([path])` best effort; falha de remoção física é logada/Sentry (`document_storage_cleanup_failed`) sem restaurar o registro; documento some da lista e não gera mais URLs.

---

## 4. Modelo de dados (proposta; não aplicada)

### 4.1 Tabela `public.condominium_documents`

```sql
create table public.condominium_documents (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  description text check (description is null or char_length(btrim(description)) <= 500),
  storage_bucket text not null default 'condominium-documents'
    check (storage_bucket = 'condominium-documents'),
  storage_path text not null unique
    check (char_length(storage_path) between 1 and 1024),
  original_filename text not null
    check (char_length(btrim(original_filename)) between 1 and 255),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/png',
    'image/jpeg'
  )),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  uploaded_by uuid default auth.uid() references public.users (id) on delete set null,
  uploaded_by_name text not null check (char_length(btrim(uploaded_by_name)) between 1 and 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index condominium_documents_condominium_id_idx
  on public.condominium_documents (condominium_id);

create index condominium_documents_condo_created_idx
  on public.condominium_documents (condominium_id, created_at desc);
```

- **`uploaded_by_name` (snapshot):** preenchido no insert por trigger `set_document_author_name()` (`SECURITY DEFINER`, `search_path=''`) a partir de `public.users.full_name` do `uploaded_by`/`auth.uid()`; justificativa: `public.users` tem RLS apenas do próprio perfil e não se deseja ampliar a exposição de perfis; atende D-09/US-02 (autor visível). Se o nome do usuário mudar depois, o snapshot histórico permanece (sem histórico de versões do documento).
- **`description`:** vazia/whitespace normalizada para `NULL` na aplicação (como endereço de condomínio).
- **`title`:** obrigatório; se não informado, aplicação usa `original_filename` (sem path) truncado para 150 caracteres (D-09).
- **`size_bytes`:** tamanho real do objeto verificado no Storage; usado na cota e exibição.
- **Sem `organization_id` denormalizado:** a organização é derivada de `condominiums.organization_id` (evita inconsistência); RLS/quota/auditoria fazem join. Índice de `condominiums.organization_id` já existe (E2).
- **Hard delete (D-11):** `ON DELETE CASCADE` de `condominiums` (não há exclusão de condomínio na aplicação neste incremento) e `DELETE` permitido a membros via RLS/grant.
- **Sem tabela de quota/versão/RAG:** ver §5 e ADR-010; `document_chunks`/pgvector ficam para a Fase 3 (D-07).

### 4.2 Helpers e triggers (proposta)

| Objeto | Tipo | Finalidade |
|---|---|---|
| `public.is_condominium_member(uuid)` | SQL `STABLE SECURITY DEFINER SET search_path=''` | `exists` em `condominiums` join `organization_members` para `auth.uid()`; usado na RLS de `condominium_documents` e triggers |
| `public.can_access_condominium_path(text)` | PL/pgSQL/SQL `STABLE SECURITY DEFINER SET search_path=''` | valida caminho `org/condo/...` (regex UUID antes de cast; `condominiums.id = segmento2`, `condominiums.organization_id = segmento1`, usuário membro da organização); `false` para caminho inválido, sem lançar exceção; usado nas policies de `storage.objects` |
| `public.set_document_author_name()` | trigger function `SECURITY DEFINER` | `BEFORE INSERT` em `condominium_documents`: preenche `uploaded_by = coalesce(new.uploaded_by, auth.uid())` e `uploaded_by_name` a partir de `public.users.full_name`; falha se usuário inexistente |
| `public.enforce_document_storage_quota()` | trigger function `SECURITY DEFINER` | `BEFORE INSERT OR UPDATE OF size_bytes` : `pg_advisory_xact_lock(hashtext(org_id::text))`, soma `size_bytes` dos documentos da organização (excluindo `new.id` em update) + `new.size_bytes`; se > `5368709120`, `RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='storage_quota_exceeded'` |
| `public.audit_document_change()` | trigger function `SECURITY DEFINER` | `AFTER INSERT OR UPDATE OR DELETE` em `condominium_documents`: registra `document.uploaded`/`document.replaced`/`document.deleted` em `public.audit_logs` com ator, organização (via `condominiums`), recurso `document`, `resource_id = id`, metadata mínima sem conteúdo/URL/caminho (ver §8) |
| `public.set_updated_at()` | já existente | trigger `BEFORE UPDATE` em `condominium_documents` |

- Todas as funções `SECURITY DEFINER` usam `SET search_path = ''` e referências qualificadas; `EXECUTE` revogado de `PUBLIC`/`anon`/`authenticated` para funções de trigger e concedido apenas conforme necessário (helpers de RLS: `authenticated`/`service_role`). Implementação via migrations versionadas/`apply_migration` (ADR-008).

### 4.3 RLS e grants de `public.condominium_documents`

- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` default deny.
- Policies para `authenticated` (owner e member — D-10):
  - `condominium_documents_select_member` (`FOR SELECT`) `USING (public.is_condominium_member(condominium_id))`;
  - `condominium_documents_insert_member` (`FOR INSERT`) `WITH CHECK (public.is_condominium_member(condominium_id))`;
  - `condominium_documents_update_member` (`FOR UPDATE`) `USING (...)` `WITH CHECK (...)`;
  - `condominium_documents_delete_member` (`FOR DELETE`) `USING (...)`.
- Sem policies para `anon`.
- Grants: `REVOKE ALL ON TABLE public.condominium_documents FROM PUBLIC, anon, authenticated;`
  - `authenticated`: `SELECT`; `INSERT (condominium_id, title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes, uploaded_by_name)`; `UPDATE (title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes, uploaded_by_name)`; `DELETE` (hard delete D-11).
  - Colunas imutáveis para clientes: `id`, `condominium_id`, `uploaded_by`, `created_at`, `updated_at` (sem grant de UPDATE; `updated_at` por trigger; `uploaded_by` default `auth.uid()`).
  - `service_role`: privilégios de servidor para auditoria/limpeza (sem alterar `audit_logs` append-only).

### 4.4 Bucket e policies do Storage (proposta; aplicada só na E1)

- Bucket: `condominium-documents`, `public = false`, `file_size_limit = 20971520`, `allowed_mime_types` = lista canônica D-08; criação via migration:
  `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (...) on conflict (id) do nothing;`
- Policies em `storage.objects` (apenas `bucket_id = 'condominium-documents'`; `TO authenticated`; sem policies para `anon`):
  - `documents_objects_select_member` (`FOR SELECT`) `USING (bucket_id = 'condominium-documents' AND public.can_access_condominium_path(name))`;
  - `documents_objects_insert_member` (`FOR INSERT`) `WITH CHECK (...)` (mesma expressão);
  - `documents_objects_update_member` (`FOR UPDATE`) `USING (...)` `WITH CHECK (...)`;
  - `documents_objects_delete_member` (`FOR DELETE`) `USING (...)`.
- Nenhuma policy em `storage.buckets` para clientes; criação/remoção de bucket não é exposta à aplicação. Não se alteram grants padrão do schema `storage` além do necessário; RLS default deny permanece para o que não tiver policy.
- Observação: a policy usa `public.can_access_condominium_path(name)` (parse seguro do caminho `org/condo/...`); inclui verificação de que o segmento de organização corresponde ao `condominiums.organization_id`. Testes de catálogo via `execute_sql` e testes HTTP de Storage (E1/E2) verificam que paths de outro tenant e acessos anônimos são negados.
- Bucket atual: inexistente; objeto público em `/storage/v1/object/public/condominium-documents/...` deve continuar falhando após a criação (bucket privado).

---

## 5. Estratégia de upload compatível com 20 MB no Vercel (ADR-011)

- **Motivo:** 20 MB > limite de Server Actions do Next.js 16 (1 MB padrão) e > limite de payload das Vercel Functions (~4,5 MB). O arquivo **não trafega pelo servidor Next/Vercel**.
- **Fluxo:** `prepare` (Server Action: auth/tenant/metadados/quota + `createSignedUploadUrl`) → `upload direto` (navegador → Storage via URL assinada, `uploadToSignedUrl`) → `confirm` (Server Action: revalidação + verificação do objeto/magic bytes/tamanho + `INSERT` no banco).
- **Validações D-13 (cliente e servidor):**
  - extensão permitida + MIME declarado canônico (tabela única no código; `storage.buckets.allowed_mime_types`);
  - magic bytes: PDF `%PDF-`; PNG `89 50 4E 47 0D 0A 1A 0A`; JPEG `FF D8 FF`; DOCX/XLSX/PPTX container ZIP `PK\x03\x04` (limitação: não valida OOXML interno); TXT sem bytes NUL/amostra textual;
  - cliente valida antes de pedir URL; servidor valida na confirmação lendo os primeiros bytes do objeto armazenado (Range `bytes=0-16383`; fallback: download limitado a 20 MB se Range indisponível na versão do Storage) e confere tamanho/MIME do objeto;
  - divergência → ER-03, objeto removido, sem registro.
- **Quota:** 20 MB/arquivo (constraint + bucket + validações) e 5 GiB/organização (verificação no servidor na preparação/confirmação + trigger `enforce_document_storage_quota` com advisory lock; substituição desconta tamanho atual; erro específico em pt-BR).
- **Compensação/consistência:** registro só é criado na confirmação; falha após upload remove o objeto (best effort); uploads abandonados não geram registro/acesso e não contam na cota (objeto órfão privado — limpeza futura documentada).
- **CORS:** necessário permitir as origens da aplicação no Storage self-hosted (`https://trygg-condo-tech.vercel.app`, `http://localhost:3000`); verificação/configuração operacional na E1 (sem alteração de produção sem autorização). Caso não seja possível habilitar CORS no stack, o upload direto fica bloqueado e uma decisão do PO será necessária (não contornar com upload via Vercel acima do limite).

---

## 6. Download, substituição e exclusão

- **Download (D-12):** Server Action `requestDocumentDownloadAction` exige sessão/contexto, busca documento por `id` + condomínio da organização (RLS), gera `createSignedUrl(path, 60, { download: originalFilename })`, registra `document.downloaded` (sem URL/conteúdo), retorna `{ url }` (expiração 60 s). URL nunca persistida/logada; bucket privado; sem proxy de arquivo pela aplicação/Vercel. Acesso negado → “Documento não encontrado.” + `security.access_denied`.
- **Substituição (D-11):** novo upload em novo caminho (mesmo `document_id`) com validação completa e quota descontando tamanho atual; após confirmação atualiza registro (trigger `document.replaced`) e remove objeto antigo best effort. Falha preserva estado anterior (arquivo e registro antigos intactos); objeto novo removido em compensação.
- **Exclusão (D-11):** confirmação explícita na UI; `DELETE` do registro primeiro (trigger `document.deleted`), depois `storage.remove` best effort com log/Sentry se falhar (`document_storage_cleanup_failed`); sem registro apontando para arquivo ausente; objeto remanescente fica privado/sem referência para limpeza posterior.
- **Ordem resumida:**

| Operação | Ordem | Em falha |
|---|---|---|
| Upload | validar → URL assinada → upload direto → validar objeto/conteúdo → INSERT registro | remover objeto (best effort); sem registro |
| Substituir | validar → URL assinada (novo path) → upload → validar → UPDATE registro → remover objeto antigo | manter registro/objeto antigo; remover novo objeto |
| Excluir | confirmar UI → DELETE registro → remover objeto | registro já removido; log/Sentry; objeto privado órfão para limpeza |

---

## 7. Auditoria (D-14 / ADR-006)

Catálogo adicional em `src/server/audit/events.ts` e `audit_logs` (tabela existente; sem mudança de schema):

| Evento | Origem | Ator | Organização | Recurso | Metadata |
|---|---|---|---|---|---|
| `document.uploaded` | trigger `audit_document_change` (INSERT) | `coalesce(auth.uid(), new.uploaded_by)` | `condominiums.organization_id` | `document` (`resource_id = id`) | `{ "mime_type": "...", "size_bytes": n }` (sem conteúdo/path/URL/filename) |
| `document.replaced` | trigger (UPDATE de campos de arquivo) | `coalesce(auth.uid(), new.uploaded_by)` | idem | `document` | `{ "mime_type": "...", "size_bytes": n }` |
| `document.deleted` | trigger (DELETE) | `coalesce(auth.uid(), old.uploaded_by)` | idem | `document` | `{}` |
| `document.downloaded` | Server Action (`writeAuditLog`, service_role) | usuário autenticado | organização do contexto | `document` | `{}` (sem URL/conteúdo) |
| `security.access_denied` | serviços/ações de servidor | usuário autenticado | organização do ator | recurso tentado (`condominium`/`document`) | `{ operation, attempted_resource_type, attempted_resource_id, reason }` |
| `security.role_denied` | `requireOrgRole` (quando aplicável) | usuário autenticado | organização do ator | recurso tentado | `{ operation, required_role }` |

- Upload/replace/delete: **somente trigger** (atômico, sem duplicação na aplicação); download/negações: **somente aplicação** (service_role), aguardada; falha gera log `audit_write_failed`/Sentry sem reverter a operação concluída (ADR-006).
- Nunca armazenar em `audit_logs`/logs/Sentry: conteúdo do arquivo, URL assinada, token de upload, path completo? (path não é necessário; omitir), e-mail, senha ou segredo. `logger` já redige `errorMessage`; `writeAuditLog` sanitiza metadata; `Sentry` scrubbing da E6.
- `audit_logs` continua sem SELECT/INSERT para `authenticated`/`anon` e append-only para `service_role`.

---

## 8. UI/UX (ADR-009 / `engineer.md` §5.1)

### 8.1 Rotas e telas

| Rota | Tela | Conteúdo/ações |
|---|---|---|
| `/condominios/[id]/documentos` | Lista de documentos | Cabeçalho com nome do condomínio, breadcrumb/voltar para condomínio, CTA “Enviar documento”; lista responsiva (cartões/linhas) com título, tipo/extensão, tamanho formatado, data, autor; ações por item: abrir detalhe, baixar, substituir, excluir; estados: carregando (skeleton), vazio (CTA enviar primeiro documento), erro (com “Tentar novamente”), sucesso/feedback |
| `/condominios/[id]/documentos/novo` | Envio de documento | Formulário: arquivo (input file com `accept` D-08 + texto de formatos/limite 20 MB), título (pré-preenchido com nome do arquivo), descrição opcional; validação inline pt-BR; estado de upload em fases (“Validando…”, “Enviando arquivo…”, “Confirmando…”), indicador de progresso indeterminado acessível (`aria-live`/`role="status"`), botões desabilitados durante envio, prevenção de duplo envio; erro de formato/tamanho/quota/magic bytes/Storage; sucesso redireciona para a lista/detalhe com feedback |
| `/condominios/[id]/documentos/[documentId]` | Detalhe do documento | Metadados completos (título, descrição, nome original, tipo, tamanho, autor, datas), ações: baixar (URL assinada 60 s), substituir (link para fluxo de substituição na própria página ou rota de substituição), excluir (confirmação explícita inline/acessível); estados de erro/não encontrado genéricos (“Documento não encontrado.”) |

- Arquivo previsto: `src/app/(app)/condominios/[id]/documentos/{page.tsx,loading.tsx,actions.ts}`, `novo/{page.tsx,loading.tsx}`, `[documentId]/{page.tsx,loading.tsx,not-found.tsx}`, `substituir/page.tsx` (ou formulário inline no detalhe). Componentes em `src/components/documents/` (ex.: `document-list.tsx`, `document-upload-form.tsx`, `document-replace-form.tsx`, `document-download-button.tsx`, `document-delete-confirmation.tsx`, `document-metadata.tsx`).
- Navegação: adicionar link/botão “Documentos” na página de detalhe do condomínio (`/condominios/[id]`); o shell `(app)/layout.tsx` e `Header`/`UserMenu` são reutilizados.
- **Sem new dependencies:** reutilizar `Card`, `Button`, `Input`, `Label`, `Alert`, `lucide-react` (já instalados); se necessário `Textarea`, criar componente shadcn-like local em `src/components/ui/textarea.tsx` (sem novo pacote). Diálogo de confirmação: painel inline acessível (sem instalar Radix Dialog/AlertDialog).
- **Design tokens/identidade:** tema neutro existente em `globals.css` (`oklch`/`@theme inline`); sem white-label (Fase 7); tipografia/layout consistentes com `/condominios` e `/perfil`.
- **Estados obrigatórios:** carregamento (skeletons acessíveis `aria-busy`/`sr-only`), vazio, erro com recuperação, sucesso, enviando/validando/desabilitado; confirmação de exclusão; feedback de download (abertura/nova aba e erro se bloqueada).
- **Acessibilidade:** HTML semântico (`main`, `h1`, listas `ul/li`, `dl/dt/dd`), `label` associado ao input file/título/descrição, `aria-invalid`/`aria-describedby`/`aria-required`, foco no primeiro campo/arquivo inválido, `role="alert"`/`aria-live` para erros e status de upload, foco visível, botões com texto claro, confirmação de exclusão com foco gerenciado, `accept` + texto alternativo de formatos/tamanho; mensagens sem jargão técnico.
- **Responsividade (mobile-first):** ações empilham no mobile; lista em cartões; grades `sm:`/`lg:`; sem overflow horizontal; textos longos com `break-words`; formulário em `max-w-2xl`.
- **Validação visual:** quando a implementação ocorrer, validar em navegador (360/768/1280px, teclado/foco) ou registrar limitação (ambiente atual sem browsers/E2E — PL-03).

---

## 9. Segurança e isolamento multi-tenant

### 9.1 Matriz de ameaças e controles

| Ameaça | Controle |
|---|---|
| Leitura/alteração/exclusão de documentos de outra organização/condomínio | RLS `condominium_documents` via `is_condominium_member`; filtro explícito de tenant no servidor (documento sempre escopado por condomínio da organização do contexto); nunca confiar em `condominium_id`/path do cliente |
| Acesso direto ao Storage entre tenants ou anônimo | Bucket privado; policies `storage.objects` por path `org/condo/...` com `can_access_condominium_path` (valida org/condo/membership); sem policy anon; testes de catálogo + Storage HTTP |
| URL pública / vazamento de arquivo | `public=false`; sem `/object/public/`; somente URL assinada 60 s gerada após auth |
| URL assinada/token de upload em logs/auditoria | Nunca persistir/logar; scrubbing Sentry/logger; metadata auditoria sem URL/path |
| Upload malicioso/disfarçado | Whitelist extensão/MIME + magic bytes cliente e servidor; limite 20 MB; bucket `allowed_mime_types`/`file_size_limit`; antivírus fora do escopo (D-13) |
| Path traversal/sobrescrita de objeto | Path gerado no servidor com UUIDs e extensão da whitelist; nome original apenas metadado; `storage_path` validado/único |
| Quota excedida/concorrência | Verificação no servidor + trigger com advisory lock por org; 20 MB por constraint/bucket |
| Condomínio/documento inexistente ou de outro tenant | Mensagem genérica + `security.access_denied`; `notFound()` genérico nas páginas; sem revelar existência |
| Orfandade/inconsistência em falhas | Ordem de operações/compensação (§6), logs/Sentry específicos; sem registro apontando para arquivo inexistente |
| Exposição de credenciais | `service_role` apenas server-only no módulo de auditoria; bucket/Storage acessados com cliente user-scoped; sem segredos no repositório |
| Injeção/entrada inválida | Zod cliente/servidor, UUIDs validados, nomes saneados para exibição/Content-Disposition, limites de tamanho |
| Força bruta/abuso de Storage | Quotas por org/arquivo, autenticação obrigatória, rate limits padrão do Supabase/Vercel; logs/monitoramento |

### 9.2 Matriz de testes de isolamento (T2-01 a T2-18)

Análoga à matriz T-01 a T-19 do Incremento 1; execução via MCP `execute_sql` (transações com rollback) e testes de Storage/HTTP quando aplicável.

| # | Ator | Operação | Esperado |
|---|---|---|---|
| T2-01 | anon | SELECT em `condominium_documents`; listar objetos no Storage; `GET /storage/v1/bucket` | negado/sem linhas; sem buckets/acesso |
| T2-02 | owner/member A | SELECT documentos do condomínio A | apenas documentos do condomínio A |
| T2-03 | owner/member A | SELECT/UPDATE/DELETE documento de condomínio de B por id | 0 linhas / negado; auditoria `security.access_denied` na aplicação |
| T2-04 | owner/member A | INSERT documento com `condominium_id` de B | negado (RLS `42501`) |
| T2-05 | owner/member A | INSERT/UPDATE/DELETE documento de A | permitido (D-10) |
| T2-06 | owner/member A | UPDATE `condominium_id`, `uploaded_by`, `id`, `created_at` | negado (sem grant de coluna) |
| T2-07 | member A | operações de documento em A (D-03/D-10) | permitido (mesmos direitos do owner) |
| T2-08 | anon/authenticated B | acesso a objeto em `storage.objects` path de A (SELECT/INSERT/UPDATE/DELETE) | policy nega; caminho inválido retorna false sem erro |
| T2-09 | authenticated B | `createSignedUrl`/download de documento de A via ação de servidor | “Documento não encontrado.” + `security.access_denied`; sem URL |
| T2-10 | anon | URL pública `/storage/v1/object/public/condominium-documents/...` | negado/404 (bucket privado) |
| T2-11 | authenticated A | INSERT/UPDATE `size_bytes` que excede 5 GiB (trigger quota) | negado (`storage_quota_exceeded`), sem registro |
| T2-12 | authenticated A | INSERT `size_bytes` > 20 MB ou `mime_type` fora da whitelist / título vazio / descrição > 500 | negado (`23514`) |
| T2-13 | authenticated | SELECT/INSERT/UPDATE/DELETE `audit_logs` | negado (`42501`); eventos de documento sem conteúdo/URL |
| T2-14 | service_role | INSERT `audit_logs`; UPDATE/DELETE | INSERT permitido; UPDATE/DELETE negados |
| T2-15 | owner/member A | upload/replace/delete disparam auditoria trigger | `document.uploaded`/`replaced`/`deleted` com ator/org/resource corretos |
| T2-16 | authenticated A | caminho de Storage com `../`, UUID inválido, org/condo trocados | `can_access_condominium_path` = false; policy nega; sem exceção |
| T2-17 | anon/authenticated B | `storage.objects` INSERT no bucket em path próprio de B vs A | B permitido apenas no próprio path/condomínio; A negado |
| T2-18 | usuário A | documento de outra organização inexistente vs existente | mesma resposta genérica; auditoria de tentativa sem revelar existência |

### 9.3 LGPD e privacidade

- Coleta mínima (título, descrição, nome original, MIME, tamanho, autor snapshot, datas); sem conteúdo em logs/auditoria.
- Exclusão efetiva do arquivo no Storage (D-11) e do registro; `uploaded_by_name` é snapshot necessário para exibição.
- Política formal de retenção/exclusão de documentos/auditoria continua pendente (PL-09) e bloqueia uso em produção com dados reais de titulares; manter coleta mínima e registrar no relatório/parking lot.
- Backups do Storage/banco herdam a política de retenção a definir (PL-09).

---

## 10. Estratégia de testes e verificações

- **Unitários/componentes (Vitest + RTL/jsdom):**
  - validações Zod (`title` 1–150/default, `description` ≤ 500, extensão/MIME/size, path, UUID);
  - whitelist de formatos e magic bytes (PDF/PNG/JPEG/ZIP OOXML/TXT; divergências; extensão caixa alta/JPG/JPEG);
  - serviços (escopo tenant, quota, path generation, mapeamento de erros 23514/23505/42501/P0001, Storage erros/timeout) com mocks;
  - Server Actions (prepare/confirm/replace/delete/download): sucesso, validação, quota, magic bytes inválido, Storage indisponível, cross-tenant + auditoria, compensação/remoção em falha, auditoria sem URL/conteúdo;
  - componentes: formulário de upload (labels, validação inline, estados/progresso, duplo envio), lista/estados vazio/erro, confirmação de exclusão, botão de download;
  - logger/audit scrubbing sem URL/PII.
- **Integração banco via MCP `supabase-condo` (ADR-008):** migrations aplicadas com autorização; transações com `ROLLBACK` sem resíduo para constraints/índices/triggers/RLS/grants/helpers/matriz T2-01..T2-18/quota; introspecção via `execute_sql` (evitar `list_tables`/`list_extensions` — PL-08); `get_advisors` security/performance.
- **Storage (HTTP/read-write controlado):** verificar bucket privado, policy anônima negada, `createSignedUploadUrl`/`uploadToSignedUrl`/`createSignedUrl`/`remove` com usuário de teste; validar CORS das origens; testar expiração de 60 s; usar objetos de teste e limpar (sem dados reais). Depende de ambiente/credenciais de teste acessíveis; registrar limitações se não executável.
- **E2E (Playwright):** fluxos US-01..US-07 (upload, lista, download, substituir, excluir/confirmar, isolamento entre tenants, auditoria) — depende de browsers/Inbucket/Supabase local e CI `ENABLE_E2E` (PL-02/PL-03); registrar limitação enquanto não disponível.
- **CI:** workflow existente `.github/workflows/ci.yml` (`quality` obrigatório; jobs `database`/`e2e` condicionais). Novos testes unitários rodam no `quality`; pgTAP/E2E ficam nos jobs condicionais quando habilitados. Sem deploy automático.
- **Critério:** `TESTED` apenas após execução real e registrada (lint, typecheck, format:check, unit, build, SQL via MCP; Storage/E2E quando aplicável), com limitações explícitas.

---

## 11. Riscos técnicos, impactos e pontos de validação

### 11.1 Riscos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| RT2-01 | Vazamento entre tenants via documento/Storage/URL | Crítico | RLS + helpers + policies `storage.objects` por path + bucket privado + validação no servidor + T2-01..T2-18 |
| RT2-02 | Bucket/policies incorretos (público/permissivo) | Crítico | Migration explícita `public=false`, sem policy anon, revisão no PR, testes anônimos e de path cruzado |
| RT2-03 | URL assinada/token vazado em log/auditoria/browser | Alto | URL 60 s gerada sob demanda, nunca persistida/logada; scrubbing; `Referrer-Policy`; audit metadata sem URL |
| RT2-04 | Limite Vercel/Next excedido | Médio | Upload direto via URL assinada (ADR-011); arquivo não passa pelo servidor |
| RT2-05 | Registro/arquivo órfão em falha ou upload abandonado | Médio | Ordem/compensação (§6), confirmação antes do INSERT, log/Sentry, limpeza futura de órfãos |
| RT2-06 | Quota/concorrência/custos | Médio | 20 MB constraints/bucket; 5 GiB servidor + trigger com advisory lock; monitoramento de uso |
| RT2-07 | Magic bytes limitados (OOXML ZIP/TXT) / malware | Médio | Combinação extensão+MIME+assinatura; antivírus fora do escopo (backlog); bucket privado; LGPD |
| RT2-08 | CORS do Storage não configurado no self-hosted | Médio | Verificar/configurar na E1 (origens Vercel/localhost); sem contorno via Vercel |
| RT2-09 | Criação de bucket/policies via MCP bloqueada por permissão do schema `storage` | Médio | Validar na E1 (sessão `supabase_admin`); se bloqueado, registrar e solicitar decisão do PO (ADR-008) |
| RT2-10 | `service_role` ausente em ambiente local/CI | Médio | Auditoria de aplicação (download/negações) degrada controladamente; triggers de upload/replace/delete não dependem de service_role; produção já tem chave configurada |
| RT2-11 | Storage indisponível/lento | Médio | Timeout (10 s) e mensagens ER-08, retry, logs/Sentry; sem bloqueio da UI |
| RT2-12 | Exclusão parcial (Storage falha após DELETE) | Médio | DB-first + remoção best effort + log/Sentry `document_storage_cleanup_failed`; objeto privado sem referência; limpeza futura |
| RT2-13 | Retenção/LGPD indefinida (PL-09) | Alto antes de produção com dados reais | Coleta mínima; exclusão efetiva; política formal antes de produção |
| RT2-14 | Dependência de `uploaded_by_name` snapshot | Baixo | Snapshot documentado; nome atual do autor não é refeito em substituição; exibição coerente |
| RT2-15 | Acessibilidade/UX de upload/destrutivos sem validação em navegador | Médio | Seguir ADR-009, testes RTL/jsdom; validação em navegador na homologação (PL-03) |

### 11.2 Pontos que precisam de validação do PO / decisões

| ID | Ponto | Recomendação do Engineer | Classificação | Bloqueia início da implementação? |
|---|---|---|---|---|
| V2-01 | Validar ADR-010, ADR-011 e este plano | Aprovar como estão (ou solicitar ajustes) | Governança (PO) | **Sim** (autorização explícita exigida) |
| V2-02 | Upload direto com URL assinada de upload + confirmação (em vez de upload pelo servidor) | Aprovar estratégia (ADR-011) — necessária para 20 MB no Vercel | Técnico (PO valida) | Não (obrigatório para viabilidade) |
| V2-03 | Nome do bucket (`condominium-documents`) e convenção `org/condo/doc/uuid.ext` | Aprovar | Técnico (PO valida) | Não |
| V2-04 | Expiração da URL assinada de download (D-12 propõe 60 s; upload ≤ 10 min) | Confirmar 60 s no download; expiração curta no upload | Técnico (PO valida) | Não |
| V2-05 | Autor do upload exibido via snapshot `uploaded_by_name` (evita expor perfis de terceiros) | Aprovar snapshot | Técnico (PO valida) | Não |
| V2-06 | Título padrão = nome do arquivo (D-09): usar nome com extensão truncado em 150 caracteres | Aprovar interpretação | Produto/técnico | Não |
| V2-07 | Antivírus/scan de malware fora do escopo (D-13) — registrar em `PARKING_LOT` | Confirmar item de backlog | Produto (PO) | Não |
| V2-08 | Política LGPD/retenção (PL-09) antes de produção com dados reais | Manter pendência; não bloquear dev/homologação sem dados reais | Produto/Jurídico | Não bloqueia dev; **bloqueia produção com dados reais** |
| V2-09 | CORS do Storage/EasyPanel e permissão de criação de bucket/policies via MCP | Verificação operacional na E1 (acesso do PO/infra se necessário); se bloqueado, decisão do PO | Operacional/infraestrutura | Não para planejamento; pode bloquear E1/E2 se CORS/permissão indisponível |
| V2-10 | Itens Should (busca/filtro por título, indicador de uso de armazenamento, paginação) | Fora do Must; implementar apenas se o PO priorizar (usage indicator sugerido como opcional na E4) | Produto (PO) | Não |
| V2-11 | Sentry (PL-01), CI avançado/pgTAP/E2E (PL-02/PL-03), V-02/V-03 Auth (PL-04/PL-05) | Permanecem no parking lot; não bloqueiam dev; observabilidade atual = logs + audit | Operacional | Não |
| V2-12 | Limite 5 GiB = 5 × 1024³ bytes (5.368.709.120) e 20 MB = 20 × 1024² (20.971.520) | Confirmar definição binária (proposta) | Técnico (PO valida) | Não |

---

## 12. Sequência de entregas (proposta; status inicial `PLANNED`)

Cada entrega em branch curta (`feat/...`) a partir de `main`, commits, push, PR e **autorização explícita do PO antes da implementação**. Status inicial: **PLANNED**.

| Entrega | Status | Escopo | Arquivos principais previstos | Verificação |
|---|---|---|---|---|
| **E1 — Banco, bucket/policies, RLS e helpers** | PLANNED | Migration de `condominium_documents`, helpers `is_condominium_member`/`can_access_condominium_path`, triggers (`author_name`, `quota`, `audit`, `updated_at`), RLS/grants, bucket `condominium-documents` + policies `storage.objects`, catálogo de eventos; verificar CORS do Storage (operacional) | `supabase/migrations/2026122900000{1..5}_*.sql`, `supabase/tests/database/05_documents*.sql` (ou equivalente), `src/server/audit/events.ts` (catálogo) | Migrations via MCP `apply_migration` (após `get_project_url` e autorização); `execute_sql`/`get_advisors` verificando schema, constraints, triggers, quota, RLS/grants, policies/bucket, matriz T2-01..T2-18 (transações com rollback); Storage HTTP anon/privado; pgTAP atualizado; resíduo 0 |
| **E2 — Upload + listagem + download** | PLANNED | Serviços/validações/Storage (prepare/confirm upload com URL assinada, magic bytes cliente/servidor, quota), listagem `/condominios/[id]/documentos`, formulário de upload, detalhe/lista, download assinado 60 s + `document.downloaded`; link “Documentos” no condomínio | `src/lib/validation/document.ts`, `src/lib/documents/file-types.ts`, `src/server/documents/{service,storage,audit}.ts`, `src/app/(app)/condominios/[id]/documentos/{page,loading,actions}.tsx`, `novo/*`, `[documentId]/*`, `src/components/documents/*`, `src/lib/errors.ts` (códigos), testes unitários/componentes | `format:check/lint/typecheck/test:unit/build`; integração Storage/HTTP quando disponível; SQL via MCP; testes de US-01/US-02/US-03/US-06/US-07 (upload/lista/download/isolamento/auditoria); E2E se ambiente permitir |
| **E3 — Substituição e exclusão** | PLANNED | Fluxos de substituição (novo upload/confirm/UPDATE/remoção do antigo) e exclusão (confirmação UI → DELETE → remoção Storage), compensações/logs, auditoria `document.replaced`/`document.deleted`; estados/botões/confirmação acessível | `src/server/documents/*` (replace/delete), ações em `.../documentos/actions.ts`, `document-replace-form.tsx`, `document-delete-confirmation.tsx`, detalhe, testes | `format/lint/typecheck/unit/build`; SQL/MCP (update/delete triggers, quota na substituição, RLS); testes de falha/compensação; Storage quando disponível; E2E se ambiente permitir |
| **E4 — Auditoria, observabilidade, ajustes e homologação** | PLANNED | Revisão de auditoria (download/negações, ausência de URL/PII), logs estruturados/Sentry tags `documents`, ajustes de UX/acessibilidade/responsividade, verificação de headers, README/ADR/relatórios, verificação final da matriz T2-01..T2-18 e Storage | ajustes finais em `src/server/documents/*`, `src/app/(app)/...`, `README.md`, ADRs se necessário, `workspace/reports/RELATORIO_E4_INCREMENTO_2_*.md` | `format:check/lint/typecheck/unit/build`; SQL/MCP completo; Storage HTTP (se disponível); CI `quality` verde; validação visual/E2E se ambiente permitir; relatório final de homologação |

**Observações:**
- E1 não depende do Vercel; E2–E4 dependem de E1 aplicada. CORS do Storage (V2-09) deve ser verificado na E1/E2.
- Nenhuma migration/bucket/DDL será executada antes da autorização do PO; toda operação de banco será exclusivamente via MCP `supabase-condo` (ADR-008).
- O upload direto exige que `NEXT_PUBLIC_SUPABASE_URL` acessível pelo navegador aponte para a URL pública do Supabase (já configurada na Vercel); o caminho de Storage usa `storage.from(...)` client-side com a chave anônima e o token de sessão do usuário.

---

## 13. Critérios para autorização de implementação

1. Product Owner valida este plano e as ADRs **ADR-010** e **ADR-011** (ou solicita ajustes).
2. Product Owner confirma os pontos V2-01 a V2-12 aplicáveis (principalmente estratégia de upload direto, bucket/path, expiração da URL, snapshot do autor e 5 GiB binário).
3. Product Owner autoriza explicitamente o início da **E1** (banco/Storage/policies) e confirma que as operações de banco/Storage devem ocorrer via MCP `supabase-condo` no projeto `https://supabase-supabase.mqxnhx.easypanel.host` (alvo confirmado via `get_project_url`).
4. Antes de DDL: confirmar projeto-alvo com `get_project_url` e reportar; nenhuma migration em produção/remoto sem autorização; seguir ADR-008.
5. CORS do Storage e permissão de escrita no schema `storage` via MCP confirmados na E1; se bloqueados, reportar e aguardar decisão do PO.

---

## 14. Entregáveis deste planejamento

- `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 (APPROVED — arquivo do PM preservado e incluído no PR).
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md` (preservado/incluído no PR).
- `workspace/backlog/PARKING_LOT.md` (preservado/incluído no PR).
- `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` (este documento, v1.0 PROPOSTO).
- `docs/decisions/ADR-010_ARMAZENAMENTO_E_GESTAO_DOCUMENTAL.md` (PROPOSTO).
- `docs/decisions/ADR-011_UPLOAD_DOCUMENTOS_E_LIMITES.md` (PROPOSTO).

**Não realizado nesta tarefa:** nenhum código de aplicação criado/alterado; nenhuma migration, bucket, policy, schema, DDL/DML ou alteração de produção; nenhuma dependência instalada; nenhum merge/deploy. Apenas consultas read-only via MCP `supabase-condo` e leitura HTTP do Storage.
