# ADR-010 — Armazenamento e gestão documental (Supabase Storage privado, bucket, policies e URLs assinadas)

**Status:** ✅ **APROVADO** pelo Product Owner em 29/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_2_v1.0.md`
**Data:** 29/12/2026
**Incremento:** 2 — Gestão Documental
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §5.4, §6, §7, §8, §9.2, §9.4, §16; `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 (APPROVED); D-07 a D-14; ADR-001, ADR-004, ADR-006, ADR-008, ADR-009; `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md`; ADR-011

## Contexto

O Incremento 2 introduz armazenamento e consulta de documentos por condomínio. Os requisitos aprovados definem:

- **D-07:** sem indexação/RAG, embeddings ou pgvector nesta entrega;
- **D-08:** PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG/JPEG; até 20 MB por arquivo; 5 GB por organização;
- **D-09:** cada documento pertence a exatamente um condomínio; título obrigatório (padrão nome do arquivo, máx. 150), descrição opcional (máx. 500), metadados do arquivo, autor e datas;
- **D-10:** `owner` e `member` gerenciam documentos dos condomínios da própria organização; acesso cruzado negado com mensagem genérica e auditoria;
- **D-11:** substituição = novo arquivo no mesmo documento, sem histórico; exclusão = hard delete de registro + arquivo, com confirmação e auditoria;
- **D-12:** bucket privado; download/visualização somente por URL assinada de curta duração gerada no servidor (proposta: 60 s);
- **D-13:** validação de extensão + MIME + assinatura binária (magic bytes); sem antivírus neste incremento;
- **D-14:** auditoria de `document.uploaded`, `document.replaced`, `document.deleted`, `document.downloaded` e eventos `security.*`, sem conteúdo/URL assinada/segredo.

A verificação de viabilidade (29/12/2026, somente leitura via MCP `supabase-condo`) confirmou Supabase Storage disponível no stack self-hosted: schema `storage` com `storage.buckets`/`storage.objects` (RLS habilitada), Storage API **1.48.26** respondendo em `/storage/v1/version` (HTTP 200), `GET /storage/v1/bucket` anônimo retornando `[]`, **0 buckets**, **0 objetos**, **0 policies** em `storage.objects`/`storage.buckets`. Detalhes e limitações estão no plano técnico §2.

## Decisão

### 1. Armazenamento: Supabase Storage em bucket privado

- Bucket único **`condominium-documents`**, **privado** (`public = false`), sem URL pública, com `file_size_limit = 20971520` (20 MB) e `allowed_mime_types` canônicos de D-08:
  - `application/pdf` (`.pdf`)
  - `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (`.docx`)
  - `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (`.xlsx`)
  - `application/vnd.openxmlformats-officedocument.presentationml.presentation` (`.pptx`)
  - `text/plain` (`.txt`)
  - `image/png` (`.png`)
  - `image/jpeg` (`.jpg`, `.jpeg`)
- O bucket é criado por **migration versionada aplicada via MCP `supabase-condo`** (`INSERT INTO storage.buckets ... ON CONFLICT (id) DO NOTHING`), assim como as policies em `storage.objects` (ADR-008). Nenhum bucket/policy é criado manualmente ou via CLI.
- Nomes de arquivo originais do usuário **nunca** compõem o caminho no Storage; o nome original fica apenas como metadado (`original_filename`) no banco.

### 2. Convenção de caminho

```
{organization_id}/{condominium_id}/{document_id}/{object_uuid}.{ext}
```

- `organization_id`, `condominium_id`, `document_id` e `object_uuid` são UUIDs gerados no servidor; `ext` é a extensão canônica minúscula do tipo validado (`pdf`, `docx`, `xlsx`, `pptx`, `txt`, `png`, `jpg`).
- A substituição gera novo `object_uuid` (novo objeto), mantendo `document_id`; o objeto antigo é removido somente após a atualização bem-sucedida do registro.
- O caminho é validado no servidor (formato estrito por regex/segmentos UUID/whitelist de extensão), impedindo path traversal, caracteres de controle e extensões não permitidas.
- O caminho é único (`condominium_documents.storage_path UNIQUE`) e sempre prefixado pela organização e pelo condomínio do documento.

### 3. Modelo de dados: `public.condominium_documents`

Tabela no schema `public` (proposta de DDL de referência no plano técnico §4), com:

