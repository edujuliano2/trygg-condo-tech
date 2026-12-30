# Plano Técnico — Incremento 6: Entrada por Voz (Ditado) em Campos de Texto

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Versão do plano:** 1.0 **APROVADO pelo Product Owner em 30/12/2026** — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_6_v1.0.md`
**Data:** 30/12/2026
**Autoria:** Engineer
**Status:** ✅ **APROVADO** (implementação E1–E3 e publicação em produção via Vercel autorizadas em 30/12/2026) — status de execução das entregas na §11/§13. A versão submetida ao PO (30/12/2026) foi elaborada sem implementação, migration/DDL, instalação de dependência ou alteração de banco/produção.

### Fontes consultadas

| Fonte | Situação |
|---|---|
| `AGENTS.md` | v1.0 aprovado |
| `.opencode/agents/engineer.md` | Metodologia obrigatória (inclui §5.1 UI/UX) |
| `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` | v1.0 aprovado — §6, §7, §11, §16 |
| `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` | v1.0 **APPROVED** (30/12/2026) — D-62 a D-70, RF-01 a RF-13, RNF-01 a RNF-08, US-01 a US-04, ER-01 a ER-10, RN-01 a RN-08, R6-01 a R6-07 |
| `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md` | Registro da aprovação do PO (“aprovado”); D-62 a D-70 aprovadas conforme recomendação; implementação condicionada à validação deste plano |
| `workspace/backlog/PARKING_LOT.md` | **PL-14** atualizado para “em andamento — Incremento 6”; demais itens (PL-01/02/03/04/05/06/07/08/09/10/11/12/13) permanecem |
| `docs/decisions/ADR-001` a `ADR-019` | Aprovadas (ADR-008 banco via MCP `supabase-condo`, ADR-009/015 UI/UX e Design System, ADR-013 provedor IA/guardrails/limites, ADR-017/018 gerações IA) |
| `docs/design/DESIGN_SYSTEM.md` | v1.0 aprovado — tokens, primitivos (`Textarea`, `Dialog`, `Alert`, `Button`, `Tooltip` etc.) e shared |
| Repositório / banco | Incrementos 1–5 e Design System em produção (`main` em `7cbf8f0`); verificação read-only via MCP `supabase-condo` em 30/12/2026 (§2) |
| SDK OpenAI | `openai@7.82.1` instalado; `node_modules/openai/resources/audio/transcriptions.d.ts` inspecionado (read-only) |

### Escopo respeitado (D-62 a D-70)

Dentro: captura de voz no navegador (`MediaRecorder`, negociação de MIME/fallback), gravação com timer/cancelar/limite de 2 min; endpoint server-side autenticado (`POST /api/transcriptions`) com validação de sessão/tenant/limites/MIME/tamanho/duração; transcrição OpenAI em pt-BR via camada desacoplada existente (modelo configurável); áudio em memória e descartado, sem persistência de áudio/transcrição; componente reutilizável `VoiceInput` com consentimento LGPD no primeiro uso por navegador, estados acessíveis, inserção editável no cursor/fim respeitando `maxLength`, sem auto-submit e múltiplas gravações; integração exclusivamente nos 9 campos de texto livre multilinha aprovados (em 8 arquivos); limites/consumo em `ai_usage` (`kind='transcription'`: 20/h/usuário e 300 min/mês/org); auditoria/observabilidade sem conteúdo; documentação no design system e demonstração no `/design-system`; testes mocks/RTL/SQL/E2E simulados.

Fora (D-69): transcrição em tempo real/streaming; wake word; comandos por voz/ações; gravação em segundo plano; armazenamento/histórico de áudios ou transcrições no servidor; diarização; tradução; voz em campos não elegíveis (senha, e-mail, OTP, datas, selects, filtros/buscas, números, títulos/campos de uma linha, listas estruturadas como pautas/participantes); app nativo/telefonia; WhatsApp/Evolution/n8n; white-label; novas dependências de UI; política formal LGPD/DPA (PL-09) antes de produção com dados reais.

---

## 1. Resumo executivo da arquitetura

```
NAVEGADOR (VoiceInput — client component, 9 campos em 8 arquivos elegíveis)
  [Textarea controlado + botão microfone + aviso de privacidade]
    │ clique: consentimento? (Dialog 1º uso/navegador; localStorage)
    │ getUserMedia({audio}) → MediaRecorder (MIME negociado: webm/opus → ogg → mp4)
    │ timer/cancelar/auto-stop 2min; chunks em memória; cleanup de tracks
    ▼ (Parar)
  valida duração/tamanho no cliente → POST /api/transcriptions (multipart)
    file (áudio binário) + condominiumId + durationMs
    ▼
ROTA NODE.JS `src/app/api/transcriptions/route.ts` (maxDuration=60)
  sessão (Supabase server client) → organização/membership
  → condomínio validado por organização (nunca confiar no id do cliente)
  → Content-Length/limite 4 MB, MIME whitelist, duração 500–120.000 ms
  → OpenAI configurada? (senão 503 sem reservar)
  → RPC reserve_transcription (advisory lock; 20/h/usuário; 300 min/mês/org) ── negado ─► 429 + audit ai.usage_limit_exceeded
  → wrapper provider.transcribeAudio (SDK openai; gpt-4o-mini-transcribe; language='pt'; sem fallback)
  → RPC finalize_transcription (status/tokens/duração; sem conteúdo) + audit ai.provider_failed em falha
  → 200 { "text": "..." } (somente o texto; nada persistido)
    ▼
  inserção editável no Textarea (cursor/fim; respeita maxLength; sem auto-submit)

BANCO (aditivo — MCP `supabase-condo` só na implementação)
  ai_usage: constraints incluem kind='transcription' (accepted|success|error|timeout)
            duration_ms = duração do áudio; input_tokens/output_tokens quando disponíveis
            índices parciais (user_id, created_at) e (organization_id, created_at) where kind='transcription'
  RPCs SECURITY DEFINER search_path='': reserve_transcription / finalize_transcription / get_transcription_usage_summary
  sem novas tabelas/colunas; sem policies/grants de ai_usage a clientes
```

---

## 2. Verificações read-only de viabilidade (30/12/2026)

Consultas somente leitura via MCP `supabase-condo` (`execute_sql`), sem DDL/DML. Projeto confirmado com `get_project_url`: **`https://supabase-supabase.mqxnhx.easypanel.host`**.

