# Relatório — Incremento 6 / E2: `VoiceInput` + consentimento + integração nos campos + design system

**Data:** 30/12/2026
**Responsável:** Engineer
**Status:** ✅ **TESTED**
**Referências:** `docs/product/REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APPROVED); `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` v1.0 (APROVADO, §6–§7); ADR-020 (APROVADA); ADR-009/ADR-015

## 1. Escopo executado

Componente reutilizável **`VoiceInput`** (client) integrado ao `Textarea`/campos controlados, com captura via `MediaRecorder` (negociação de MIME/fallback, mono, bitrate ~64 kbps quando suportado), estados acessíveis (ocioso, gravando com timer/parar/cancelar, transcrevendo, sucesso, erro), auto-stop em 2 minutos, validação de tamanho no cliente (≤4 MB), cleanup de tracks/timers/`AbortController`, consentimento no primeiro uso por navegador (`Dialog` + `localStorage` `trygg:voice-consent:v1` com fallback em memória), inserção editável no cursor/fim respeitando `maxLength` (parcial + aviso) e sem auto-submit. Integração restrita aos **9 campos elegíveis (8 arquivos)** de D-62; campos não elegíveis permanecem sem ditado. Documentação no design system e demonstração `demoMode` no `/design-system`. Sem novas dependências.

## 2. Arquivos criados/modificados

**Criados:**
- `src/components/shared/voice-input.tsx` — componente `VoiceInput` completo (MediaRecorder/getUserMedia, consentimento, estados/timer/auto-stop/cancelar, validação de tamanho/duração, upload `POST /api/transcriptions`, tratamento de erro/401/limite, inserção/maxLength/cursor, acessibilidade, cleanup).
- `src/components/shared/voice-input-demo.tsx` — demo controlada em `demoMode` para o `/design-system` (sem microfone/rede/consumo).
- `tests/unit/voice-input.test.tsx` — RTL do componente (consentimento, transcrição/inserção sem auto-submit/múltiplas gravações, cursor/maxLength/aviso, cancelar, permissão negada, sem suporte, erro/retry, auto-stop 2 min, `demoMode`).
- `tests/unit/voice-input-integration.test.tsx` — verificação de integração nos campos elegíveis e ausência em campos não elegíveis (Assistente, Comunicados novo/editor/nova versão, Atas form/editor, Tarefas, Documentos).
- Este relatório.

**Modificados:**
- Integração `Textarea` → `VoiceInput` (com `condominiumId` e `label`): `src/components/assistant/assistant-panel.tsx`, `src/components/announcements/announcement-request-form.tsx`, `src/components/announcements/new-version-sheet.tsx`, `src/components/announcements/announcement-editor.tsx`, `src/components/minutes/minute-form.tsx` (deliberações e notas), `src/components/minutes/minute-editor.tsx`, `src/components/tasks/task-form.tsx`, `src/components/documents/document-upload-form.tsx` (descrição ≤500 via `Controller` do react-hook-form).
- `src/app/(app)/design-system/page.tsx` — seção “Entrada por voz (VoiceInput)” com demo.
- `tests/unit/design-system-page.test.tsx` — asserção da nova seção.
- `docs/design/DESIGN_SYSTEM.md` — seção 11 documentando API, estados, consentimento, campos elegíveis/não elegíveis, acessibilidade e `demoMode`.
- `docs/architecture/PLANO_TECNICO_INCREMENTO_6_ENTRADA_POR_VOZ.md` — §11/§13 (E2 `TESTED`).

## 3. Comportamento implementado

- **Captura:** `getUserMedia({audio:{channelCount:1, echoCancellation:true, noiseSuppression:true}})`; `MediaRecorder` com MIME negociado (`audio/webm;codecs=opus` → `audio/webm` → `audio/ogg;codecs=opus` → `audio/mp4` → `audio/mp4;codecs=mp4a.40.2`) e `audioBitsPerSecond=64_000` (fallback sem a opção se o browser rejeitar); `ondataavailable` acumula chunks em memória e interrompe com aviso se exceder 4.000.000 bytes; timer MM:SS a cada 250 ms; **auto-stop em 120.000 ms** com aviso e transcrição; **Parar** envia; **Cancelar** descarta sem chamar o endpoint; cleanup de tracks/timers/gravador e `AbortController` em cancelar/erro/unmount.
- **Validação no cliente:** duração mínima 500 ms, tamanho mínimo 1.024 bytes/teto 4 MB, MIME suportado; mensagens claras em pt-BR; campo continua digitável em qualquer erro.
- **Envio/transcrição:** `FormData` (`file` com `audio.<ext>`, `condominiumId`, `durationMs`) para `POST /api/transcriptions`; estado `processing` com `aria-busy` e botão desabilitado; timeout de abort de 65 s; resposta `200 {text}` inserida; `401` redireciona para `/login?next=...` via `router.push`; erros 413/415/422/429/503 e falha de rede exibem mensagem amigável (usa `message` do servidor quando presente), preservando o texto e permitindo nova tentativa.
- **Inserção:** no cursor quando o `Textarea` está focado ou há seleção; caso contrário no fim; substitui seleção; adiciona separador simples quando necessário; respeita `maxLength` inserindo o que couber com aviso de truncamento (“Limite de caracteres do campo atingido. Parte da transcrição foi inserida; revise o texto.”) e, sem espaço, alerta sem inserir; foco/caret reposicionados após inserção; **nunca dispara submit**; múltiplas gravações acumulam texto; sucesso em `role="status"` (“Texto transcrito inserido no campo. Revise antes de enviar.”), com prefixo quando auto-stop de 2 min.
- **Consentimento/LGPD:** aviso visível “O áudio é enviado para transcrição e não é armazenado.”; primeiro uso abre `Dialog` “Usar microfone para ditado?” com “Cancelar” (não grava) e “Aceitar e gravar” (persiste `localStorage` `trygg:voice-consent:v1` e inicia captura); fallback em memória se `localStorage` indisponível; recusa mantém digitação.
- **Compatibilidade/erros:** `MediaRecorder`/`getUserMedia`/MIME indisponível → botão desabilitado com `title` e texto “Ditado por voz indisponível neste navegador. Continue digitando normalmente.”; permissão negada/ausente/em uso → mensagens específicas; erro do gravador → mensagem amigável; `disabled` desabilita textarea e captura.
- **Acessibilidade/UI:** `aria-label` dinâmico no microfone (“Ditar por voz em {label}” / “Tentar ditar novamente em {label}” / “Parar gravação” / “Cancelar gravação”), `title`/tooltip nativo, alvos `size-11`/`h-11` (≥44px), foco visível, teclado nativo, timer com `aria-label` fora de região `aria-live` (evita locução a cada segundo), status `role="status"`/`aria-live="polite"`, erros `role="alert"`, `aria-busy` durante gravação/processamento, `aria-invalid`/`aria-describedby`/`aria-required` repassados ao `Textarea`, layout mobile-first com wrap; ícones `lucide-react` (`Mic`, `Square`, `X`, `Loader2`, `AlertCircle`), sem novas dependências.
- **`demoMode`:** usado apenas no `/design-system`; simula gravação/timer/processamento/inserção localmente sem `getUserMedia`, `MediaRecorder` ou `fetch`; reaproveita consentimento/estados/inserção.
- **Campos integrados (9 em 8 arquivos):** pergunta do Assistente; solicitação de Comunicado (novo e nova versão) e corpo do Comunicado; deliberações e notas do formulário de Ata; corpo da Ata; descrição de Tarefa; descrição de Documento (≤500 via `Controller`). Campos de uma linha/sensíveis/estruturados (títulos, datas, selects, buscas, pautas, participantes etc.) seguem sem `VoiceInput`.

## 4. Verificações reais

- **`npm run format:check`:** sucesso.
- **`npm run lint`:** sucesso (0 erros/warnings).
- **`npm run typecheck`:** sucesso.
- **`npm run test:unit`:** **83 arquivos, 537 testes aprovados** (81/525 anteriores + 2 novos arquivos/12 novos testes e atualização do teste da página `/design-system`). Cobertura RTL: consentimento/aceite/cancelar, gravação/transcrição/múltiplas gravações sem auto-submit, cursor/maxLength/truncamento, cancelar sem envio, permissão negada, navegador sem suporte, erro do servidor com retry, auto-stop de 2 min, `demoMode` sem rede/microfone, integração nos 9 campos e ausência em campos não elegíveis.
- **`npm run build`:** sucesso; `/design-system` compilado com demo; demais rotas preservadas.
- **Regressão:** testes existentes de formulários (Assistente, Comunicados, Atas, Tarefas, Documentos) permanecem aprovados; digitação/submit atuais preservados.
- **Sem novas dependências** (`package.json` inalterado).

## 5. Limitações e pendências

- E3: E2E/Playwright com `MediaRecorder`/`getUserMedia`/endpoint interceptados, validação SQL/observabilidade final, README, relatório consolidado, deploy Vercel e validações de produção (incluindo `POST /api/transcriptions` sem sessão).
- Sem `OPENAI_API_KEY` local: transcrição real e compatibilidade Safari/iOS serão validadas pelo PO em produção/homologação; testes usam mocks.
- `PL-09` (LGPD/DPA/retenção) permanece no parking lot antes de produção com dados reais.
- Nenhum item fora de D-62 a D-70 foi implementado; banco/RLS/auth não foram alterados nesta entrega.