- `id uuid` PK (`gen_random_uuid()`);
- `condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE CASCADE`;
- `title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 150)`;
- `description text NULL CHECK (description IS NULL OR char_length(btrim(description)) <= 500)`;
- `storage_bucket text NOT NULL DEFAULT 'condominium-documents' CHECK (storage_bucket = 'condominium-documents')`;
- `storage_path text NOT NULL UNIQUE CHECK (char_length(storage_path) BETWEEN 1 AND 1024)`;
- `original_filename text NOT NULL CHECK (char_length(btrim(original_filename)) BETWEEN 1 AND 255)`;
- `mime_type text NOT NULL CHECK (mime_type IN (...lista D-08...))`;
- `size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 20971520)`;
- `uploaded_by uuid NULL DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL`;
- `uploaded_by_name text NOT NULL CHECK (char_length(btrim(uploaded_by_name)) BETWEEN 1 AND 150)` — **snapshot** do nome do autor no momento do upload, preenchido por trigger a partir de `public.users` (evita ampliar a RLS de `users`, que hoje só permite ler o próprio perfil, e atende à exibição de “autor” exigida por D-09/US-02 sem expor perfis de terceiros);
- `created_at`/`updated_at timestamptz NOT NULL DEFAULT now()` (trigger `set_updated_at` existente).

Índices: `condominium_id`; `(condominium_id, created_at DESC)`; `storage_path` (implicitamente único); eventual índice para busca futura por título (Should, não obrigatório no incremento).

Não é criada tabela de quota/uso nesta entrega: o uso da organização é calculado por `SUM(size_bytes)` join `condominiums` (volume inicial pequeno) e imposto por trigger no banco (ver §5 e ADR-011). Não há coluna de versão/histórico (D-11) nem campos de indexação/RAG (D-07).

### 4. Helpers, RLS e grants

- **Helper `public.is_condominium_member(target_condominium_id uuid)`** (`STABLE SECURITY DEFINER SET search_path = ''`): `EXISTS` em `condominiums c JOIN organization_members m ON m.organization_id = c.organization_id WHERE c.id = target_condominium_id AND m.user_id = auth.uid()`. `EXECUTE` apenas para `authenticated` (e `service_role`); revogado de `PUBLIC`/`anon`. Usado nas policies de `condominium_documents` e nos triggers de auditoria/quota quando necessário.
- **Policies em `public.condominium_documents`** (RLS habilitada, default deny; `owner` e `member` permitidos por D-10):
  - `SELECT`/`INSERT`/`UPDATE`/`DELETE` para `authenticated` usando e verificando `public.is_condominium_member(condominium_id)`;
  - sem policies para `anon`; nenhuma organização/condomínio de outro tenant é visível ou alterável;
  - a autorização é sempre reforçada no servidor (contexto de sessão + escopo por condomínio/organização) antes de acessar o banco/Storage.
- **Grants mínimos:** revogar privilégios padrão de `PUBLIC`/`anon`/`authenticated` na tabela; conceder a `authenticated`: `SELECT`; `INSERT (condominium_id, title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes, uploaded_by_name)` (id, `uploaded_by`, datas e `updated_at` por default/trigger); `UPDATE (title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes, uploaded_by_name)` (imutáveis: `id`, `condominium_id`, `uploaded_by`, `created_at`); `DELETE` (hard delete D-11). `service_role` mantém privilégios de servidor para auditoria/limpeza; `audit_logs` permanece append-only.
- **Policies em `storage.objects`** (bucket privado; RLS já habilitada):
  - função auxiliar `public.can_access_condominium_path(object_name text)` (`STABLE SECURITY DEFINER SET search_path = ''`) que faz parse seguro dos dois primeiros segmentos do caminho (validação de formato UUID via regex antes de cast), verifica que `condominiums.id = segmento_2`, `condominiums.organization_id = segmento_1` e que `auth.uid()` é membro da organização; retorna `false` para caminhos inválidos (sem lançar exceção);
  - policies `FOR SELECT`, `FOR INSERT`, `FOR UPDATE`, `FOR DELETE` `TO authenticated` em `storage.objects` com `bucket_id = 'condominium-documents'` e `using`/`with check` `public.can_access_condominium_path(name)`; nenhuma policy para `anon`;
  - **nenhuma policy de escrita/leitura em `storage.buckets`** para clientes (bucket administrado por migration; `authenticated`/`anon` não criam/listam buckets além do comportamento padrão do Storage);
  - grants/policies do schema `storage` são alterados apenas por migration via MCP (ADR-008); não se altera o comportamento interno das tabelas do Storage além das policies necessárias e da criação do bucket.