| Verificação | Resultado real | Reutilizar / Criar |
|---|---|---|
| PostgreSQL / migrations | **PostgreSQL 15.8**; **26 migrations aplicadas**; última versão `20261230132015` (`set_minute_task_privileges`) | — |
| `ai_usage` — colunas | `id`, `organization_id`, `condominium_id`, `user_id`, `conversation_id`, `kind`, `provider`, `model`, `status`, `error_code`, `input_tokens`, `output_tokens`, `duration_ms`, `created_at` — todas NOT NULL/FK já existentes; `duration_ms` e tokens já existem | **Reutilizar** (sem novas colunas/tabelas) |
| `ai_usage` — constraints | `ai_usage_kind_check`: `question, embedding, chat, announcement_generation, meeting_minute_generation`; `ai_usage_kind_status_check`: `accepted|success|error|timeout` para gerações e `success|error|timeout` para embedding/chat; `status` global inclui `abstained` | **Estender aditivamente** com `transcription` (`accepted|success|error|timeout`) |
| `ai_usage` — índices | parciais por kind: `ai_usage_user_*`/`ai_usage_org_*` para `question`, `announcement_generation`, `meeting_minute_generation`, além de `(condominium_id, created_at)` | **Criar** índices parciais de `transcription` (usuário/hora e organização/mês) |
| RPCs existentes de limites | `reserve_meeting_minute_generation(p_condominium_id, p_user_hour_limit=5, p_org_month_limit=50)` e `reserve_announcement_generation(...,10,100)` — `SECURITY DEFINER`, `search_path=''`, `auth.uid()`/`is_condominium_member`, organização derivada, `pg_advisory_xact_lock(hashtext(org))`, contagem por janela, inserção `accepted`, retorno `{allowed, scope, limit, used, retry_after_seconds}`/`{allowed:true, usage_id,...}`; `finalize_*` atualiza própria reserva `accepted` (`success|error|timeout`), tokens/provider/model/duração, sem conteúdo; `get_*_usage_summary` `STABLE` retorna usados/limites; `EXECUTE` somente `authenticated`/`service_role` (`anon` negado) | **Reutilizar padrão**; **criar** equivalentes de `transcription` com soma de minutos (`duration_ms`) |
| Funções/tabelas de transcrição existentes | Nenhuma função (`pg_proc` sem `%transcri%`); nenhuma tabela `%transcri%`/`%voice%`/`%audio%` em `public`; bucket único existente `condominium-documents` (nenhum bucket de áudio) | **Criar** (E1) |
| Camada OpenAI | `src/server/ai/provider/{types,openai,index}.ts`: interface `AiProvider` (`embedTexts`, `generateAnswer`), `AiProviderError`/classificação, `withRetry` (retry único, `AI_MAX_RETRIES=1`), `getAiProvider()` (OpenAI, sem fallback, sem chave → `AI_NOT_CONFIGURED`); `openai@7.82.1` instalado | **Estender** com `transcribeAudio`/config de transcrição; sem nova dependência |
| SDK OpenAI — transcrição | `client.audio.transcriptions.create({ file, model, language?, prompt?, response_format? }, { timeout, maxRetries })`; `Transcription` retorna `{ text, usage? }`; `usage` pode ser `tokens` (`input_tokens`, `output_tokens`, `input_token_details.audio_tokens`) ou `duration` (`seconds`); formatos aceitos: flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm | **Reutilizar SDK**; modelo via `OPENAI_TRANSCRIBE_MODEL` |
| Campos `Textarea` existentes | `assistant-panel`, `announcement-request-form`, `announcement-editor`, `new-version-sheet`, `minute-form` (deliberações e notas), `minute-editor`, `task-form`, `document-upload-form` (descrição ≤500); primitivo `Textarea` em `src/components/ui/textarea.tsx` | **Integrar `VoiceInput`** nos 9 campos elegíveis (8 arquivos); demais campos sem ditado |
| Rotas/Route Handlers existentes | Apenas `src/app/auth/callback/route.ts`; sem endpoint de transcrição; middleware/App Router já protege rotas `(app)` | **Criar** `src/app/api/transcriptions/route.ts` (Node.js) |
| Design System / UI | `Dialog`, `Alert`, `Button`, `Tooltip`, `Badge`, `Textarea`, `Label`; ícones `lucide-react`; padrão de estados/aria/mobile-first | **Reutilizar integralmente**; sem novas deps de UI |
| Env | `src/lib/env.ts` valida `OPENAI_*`, `AI_*`, `ANNOUNCEMENT_*`, `MINUTE_*`; `OPENAI_API_KEY` apenas servidor (Vercel sensitive) | **Adicionar** `OPENAI_TRANSCRIBE_MODEL`, `TRANSCRIPTION_USER_HOURLY_LIMIT`, `TRANSCRIPTION_ORG_MONTHLY_MINUTES` (opcionais, defaults no código) |
| Plataforma | Vercel Functions: limite de corpo de requisição ~**4,5 MB** por invocação | **Atenção:** D-65 menciona ≤10 MB; propor teto técnico **4 MB** (V6-01) |

**Conclusão:** viável sem novas dependências, sem novas tabelas/colunas e sem alterações destrutivas. A única extensão de banco é aditiva em `ai_usage` (constraints/índices) + 3 RPCs `SECURITY DEFINER` e grants mínimos, reutilizando o padrão consolidado dos Incrementos 3–5. **Nenhuma DDL/implementação foi executada nesta tarefa.**

### 2.1 Limite de payload Vercel × D-65 (ponto crítico)

D-65 aprovou MIME whitelist e tamanho **≤10 MB (≈2 min)**. Porém, Vercel Functions rejeitam corpos de requisição acima de ~**4,5 MB** antes da aplicação, tornando inviável aceitar 10 MB em `POST /api/transcriptions` (multipart). Proposta técnica, sujeita a aprovação do PO (**V6-01**):

- **Teto técnico de áudio: 4.000.000 bytes (~4 MB)** no cliente e no servidor, com verificação de `Content-Length` antes de ler o corpo e validação de `file.size` após `formData()`;
- **Limite de duração mantido em 2 minutos**, com `MediaRecorder` mono e `audioBitsPerSecond` ~64 kbps (fala), resultando tipicamente em ~0,5–1,5 MB por 2 min (bem abaixo de 4 MB; WebM/Opus costuma ficar <1 MB; MP4/AAC do Safari ~1–2 MB);
- Se o áudio gravado exceder o teto técnico antes de 2 min, o cliente interrompe e informa para gravar um trecho mais curto;
- Alternativa para 10 MB (direto ao Storage/upload assinado) **não** é adotada neste incremento porque contraria D-65/D-67 (áudio não armazenado; processado em memória) e ampliaria o escopo.

---

## 3. Arquitetura, componentes e arquivos previstos

| Camada | Responsabilidade | Arquivos previstos (E1–E3) |
|---|---|---|
| Banco (MCP `supabase-condo`, ADR-008) | Extensão aditiva de `ai_usage` (constraints + índices parciais `transcription`); 3 RPCs `SECURITY DEFINER`/`search_path=''`; grants mínimos | `supabase/migrations/20261233000001_extend_ai_usage_transcription.sql`, `...000002_create_transcription_rpcs.sql`, `...000003_set_transcription_privileges.sql` |
| Constantes/validação compartilhadas | Limites técnicos (4 MB, 2 min, 500 ms), MIME whitelist/extensões, ordem de negociação de MIME, chave de consentimento, modelo/limites default | `src/lib/transcription/constants.ts`, `src/lib/validation/transcription.ts` (se necessário) |
| Provedor IA | `transcribeAudio` na interface/implementação OpenAI; classificação de erros/retry existente; config de transcrição | `src/server/ai/provider/{types,openai,index}.ts`, `src/lib/ai/config.ts`, `src/lib/env.ts`, `.env.example` |
| Serviço de transcrição (server-only) | Auth/tenant/condomínio, validação de mídia/duração, reserva/finalização via RPC, chamada ao provider, auditoria/observabilidade sem conteúdo, limpeza de memória | `src/server/transcription/{types,service}.ts` |
| Endpoint | Route Handler Node.js `POST /api/transcriptions` (`maxDuration=60`, `force-dynamic`), contrato/erros padronizados | `src/app/api/transcriptions/route.ts` |
| Componente de UI | `VoiceInput` (Textarea controlado + microfone + consentimento + estados + inserção/maxLength + acessibilidade) | `src/components/shared/voice-input.tsx` (ou `src/components/voice/voice-input.tsx`) |
| Integração nos campos | 9 campos de texto livre elegíveis (8 arquivos); nenhuma alteração em campos não elegíveis | `assistant-panel.tsx`, `announcement-request-form.tsx`, `new-version-sheet.tsx`, `announcement-editor.tsx`, `minute-form.tsx` (2 campos), `minute-editor.tsx`, `task-form.tsx`, `document-upload-form.tsx` |
| Design System | Documentar `VoiceInput` e demonstrar no `/design-system` (modo demo simulado) | `docs/design/DESIGN_SYSTEM.md`, `src/app/(app)/design-system/page.tsx` |
| Testes | Unitários do endpoint/serviço/provider/validação; RTL do `VoiceInput` e integrações; SQL T6 rollback; E2E simulado | `tests/unit/*transcription*`, `tests/unit/voice-input*.test.tsx`, `tests/unit/*voice*`, `tests/e2e/*`, relatório |
| Documentação/observação | README (rotas, env vars — nomes apenas), relatório de homologação, atualização do plano | `README.md`, `workspace/reports/RELATORIO_*_INCREMENTO_6_*.md` |

---

## 4. Banco de dados (aditivo — proposto para E1; nenhuma DDL executada)

### 4.1 Extensão de `public.ai_usage` (sem novas tabelas/colunas)

- `ai_usage_kind_check`: adicionar `'transcription'` aos kinds existentes (`question`, `embedding`, `chat`, `announcement_generation`, `meeting_minute_generation`), sem alterar linhas.
- `ai_usage_kind_status_check`: incluir `(kind = 'transcription' and status in ('accepted','success','error','timeout'))` (sem `abstained`), preservando as regras atuais para os demais kinds.
- Índices parciais:
  - `ai_usage_user_transcription_idx on public.ai_usage (user_id, created_at desc) where kind = 'transcription'` (contagem 20/h/usuário);
  - `ai_usage_org_transcription_idx on public.ai_usage (organization_id, created_at desc) where kind = 'transcription'` (soma de `duration_ms` no mês/org).
