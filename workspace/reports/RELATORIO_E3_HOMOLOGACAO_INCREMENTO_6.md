# Relatório consolidado — Incremento 6 (Entrada por Voz / Ditado) — Homologação E1–E3

**Data:** 30/12/2026
**Responsável:** Engineer
**Status:** ✅ **TESTED** — homologação local/SQL/E2E simulado, publicação em produção via Vercel **READY** e validações HTTP registradas na seção 8
**Referências:** `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APPROVED); `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APROVADO); ADR-020 (APROVADA); `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_6_v1.0.md`; ADR-008/ADR-009/ADR-013/ADR-015

## 1. Resumo das entregas

| Entrega | PR | Status | Conteúdo principal |
|---|---|---|---|
| **E1** | #42 | **TESTED** | Migration aditiva `extend_ai_usage_transcription_and_rpcs` (versão `20261230195714`, 27 migrations): `ai_usage.kind='transcription'` (`accepted|success|error|timeout`), índices parciais, 3 RPCs `SECURITY DEFINER`/`search_path=''` (`reserve_transcription` 20/h/usuário e 300 min/mês/org, `finalize_transcription`, `get_transcription_usage_summary`) e grants mínimos; `POST /api/transcriptions` (Node.js, `maxDuration=60`) com auth/tenant/MIME/4 MB/duração/reserva/provider/finalização/auditoria sem conteúdo; wrapper `transcribeAudio` OpenAI (`gpt-4o-mini-transcribe`, `language='pt'`, sem fallback); env/config; testes e SQL T6 rollback. |
| **E2** | #43 | **TESTED** | Componente `VoiceInput` (MediaRecorder/MIME fallback, mono ~64 kbps, timer/parar/cancelar, auto-stop 2 min, estados acessíveis, consentimento `Dialog`/`localStorage` com fallback em memória, inserção editável no cursor/fim respeitando `maxLength`, sem auto-submit, cleanup/abort, `demoMode`); integração nos 9 campos elegíveis (8 arquivos) e ausência em campos não elegíveis; `docs/design/DESIGN_SYSTEM.md` §11 e demo no `/design-system`. |
| **E3** | #44 | **TESTED** | E2E/Playwright com mídia/endpoint simulados, README, homologação local/SQL/`get_advisors`, relatório consolidado e deploy de produção Vercel `READY` com validações HTTP. |

## 2. Banco de dados (27 migrations; 1 nova na E1)

- **Migration aplicada via MCP `supabase-condo`** (projeto `https://supabase-supabase.mqxnhx.easypanel.host`, PostgreSQL 15.8): `extend_ai_usage_transcription_and_rpcs` (`20261230195714`), espelho em `supabase/migrations/20261233000001_extend_ai_usage_transcription_and_rpcs.sql`.
- **Sem novas tabelas/colunas:** `ai_usage_kind_check` inclui `'transcription'`; `ai_usage_kind_status_check` permite `transcription` em `accepted|success|error|timeout` (demais kinds preservados); índices parciais `ai_usage_user_transcription_idx` e `ai_usage_org_transcription_idx`; `duration_ms` = duração do áudio; `input_tokens`/`output_tokens` quando disponíveis; sem conteúdo.
- **RPCs `SECURITY DEFINER`/`SET search_path=''`, `EXECUTE` apenas `authenticated`/`service_role` (`anon`/`PUBLIC` negados):** `reserve_transcription` (membership/org; duração 500–120.000 ms; advisory lock por org; limite 20/h/usuário e soma de minutos/mês/org contra `limite_min * 60000`; insere `accepted`), `finalize_transcription` (própria reserva `accepted`; `success|error|timeout`; tokens/duração/provider/model; re-finalização/outro dono ou kind → `P0002`), `get_transcription_usage_summary` (`STABLE`; `user_used_hour`, `user_limit_hour`, `org_used_minutes`, `org_limit_minutes`).
- `ai_usage` mantém RLS habilitada sem policies/grants a clientes; nenhuma alteração em RLS/auth/tabelas existentes além da extensão aditiva das constraints de `ai_usage`.

## 3. Funcionalidades entregues