- `storage.objects` continua sem acesso público; URLs públicas (`/storage/v1/object/public/...`) não funcionam para este bucket.

### 5. Quotas e integridade (D-08)

- **20 MB por arquivo:** constraint `size_bytes <= 20971520` + `storage.buckets.file_size_limit = 20971520` + validação no servidor/cliente.
- **5 GB por organização (5.368.709.120 bytes):** verificação no servidor antes de gerar URL de upload (soma dos `size_bytes` dos documentos da organização; em substituição, desconta o tamanho do arquivo atual) **e** trigger `BEFORE INSERT OR UPDATE OF size_bytes` (`SECURITY DEFINER`) que obtém `pg_advisory_xact_lock` por organização, recalcula o uso excluindo o próprio registro e rejeita (`P0001`/`storage_quota_exceeded`) se `uso + novo_tamanho > 5 GiB`; garante o limite mesmo com concorrência e em escritas fora da UI.
- A UI pode exibir indicador de uso (Should) a partir do cálculo; não é obrigatório para Must.

### 6. Download seguro (D-12)

- Sempre mediado por Server Action autenticada: valida sessão (`getActionAuthContext`), carrega o documento escopado por `id` + `condominium_id` pertencente à organização do contexto (RLS reforça); se não encontrado → resposta genérica “Documento não encontrado.” + auditoria `security.access_denied` (sem revelar existência).
- Gera **URL assinada de download com expiração de 60 segundos** via `supabase.storage.from('condominium-documents').createSignedUrl(storagePath, 60, { download: originalFilename })` no servidor (cliente user-scoped autenticado); a URL é retornada uma única vez ao cliente, **nunca** persistida, logada ou enviada à auditoria/Sentry.
- Registra `document.downloaded` (ator, organização, recurso `document`, `resource_id`, metadata sem URL/conteúdo) antes de retornar a URL; falha de auditoria é tratada conforme ADR-006 (log/Sentry `audit_write_failed`, sem reverter a operação).
- O bucket permanece privado; o arquivo nunca é servido diretamente pela aplicação/Vercel (evita limite de resposta e exposição de credenciais).

### 7. Substituição e exclusão (D-11) — consistência

- **Substituição:** upload do novo arquivo em novo caminho (`.../{document_id}/{novo_uuid}.{ext}`) e validação D-13 antes de qualquer alteração; só após validação atualiza-se o registro (trigger `updated_at`/auditoria `document.replaced`) e então remove-se o objeto antigo (best effort, com log/Sentry em falha). Se upload/validação/update falhar, o registro antigo permanece inalterado e o novo objeto é removido (compensação); não há histórico de versões.
- **Exclusão (hard delete):** após confirmação explícita na UI, executa-se o `DELETE` do registro no banco (atômico, trigger de auditoria `document.deleted`) e em seguida `storage.remove([storage_path])` (best effort com log/Sentry `document_storage_cleanup_failed`). Essa ordem evita registro apontando para arquivo inexistente; se a remoção física falhar, o objeto permanece privado e inacessível pela aplicação (sem referência/URL), ficando para limpeza posterior (risco residual documentado). Nunca excluir o objeto antes do registro.
- **Upload:** preparação (validação de metadados/condomínio/quota/formatos + URL assinada de upload) → upload direto ao Storage → confirmação no servidor (valida objeto/tamanho/magic bytes, insere registro). Em falha de validação/insert após upload, o objeto é removido (best effort). Uploads abandonados entre preparo e confirmação podem deixar objeto órfão privado; mitigação: confirmação obrigatória para existir no sistema, objeto não referenciado não é acessível nem contabilizado na cota; rotina de limpeza de órfãos fica como melhoria futura/operacional (registrada em riscos).

### 8. Auditoria (D-14 / ADR-006)

- **Triggers no banco (atômicos):** `audit_document_change` (`AFTER INSERT OR UPDATE OR DELETE` em `condominium_documents`, `SECURITY DEFINER`, `search_path = ''`) registra:
  - `INSERT` → `document.uploaded`, recurso `document`, `organization_id` derivado de `condominiums`, ator `coalesce(auth.uid(), new.uploaded_by)`, metadata mínima `{ "mime_type": "...", "size_bytes": <n> }` (sem conteúdo, sem caminho/URL, sem nome de arquivo);
  - `UPDATE` que altera campos do arquivo (`storage_path`, `original_filename`, `mime_type`, `size_bytes`) → `document.replaced`, metadata `{ "mime_type": "...", "size_bytes": <n> }` (sem URL/caminho/conteúdo);
  - `DELETE` → `document.deleted`, metadata `{}` (ator `coalesce(auth.uid(), old.uploaded_by)`).