- **Semântica das colunas para `transcription`:** `duration_ms` = duração do áudio em ms (não latência do provedor; validada 500–120.000 ms); `input_tokens`/`output_tokens` = tokens de áudio/transcrição quando `usage.type='tokens'` (inclui `input_token_details.audio_tokens` quando exposto pelo SDK, mapeado para `input_tokens`/observabilidade sem conteúdo); `provider`/`model`/`status`/`error_code` no padrão existente; sem conteúdo/transcrição.
- `ai_usage` mantém RLS habilitada sem policies/grants para clientes (acesso somente via RPCs `SECURITY DEFINER`/`service_role`).

### 4.2 RPCs (`SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` apenas `authenticated`/`service_role`)

| RPC | Assinatura/resumo |
|---|---|
| `reserve_transcription` | `(p_condominium_id uuid, p_audio_duration_ms integer, p_user_hour_limit integer default 20, p_org_month_minutes integer default 300) returns jsonb` — valida `auth.uid()`/`is_condominium_member`, deriva organização, valida duração (500–120.000 ms), `pg_advisory_xact_lock(hashtext(org))`; conta `kind='transcription'` do usuário na última hora (limite 20) e soma `duration_ms` da organização no mês UTC contra `limite_minutos * 60000` (bloqueia se `usado + solicitado > limite`); se permitido insere `ai_usage (organization_id, condominium_id, user_id, kind='transcription', status='accepted', duration_ms=p_audio_duration_ms)` e retorna `{allowed:true, usage_id, user_used_hour, user_limit_hour, org_used_minutes, org_limit_minutes}`; se negado retorna `{allowed:false, scope:"user_hour"|"org_month", limit, used, retry_after_seconds}` |
| `finalize_transcription` | `(p_usage_id uuid, p_status text, p_error_code text, p_provider text, p_model text, p_input_tokens integer, p_output_tokens integer, p_duration_ms integer) returns boolean` — somente a própria reserva `accepted` `kind='transcription'`; `p_status in ('success','error','timeout')`; atualiza tokens/motivo/provider/model/duração do áudio (quando enviada, 500–120.000 ms; inválida → `22023`); sem conteúdo; reserva já finalizada/outro dono/kind → `P0002 usage_not_found` |
| `get_transcription_usage_summary` | `(p_condominium_id uuid, p_user_hour_limit integer default 20, p_org_month_minutes integer default 300) returns jsonb` — `STABLE`; valida membership; retorna `{user_used_hour, user_limit_hour, org_used_minutes, org_limit_minutes}` (usados no mês via `sum(duration_ms)` convertido em minutos) |

- Limites: `TRANSCRIPTION_USER_HOURLY_LIMIT` (default **20**) e `TRANSCRIPTION_ORG_MONTHLY_MINUTES` (default **300**) — env opcionais; defaults no código; clamps no banco (ex.: hora 1–10.000; minutos 1–1.000.000). Falhas/timeout contam (reserva já inserida permanece; padrão V4-03/V5).
- **Grants:** `REVOKE ALL` de `PUBLIC`/`anon` nas 3 funções; `GRANT EXECUTE` para `authenticated`/`service_role`; nenhum grant novo em `ai_usage`; helpers de membership permanecem.
- **Auditoria de aplicação:** `ai.usage_limit_exceeded` (`{feature:"transcription", scope, limit, used}`), `ai.provider_failed` (`{feature:"transcription", stage, error_code}`) e `security.access_denied` (metadata genérica com operação/recurso/ids tentados) via `writeAuditLog`; **nunca** áudio, transcrição, texto do campo ou tokens em metadata; `src/server/audit/events.ts` reutiliza constantes existentes (`AI_USAGE_LIMIT_EXCEEDED`, `AI_PROVIDER_FAILED`, `SECURITY_ACCESS_DENIED`).

### 4.3 Migrations propostas (aplicar somente após autorização via MCP `supabase-condo`)

1. **`extend_ai_usage_transcription_and_rpcs`** (aplicada na E1 em 30/12/2026, versão `20261230195714`) — consolida a extensão de `ai_usage_kind_check`/`ai_usage_kind_status_check`, os 2 índices parciais, as 3 RPCs (`reserve_transcription`, `finalize_transcription`, `get_transcription_usage_summary`) e os grants/revokes de `EXECUTE` (`authenticated`/`service_role`; `public`/`anon` negados). Arquivo espelho: `supabase/migrations/20261233000001_extend_ai_usage_transcription_and_rpcs.sql`. A consolidação em uma única migration atômica substitui a divisão inicial em 3 arquivos sem alterar o conteúdo técnico.

Cada migration é espelhada em `supabase/migrations/` e validada via `execute_sql` (catálogo de constraints/índices/funções/grants/`proconfig`) e transações `BEGIN/ROLLBACK` em E1. Nenhuma alteração em tabelas/RLS/RPCs existentes além da extensão aditiva de constraints de `ai_usage`.

---

## 5. Endpoint de transcrição e provedor OpenAI

### 5.1 Rota e runtime

- `src/app/api/transcriptions/route.ts`: somente `POST`; `export const runtime = "nodejs"`; `export const dynamic = "force-dynamic"`; `export const maxDuration = 60` (V6-04). Outros métodos → 405 (JSON padronizado).
- Autenticação: `createSupabaseServerClient()` + `supabase.auth.getUser()` (ou `getActionAuthContext()` para reutilizar resolução de organização/membership); sem sessão → 401 `{ok:false, code:"UNAUTHENTICATED", message:"Sua sessão expirou. Entre novamente."}` (ER-07). Sem organização/vínculo → 403/500 genérico sem detalhes.
- Tenant: `organizationId`/`userId` derivados do servidor; `condominiumId` recebido no multipart é validado com `getCondominiumForOrganization(supabase, organizationId, condominiumId)`; se ausente/inválido/de outra organização → 404 genérico + audit `security.access_denied` (sem áudio/texto). Nunca confiar em `organizationId`/`userId` enviados pelo cliente.

### 5.2 Contrato de entrada

- `Content-Type: multipart/form-data`:
  - `file`: arquivo de áudio binário (não base64/JSON), obrigatório;
  - `condominiumId`: UUID do condomínio no contexto (obrigatório; necessário para `ai_usage.condominium_id` e validação de membership);
  - `durationMs`: inteiro em ms medido pelo cliente (500–120.000), obrigatório.
- **Limites/validações no servidor:**
  - guarda de `Content-Length` antes de ler o corpo: se exceder o teto técnico + folga de multipart → 413 sem processar;
  - `file.size` entre mínimo (ex.: 1.024 bytes) e **4.000.000 bytes** (V6-01); vazio/ausente → 400/422;
  - MIME whitelist: `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/m4a`, `audio/x-m4a`, `audio/mpeg`, `audio/wav`, `audio/x-wav`; extensão canônica derivada do MIME (`webm`, `ogg`, `mp4`, `m4a`, `mp3`, `wav`) para nomear o arquivo enviado à OpenAI; `file.type` fora da whitelist ou conflitante → 415;
  - checagem básica de assinatura do container (ex.: WebM/EBML, OggS, ftyp MP4, RIFF/WAVE) como defesa em profundidade para rejeitar arquivos claramente falsos → 415/400;
  - `durationMs` fora de 500–120.000 → 400; coerência com tamanho (arquivo muito pequeno para duração alegada) quando aplicável → 422.
- Sem parâmetros de prompt, idioma, tradução ou comandos do cliente: `language='pt'` fixo no servidor.

### 5.3 Contrato de saída e erros (pt-BR, sem detalhes internos)

- **Sucesso:** HTTP 200, corpo JSON `{ "text": "<texto transcrito>" }` — **apenas o texto**; sem provider/model/tokens/duração/IDs. Texto é retornado como veio do provedor (trim; sem tradução/reescrita).
- **Erros:** JSON `{ "ok": false, "code": "<CODE>", "message": "<mensagem pt-BR>" }`, com HTTP adequado:

| HTTP | Code | Quando | Mensagem/ação |
|---|---|---|---|
| 400 | `INVALID_REQUEST`/`VALIDATION_ERROR` | multipart inválido, `condominiumId`/`durationMs` ausente ou inválido | mensagem clara; campo digitável |
| 401 | `UNAUTHENTICATED` | sem sessão/usuário | “Sua sessão expirou. Entre novamente.”; componente redireciona para login (`next` seguro) |
| 403/404 | `NOT_FOUND`/`FORBIDDEN` (genérico) | condomínio inexistente/de outra organização | mensagem genérica; audit `security.access_denied`; sem vazar existência |
| 405 | `METHOD_NOT_ALLOWED` | método != POST | — |
| 413 | `FILE_TOO_LARGE` | arquivo/Content-Length acima de 4 MB | “O áudio excede o tamanho máximo permitido. Grave um trecho mais curto.” |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | MIME fora da whitelist/assinatura inválida | “Formato de áudio não suportado. Tente novamente.” |
| 422 | `EMPTY_TRANSCRIPTION`/`AUDIO_INVALID` | áudio vazio/curto/inaudível/transcrição vazia | “Não foi possível entender o áudio. Tente novamente.”; nada inserido |
| 429 | `AI_USAGE_LIMIT_EXCEEDED` | limite 20/h/usuário ou 300 min/mês/org | mensagem com período/limite; sem provedor; audit `ai.usage_limit_exceeded` |
| 503 | `AI_NOT_CONFIGURED` | sem `OPENAI_API_KEY`/config | “O ditado por voz não está configurado neste ambiente.”; sem chamada/consumo |
| 503 | `AI_PROVIDER_UNAVAILABLE` | falha/timeout/erro do provedor (sem fallback) | “Não foi possível transcrever o áudio agora. Tente novamente em instantes.”; texto do campo preservado; audit `ai.provider_failed` |

- **Reserva antes do provedor:** `reserve_transcription` é chamado após validação de entrada/tenant e verificação de configuração; se negado, 429 sem chamada OpenAI. Em falha/timeout/JSON vazio do provedor, `finalize_transcription` (`error`/`timeout`), audit `ai.provider_failed` com `feature="transcription"`, `stage="provider"`/`"response"`, `error_code`, e resposta amigável; nunca fallback (D-23).
- **Logs/observabilidade:** logs estruturados apenas com `errorCode`, `feature:"transcription"`, `stage`, `status`, `condominiumId`/`userId`/`organizationId` quando aplicável — **nunca** áudio, transcrição, texto do campo, prompt, chave ou cabeçalhos; Sentry (quando configurado) com tags `{feature:"transcription", errorCode}` e sem PII/conteúdo; nenhuma gravação em disco/Storage/banco/auditoria.

### 5.4 Provedor/modelo OpenAI (wrapper desacoplado)

- **Reutilizar** `src/server/ai/provider/*`; adicionar à interface `AiProvider` e à implementação OpenAI:
  - `AiTranscriptionInput`: `{ audio: Buffer | Uint8Array; filename: string; mimeType: string; language?: string }`;
  - `AiTranscriptionResult`: `{ text: string; model: string; usage?: { inputTokens?: number; outputTokens?: number; audioTokens?: number; audioSeconds?: number } }`;
  - `transcribeAudio(input)`: usa `client.audio.transcriptions.create({ file, model, language: "pt", response_format: "json" }, { timeout: AI_TRANSCRIPTION_TIMEOUT_MS, maxRetries: 0 })` dentro do `withRetry`/classificação de erros existente (retry único em timeout/rate limit/5xx; sem fallback). `File` construído em memória a partir do buffer com `filename`/`mimeType` (sem salvar em disco). Não enviar `prompt`, `stream` ou diarização.
- **Config:** `getTranscriptionAiConfig()` em `src/lib/ai/config.ts` retornando `{ configured: Boolean(env.OPENAI_API_KEY), model: env.OPENAI_TRANSCRIBE_MODEL ?? "gpt-4o-mini-transcribe", userHourlyLimit: env.TRANSCRIPTION_USER_HOURLY_LIMIT ?? 20, orgMonthlyMinutes: env.TRANSCRIPTION_ORG_MONTHLY_MINUTES ?? 300, timeoutMs: AI_TRANSCRIPTION_TIMEOUT_MS (45.000) }`; constantes compartilhadas em `src/lib/transcription/constants.ts` (teto 4 MB, duração 120.000/500 ms, MIME whitelist, ordem preferida `audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` → `audio/mp4;codecs=mp4a.40.2`, chave de consentimento).
- **Modelo:** padrão aprovado **`gpt-4o-mini-transcribe`** (D-64), configurável por `OPENAI_TRANSCRIBE_MODEL` (alternativa `whisper-1`; `gpt-transcribe` possível por env — ver **V6-02**: o SDK instalado descreve `gpt-transcribe` como modelo atual e menciona modelos legados com descontinuação em 26/02/2027; a decisão final de default/alternativa é do PO, sem alteração silenciosa de D-64).
- **Tokens/duração:** mapear `usage.type='tokens'` → `input_tokens`/`output_tokens` (e `audio_tokens` quando disponível); `usage.type='duration'` → `audioSeconds` (reconciliar `duration_ms` no `finalize_transcription`); para modelos sem `usage` de duração, manter a duração medida pelo cliente validada no servidor (V6-08).
- Sem `OPENAI_API_KEY` → `AI_NOT_CONFIGURED` verificado antes da reserva; sem chamada externa. `auth.openai` erros 401/429/5xx/timeout classificados como `AiProviderError` e mapeados para 503/erro controlado, sem expor detalhes.

---

## 6. Componente `VoiceInput` (UI/UX e comportamento)

### 6.1 API proposta

```ts
interface VoiceInputProps {
  id: string; // id do Textarea (mantém labels/foco/erros existentes)
  name?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  condominiumId: string; // obrigatório no uso real (tenant/consumo)
  rows?: number;
  placeholder?: string;
  disabled?: boolean;
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  onBlur?: () => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  label?: string; // contexto para aria-label do botão (ex.: "Pergunta")
  demoMode?: boolean; // apenas /design-system: simula estados/transcrição sem microfone/rede
  className?: string;
}
```

- Renderiza `Textarea` (primitivo existente, mesmas classes/`min-h-11`) + botão de microfone integrado (posicionado de forma acessível junto ao campo/rodapé do campo) + área de status/erro e aviso de privacidade; preserva `id`, `name`, `aria-*` e foco programático existente (`document.getElementById(...)` continua funcionando).
- Para `react-hook-form` (`document-upload-form`), usar `Controller` com `value/onChange/onBlur/ref` mapeados para `VoiceInput` (sem alterar o schema de descrição ≤500).

### 6.2 Fluxo/estados

1. **ocioso:** botão microfone com `aria-label` (“Ditar por voz em {campo}”) + tooltip; aviso visível “O áudio é enviado para transcrição e não é armazenado.”; digitação normal habilitada.
2. **sem suporte:** se `MediaRecorder`/`getUserMedia`/nenhum MIME suportado → botão desabilitado com explicação acessível/tooltip (`title`/texto) e digitação mantida (ER-02).
3. **consentimento (1º uso por navegador):** clique verifica `localStorage["trygg:voice-consent:v1"]`; se ausente, abre `Dialog` do design system (“Usar microfone para ditado?”) explicando: áudio enviado à OpenAI apenas para transcrição em pt-BR, **não armazenado** (nem no servidor/Storage/banco/log/auditoria), transcrição não persiste no servidor, digitação sempre disponível, sem auto-envio; ações “Cancelar” (não grava; ER-10) e “Aceitar e gravar” (persiste `"accepted"` localmente e inicia captura). Se localStorage indisponível (modo privado restrito), manter consentimento apenas em memória na página e reabrir em novo carregamento (V6-05).
4. **gravando:** `getUserMedia({audio:{channelCount:1, echoCancellation:true, noiseSuppression:true}})`; `MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 })`; timer mm:ss acessível (`role="status"`/`aria-live="off"` para não tagarelar, com texto atualizado); botões **Parar** e **Cancelar** (44px); `ondataavailable` acumula chunks em memória; **auto-stop aos 120.000 ms** com aviso “Limite de 2 minutos atingido; transcrevendo…” (D-63); se o tamanho acumulado exceder o teto técnico antes disso, parar e avisar; `Cancelar` para/descarta sem enviar; cleanup de tracks/timer/listeners em stop/cancel/erro/unmount.
5. **validando/enviando:** `onstop` forma `Blob` com tipo negociado; valida duração ≥500 ms, tamanho ≥1 KB e ≤4 MB, MIME whitelist; envia `FormData` (`file` com nome derivado `audio.<ext>`, `condominiumId`, `durationMs`) via `fetch("/api/transcriptions", {method:"POST", body, signal})` com `AbortController` (cancelamento/unmount); estado `processing` (`aria-busy`, botão desabilitado, texto “Transcrevendo áudio…”), sem duplo envio.
6. **sucesso:** insere `text` no `Textarea` no cursor/seleção (ou fim se não houver cursor) com separador simples quando necessário, preservando o texto existente; respeita `maxLength`: calcula `remaining = maxLength - (value.length - selectedLength)`; insere `text.slice(0, remaining)` (se `remaining > 0`) e exibe aviso não intrusivo quando truncar ou quando `remaining <= 0` (“Limite de caracteres do campo atingido. Parte da transcrição não foi inserida; revise o texto.”) (ER-09); atualiza foco/caret após o texto inserido; **não dispara submit**; mensagem `role="status"` “Texto transcrito inserido no campo. Revise antes de enviar.”; campo continua editável e permite novas gravações.
7. **erro:** mensagem amigável no `role="alert"`/`aria-live` conforme código HTTP (401 → orienta login/redireciona com `next`; 429 → período/limite; 413/415/422 → áudio/tamanho/formato; 503 → indisponível/tente novamente); texto existente preservado; botão permite nova tentativa; `Cancelar` limpa estado; sem stack/detalhes internos.
8. **unmount/cleanup:** parar tracks/recorder/timers, abortar `fetch`/`AbortController`, remover listeners; descartar chunks/Blob/estado (GC).