- **Captura (`VoiceInput`):** `getUserMedia({audio:{channelCount:1, echoCancellation:true, noiseSuppression:true}})`; `MediaRecorder` com negociação `audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` → `audio/mp4;codecs=mp4a.40.2`, mono, `audioBitsPerSecond=64_000` (fallback sem opção se rejeitado); timer MM:SS, parar/cancelar, auto-stop em 2 min com aviso; validação cliente de duração (500–120.000 ms), tamanho (1.024–4.000.000 bytes) e MIME; cleanup de tracks/timers/`AbortController` em parar/cancelar/erro/unmount.
- **Consentimento/privacidade:** aviso visível “O áudio é enviado para transcrição e não é armazenado.”; `Dialog` no primeiro uso por navegador com “Cancelar”/“Aceitar e gravar”; persistência apenas em `localStorage` (`trygg:voice-consent:v1`, fallback em memória por página); recusa mantém digitação; permissão negada/sem suporte → mensagem clara.
- **Transcrição (`POST /api/transcriptions`):** Route Handler Node.js (`runtime="nodejs"`, `dynamic="force-dynamic"`, `maxDuration=60`, `Cache-Control: no-store`); sessão/organização/condomínio validados no servidor; multipart `file` + `condominiumId` + `durationMs`; guarda de `Content-Length` (>4 MB + folga → 413); MIME whitelist normalizada (`webm/ogg/mp4/m4a/mpeg/wav`), assinatura básica do container, tamanho ≤4.000.000 bytes, duração 500–120.000 ms; erros padronizados em pt-BR (`400/401/403/404/405/413/415/422/429/503`); sucesso `200 { "text": "..." }` apenas; sem áudio/texto em Storage/banco/disco/log/auditoria; transcrição não persistida.
- **Provedor OpenAI:** `AiProvider.transcribeAudio` via SDK `openai@7.82.1` (`client.audio.transcriptions.create` com `model = OPENAI_TRANSCRIBE_MODEL ?? 'gpt-4o-mini-transcribe'`, `language='pt'`, `response_format='json'`, timeout 45 s, `maxRetries: 0` + retry único do wrapper, sem prompt/stream/diarização/fallback); mapeia `usage` tokens (`input_tokens`/`output_tokens`/`audio_tokens`) e duração (`seconds`); texto vazio → `422 EMPTY_TRANSCRIPTION` + `ai_usage error`/`empty_transcription` + audit `ai.provider_failed` stage `response`; falha/timeout → finaliza `error`/`timeout`, audit stage `provider`; sem chave → `AI_NOT_CONFIGURED` sem reserva.
- **Inserção/UX:** texto inserido editável no cursor (quando foco/seleção) ou no fim, preservando o existente, com separador quando necessário; respeita `maxLength` (insere o que couber + aviso; sem espaço → alerta sem inserir); foco/caret reposicionados; múltiplas gravações; **sem auto-submit**; acessibilidade (`aria-label` dinâmico, `title`, `role="status"`/`aria-live`, `role="alert"`, `aria-busy`, `aria-invalid`/`aria-describedby`/`aria-required` no Textarea, alvos ≥44px, teclado, timer fora de `aria-live`); mobile-first; ícones `lucide-react`; sem novas dependências.
- **Campos integrados (9 em 8 arquivos):** pergunta do Assistente (`assistant-panel`); solicitação do Comunicado (`announcement-request-form`), solicitação de nova versão (`new-version-sheet`) e corpo (`announcement-editor`); deliberações e notas (`minute-form`) e corpo (`minute-editor`) da Ata; descrição de Tarefa (`task-form`); descrição de Documento ≤500 (`document-upload-form` via `Controller`). Campos de uma linha/sensíveis/estruturados sem `VoiceInput`.
- **Design System:** `docs/design/DESIGN_SYSTEM.md` §11 documenta API/estados/consentimento/campos elegíveis/acessibilidade/`demoMode`; `/design-system` exibe demo em `demoMode` (simulado sem microfone/rede/consumo).

## 4. Verificações reais

