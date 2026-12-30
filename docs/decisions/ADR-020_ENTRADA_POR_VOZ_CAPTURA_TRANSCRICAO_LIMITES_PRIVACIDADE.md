# ADR-020 — Entrada por voz (ditado): captura no navegador, endpoint de transcrição, provedor/modelo OpenAI, limites/consumo em `ai_usage` e privacidade/não retenção

**Status:** ✅ **APROVADO** pelo Product Owner em 30/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_6_v1.0.md` (implementação E1–E3 e publicação em produção via Vercel autorizadas)
**Data:** 30/12/2026
**Incremento:** 6 — Entrada por Voz (Ditado) — PL-14
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §6, §7, §11, §16; `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 APPROVED (D-62 a D-70; RF-01 a RF-13; RNF-01 a RNF-08; US-01 a US-04; ER-01 a ER-10; RN-01 a RN-08; R6-01 a R6-07); `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`; ADR-001, ADR-002, ADR-004, ADR-006, ADR-008, ADR-009, ADR-013, ADR-015, ADR-017, ADR-018; `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 PROPOSTO

## Contexto

O Incremento 6 (PL-14) adiciona ditado por voz transversal nos campos de texto livre multilinha aprovados em D-62 (pergunta do Assistente, solicitação de Comunicado novo/nova versão, corpo de Comunicado, notas/deliberações e corpo de Ata, descrição de Tarefa e descrição de Documento). O síndico grava áudio no navegador (`MediaRecorder`), o áudio é enviado a um endpoint autenticado e transcrito em pt-BR via OpenAI (D-15/D-64), e o texto é inserido editável no campo, sem envio automático (D-63/D-68). D-65 exige autenticação/tenant/limites, whitelist de MIME e limite de tamanho, **áudio em memória e descartado**, resposta apenas com o texto e **nenhuma persistência** de áudio/transcrição no servidor/Storage/banco/disco/log/auditoria. D-66 exige `ai_usage` com `kind='transcription'` (`accepted|success|error|timeout`), provider/model, duração do áudio em `duration_ms` e tokens quando disponíveis, sem conteúdo, com limites 20 transcrições/hora/usuário e 300 minutos/mês/organização (configuráveis, defaults no código), bloqueio antes do provedor e falhas/timeout contando. D-67 exige aviso visível e consentimento no primeiro uso por navegador; D-69 fecha o escopo (sem streaming, wake word, comandos, background, histórico/armazenamento de áudio, diarização, tradução, campos não elegíveis, novas dependências de UI).

A verificação read-only via MCP `supabase-condo` (30/12/2026) confirmou PostgreSQL 15.8, **26 migrations** (última `20261230132015` — `set_minute_task_privileges`), `ai_usage` com colunas `id, organization_id, condominium_id, user_id, conversation_id, kind, provider, model, status, error_code, input_tokens, output_tokens, duration_ms, created_at`, constraints `ai_usage_kind_check` (`question|embedding|chat|announcement_generation|meeting_minute_generation`) e `ai_usage_kind_status_check`, índices parciais por kind e RPCs `SECURITY DEFINER`/`search_path=''` `reserve_meeting_minute_generation`/`finalize_meeting_minute_generation`/`get_meeting_minute_usage_summary` (e equivalentes de comunicados/assistente). O SDK `openai@7.82.1` instalado expõe `client.audio.transcriptions.create` com `file`, `model`, `language`, `prompt`, `response_format` e `usage` (`tokens` com `input_tokens`/`output_tokens`/`input_token_details.audio_tokens`, ou `duration` com `seconds`). Nenhuma função/tabela de transcrição existe hoje.

**Restrição de plataforma:** Vercel Functions limita o corpo da requisição a ~4,5 MB; D-65 menciona tamanho ≤10 MB (≈2 min). O endpoint não pode receber 10 MB; a proposta técnica é limitar o áudio a **4 MB (4.000.000 bytes)** no cliente e no servidor, mantendo o limite de **2 minutos** e bitrate de fala (~64 kbps), o que mantém o arquivo típico bem abaixo de 4 MB. A diferença em relação ao valor literal de D-65 é ponto explícito de validação do PO (**V6-01**), sem alteração silenciosa.

## Decisão

### 1. Captura no navegador (`VoiceInput`, cliente)

- Componente reutilizável `VoiceInput` (client component) que encapsula um `Textarea` controlado + botão de microfone integrado, usando apenas `MediaRecorder` nativo, `navigator.mediaDevices.getUserMedia` e ícones `lucide-react` (sem novas dependências — D-69).
- **Negociação de formato:** ordenar por suporte com `MediaRecorder.isTypeSupported`: `audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` (fallback Safari/iOS); sem tipo suportado → estado de indisponibilidade com explicação e digitação preservada (ER-02).
- **Gravação:** mono, `audioBitsPerSecond` ~64 kbps (fala), timer visível, botão **Parar**, botão **Cancelar** (descarta chunks e não envia nada), **limite de 2 minutos** com parada automática e aviso, verificação de tamanho acumulado (interrompe/avisa se exceder o teto técnico). `onstop` forma `Blob` com MIME negociado; `getTracks().forEach(track => track.stop())` em stop/cancel/erro/unmount; `AbortController` aborta o `fetch` em cancelamento/unmount; limpeza de timers e listeners.
- **Envio:** `POST /api/transcriptions` multipart (`file`, `condominiumId`, `durationMs`), mesma origem, cookies de sessão; estado `processing` com feedback e bloqueio de duplo envio.
- **Inserção:** texto devolvido é inserido no cursor/seleção do `Textarea` (ou no fim quando não há cursor), preservando o texto existente; se houver texto antes/depois sem espaço, adiciona um separador simples; respeita `maxLength` inserindo o que couber e avisando quando truncar; **nunca dispara submit**; múltiplas gravações permitidas; foco/caret atualizados ao final.
- **Consentimento/privacidade:** aviso visível junto ao controle (“O áudio é enviado para transcrição e não é armazenado”). No primeiro uso por navegador, `Dialog` do design system com aceite obrigatório antes de iniciar a captura; consentimento persistido apenas em `localStorage` (chave versionada `trygg:voice-consent:v1`; sem dado pessoal no servidor); recusa mantém o campo digitável; nova tentativa reexibe o diálogo. Sem suporte/negado → mensagem clara (ER-01/ER-02), sem chamada ao servidor.
- **Acessibilidade/UX:** botão com `aria-label` dinâmico, estados em `role="status"`/`aria-live="polite"`, erros em `role="alert"`, `aria-busy` durante processamento, foco gerenciado (diálogo, campo após inserção), alvos ≥44px, teclado nativo, mobile-first/ADR-015, textos em pt-BR. `demoMode` opcional para o `/design-system` (simulação sem microfone/rede) e documentação no design system.

### 2. Endpoint autenticado e contrato

- Rota `POST /api/transcriptions` (App Router Route Handler, runtime Node.js, `dynamic = "force-dynamic"`, `maxDuration = 60` s; sem GET/outros métodos). Implementação fina sobre serviço server-only `src/server/transcription/service.ts`.
- **Autenticação/tenant:** cliente Supabase de servidor (`createSupabaseServerClient`) valida sessão (`getUser`); organização/membership derivados no servidor (`resolveAuthContext`/`getActionAuthContext`); `condominiumId` é validado no servidor via `getCondominiumForOrganization(supabase, organizationId, condominiumId)` (nunca confiado do cliente). Cross-tenant/inexistente → resposta genérica (404) + auditoria `security.access_denied` sem conteúdo. Sem sessão → 401 (ER-07); componente orienta/redireciona para login.
- **Entrada multipart:** `file` (áudio binário; não base64), `condominiumId` (UUID), `durationMs` (inteiro 500–120.000). Guarda de `Content-Length` antes de ler; limite de **4.000.000 bytes** do arquivo (V6-01) e **2 min**; MIME whitelist `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/m4a`, `audio/x-m4a`, `audio/mpeg`, `audio/wav`, `audio/x-wav`; extensão canônica derivada do MIME; checagem de tamanho mínimo/não vazio e assinatura básica do container quando aplicável (defesa em profundidade). Rejeições: 400 (`INVALID_REQUEST`/`VALIDATION_ERROR`), 413 (`FILE_TOO_LARGE`), 415 (`UNSUPPORTED_MEDIA_TYPE`) — sem reserva/provedor/persistência.
- **Resposta de sucesso:** HTTP 200 `{ "text": "<transcrição>" }` — **somente o texto**, sem metadados de áudio, provider, tokens ou IDs.
- **Erros padronizados (pt-BR, sem detalhes internos):** `{ "ok": false, "code": "...", "message": "..." }` com 400/401/403/404/405/413/415/422 (`EMPTY_TRANSCRIPTION`/`AUDIO_INVALID`), 429 (`AI_USAGE_LIMIT_EXCEEDED`, mensagem com período/limite), 503 (`AI_NOT_CONFIGURED`, `AI_PROVIDER_UNAVAILABLE`). Sem stack trace, segredo ou conteúdo.
- **Fluxo:** validar auth/tenant/entrada → verificar configuração OpenAI (sem chave → 503 sem reservar) → `reserve_transcription` (bloqueia antes do provedor se limite; negado → audit `ai.usage_limit_exceeded` sem conteúdo) → transcrição em memória via provider → resposta vazia/inaudível tratada como erro controlado (`error`/`empty_transcription`) → `finalize_transcription` (tokens/duração/status) → resposta `{ text }`. Falha/timeout do provedor: `finalize_transcription` (`error`/`timeout`), audit `ai.provider_failed` (`feature="transcription"`, `stage="provider"`, `error_code`), sem fallback (D-23), sem áudio/texto em logs.
- **Sem retenção:** o áudio existe apenas em memória durante a requisição (buffer do `FormData`/arquivo) e é descartado ao final; não é gravado em Supabase Storage, banco, disco, cache, log, Sentry ou `audit_logs`; a transcrição também não é persistida (retorno apenas ao cliente). Nenhum novo bucket/tabela.

### 3. Provedor/modelo de transcrição (camada desacoplada existente)

- Reutilizar `src/server/ai/provider/*` (SDK `openai@7.82.1`, sem fallback — D-15/D-23). Adicionar `transcribeAudio` à interface `AiProvider` e à implementação OpenAI, com tipos `AiTranscriptionInput` (`audio: Buffer`, `filename`, `mimeType`, `language`) e `AiTranscriptionResult` (`text`, `model`, `usage` normalizado: `inputTokens`, `outputTokens`, `audioTokens`, `audioSeconds`).
- Chamada: `client.audio.transcriptions.create({ file: File, model, language: "pt", response_format: "json" }, { timeout: AI_TRANSCRIPTION_TIMEOUT_MS, maxRetries: 0 })`, envolvida no padrão de retry único/classificação de erros já existente (`withRetry`/`classifyOpenAiError`); **sem prompt customizado, sem streaming, sem diarização, sem tradução** (D-64/D-69).
- Modelo padrão **`gpt-4o-mini-transcribe`**, configurável por `OPENAI_TRANSCRIBE_MODEL` (alternativa aprovada `whisper-1`; `gpt-transcribe` permanece possível por env — ver V6-02 sobre nota do SDK de modelos legados). `maxRetries: 0` no SDK + retry único do wrapper; timeout proposto 45 s (V6-04; route `maxDuration=60`).
- Mapeamento de `usage`: `type='tokens'` → `input_tokens`/`output_tokens` (e `input_token_details.audio_tokens` quando disponível); `type='duration'` → `seconds` → reconciliação de `duration_ms`. Sem `OPENAI_API_KEY` → `AI_NOT_CONFIGURED` sem chamada.

### 4. Banco aditivo: `ai_usage` e RPCs de limites (D-66)

- **Sem novas tabelas/colunas.** Extensão aditiva de `public.ai_usage`:
  - `ai_usage_kind_check`: incluir `'transcription'` (kinds atuais preservados).
  - `ai_usage_kind_status_check`: `kind='transcription'` permite `accepted|success|error|timeout`.
  - Índices parciais `(user_id, created_at desc)` e `(organization_id, created_at desc)` `where kind='transcription'` (contagem por hora/usuário e soma de minutos/mês/org).
  - `duration_ms` armazena a **duração do áudio** em ms (não a latência do provedor); `input_tokens`/`output_tokens` armazenam tokens quando disponíveis; sem conteúdo/transcrição.
- **RPCs `SECURITY DEFINER`, `SET search_path=''`** (padrão dos Incrementos 3–5; `EXECUTE` somente `authenticated`/`service_role`):
  1. `reserve_transcription(p_condominium_id uuid, p_audio_duration_ms integer, p_user_hour_limit integer default 20, p_org_month_minutes integer default 300) returns jsonb` — valida `auth.uid()`/`is_condominium_member`, deriva organização, valida duração (500–120.000 ms), `pg_advisory_xact_lock(hashtext(org))`, conta transcrições do usuário na última hora (limite 20) e soma `duration_ms` do mês UTC da organização contra `limite_minutos * 60000` (bloqueia se `usado + solicitado > limite`), insere `ai_usage (..., kind='transcription', status='accepted', duration_ms=p_audio_duration_ms)` e retorna `{allowed, usage_id, user_used_hour, user_limit_hour, org_used_minutes, org_limit_minutes}` ou `{allowed:false, scope:"user_hour"|"org_month", limit, used, retry_after_seconds}`. Reservas que falham/timeout contam (padrão V4-03/V5).
  2. `finalize_transcription(p_usage_id uuid, p_status text, p_error_code text, p_provider text, p_model text, p_input_tokens integer, p_output_tokens integer, p_duration_ms integer) returns boolean` — atualiza somente a própria reserva `accepted` `kind='transcription'` (`success|error|timeout`), tokens/motivo/provider/model e duração do áudio (quando enviada, 500–120.000 ms); sem conteúdo.
  3. `get_transcription_usage_summary(p_condominium_id uuid, p_user_hour_limit integer default 20, p_org_month_minutes integer default 300) returns jsonb` — `STABLE`; usado/limite por usuário/hora e minutos usados/limite da organização no mês (`user_used_hour`, `user_limit_hour`, `org_used_minutes`, `org_limit_minutes`).
- **Defaults/config:** `TRANSCRIPTION_USER_HOURLY_LIMIT=20`, `TRANSCRIPTION_ORG_MONTHLY_MINUTES=300` (env opcionais; defaults no código), `OPENAI_TRANSCRIBE_MODEL=gpt-4o-mini-transcribe` (opcional). Sem grants/policies de `ai_usage` a clientes; `anon`/`PUBLIC` sem `EXECUTE`; RLS/grants existentes preservados.
- **Auditoria/observabilidade:** eventos de aplicação `ai.usage_limit_exceeded` (metadata `{feature:"transcription", scope, limit, used}`), `ai.provider_failed` (`{feature:"transcription", stage, error_code}`) e `security.access_denied` (metadata genérica) via `writeAuditLog` (service_role), **sem áudio/texto/transcrição/tokens**. `ai_usage` registrado via RPCs, sem conteúdo.

### 5. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| `MediaRecorder` nativo + endpoint Node + wrapper OpenAI existente + RPCs `ai_usage` | Sem novas deps; alinhado a D-15/D-23/D-65/D-66 e padrões de limites/auditoria | Novo route handler e RPCs | **Adotada** |
| Gravar áudio no Storage e transcrever em job assíncrono | Arquivos maiores/10 MB; retry desacoplado | Contraria D-65/D-67 (não armazenar áudio), adiciona retenção/LGPD e complexities fora do escopo | Rejeitada |
| Enviar áudio base64 em JSON | Simples no cliente | +33% payload, pressão de memória, pior contra limite de 4,5 MB | Rejeitada (multipart binário) |
| Usar `kind='question'` ou novo limite sem RPC/advisory lock | Menos DDL | Mistura limites/relatórios e permite corrida/abuso | Rejeitada (`kind='transcription'` + RPC atômica) |
| Streaming/tempo real/web speech API | Latência menor | Fora do escopo D-69; SDK/arquitetura diferentes | Rejeitada |
| Fallback automático de modelo/provedor | Resiliência | D-23 veda; custo/contrato imprevisíveis | Rejeitada |
| Aceitar 10 MB (D-65 literal) no endpoint Vercel | Aderência literal | Limite de payload da plataforma (~4,5 MB) rejeita a requisição antes da aplicação | Rejeitada; propor teto técnico 4 MB (V6-01) |
| Consentimento no servidor | Centralizado | Exigiria armazenar dado/flag no servidor; D-67 pede local por navegador | Rejeitada (`localStorage` versionado) |
| Persistir transcrição para histórico | Reuso | Contraria D-65/D-67; aumenta exposição LGPD | Rejeitada |

### 6. Consequências

- Novos módulos: `src/lib/transcription/constants.ts` (limites/MIME/consent key compartilhados), `src/lib/validation/transcription.ts` (se necessário), `src/server/transcription/*`, `src/app/api/transcriptions/route.ts`, `src/components/shared/voice-input.tsx`; extensão de `src/server/ai/provider/*`, `src/lib/ai/config.ts`, `src/lib/env.ts`, `.env.example`.
- Migrations aditivas via MCP `supabase-condo` (ADR-008) somente após autorização: extensão de constraints/índices de `ai_usage`, RPCs e grants mínimos.
- 9 campos elegíveis (em 8 arquivos) integrados (D-62); `Textarea` permanece primitivo; `VoiceInput` documentado no design system e demonstrado no `/design-system` (modo demo).
- Testes com mocks (MediaRecorder/getUserMedia/fetch/provider), SQL em transações rollback (T6), E2E com mídia/transcrição simuladas, regressão da suíte existente; validação real da OpenAI em produção pelo PO (sem chave local).
- Riscos residuais: compatibilidade de codec iOS (validação em produção), dependência de modelo OpenAI (configurável), PL-09/DPA antes de produção com dados reais, custo controlado por limites + `ai_usage`.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Exposição de áudio/transcrição (dado pessoal) | Áudio só em memória e descartado; sem Storage/DB/disco/log/audit; endpoint autenticado; TLS; consentimento/aviso; PL-09/DPA |
| Payload acima da plataforma (~4,5 MB) | Teto técnico 4 MB cliente+servidor, 2 min e bitrate de fala; guarda de `Content-Length`; V6-01 |
| Incompatibilidade de codec (iOS/Safari) | Negociação `isTypeSupported` com fallback `audio/mp4`/`webm`; fallback informativo; digitação sempre disponível; validação em produção |
| Abuso/custo | Limites 20/h/usuário e 300 min/mês/org com advisory lock antes do provedor; `ai_usage`; teto OpenAI |
| Corrida de limites | `pg_advisory_xact_lock` por organização + reserva/finalização atômicas |
| Prompt injection falado | Texto tratado como entrada comum; guardrails existentes dos fluxos de IA (assistente/comunicados/atas) |
| Transcrição incorreta/ruído | Texto editável, sem auto-submit; aviso/revisão; transcrição vazia/inaudível = erro amigável |
| Vazamento cross-tenant | Sessão/tenant validados no servidor; `condominiumId` validado por organização; RPCs com membership; T6 |
| Regressão em formulários | `VoiceInput` isolado, digitação preservada, sem submit automático; testes RTL/E2E/regressão |
| Modelo legado/descontinuação | `OPENAI_TRANSCRIBE_MODEL` configurável; alerta V6-02 sobre nota do SDK (`gpt-transcribe`/legados) |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APPROVED)
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`
- `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 PROPOSTO
- ADR-001, ADR-002, ADR-004, ADR-006, ADR-008, ADR-009, ADR-013, ADR-015, ADR-017, ADR-018