### 6.3 Acessibilidade/UI (ADR-009/015, WCAG 2.1 AA como referência)

- Botão nativo com `aria-label` dinâmico por estado (“Ditar por voz em {campo}”, “Parar gravação”, “Cancelar gravação”, “Transcrevendo áudio”), tooltip (`Tooltip`) e alvos ≥44px (`size-11`/`h-11`); foco visível (`focus-visible:ring-[3px] ...`), navegação por teclado (Enter/Space), `Dialog` com foco preso/retorno ao botão; mensagens em `role="status"`/`role="alert"`; timer sem interromper leitor de tela a cada segundo; contraste por tokens; mobile-first (botões/status quebram linha sem overflow; 360/768/1280); textos pt-BR; aviso de privacidade visível junto ao botão; ícone `Mic`/`Square`/`X`/`Loader2` do `lucide-react` (sem novas deps).

### 6.4 Design System e `/design-system`

- Documentar `VoiceInput` em `docs/design/DESIGN_SYSTEM.md` (API, estados, consentimento, acessibilidade, campos elegíveis/não elegíveis, `demoMode`, sem rede no demo) e demonstrar no `/design-system` um campo de exemplo com `VoiceInput` em `demoMode` (simulação local dos estados/inserção, sem microfone/rede/consumo), preservando o restante da página e dos tokens.

---

## 7. Integração nos campos elegíveis (D-62)

| # | Arquivo | Campo/id | Uso do `VoiceInput` | Observações |
|---|---|---|---|---|
| 1 | `src/components/assistant/assistant-panel.tsx` | Pergunta (`assistant-question`, máx. 2.000) | Substituir `Textarea` por `VoiceInput` (estado controlado `question`/`setQuestion` existente) | `condominiumId` já disponível no painel; texto transcrito é pergunta comum sujeita aos guardrails existentes |
| 2 | `src/components/announcements/announcement-request-form.tsx` | Solicitação (`announcement-solicitation`, máx. 2.000) | Substituir `Textarea` por `VoiceInput` | `condominiumId` já é prop |
| 3 | `src/components/announcements/new-version-sheet.tsx` | Solicitação/ajuste (`new-version-solicitation`, máx. 2.000) | Substituir `Textarea` por `VoiceInput` dentro do `Sheet` | `condominiumId` já é prop; manter validação/erro existentes |
| 4 | `src/components/announcements/announcement-editor.tsx` | Corpo do comunicado (`announcement-body`, máx. 10.000) | Substituir `Textarea` por `VoiceInput` | `condominiumId` já é prop; conflito/lock preservados |
| 5 | `src/components/minutes/minute-form.tsx` | Deliberações (`minute-deliberations`, máx. 8.000) | Substituir `Textarea` por `VoiceInput` | `condominiumId` já é prop; usado em nova ata e nova versão |
| 6 | `src/components/minutes/minute-form.tsx` | Notas (`minute-notes`, máx. 8.000) | Substituir `Textarea` por `VoiceInput` | segundo campo elegível no mesmo formulário |
| 7 | `src/components/minutes/minute-editor.tsx` | Corpo da ata (`minute-body`, máx. 20.000) | Substituir `Textarea` por `VoiceInput` | `condominiumId` já é prop |
| 8 | `src/components/tasks/task-form.tsx` | Descrição (`task-description`, máx. 2.000) | Substituir `Textarea` por `VoiceInput` | `condominiumId` já é prop; diálogo criar/editar |
| 9 | `src/components/documents/document-upload-form.tsx` | Descrição (`document-description`, máx. 500) | Integrar `VoiceInput` via `Controller` do `react-hook-form` | Descrição é `Textarea` (texto livre multilinha) apesar do limite curto; inserção respeita 500 + aviso; `condominiumId` já disponível; título/arquivo permanecem sem ditado |

**Não elegíveis (sem `VoiceInput`)**: todos os `Input` de uma linha (títulos, e-mail, senha, OTP, datas, números, endereço, assunto “Outro”), `select`s, filtros/buscas (incluindo `type="search"`), itens de listas estruturadas (participantes, pautas, checklist), campos de login/cadastro/recuperação/perfil/senha, e qualquer campo fora dos 9 acima. Regra: somente `Textarea` de texto livre multilinha listado em D-62 recebe o componente; `Textarea` primitivo permanece genérico e não injeta voz automaticamente.

---

## 8. Privacidade, LGPD e observabilidade

- **Áudio:** existe somente em memória no navegador (chunks/Blob) e no servidor durante a requisição (`FormData`/Buffer); descartado ao final/cancelamento/erro/unmount; **nunca** gravado em Supabase Storage, banco, disco, cache, log, Sentry ou `audit_logs`; sem novo bucket/tabela; sem histórico de áudios/transcrições.
- **Transcrição:** devolvida apenas ao cliente; não persistida no servidor; não logada; inserida no campo editável sob controle do usuário (sem auto-submit).
- **Consentimento/aviso:** aviso visível junto ao botão; `Dialog` de aceite no primeiro uso por navegador (localStorage versionado, sem dado pessoal no servidor); transcrição de IA é texto editável, sujeita à revisão; transparência de IA; PT-BR.
- **`ai_usage`:** somente metadados (`kind='transcription'`, provider/model/status/error_code/tokens/duração); **sem áudio/transcrição/texto**; RLS sem acesso a clientes.
- **Auditoria/logs/Sentry:** `ai.usage_limit_exceeded`, `ai.provider_failed`, `security.access_denied` com metadata sem conteúdo; logs estruturados sem áudio/texto/chave; Sentry sem PII/conteúdo; nunca imprimir `OPENAI_API_KEY`/cabeçalhos.
- **PL-09/DPA:** política formal LGPD/retenção permanece no parking lot e bloqueia apenas produção com dados reais; antes disso, avisos/consentimento são exibidos e o modelo é operado sob DPA/termos aplicáveis da OpenAI.

---

## 9. Segurança e testes

### 9.1 Matriz T6 (execução SQL via MCP em `BEGIN/ROLLBACK`, resíduo 0, em E1)

