# ADR-011 — Upload de documentos e limites (upload direto com URL assinada, validação D-13 e quotas D-08)

**Status:** ✅ **APROVADO** pelo Product Owner em 29/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_2_v1.0.md`
**Data:** 29/12/2026
**Incremento:** 2 — Gestão Documental
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §5.4, §6, §16.1, §16.2; `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 (APPROVED); D-08, D-09, D-11, D-12, D-13; ADR-001, ADR-006, ADR-008, ADR-010; `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md`

## Contexto

D-08 aprovou arquivos de até **20 MB** (formatos PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG/JPEG) e limite de **5 GB por organização**. D-13 exige validação de extensão + MIME + assinatura binária (magic bytes), sem antivírus neste incremento. D-11 define substituição/exclusão sem histórico.

Limites técnicos verificados/considerados:

- **Next.js 16 (documentação local do pacote):** Server Actions têm limite padrão de **1 MB** de body (`experimental.serverActions.bodySizeLimit`, configurável), insuficiente para 20 MB e inadequado para tráfego de arquivos.
- **Vercel Functions:** limite de payload de requisição/resposta de aproximadamente **4,5 MB** para funções serverless — abaixo de 20 MB. Enviar o arquivo pelo servidor (Server Action/Route Handler) exigiria elevar limites e ainda ficaria limitado pela plataforma, além de consumir memória/banda da função.
- **Supabase Storage self-hosted (verificado em 29/12/2026, somente leitura):** Storage API **1.48.26** disponível; `@supabase/storage-js` instalado expõe `createSignedUploadUrl`, `uploadToSignedUrl`, `createSignedUrl` e `remove`; bucket atual inexistente. O upload direto do navegador para o Storage via URL assinada de upload **não passa pelo Vercel** e suporta 20 MB sem alterar limites do Next/Vercel.

## Decisão

### 1. Upload em duas/três fases com URL assinada de upload (upload direto ao Storage)

1. **Preparação no servidor (`prepareDocumentUploadAction`):**
   - exige sessão válida (`getActionAuthContext`); nunca confia em `organization_id`/`condominium_id`/caminho vindos do cliente;
   - valida com Zod (compartilhado cliente/servidor): `condominium_id` (UUID), `title` (trim 1–150; se ausente/vazio, padrão = `original_filename` truncado em 150), `description` (opcional, ≤ 500), `original_filename` (≤ 255, sanitização de nome para exibição), `mime_type` declarado, `size_bytes` (inteiro > 0 e ≤ 20 MB), `extension`/nome do arquivo coerentes;
   - consulta o condomínio via cliente user-scoped com filtro de tenant (`condominiums.id = condominium_id` + organização do contexto + RLS); se não encontrado → “Condomínio não encontrado.” + `security.access_denied` (sem revelar existência);
   - verifica **quota da organização** (soma de `size_bytes` dos documentos da organização + `size_bytes` declarado ≤ 5 GiB) — em substituição, desconta o tamanho atual; retorno específico `QUOTA_EXCEEDED` (ER-02);
   - gera `document_id` (UUID) e caminho `{organization_id}/{condominium_id}/{document_id}/{object_uuid}.{ext}`; chama `storage.from('condominium-documents').createSignedUploadUrl(storagePath)` com o cliente user-scoped autenticado (respeita policies de `storage.objects`);
   - retorna ao cliente apenas `{ documentId, storagePath, signedUrl/upload token, expires }` (sem logar token/URL) e os metadados normalizados; **não cria registro no banco ainda** (evita registro órfão em falha de upload).