- **Aplicação (server-only, service_role via `writeAuditLog`):** `document.downloaded` (ator, organização, recurso `document`; metadata `{}` — sem URL/conteúdo) e `security.access_denied`/`security.role_denied` (tentativas negadas, metadata mínima com operação/tipo/id tentado/motivo). Não há duplicação: eventos de mutação apenas por trigger; download/negações apenas na aplicação.
- Eventos adicionados ao catálogo `src/server/audit/events.ts`. Nenhum conteúdo, URL assinada, token ou e-mail é gravado em `audit_logs`/logs/Sentry; `audit_logs` permanece sem acesso por clientes e append-only.

### 9. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Supabase Storage privado + tabela `condominium_documents` + RLS + helpers | Alinhado ao PRD §7/§8; isolamento no banco e no Storage; escala para Fase 3 (RAG) | Exige policies duplicadas (DB + Storage) e cuidado com consistência | **Adotada** |
| Armazenar arquivos no PostgreSQL (bytea) | Uma única transação | Infla banco/backups; ruim para 20 MB/arquivos; não é a arquitetura de referência | Rejeitada |
| Bucket público | Simples | Violação direta de D-12/RN-05/RNF-01; vazamento entre tenants | Rejeitada |
| URL assinada de longa duração ou links permanentes | Menos chamadas | Compartilhamento indevido; viola D-12 | Rejeitada (60 s, gerada sob demanda após autorização) |
| Tabela de quotas/uso dedicada | Consultas O(1), histórico | Complexidade de triggers/reconciliação sem volume que justifique | Rejeitada nesta entrega (cálculo por `SUM` + trigger de limite) |
| Exclusão Storage-first | — | Pode deixar registro apontando para arquivo ausente | Rejeitada (DB-first + limpeza best effort) |

### 10. Consequências

- Requer uma migration de banco (`condominium_documents`, helpers, triggers, policies/grants) e uma migration/etapa de Storage (bucket + policies em `storage.objects`), ambas aplicadas via MCP `supabase-condo` com autorização do PO.
- A criação do bucket/policies no schema `storage` depende de permissão do usuário do MCP (`supabase_admin`) e será validada na E1; se o ambiente impedir alteração via MCP, será registrado bloqueio e solicitada decisão do PO (sem caminho alternativo fora do ADR-008).
- O upload direto exige CORS do Storage permitindo as origens da aplicação (`https://trygg-condo-tech.vercel.app`, `http://localhost:3000`); configuração/verificação operacional na E1.
- A validação de magic bytes não substitui antivírus (fora do escopo; D-13); OOXML é validado como container ZIP + MIME/extensão (limitação declarada).
- A exclusão lógica/física segue D-11; política LGPD definitiva continua em PL-09.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Vazamento entre organizações via documento/objeto/URL | RLS em `condominium_documents` + policies em `storage.objects` por caminho/organização/condomínio + bucket privado + validação no servidor + matriz T2-01..T2-18 |
| Bucket acidentalmente público ou policy permissiva | Migration explícita `public=false`, sem policy para `anon`, revisão no PR e teste de acesso anônimo/URL pública negado |
| URL assinada vazada em logs/auditoria | URL gerada sob demanda, 60 s, nunca persistida/logada; `logger`/Sentry com scrubbing; metadata de auditoria sem URL |
| Registro órfão/arquivo órfão em falhas | Ordem DB-first/compensações definidas; logs/Sentry `document_storage_cleanup_failed`; limpeza de órfãos documentada como pendência operacional |
| Quota excedida por concorrência | Trigger com advisory lock por organização + verificação no servidor antes do upload |
| Magic bytes insuficientes para OOXML/TXT | Validação combinada extensão + MIME + assinatura ZIP/texto; antivírus fora do escopo (backlog) |
| CORS/Storage indisponível no upload direto | Verificação operacional na E1; mensagens ER-08; fallback não é feito via servidor (limite Vercel) |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 (APPROVED)
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL_v1.0.md`
- `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` (v1.0 proposto)
- ADR-001, ADR-004, ADR-006, ADR-008, ADR-009; ADR-011