| ID | Cenário | Resultado esperado |
|---|---|---|
| T6-01 | `POST /api/transcriptions` sem sessão | 401 `UNAUTHENTICATED`; sem reserva/provedor/log de conteúdo |
| T6-02 | Sessão sem organização/vínculo | 403/500 genérico; sem reserva/provedor |
| T6-03 | `condominiumId` de outra organização/inexistente | 404 genérico + `security.access_denied`; sem reserva/provedor; sem áudio/texto em audit |
| T6-04 | Método diferente de POST (GET/PUT/DELETE) | 405; sem processamento |
| T6-05 | MIME fora da whitelist (`text/plain`, `audio/flac`, etc.) / assinatura inválida | 415 `UNSUPPORTED_MEDIA_TYPE`; sem reserva/provedor |
| T6-06 | Arquivo/Content-Length acima de 4 MB | 413 `FILE_TOO_LARGE`; rejeitado sem gravar/disparar provedor |
| T6-07 | `file` ausente/vazio ou `durationMs` fora de 500–120.000 | 400/422; sem reserva/provedor |
| T6-08 | Limite 20/h/usuário | 20 reservas permitidas; 21ª bloqueada `scope=user_hour`, 429, sem provedor; audit `ai.usage_limit_exceeded` sem conteúdo |
| T6-09 | Limite 300 min/mês/org, advisory lock e concorrência | Bloqueia `scope=org_month`; concorrência respeita limite; sem provedor |
| T6-10 | `finalize_transcription` própria reserva vs outro usuário/kind/status/re-finalização | Só própria reserva `accepted` finaliza; `success/error/timeout`; demais rejeitados; sem conteúdo |
| T6-11 | `get_transcription_usage_summary` próprio/cross-tenant | Próprio retorna usados/limites; cross negado; conta apenas `transcription` |
| T6-12 | RPC `reserve_transcription`/`finalize_transcription` sem membership / `anon` | Negado (42501/EXECUTE revogado); sem linha em `ai_usage` |
| T6-13 | Sucesso do endpoint com provider mockado | 200 com apenas `{text}`; `ai_usage` `success` com provider/model/tokens/duração; audit/log sem áudio/texto; nada em Storage/DB |
| T6-14 | Transcrição vazia/whitespace ou áudio inaudível | 422 `EMPTY_TRANSCRIPTION`/`AUDIO_INVALID`; nada inserido; `ai_usage` finalizado sem conteúdo; audit sem conteúdo |
| T6-15 | Falha/timeout do provedor | Sem fallback; 503 `AI_PROVIDER_UNAVAILABLE`; `ai_usage` `error`/`timeout`; audit `ai.provider_failed` sem conteúdo; sem persistência |
| T6-16 | Sem `OPENAI_API_KEY` | 503 `AI_NOT_CONFIGURED` sem chamada/consumo; campo digitável |
| T6-17 | Ausência de persistência/armazenamento | Nenhum objeto novo no Storage; nenhuma tabela/arquivo/log/audit/`ai_usage` com áudio/transcrição; resposta apenas texto |
| T6-18 | Catálogo/grants/RLS | `ai_usage` sem grants/policies a clientes; RPCs `SECURITY DEFINER`/`search_path=""`; `EXECUTE` só `authenticated`/`service_role`; `anon`/`PUBLIC` negados; constraints incluem `transcription` (`accepted|success|error|timeout`) |
| T6-19 | Prompt injection/instruções faladas | Transcrição tratada como texto comum; fluxos de IA mantêm guardrails (sem executar comandos/aprovar/publicar); sem log de conteúdo |
| T6-20 | Campos não elegíveis | Verificação RTL/E2E de ausência do botão de ditado em senha/e-mail/OTP/datas/selects/buscas/números/títulos/pautas/participantes; presença somente nos 9 campos da §7 |
| T6-21 | Consentimento 1º uso por navegador | Diálogo obrigatório; sem aceite não grava; aceite persiste localmente e permite; usos seguintes não reabrem; recusa mantém digitação |
| T6-22 | Permissão negada/sem suporte | `getUserMedia` negado → mensagem clara; `MediaRecorder`/MIME indisponível → botão desabilitado/explicação; sem chamada ao servidor; campo digitável |
| T6-23 | Gravação/cancelar/timer/2 min/cleanup | Estados/RTL com `MediaRecorder`/`getUserMedia`/fake timers; cancelar descarta e não envia; auto-stop 2 min avisa e envia; tracks/recorder/timers limpos no stop/cancel/erro/unmount |
| T6-24 | Inserção/maxLength/múltiplas gravações/auto-submit | Texto inserido no cursor/fim preservando existente; múltiplas gravações; sem submit automático; `maxLength` insere o que couber + aviso (inclui descrição de Documento ≤500); campo editável após inserção |
| T6-25 | Acessibilidade/design system | Labels/aria-live/role=alert/aria-busy, foco no diálogo/campo/erro, teclado, alvos ≥44px; `VoiceInput` documentado em `DESIGN_SYSTEM.md` e demonstrável em `/design-system` (`demoMode` sem rede) |
| T6-26 | E2E/Playwright com mídia/transcrição simuladas | `MediaRecorder`/`getUserMedia` mockados e `/api/transcriptions` interceptado (sem rede real); fluxo ditado/cancelar/erro/limite/inserção sem submit; mobile sem overflow; campos não elegíveis sem botão |
| T6-27 | Observabilidade/segredos | Logs/audit/Sentry/`ai_usage` sem áudio/texto/transcrição; erros sem stack/segredo; `OPENAI_API_KEY` apenas servidor; sem dependências novas |
| T6-28 | Regressão | Suíte existente (78 arquivos/502 testes) continua aprovada; digitação/submit existentes preservados; `format:check`/`lint`/`typecheck`/`build` aprovados |

### 9.2 Testes unitários, componentes, SQL e E2E

- **Unitários (Vitest, mocks sem rede):** constants/validação (MIME, tamanho 4 MB, duração 500–120.000, extensão, limite de payload); builder/chamada do provider (modelo via env, `language='pt'`, sem prompt/stream, classificação de erros/timeout, `usage` tokens/duration, ausência de fallback); serviço de transcrição (validação auth/tenant/condomínio, reserve negado sem provider, finalize sucesso/erro/timeout/empty, audit/log sem conteúdo, sem persistência); route handler (401/404/405/413/415/422/429/503/200 `{text}`, `Content-Length`, multipart inválido, `condominiumId` cross-tenant, provider não chamado quando bloqueado); config/env (`OPENAI_TRANSCRIBE_MODEL`, `TRANSCRIPTION_*` defaults/overrides, helper `getTranscriptionAiConfig`).
- **RTL (`VoiceInput`):** mock de `MediaRecorder`, `navigator.mediaDevices.getUserMedia`, `fetch`, `localStorage`, timers: consentimento (abre/aceita/recusa), estados ocioso/gravando/processando/sucesso/erro, timer/auto-stop/cancelar, permissão negada/sem suporte, inserção no cursor/fim, múltiplas gravações, maxLength + aviso, sem auto-submit, acessibilidade (`aria-label`, `role=status`/`alert`, foco, teclado, 44px), cleanup; integração RTL de pelo menos um campo existente (ex.: `task-form`/`minute-form`) preservando validação/form; `demoMode` sem rede.
- **Integração SQL via MCP `supabase-condo`:** matriz T6-01..T6-28 (parte SQL/RPC/grants/constraints/limites em `BEGIN/ROLLBACK`, resíduo 0; Anexo/relatório), incluindo cross-tenant e ausência de conteúdo.
- **E2E/Playwright:** adicionar cenário com `addInitScript` mockando `MediaRecorder`/`getUserMedia` e `page.route("**/api/transcriptions", ...)` (sem rede real) para fluxo de ditado/cancelar/erro/limite/inserção sem submit em desktop/mobile; verificar ausência do botão em campos não elegíveis; manter suíte pública existente e condicional autenticada (`ENABLE_E2E`/`E2E_*`); sem OpenAI local.
- **CI existente:** `format:check`, `lint`, `typecheck`, `test:unit`, `build`; sem novas dependências; `package.json` inalterado.

---

## 10. Riscos, impactos e pontos para validação do PO (V6-xx)

### 10.1 Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Exposição indevida de áudio/transcrição (R6-01) | Alto | Áudio só em memória/descartado; sem Storage/DB/disco/log/audit; endpoint autenticado; TLS; consentimento/aviso; PL-09/DPA |
| Payload acima do limite da Vercel (~4,5 MB) vs D-65 10 MB | Alto | Teto técnico 4 MB cliente+servidor; 2 min + bitrate ~64 kbps; `Content-Length`; V6-01 |
| Incompatibilidade de codec/browser (R6-04) | Médio | `isTypeSupported` + fallback `webm`/`ogg`/`mp4`; mensagem sem suporte; digitação sempre disponível; validar Safari/iOS em produção |
| Abuso/custo de transcrição (R6-03) | Médio | Limites 20/h/usuário e 300 min/mês/org com advisory lock antes do provedor; `ai_usage`; teto OpenAI |
| Corrida/limite concorrente | Médio | `pg_advisory_xact_lock` por org + reserva/finalização atômicas; T6-09 |
| Vazamento cross-tenant/abuso do endpoint (R6-06) | Crítico | Sessão/tenant validados no servidor; condomínio por organização; RPCs com membership; RLS/grants; T6 |
| Prompt injection falado (R6-05) | Médio | Texto comum nos fluxos; guardrails existentes do assistente/comunicados/atas; sem ações/comandos |
| Transcrição incorreta/ruído (R6-02) | Médio | Texto editável, sem auto-submit; revisão do usuário; vazio/inaudível = erro amigável |
| Regressão em formulários (R6-07) | Médio | Componente isolado; digitação/submit preservados; RTL/E2E/regressão |
| Modelo legado/descontinuação (nota do SDK) | Médio | `OPENAI_TRANSCRIBE_MODEL` configurável; V6-02 para decisão do PO |
| Consentimento/localStorage bloqueado | Baixo | Fallback em memória por página; mensagem; V6-05 |
| Logs/auditoria vazando conteúdo | Médio | Metadata fechada/sem conteúdo; testes T6-17/27; revisão de logs |
| PL-09/DPA pendente | Alto | Avisos/consentimento já; PL-09 permanece antes de produção real |