2. **Upload direto no navegador:** o cliente envia o `File` diretamente ao Storage usando `uploadToSignedUrl(storagePath, token, file, { contentType: mimeType })` (ou PUT na URL assinada), com validação prévia no cliente; a UI mostra estado “Enviando arquivo...” (indicador indeterminado acessível `aria-live`; progresso percentual opcional com XHR). A URL assinada de upload tem curta duração (padrão do Storage/servidor; proposta ≤ 10 min; a validar na implementação).
3. **Confirmação no servidor (`confirmDocumentUploadAction`):**
   - reautentica o usuário e revalida condomínio/organização, metadados e quota (inclusive concorrência; trigger de quota no banco é a barreira final);
   - verifica o objeto no Storage (`storage.from(bucket).info/list` ou API) e confere `size_bytes` real ≤ 20 MB e compatível com o declarado, `mime_type` do objeto (quando disponível);
   - **valida magic bytes do conteúdo armazenado no servidor** (ver §2), sem confiar apenas no cliente;
   - em sucesso, insere `condominium_documents` (cliente user-scoped; RLS + grants) — o trigger `audit_document_change` registra `document.uploaded` atomicamente — e retorna sucesso/registro;
   - em qualquer falha após o upload, remove o objeto recém-enviado (compensação best effort) e retorna erro claro sem criar registro (ER-01/ER-02/ER-03/ER-04).

### 2. Validação D-13 (cliente e servidor)

- **Extensão permitida:** `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.txt`, `.png`, `.jpg`, `.jpeg` (extensão canônica em minúsculo; JPG/JPEG normalizados para `jpg`).
- **MIME canônico por extensão (whitelist fechada):** tabela única no código (cliente/servidor) e `storage.buckets.allowed_mime_types` (ADR-010). Divergência extensão × MIME → ER-01/ER-03.
- **Assinatura binária (magic bytes):**
  - PDF: prefixo `%PDF-` (`25 50 44 46 2D`);
  - PNG: `89 50 4E 47 0D 0A 1A 0A`;
  - JPEG: `FF D8 FF`;
  - DOCX/XLSX/PPTX: container ZIP (`PK\x03\x04` ou `PK\x05\x06`/`PK\x07\x08` para vazio; exigir `PK\x03\x04`) — a diferenciação fina OOXML é feita por extensão + MIME + nome; não há inspeção profunda/antivírus (limitação declarada);
  - TXT: conteúdo textual (sem bytes NUL; validação básica de amostra; UTF-8/printable não é garantido integralmente).
- **Cliente:** valida extensão, tamanho e magic bytes dos primeiros bytes do `File` antes de solicitar URL assinada, com mensagens inline em pt-BR e foco no campo/arquivo; evita uploads desnecessários.
- **Servidor (barreira final):**
  - na preparação: extensão/MIME/tamanho declarados contra whitelist;
  - na confirmação: obtém os primeiros 4–16 KB do objeto armazenado via download com `Range: bytes=0-16383` (preferencial; se o endpoint do Storage não suportar Range na versão 1.48.26, baixar o objeto limitado a 20 MB no servidor, aceitando o custo pontual) e reaplica a verificação de magic bytes; verifica tamanho real e MIME do objeto; divergência → ER-03 e remoção do objeto.
- **Sem antivírus/scan de malware neste incremento (D-13);** registrado no parking lot/backlog.

### 3. Quotas (D-08)

- **Por arquivo:** 20 MB (`20 * 1024 * 1024 = 20.971.520` bytes) validado no cliente, na preparação/confirmação, na constraint da tabela e em `storage.buckets.file_size_limit`.
- **Por organização:** 5 GiB (`5 * 1024 * 1024 * 1024 = 5.368.709.120` bytes):
  - pré-verificação no servidor na preparação e na confirmação (soma `condominium_documents.size_bytes` via join `condominiums`; substituição desconta o `size_bytes` atual);
  - garantia no banco via trigger `enforce_document_storage_quota` (`BEFORE INSERT OR UPDATE OF size_bytes`, `SECURITY DEFINER`, `pg_advisory_xact_lock` por organização) que rejeita com SQLSTATE `P0001` / mensagem `storage_quota_exceeded`;
  - mapeamento para erro amigável em pt-BR (“Limite de armazenamento da organização atingido.”) e registro em log/Sentry; nenhum arquivo/registro é gravado quando o limite excede.
- Cálculo de uso disponível para eventual indicador na UI (Should) sem tabela extra.

### 4. Substituição e exclusão — integração com a estratégia de upload