### SQL via MCP `supabase-condo` (transação `BEGIN/ROLLBACK`; resíduo 0)
- **`T6_E1_OK`:** limitações/validações: cross-tenant reserve/summary negados (42501); duração inválida 499/120.001 (22023); limite 20/h/usuário (20 reservas permitidas, 21ª `user_hour`); limite de minutos/mês/org (`limit=1` bloqueando 60 s adicionais após 20 s usados); summary próprio; finalize (status/duração inválidos rejeitados; sucesso com tokens/duração; re-finalização `P0002`); catálogo: 3 RPCs `SECURITY DEFINER`/`search_path=""`, `authenticated` executa, `anon` sem `EXECUTE` e sem `SELECT` em `ai_usage`; `ai_usage` sem coluna de conteúdo/transcrição.
- **Estado final do banco (30/12/2026):** **27 migrations**; `ai_usage kind='transcription'=0`; 0 colunas `transcript/audio/content/text`; 1 usuário/1 organização/1 condomínio preservados; `ai_usage` de outros kinds preservado.
- **`get_advisors`:** nas funções/objetos novos, apenas avisos esperados/aceitos: `WARN authenticated_security_definer_function_executable` nas 3 RPCs (padrão intencional com membership interna), `INFO rls_enabled_no_policy` em `ai_usage` (intencional; acesso via RPC/service_role) e `INFO unused_index` nos índices novos (sem volume); nenhum crítico/RLS ausente.
- **T6-01..T6-28:** cobertos por testes unitários de route handler (auth/tenant/método/Content-Type/multipart/MIME/assinatura/4 MB/duração/erros/200 somente `{text}`), serviço (provider/limites/finalização/empty/timeout/audit sem conteúdo), RTL do `VoiceInput`/integração (consentimento, estados, permissão/sem suporte, cancelar, inserção/maxLength, auto-stop, `demoMode`, campos não elegíveis), SQL T6 e E2E simulado; E2E autenticado real permanece condicional (`E2E_TEST_*`/`ENABLE_E2E=true`).

### Qualidade local (executada)
- **`npm run format:check`:** sucesso.
- **`npm run lint`:** sucesso (0 erros/warnings).
- **`npm run typecheck`:** sucesso.
- **`npm run test:unit`:** **83 arquivos, 537 testes aprovados** (E1 81/525; E2/E3 83/537 — inclui `VoiceInput`, integração nos campos, route/service/constants/config/provider e regressão).
- **`npm run build`:** sucesso; rota `ƒ /api/transcriptions` e `/design-system` (demo) compiladas.
- **`npm run test:e2e` (Playwright, `APP_URL=http://localhost:3000`):** **15 passed, 27 skipped, 0 failed** (público/a11y desktop+mobile executados; autenticados, incluindo o novo cenário de voz com MediaRecorder/endpoint interceptados, pulados por ausência de credenciais E2E no ambiente local — o cenário está adicionado em `tests/e2e/app.spec.ts` para execução condicional com `E2E_TEST_*`/`ENABLE_E2E=true`).
- **Logs/segredos:** logs/audit/`ai_usage` sem áudio/transcrição/texto; `OPENAI_API_KEY` apenas no servidor; respostas de erro sem stack/detalhes internos; Sentry apenas com tags `feature/errorCode`.
- **Sem novas dependências** (`package.json` inalterado).

## 5. Arquivos principais

- **Banco:** `supabase/migrations/20261233000001_extend_ai_usage_transcription_and_rpcs.sql`.
- **Servidor/domínio:** `src/lib/transcription/constants.ts`, `src/server/transcription/{types,service}.ts`, `src/app/api/transcriptions/route.ts`, `src/server/ai/provider/{types,openai,index}.ts`, `src/lib/ai/config.ts`, `src/lib/env.ts`, `.env.example`.
- **UI:** `src/components/shared/voice-input.tsx`, `voice-input-demo.tsx`; integração em `assistant-panel`, `announcement-request-form`, `new-version-sheet`, `announcement-editor`, `minute-form`, `minute-editor`, `task-form`, `document-upload-form`; `src/app/(app)/design-system/page.tsx`.
- **Docs:** `docs/design/DESIGN_SYSTEM.md` (§11), `README.md`, plano técnico §4.3/§11/§13, relatórios E1/E2/E3.
- **Testes:** `tests/unit/{transcription-constants,transcription-service,transcriptions-route,voice-input,voice-input-integration}.test.ts(x)`; atualizações em `env`, `ai-config`, `ai-openai-provider`, `ai-provider-factory`, `announcements-service`, `minutes-service`, `design-system-page`; `tests/e2e/app.spec.ts` (cenário de voz simulado).

