# Relatório — Incremento 6 / E1: Banco/RLS/RPCs + endpoint + wrapper OpenAI transcription (sem UI)

**Data:** 30/12/2026
**Responsável:** Engineer
**Status:** ✅ **TESTED**
**Referências:** `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APPROVED); `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APROVADO); ADR-020 (APROVADA); `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_6_v1.0.md`; ADR-008; ADR-013

## 1. Escopo executado

Fundação do Incremento 6 **sem UI**: migration aditiva via MCP `supabase-condo` (projeto confirmado `https://supabase-supabase.mqxnhx.easypanel.host`), extensão de `ai_usage` para `kind='transcription'` + 3 RPCs de reserva/finalização/resumo/limites, configuração/env, extensão do `AiProvider` com `transcribeAudio` (OpenAI, sem fallback), constantes/validação de mídia/duração/assinatura, serviço server-only e Route Handler `POST /api/transcriptions` com auth/tenant/validação/reserva/provider/finalização/auditoria sem conteúdo. Sem UI e sem novas dependências.

## 2. Migration aplicada (via MCP `apply_migration`, ADR-008)

| Nome | Versão aplicada | Arquivo espelho |
|---|---|---|
| `extend_ai_usage_transcription_and_rpcs` | `20261230195714` | `supabase/migrations/20261233000001_extend_ai_usage_transcription_and_rpcs.sql` |

- **`ai_usage` (sem novas tabelas/colunas):** `ai_usage_kind_check` inclui `'transcription'`; `ai_usage_kind_status_check` permite `transcription` com `accepted|success|error|timeout` (demais kinds preservados); índices parciais `ai_usage_user_transcription_idx (user_id, created_at desc)` e `ai_usage_org_transcription_idx (organization_id, created_at desc)` `where kind='transcription'`. `duration_ms` = duração do áudio; `input_tokens`/`output_tokens` quando disponíveis; sem conteúdo.
- **RPCs (`SECURITY DEFINER`, `SET search_path=''`, `EXECUTE` apenas `authenticated`/`service_role`; `anon`/`PUBLIC` negados):**
  - `reserve_transcription(p_condominium_id, p_audio_duration_ms, p_user_hour_limit default 20, p_org_month_minutes default 300)` — membership/org, valida duração 500–120.000 ms, advisory lock por org, limite 20/h/usuário e soma de `duration_ms` do mês contra `limite_min * 60000`, insere `accepted` e retorna `{allowed, usage_id, user_used_hour, user_limit_hour, org_used_minutes, org_limit_minutes}` ou `{allowed:false, scope, limit, used, retry_after_seconds}`.
  - `finalize_transcription(p_usage_id, p_status, p_error_code, p_provider, p_model, p_input_tokens, p_output_tokens, p_duration_ms)` — somente a própria reserva `accepted` `kind='transcription'`; `success|error|timeout`; duração 500–120.000 ms (ou preserva a da reserva quando nula); re-finalização/outro dono/kind → `P0002`; sem conteúdo.
  - `get_transcription_usage_summary(p_condominium_id, p_user_hour_limit default 20, p_org_month_minutes default 300)` — `STABLE`; retorna `{user_used_hour, user_limit_hour, org_used_minutes, org_limit_minutes}`.
- **Catálogo:** 27 migrations aplicadas; 2 índices parciais; 3 RPCs `SECURITY DEFINER`/`search_path=""` com `auth_exec=true`/`anon_exec=false`; `ai_usage` mantém RLS habilitada sem policies/grants a clientes.

## 3. Arquivos criados/modificados

**Criados:**
- `supabase/migrations/20261233000001_extend_ai_usage_transcription_and_rpcs.sql`
- `src/lib/transcription/constants.ts` — teto 4.000.000 bytes, mín. 1.024 bytes, duração 500–120.000 ms, bitrate 64 kbps, chave de consentimento, MIME/extensões, ordem preferida de MIME, assinatura básica de container.
- `src/server/transcription/{types,service}.ts` — serviço `transcribeAudio` (validação, reserve/finalize, provider, auditoria sem conteúdo, resposta controlada).
- `src/app/api/transcriptions/route.ts` — Route Handler Node.js `POST` (`runtime="nodejs"`, `dynamic="force-dynamic"`, `maxDuration=60`; 405 para outros métodos; `Cache-Control: no-store`).
- `tests/unit/{transcription-constants,transcription-service,transcriptions-route}.test.ts`
- Este relatório.

**Modificados:**
- `src/lib/env.ts` e `.env.example` — `OPENAI_TRANSCRIBE_MODEL` (default `gpt-4o-mini-transcribe`), `TRANSCRIPTION_USER_HOURLY_LIMIT` (default 20), `TRANSCRIPTION_ORG_MONTHLY_MINUTES` (default 300); env opcionais, defaults no código.
- `src/lib/ai/config.ts` — `AI_DEFAULT_TRANSCRIBE_MODEL`, `AI_TRANSCRIPTION_TIMEOUT_MS=45_000`, defaults de limites e `getTranscriptionAiConfig()`.
- `src/server/ai/provider/{types,openai,index}.ts` — `AiTranscriptionInput/Result/Usage`, método `transcribeAudio` (`client.audio.transcriptions.create` com `model`, `language='pt'`, `response_format='json'`, timeout 45 s, `maxRetries:0` + retry único do wrapper, `withRetry`/classificação existentes, sem prompt/stream/diarização/fallback; mapeia `usage` tokens/duration).
- `tests/unit/{env,ai-config,ai-openai-provider,ai-provider-factory,announcements-service,minutes-service}.test.ts` — cobertura de config/env/transcrição e mocks `transcribeAudio` atualizados.
- `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` — §4.3/§11/§13 (E1 `TESTED`, migration consolidada).