### 10.2 Impactos

- Novo endpoint `/api/transcriptions` (Node Route Handler), novo componente `VoiceInput`, integração em 8 arquivos de UI (9 campos), novo domínio `src/server/transcription/*`/`src/lib/transcription/*`, extensão de `AiProvider`/config/env, atualização de `docs/design/DESIGN_SYSTEM.md`, `/design-system`, `README.md`, `package.json` inalterado (sem novas dependências).
- Banco: 3 migrations aditivas (constraints/índices de `ai_usage`, 3 RPCs, grants), sem novas tabelas/colunas nem alterações em RLS/auth/tabelas existentes.
- Testes/mocks existentes de `AiProvider` que criam objeto literal precisarão incluir `transcribeAudio` (ou o tipo será ajustado de forma compatível), sem mudança de comportamento.

### 10.3 Pontos para validação do Product Owner (V6-xx)

| ID | Ponto | Classificação | Proposta (não bloqueante salvo discordância) |
|---|---|---|---|
| **V6-01** | **Limite de payload:** D-65 aprovou ≤10 MB, mas Vercel Functions limitam corpo a ~4,5 MB. Adotar teto técnico de **4.000.000 bytes (~4 MB)** de áudio no cliente+servidor, mantendo 2 min e bitrate ~64 kbps (típico 0,5–1,5 MB/2 min) | Produto/Técnica (A/B) | Adotar teto 4 MB; documentar a diferença em relação ao valor literal de 10 MB; alternativa 10 MB exigiria Storage/upload direto (fora do escopo/não retenção) |
| **V6-02** | **Modelo OpenAI:** manter default aprovado `gpt-4o-mini-transcribe` via `OPENAI_TRANSCRIBE_MODEL` (alternativa `whisper-1`); SDK 7.82.1 descreve `gpt-transcribe` como modelo atual e menciona legados com descontinuação em 26/02/2027 | Técnica (B) | Manter default aprovado agora com override por env; confirmar se o PO quer default `gpt-transcribe` ou modelo futuro (sem alteração silenciosa de D-64) |
| **V6-03** | **Captura/bitrate:** negociar MIME `audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` (Safari/iOS) → `audio/mp4;codecs=mp4a.40.2`; gravar mono a ~64 kbps; whitelist servidor webm/ogg/mp4/m4a/mpeg/wav | Técnica (B) | Adotar; validar Safari/iOS em homologação/produção |
| **V6-04** | **Timeout/duração da rota:** `maxDuration=60` e timeout do provedor 45 s com retry único (em vez dos 25 s do chat, pois áudio de até 2 min pode exigir mais tempo) | Técnica (B) | Adotar; calibrar na E3/produção |
| **V6-05** | **Consentimento:** armazenar apenas em `localStorage` por navegador (`trygg:voice-consent:v1`), sem persistência no servidor; fallback em memória por página se `localStorage` indisponível | Produto/Técnica (A/B) | Adotar (D-67); reexibir diálogo se armazenamento bloqueado/nova sessão |
| **V6-06** | **Contexto do condomínio:** endpoint exige `condominiumId` (todos os campos elegíveis estão em rota de condomínio) para validar membership e ancorar `ai_usage.condominium_id`; `/design-system` usa `demoMode` simulado sem rede/consumo | Técnica (B) | Adotar; não criar endpoint org-level nem burlar `ai_usage.condominium_id` |
| **V6-07** | **Indicador de consumo (RF-13 Could):** criar RPC `get_transcription_usage_summary` (disponível para UI), sem novo `StatCard`/indicador no painel neste incremento salvo decisão do PO; bloqueio exibe limite/período | Produto (A) | Implementar RPC + mensagens de bloqueio; indicador visual fica opcional/Could |
| **V6-08** | **Duração/limites:** `ai_usage.duration_ms` = duração do áudio (cliente valida 500–120.000 ms; reconciliar com `usage.seconds` do provedor quando disponível); `input_tokens`/`output_tokens` quando `usage.type='tokens'`; falhas/timeout contam | Técnica (B) | Adotar; reserva usa duração solicitada e finalização pode ajustar para duração do provedor |
| **V6-09** | **Transcrição vazia/inaudível:** finalizar uso como `error` (`empty_transcription`), audit `ai.provider_failed` (`stage="response"`), retornar 422 e não inserir texto | Técnica (B) | Adotar (padrão de falha controlada) |
| **V6-10** | **Descrição de Documento (≤500):** aplicar `VoiceInput` no campo `document-description` (é `Textarea`/texto livre multilinha apesar do limite curto), com inserção parcial + aviso ao atingir 500; título/arquivo e demais campos de uma linha seguem sem ditado | Produto/Técnica (A/B) | Adotar conforme D-62; confirmar interpretação |
| **V6-11** | **Sem novas dependências/escopo:** `MediaRecorder` nativo + `lucide-react`; áudio/transcrição não persistidos; sem streaming/diarização/tradução/comandos; digitação sempre disponível; sem alterar fluxos existentes além de compor o campo | Produto/Técnica (A/B) | Adotar (D-69/D-70) |

---

## 11. Sequência de entregas (pequenas, com PR/deploy após autorização) — status inicial `PLANNED`

| Entrega | Escopo | Arquivos previstos | Verificações | Status |
|---|---|---|---|---|
| **E1 — Banco/RLS/RPCs + endpoint + provider/wrapper (sem UI)** | 3 migrations via MCP: `ai_usage` (`transcription`, constraints/índices), RPCs `reserve_transcription`/`finalize_transcription`/`get_transcription_usage_summary`, grants; `OPENAI_TRANSCRIBE_MODEL`/`TRANSCRIPTION_*` env/config; extensão `AiProvider` (`transcribeAudio`); constants/validação; serviço/route handler `/api/transcriptions` (auth/tenant/validação/reserva/provider/finalização/auditoria sem conteúdo); testes unitários (mocks) e SQL T6 (rollback) | `supabase/migrations/20261233*_*.sql`; `src/lib/transcription/constants.ts`; `src/lib/ai/config.ts`, `src/lib/env.ts`, `.env.example`; `src/server/ai/provider/*`; `src/server/transcription/*`; `src/app/api/transcriptions/route.ts`; `src/server/audit/events.ts` (se necessário); testes | `format:check`, `lint`, `typecheck`, `test:unit`, `build`; SQL T6 (rollback, resíduo 0); catálogo/`get_advisors` | `TESTED` (30/12/2026 — migration única `20261230195714`; endpoint `/api/transcriptions`, provider/wrapper, 81 arquivos/525 testes, `T6_E1_OK`; ver `workspace/reports/RELATORIO_E1_INCREMENTO_6_ENTRADA_POR_VOZ.md`) |
| **E2 — `VoiceInput` + consentimento + integração nos campos + design system** | Componente `VoiceInput` (MediaRecorder/negociação/estados/timer/cancelar/limite/processamento/erro/sucesso/inserção/maxLength/consentimento/cleanup/acessibilidade); integração nos 9 campos/8 arquivos elegíveis; `demoMode` + documentação em `DESIGN_SYSTEM.md` e `/design-system`; testes RTL/componentes e regressão de formulários | `src/components/shared/voice-input.tsx`; `assistant-panel`, `announcement-request-form`, `new-version-sheet`, `announcement-editor`, `minute-form`, `minute-editor`, `task-form`, `document-upload-form`; `docs/design/DESIGN_SYSTEM.md`; `src/app/(app)/design-system/page.tsx`; testes | `format:check`, `lint`, `typecheck`, `test:unit`, `build`; RTL (estados/consentimento/permissão/sem suporte/maxLength/acessibilidade); revisão visual mobile-first | `TESTED` (30/12/2026 — `VoiceInput` + consentimento + integração nos 9 campos/8 arquivos + `demoMode` no `/design-system` + documentação no design system; 83 arquivos/537 testes; ver `workspace/reports/RELATORIO_E2_INCREMENTO_6_ENTRADA_POR_VOZ.md`) |
| **E3 — Testes/E2E/observabilidade/README/homologação/deploy** | E2E/Playwright com mídia/transcrição simuladas (interceptação endpoint/MediaRecorder; sem rede real); verificação de ausência de botão em campos não elegíveis; revisão de logs/Sentry sem conteúdo; README/env vars (nomes apenas); avaliação determinística/regressão completa; homologação SQL/E2E + relatório consolidado e deploy Vercel autorizado com validações de produção (incluindo validação real da transcrição pelo PO) | `tests/e2e/*`; `tests/unit/*`; `README.md`; `workspace/reports/RELATORIO_E3_HOMOLOGACAO_INCREMENTO_6.md`; atualização do plano §11/§13 | Suíte completa (`format:check`, `lint`, `typecheck`, `test:unit`, `build`, `test:e2e` condicional), T6, `get_advisors`, deploy READY + validações HTTP/console/produção | `TESTED` (30/12/2026 — 83 arquivos/537 testes; E2E 15 pass/27 skip/0 fail; `T6_E1_OK`; deploy `dpl_ADBuhQC6viTLn98kC9GywLveacUy` READY e validações HTTP de produção; ver `workspace/reports/RELATORIO_E3_HOMOLOGACAO_INCREMENTO_6.md`) |