- **Substituição:** `prepareDocumentUploadAction` com `mode: "replace"` (ou ação dedicada `prepareDocumentReplaceAction`) valida documento existente escopado por condomínio/organização, aplica a mesma whitelist/magic bytes/quota (descontando tamanho atual) e gera novo caminho; cliente faz upload direto; `confirmDocumentReplaceAction` valida o novo objeto, atualiza o registro (mesmo `id`/`document_id`, novo `storage_path`/`original_filename`/`mime_type`/`size_bytes`, `updated_at`) — trigger registra `document.replaced` — e só então remove o objeto antigo (best effort, log/Sentry em falha). Falha em qualquer etapa preserva o arquivo/registro anterior.
- **Exclusão:** `deleteDocumentAction` autenticada e escopada; confirmação explícita na UI; `DELETE` no banco primeiro (trigger `document.deleted`), depois `storage.remove([storage_path])` best effort com log/Sentry `document_storage_cleanup_failed`; documento deixa de ser listado/acessível; objeto nunca é público.
- **Limpeza de órfãos:** objetos enviados e não confirmados (cliente fechou a aba, etc.) permanecem privados e não referenciados; não contam na cota (baseada no banco) e não são acessíveis; rotina de limpeza periódica fica registrada como melhoria operacional futura (não bloqueia o incremento).

### 5. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| Upload direto com URL assinada de upload + confirmação no servidor | Compatível com 20 MB no Vercel/Next; alinhado a D-08/D-12; menor carga no servidor | Fluxo em fases, compensação/objetos órfãos, CORS do Storage | **Adotada** |
| Upload pelo servidor (Server Action/Route Handler) | Fluxo mais simples | Limite Server Actions 1 MB (configurável) e Vercel ~4,5 MB; 20 MB inviável; memória/banda | Rejeitada |
| Elevar `bodySizeLimit` e usar Route Handler streaming | Centraliza validação | Ainda limitado pela plataforma Vercel (~4,5 MB), risco de timeout/memória | Rejeitada |
| Confiar na validação do cliente | Simples | Bypass trivial (cliente malicioso) | Rejeitada (servidor é barreira final) |
| Validar magic bytes apenas no cliente | Menos custo no servidor | Inseguro; D-13 exige validação de conteúdo | Rejeitada |
| Tabela de uso/cota dedicada | Consulta O(1) | Complexidade sem volume; trigger de limite resolve | Rejeitada nesta entrega |

### 6. Consequências

- O fluxo de upload tem 3 ações de servidor (preparar/confirmar; substituir análogo) e exige validação rigorosa de estado/compensação; testes de falha (Storage indisponível, magic bytes inválidos, quota, insert falhando) são obrigatórios.
- Depende de CORS do Storage para as origens da aplicação; verificar/configurar no EasyPanel/Storage na E1 (sem alterar produção sem autorização).
- A validação de magic bytes aumenta a garantia contra spoofing simples, mas não é antivírus; risco RD-06 permanece mitigado apenas parcialmente (D-13).
- Uploads abandonados podem gerar objetos órfãos privados; monitoramento/limpeza futura registrados em riscos/backlog.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Upload de arquivo malicioso/disfarçado | Whitelist extensão/MIME + magic bytes no cliente e servidor; bucket privado; antivírus fora do escopo (D-13) |
| Limite Vercel/Next excedido | Upload direto ao Storage com URL assinada; nenhum arquivo trafega pelo Vercel |
| Cota excedida/condição de corrida | Verificação no servidor + trigger com advisory lock por organização |
| Registro órfão / arquivo órfão | Confirmação antes do INSERT; compensação remove objeto em falha; DB-first no delete; log/Sentry para falhas de limpeza |
| URL/token de upload vazado em log | Nunca logar/persistir tokens/URLs; `logger`/Sentry com scrubbing |
| CORS bloqueando upload direto | Verificação operacional na E1; mensagem ER-08 e teste com origem Vercel/localhost |
| Storage indisponível | Timeout/erros mapeados para ER-08, log/Sentry, nova tentativa permitida |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_2_GESTAO_DOCUMENTAL.md` v1.0 (APPROVED)
- `docs/architecture/PLANO_TECNICO_INCREMENTO_2_GESTAO_DOCUMENTAL.md` (v1.0 proposto)
- ADR-001, ADR-006, ADR-008, ADR-010