## 4. Endpoint e comportamento implementados

- `POST /api/transcriptions`: sessão via Supabase server client (`getActionAuthContext`); sem sessão → 401 `UNAUTHENTICATED`; sem organização → 403 genérico; `condominiumId` validado por `getCondominiumForOrganization` (cross-tenant → 404 genérico + `security.access_denied` sem conteúdo). Guarda de `Content-Length` (>4 MB + folga → 413), `multipart/form-data` obrigatório, `file` + `condominiumId` + `durationMs`; MIME whitelist (`webm/ogg/mp4/m4a/mpeg/wav` normalizado sem codecs), tamanho 1.024–4.000.000 bytes, duração 500–120.000 ms, assinatura básica do container (rejeita arquivo claramente falso); erros padronizados em pt-BR com `{ok:false, code, message}` e `Cache-Control: no-store`.
- Fluxo: validação → condomínio → `transcribeAudio`: verifica configuração OpenAI (sem chave → `AI_NOT_CONFIGURED` 503 sem reservar) → `reserve_transcription` (negado → 429 + audit `ai.usage_limit_exceeded` sem conteúdo) → provider em memória (`audio.<ext>`, `language='pt'`, sem prompt) → texto vazio/whitespace → `422 EMPTY_TRANSCRIPTION`, finaliza `error`/`empty_transcription`, audit `ai.provider_failed` stage `response`; sucesso → `finalize_transcription` `success` com provider/model/tokens/duração do áudio (reconciliada por `usage.seconds` quando disponível) → `200 { "text": "..." }` apenas; falha/timeout do provedor → `503 AI_PROVIDER_UNAVAILABLE` (sem fallback), finaliza `error`/`timeout`, audit `ai.provider_failed` stage `provider`, sem persistir/logar áudio ou texto.
- **Sem retenção:** áudio/transcrição apenas em memória na requisição; nenhuma query a tabelas/Storage, nenhum log/audit/`ai_usage` com conteúdo; resposta de sucesso contém apenas `text`.

## 5. Verificações reais

- **Integração SQL via MCP `supabase-condo` (transação `BEGIN/ROLLBACK`, resultado `T6_E1_OK`, resíduo 0):** T6-01/T6-03 (cross-tenant em RPCs/consulta), T6-05/T6-07 (duração inválida 499/120.001 → 22023), T6-08 (limite 20/h/usuário: 20 reservas permitidas, 21ª `user_hour` bloqueada), T6-09 (limite de minutos/mês/org com `limit=1` bloqueando 60 s adicionais após 20 s usados), T6-10 (finalização: status inválido/duração inválida rejeitados; sucesso com tokens/duração; re-finalização `P0002`), T6-11 (summary próprio), T6-12/T6-18 (catalog: 3 RPCs `SECURITY DEFINER`/`search_path=""`, `authenticated` executa, `anon` negado; `ai_usage` sem `SELECT` para `anon`; nenhuma coluna de conteúdo/transcrição em `ai_usage`). Após rollback: `ai_usage kind='transcription'=0`; 1 usuário/1 organização/1 condomínio preservados; 27 migrations; `ai_usage` total pré-existente preservado (16 linhas de outros kinds).
- **Catálogo:** constraints estendidas confirmadas; índices parciais `ai_usage_user_transcription_idx`/`ai_usage_org_transcription_idx`.
- **`get_advisors`:** nas funções/objetos novos, apenas avisos esperados/aceitos: `WARN authenticated_security_definer_function_executable` para as 3 RPCs (padrão intencional das RPCs de limite com membership interna; mesmo padrão das funções existentes), `INFO rls_enabled_no_policy` em `ai_usage` (intencional, acesso só via RPC/service_role) e `INFO unused_index` nos índices novos (sem volume). Nenhum aviso crítico ou de RLS ausente.
- **`npm run format:check`:** sucesso.
- **`npm run lint`:** sucesso (0 erros/warnings).
- **`npm run typecheck`:** sucesso.
- **`npm run test:unit`:** **81 arquivos, 525 testes aprovados** (78/502 anteriores + 3 novos arquivos/23 novos testes e atualizações de env/config/provider).
- **`npm run build`:** sucesso; rota `ƒ /api/transcriptions` compilada.
- **Sem novas dependências** (`package.json` inalterado).

## 6. Limitações e pendências

- Sem UI nesta entrega (E2/E3); sem `OPENAI_API_KEY` local — chamada real à OpenAI será validada pelo PO em produção/homologação; testes usam mocks e verificam ausência de chamadas indevidas/persistência.
- `VoiceInput`, consentimento, integração nos 9 campos/8 arquivos, design system e E2E ficam para E2/E3.
- `PL-09` (LGPD/DPA) permanece no parking lot antes de produção com dados reais.
- Sem alteração de RLS/auth/tabelas existentes além da extensão aditiva das constraints de `ai_usage`; nenhum item fora de D-62 a D-70.