## 6. Dependências

**Nenhuma nova dependência instalada** (`package.json` inalterado). Reutilizados: SDK `openai@7.82.1` (`audio.transcriptions.create`), `MediaRecorder`/`getUserMedia` nativos, ícones `lucide-react`, design system/Radix/shadcn, Supabase/RLS, Vitest/RTL/Playwright.

## 7. Limitações e pendências

- **Validação real da OpenAI em produção:** sem `OPENAI_API_KEY` local; testes usam mocks. O PO/PM deve validar a transcrição real em produção/homologação, incluindo **Safari/iOS** (codecs `audio/mp4`) e qualidade/limites.
- **E2E autenticado:** cenário de voz e demais cenários autenticados dependem de usuário descartável (`E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD`, `E2E_CONDO_ID`, `ENABLE_E2E=true`); execução local cobriu público/a11y (15 pass/27 skip/0 fail).
- **PL-09 (LGPD/DPA/retenção):** permanece no parking lot; avisos/consentimento exibidos desde já; política formal/DPA antes de produção com dados reais.
- **Demais itens do parking lot** (PL-01 Sentry, PL-02/03 CI/E2E, PL-04/05 Auth, PL-06 rotação, PL-07 CSP, PL-08 pg-meta, PL-10 SMTP, PL-12 antivírus, PL-13 órfãos) permanecem.
- Nenhum item fora do escopo D-62 a D-70 foi implementado (sem streaming/tempo real, wake word, comandos, gravação em background, armazenamento/histórico de áudio, diarização, tradução, voz em campos não elegíveis, app nativo, telefonia, WhatsApp/n8n, white-label).

## 8. Publicação em produção (Vercel) — realizada

- **Projeto:** `trygg-condo-tech` (`prj_AeOheOlbXigUspkwJVwrITY0ezno`, team `team_cOUqUxvEKrO1LF3hGripTWjm`, slug `ejulian`); deploy automático da `main` após merge do PR #44 (commit `8520c2a360ad94cba5f668c537ab2d985972bd25`).
- **Deploy:** `dpl_ADBuhQC6viTLn98kC9GywLveacUy` — estado **READY** (build concluído sem erros), URL de produção `https://trygg-condo-tech.vercel.app` (aliases `trygg-condo-tech.vercel.app`, `trygg-condo-tech-ejulian.vercel.app`, `trygg-condo-tech-git-main-ejulian.vercel.app`).
- **Validações HTTP reais (30/12/2026):**
  - **Públicas 200:** `/` (200), `/login` (200), `/cadastro` (200), `/icon.svg` (200).
  - **Protegidas 307 → login (sem vazar dados):** `/painel`, `/perfil`, `/condominios`, `/design-system`, `/condominios/<uuid>/documentos`, `/condominios/<uuid>/assistente`, `/condominios/<uuid>/comunicados`, `/condominios/<uuid>/atas`, `/condominios/<uuid>/tarefas` — todas retornam `307` com `Location: /login?next=...`.
  - **`POST /api/transcriptions` sem sessão:** **401** com `{"ok":false,"code":"UNAUTHENTICATED","message":"Sua sessão expirou. Entre novamente."}` — nenhuma transcrição/execução de provedor.
  - **`GET /api/transcriptions`:** **405** com `{"ok":false,"code":"METHOD_NOT_ALLOWED","message":"Método não permitido."}`.
  - **Headers de segurança presentes:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`; sem `X-Powered-By`.
- **Banco após homologação:** 27 migrations; `ai_usage kind='transcription'=0`; 0 colunas `transcript/audio/content/text`; 1 usuário/1 organização/1 condomínio preservados; nenhuma DDL/DML persistente de teste.