Cada entrega terá commits/PR próprio, relatório e deploy somente após autorização explícita do PO.

---

## 12. Critérios para autorização de implementação

1. Product Owner valida este plano v1.0 e a **ADR-020** (status `PROPOSTO` → aprovado), registrando em `workspace/approvals/` e respondendo aos pontos **V6-01 a V6-11** (ou aceitando as propostas do Engineer).
2. Escopo inalterado: apenas D-62 a D-70; fora de escopo mantido (streaming/tempo real, wake word, comandos, background, armazenamento/histórico de áudio, diarização, tradução, campos não elegíveis, app nativo/telefonia, WhatsApp/n8n, white-label, novas deps de UI).
3. Autorização explícita para iniciar a **E1** e para aplicar as 3 migrations aditivas via MCP `supabase-condo` (ADR-008), com nomes/ordem aprovados; nenhuma DDL fora do MCP e nenhuma alteração destrutiva.
4. Aceite das decisões técnicas: captura/negociação de MIME com fallback; endpoint `POST /api/transcriptions` Node.js autenticado; validação auth/tenant/condomínio; teto técnico de payload **4 MB** (V6-01) vs D-65 10 MB; MIME whitelist/duração 2 min; provider/modelo `gpt-4o-mini-transcribe` via env (V6-02); timeout/`maxDuration` (V6-04); limites 20/h/usuário e 300 min/mês/org com advisory lock e falhas contando; `ai_usage.kind='transcription'` com `duration_ms`/tokens sem conteúdo; áudio/transcrição não persistidos; auditoria/logs sem conteúdo.
5. `OPENAI_API_KEY`/modelos permanecem somente no servidor (já configurados na Vercel); `OPENAI_TRANSCRIBE_MODEL`/`TRANSCRIPTION_*` são opcionais (defaults no código; nenhuma alteração obrigatória na Vercel); testes locais com mocks, sem chamadas reais à OpenAI.
6. Aceite do componente `VoiceInput`/consentimento/localStorage e da integração restrita aos 8 arquivos/9 campos elegíveis (§7), incluindo descrição de Documento (V6-10), sem auto-submit e com digitação sempre preservada; documentação no design system e demo no `/design-system`.
7. Plano de testes (unitários, RTL, T6 SQL rollback, E2E simulados, ausência de chamadas em campos não elegíveis, regressão) e estratégia de homologação/limpeza de dados aceitos; ciência de que **PL-09 (LGPD/DPA)** permanece no parking lot e a validação real da OpenAI em produção é responsabilidade do PO/PM.

---

## 13. Histórico do documento

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 1.0 (PROPOSTO) | 30/12/2026 | Engineer | Planejamento técnico do Incremento 6 (Entrada por Voz / PL-14) elaborado a partir dos requisitos v1.0 APPROVED (D-62 a D-70) e de verificações read-only via MCP `supabase-condo` (26 migrations, `ai_usage`, RPCs de limite) e inspeção do SDK OpenAI. Inclui arquitetura de captura/endpoint/provedor, extensão aditiva de `ai_usage`/RPCs de limites em minutos, contrato do endpoint, componente `VoiceInput`/consentimento, integração nos campos elegíveis, privacidade/LGPD, matriz T6, riscos/V6 e sequência E1–E3. Nenhuma implementação/DDL/dependência executada. |
| 1.0 (APROVADO) | 30/12/2026 | Product Owner | Plano técnico v1.0 APROVADO; ADR-020 APROVADA; V6-01 a V6-11 aprovados conforme recomendação; implementação E1–E3 e publicação em produção via Vercel autorizadas (registro em `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_6_v1.0.md`). |
| 1.0 (execução E1) | 30/12/2026 | Engineer | E1 concluída e **TESTED**: migration aditiva única `extend_ai_usage_transcription_and_rpcs` aplicada via MCP `supabase-condo` (27 migrations; versão `20261230195714`) com `kind='transcription'`, índices parciais e 3 RPCs (`reserve_transcription`/`finalize_transcription`/`get_transcription_usage_summary`); endpoint `POST /api/transcriptions` (Node.js, `maxDuration=60`, auth/tenant/MIME/4 MB/duração/reserva/provider/finalização/auditoria sem conteúdo); wrapper `transcribeAudio` OpenAI (`gpt-4o-mini-transcribe`, `language='pt'`, sem fallback); env/config; testes unitários e SQL T6 em rollback (`T6_E1_OK`, resíduo 0); **81 arquivos/525 testes**; `format:check`/`lint`/`typecheck`/`build` aprovados. Sem UI nesta entrega. |
| 1.0 (execução E2) | 30/12/2026 | Engineer | E2 concluída e **TESTED**: componente reutilizável `VoiceInput` (MediaRecorder com negociação MIME/fallback, mono ~64 kbps, timer/parar/cancelar, auto-stop 2 min, estados acessíveis, consentimento `Dialog`/`localStorage` com fallback em memória, inserção editável no cursor/fim respeitando `maxLength`, sem auto-submit, cleanup/abort, `demoMode`); integração nos 9 campos elegíveis (8 arquivos) e ausência em campos não elegíveis; documentação em `docs/design/DESIGN_SYSTEM.md` e demo no `/design-system`; **83 arquivos/537 testes**; `format:check`/`lint`/`typecheck`/`build` aprovados. |
| 1.0 (execução E3 — homologação local) | 30/12/2026 | Engineer | E3 em **IN_PROGRESS**: E2E/Playwright com `MediaRecorder`/`getUserMedia`/endpoint interceptados adicionado (execução local: 15 pass/27 skip/0 fail; autenticado condicional), README atualizado (escopo, rota `/api/transcriptions`, env vars), suíte completa **83 arquivos/537 testes**, `format:check`/`lint`/`typecheck`/`build`, `T6_E1_OK` (rollback/resíduo 0) e `get_advisors`; banco final 27 migrations sem resíduo. Deploy/validações de produção em seguida. |
| 1.0 (publicação E3) | 30/12/2026 | Engineer | E3 concluída e **TESTED**: deploy de produção Vercel `dpl_ADBuhQC6viTLn98kC9GywLveacUy` **READY** (commit `8520c2a`, `https://trygg-condo-tech.vercel.app`); públicas 200 (`/`, `/login`, `/cadastro`, `/icon.svg`); protegidas 307 → login (painel, perfil, condomínios, design-system, documentos, assistente, comunicados, atas, tarefas); `POST /api/transcriptions` sem sessão → **401** `UNAUTHENTICATED` (sem transcrição); `GET /api/transcriptions` → **405** `METHOD_NOT_ALLOWED`; headers de segurança presentes e sem `x-powered-by`; banco 27 migrations, `ai_usage transcription=0`, 1 usuário/1 org/1 condomínio preservados. Relatório consolidado atualizado em `workspace/reports/RELATORIO_E3_HOMOLOGACAO_INCREMENTO_6.md`; PL-14 marcado como **Concluído**. |
