# Requisitos — Incremento 6: Entrada por Voz (Ditado) em Campos de Texto

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Incremento:** 6 — Entrada por voz (ditado) transversal em campos de texto livre (PL-14 — incremento transversal priorizado pelo PO após os Incrementos 1–5)
**PRD de referência:** `docs/product/PRD_SINDICO_ASSISTENTE_IA.md` — v1.0 — §6 (desempenho, LGPD, observabilidade), §7 (API de modelos de IA), §11 (governança da IA), §16 (pontos pendentes)
**Origem:** avaliação do PO em 30/12/2026 (Opção A — incremento transversal posterior ao Incremento 5), registrada como **PL-14** em `workspace/backlog/PARKING_LOT.md`
**Incrementos anteriores:** 1 (Fundação), 2 (Gestão Documental), 3 (Assistente IA/RAG), 4 (Comunicados) e 5 (Atas e Tarefas) aprovados, entregues e em produção; Design System (ADR-015) aplicado
**Versão deste documento:** 1.0
**Data:** 30/12/2026
**Responsável:** Product Manager
**Status:** ✅ **APPROVED** — aprovado pelo Product Owner em 30/12/2026 (D-62 a D-70 aprovadas conforme recomendação; registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`)

> **Aviso:** este documento deriva do PRD, das decisões aprovadas (D-01 a D-70; ADRs 001–019) e do alinhamento registrado em PL-14. As decisões **D-62 a D-70 foram aprovadas explicitamente pelo Product Owner em 30/12/2026** (manifestação: “aprovado”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`. O início da implementação permanece condicionado ao planejamento técnico do Engineer e à autorização explícita do Product Owner (PRD §15; `engineer.md` §3).

---

## 1. Objetivo e escopo

### 1.1 Objetivo
Permitir que o síndico **dite texto por voz** nos campos de **texto livre multilinha** da plataforma (onde hoje há digitação livre), com transcrição automática em pt-BR via OpenAI, inserida no campo de forma **editável** e **sem envio automático**, preservando privacidade (áudio não armazenado), segurança multi-tenant, limites/consumo e acessibilidade do design system.

### 1.2 Dentro do escopo
- Componente reutilizável **`VoiceInput`** (botão de microfone integrado ao campo) com estados acessíveis (ocioso, gravando com timer e cancelar, processando, erro, concluído).
- Captura de áudio no navegador (`MediaRecorder`, formatos suportados pelos browsers modernos; fallback/compatibilidade) com duração máxima por gravação e cancelamento.
- Endpoint **server-side autenticado** que valida sessão/tenant/limites, recebe o áudio em memória, chama a **API de transcrição da OpenAI** (provedor já aprovado em D-15; SDK `openai` já instalado) em pt-BR e devolve o texto; **áudio e transcrição não são persistidos** no servidor.
- Inserção do texto transcrito no campo (editável; sem auto-submit), respeitando limites do campo.
- Limites de uso e registro de consumo em `ai_usage` (`kind='transcription'`), sem conteúdo.
- Aviso/consentimento LGPD para uso do microfone e envio do áudio à OpenAI; transparência de IA.
- Aplicação do componente nos **campos de texto livre** existentes (ver levantamento na seção 2).
- Testes unitários/componentes/SQL/E2E (com mocks de mídia/transcrição) e homologação; deploy.

### 1.3 Fora do escopo deste incremento
- Transcrição em tempo real/streaming; wake word; comandos por voz/ações; gravação em segundo plano.
- Armazenamento/histórico de áudios ou transcrições no servidor; diarização (separação de falantes); tradução.
- Aplicação em campos **não elegíveis** (senha, e-mail, OTP, datas, selects, filtros/buscas, números, títulos/campos de uma linha, listas estruturadas como pautas/participantes).
- Voz em app nativo, chamadas/telefonia, WhatsApp/n8n (Fase 6).
- Novas funcionalidades de negócio ou mudanças nos fluxos existentes (a voz é apenas uma forma alternativa de preencher o mesmo campo).
- Política formal LGPD/DPA (PL-09) — permanece pendência antes de produção com dados reais.

---

## 2. Levantamento dos campos de texto livre existentes (elegíveis)
Levantamento no repositório (30/12/2026) — `Textarea` em uso:
| Tela/fluxo | Campo | Elegível |
|---|---|---|
| Assistente IA (`assistant-panel`) | Pergunta ao assistente | ✅ |
| Comunicados — solicitação (`announcement-request-form`) | Solicitação em linguagem natural | ✅ |
| Comunicados — nova versão (`new-version-sheet`) | Solicitação/ajuste para nova versão | ✅ |
| Comunicados — editor (`announcement-editor`) | Corpo do comunicado | ✅ |
| Atas — formulário (`minute-form`) | Notas/informações da reunião; deliberações/decisões | ✅ |
| Atas — editor (`minute-editor`) | Corpo da ata | ✅ |
| Tarefas (`task-form`) | Descrição | ✅ |
| Documentos (`document-upload-form`) | Descrição | ✅ |
| Demais campos (senha, e-mail, OTP, datas, selects, buscas, títulos, números, pautas/participantes) | — | ❌ |

Regra geral: **todo campo de texto livre multilinha** é elegível; campos sensíveis/estruturados/curtos **não**. Novos textareas seguem o padrão do design system.

---

## 3. Decisões aprovadas pelo Product Owner (D-62 a D-70)

> As decisões **D-62 a D-70 foram aprovadas explicitamente pelo Product Owner em 30/12/2026** (manifestação: “aprovado”), conforme registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`. Classificação: **A** = produto (PO); **B** = técnica (Engineer propõe, PO valida).

| ID | Tema | Proposta | Class. |
|---|---|---|---|
| **D-62** | Campos elegíveis | Aplicar voz **somente em campos de texto livre multilinha**: pergunta do Assistente; solicitação de Comunicado (novo + nova versão) e corpo do Comunicado; notas/deliberações e corpo da Ata; descrição de Tarefa; descrição de Documento. **Não aplicar** em senha, e-mail, OTP, datas, selects, filtros/buscas, números, títulos/campos de uma linha e listas estruturadas (pautas/participantes). Digitação permanece sempre disponível. | A |
| **D-63** | Componente `VoiceInput` (UX) | Botão de microfone integrado ao campo (ícone acessível com `aria-label`/tooltip e estados claros): ocioso → **gravando** (timer + botão cancelar) → **processando** → inserção do texto no campo (no cursor/append) → estado de erro com nova tentativa. **Não envia o formulário automaticamente** (usuário revisa/edita). Limite de **2 minutos por gravação** (para e transcreve ao atingir; aviso). Cancelar descarta a gravação. Permissão de microfone negada ou browser sem suporte → mensagem clara e campo continua digitável. Mobile-first, alvos ≥44px, WCAG/ADR-015. | A/B |
| **D-64** | Provedor/modelo de transcrição | **OpenAI** (D-15), SDK `openai` já instalado; modelo padrão **`gpt-4o-mini-transcribe`** configurável por env `OPENAI_TRANSCRIBE_MODEL` (alternativa `whisper-1`); `language='pt'` (pt-BR), sem prompt customizado; sem fallback (D-23); timeouts/retry e erros controlados alinhados ao assistente. | A/B |
| **D-65** | Endpoint, segurança e privacidade do áudio | Rota **server-side autenticada** (valida sessão/tenant/limites) recebe o áudio (multipart) e valida: MIME whitelist (`webm`, `ogg`, `mp4`, `m4a`, `mpeg`, `wav`) e tamanho **≤10 MB** (≈2 min). **Áudio processado em memória e descartado** — nunca gravado em Storage/banco/disco/log/audit; resposta contém apenas o texto transcrito; transcrição não é persistida no servidor. Erros amigáveis em pt-BR; auditoria de aplicação sem conteúdo (`ai.provider_failed`, `ai.usage_limit_exceeded`, `security.access_denied`). | B |
| **D-66** | Limites e consumo | Registrar em `ai_usage` com **`kind='transcription'`** (`accepted|success|error|timeout`), provider/model, duração do áudio (`duration_ms`) e tokens de áudio quando disponíveis — **sem conteúdo**. Limites configuráveis por env (defaults no código): **20 transcrições/hora/usuário** e **300 minutos/mês por organização**; falhas/timeout contam como no padrão existente; bloqueio antes do provedor com mensagem pt-BR; custo estimado baixo (~US$ 0,006/min) dentro do teto de US$ 50/mês da OpenAI. | A/B |
| **D-67** | LGPD e consentimento | Aviso visível junto ao botão (“O áudio é enviado para transcrição e não é armazenado”); **consentimento no primeiro uso por navegador** (diálogo/aceite obrigatório, persistido localmente; sem dado pessoal no servidor); áudio usado somente para transcrição; transcrição não gravada em logs/auditoria; transparência de IA; DPA/política formal (PL-09) antes de produção com dados reais. | A |
| **D-68** | Comportamento do texto/edição | Texto transcrito é inserido **editável** no campo (append no cursor/fim), sem tradução nem alterações além da transcrição; múltiplas gravações permitidas; se o campo atingir o `maxLength`, insere o que couber e avisa; transcrição vazia/inaudível → mensagem amigável com nova tentativa; idioma pt-BR. | A/B |
| **D-69** | Fora de escopo confirmado | Sem streaming/tempo real, wake word, comandos por voz, gravação em background, armazenamento/histórico de áudio, diarização, tradução, voz em campos não elegíveis, app nativo, telefonia, WhatsApp/n8n. **Sem novas dependências de UI** (`MediaRecorder` nativo + ícone do lucide). | A |
| **D-70** | Testes, observabilidade e QA | Unitários com mocks (validação, endpoint/limites/segurança, builder do provider sem chamadas reais); RTL do `VoiceInput` (estados, permissão negada, sem suporte, acessibilidade, inserção/limite do campo); integração SQL via MCP (RLS/RPCs de limite, `ai_usage`/auditoria sem conteúdo, matriz T6, rollback); E2E/Playwright com `MediaRecorder`/transcrição simulados (sem rede real); verificação de ausência de chamadas em campos não elegíveis e de ausência de persistência de áudio; README/env vars (nomes apenas); relatório de homologação; **validação real da transcrição em produção pelo PO**. | B |

> **Decisões já aprovadas que valem aqui:** D-01 a D-61; ADR-008 (banco via MCP `supabase-conda`/`supabase-condo`), ADR-009/015 (UI/UX e design system), D-15 (OpenAI), D-23 (sem fallback), D-36/D-38 (falha controlada), D-41/D-61 (escopos fechados).

---

## 4. Requisitos funcionais (RF)

| ID | Requisito funcional | Decisões | Prior. |
|---|---|---|---|
| RF-01 | Exibir componente de ditado (`VoiceInput`) nos campos de texto livre elegíveis, preservando a digitação normal e o comportamento atual do formulário. | D-62, D-63 | Must |
| RF-02 | Gravar áudio do microfone no navegador (`MediaRecorder`), com timer, cancelar, limite de 2 minutos e permissão de microfone tratada (negada/sem suporte → mensagem clara). | D-63 | Must |
| RF-03 | Enviar o áudio a um endpoint autenticado que valide sessão/tenant/limites/tamanho/MIME e transcreva via OpenAI em pt-BR. | D-64, D-65 | Must |
| RF-04 | Inserir o texto transcrito no campo de forma editável (sem envio automático), respeitando o limite do campo; permitir múltiplas gravações. | D-68 | Must |
| RF-05 | Exibir estados acessíveis: ocioso, gravando, processando, erro (com nova tentativa) e sucesso; mensagens em pt-BR. | D-63 | Must |
| RF-06 | Garantir que o áudio não seja armazenado (nem em Storage/banco/disco/logs) e que a resposta contenha apenas o texto; não persistir transcrição no servidor. | D-65, D-67 | Must |
| RF-07 | Exibir aviso de privacidade/consentimento no primeiro uso por navegador; registrar consentimento localmente; permitir uso apenas após aceite. | D-67 | Must |
| RF-08 | Aplicar limites de transcrição (20/h/usuário; 300 min/mês/org, configuráveis) e registrar consumo em `ai_usage` (`kind='transcription'`) sem conteúdo. | D-66 | Must |
| RF-09 | Tratar erros do provedor/timeout/limite/áudio inválido com mensagem amigável, sem perder o texto já digitado no campo. | D-64, D-65 | Must |
| RF-10 | Registrar auditoria de aplicação sem conteúdo para falhas/limites/acessos negados; não gravar áudio/transcrição em logs. | D-65 | Must |
| RF-11 | Manter isolamento multi-tenant e autorização no endpoint (usuário autenticado; organização/condomínio validados quando aplicável; cross-tenant negado). | D-65 | Must |
| RF-12 | Documentar no design system (`docs/design/DESIGN_SYSTEM.md`) e no `/design-system` o componente `VoiceInput` (uso, estados, acessibilidade, campos elegíveis). | D-63 | Should |
| RF-13 | Registrar uso de transcrição (indicador/consumo) no padrão existente do painel quando disponível. | D-66 | Could |

---

## 5. Requisitos não funcionais (RNF)

| ID | Categoria | Requisito | Prior. |
|---|---|---|---|
| RNF-01 | Segurança/isolamento | Endpoint autenticado; validação de sessão/tenant; limites; validação de MIME/tamanho; sem persistência de áudio; sem exposição de segredos (chave OpenAI só no servidor). | Must |
| RNF-02 | Privacidade/LGPD | Aviso e consentimento; áudio descartado após transcrição; sem log/auditoria de conteúdo; transparência de IA; PL-09 antes de produção com dados reais. | Must |
| RNF-03 | Desempenho/responsividade | Gravação fluida no mobile; processamento com feedback; timeout/retry; UI responsiva (ADR-015). | Must |
| RNF-04 | Erros/disponibilidade | Falha/timeout/limite/áudio inválido tratados sem perder o texto; sem fallback automático. | Must |
| RNF-05 | Escalabilidade/desacoplamento | Reusar camada OpenAI e padrões de `ai_usage`/limites/RPCs existentes; transcrição desacoplada da UI. | Must |
| RNF-06 | Observabilidade | `ai_usage` (`transcription`, sem conteúdo), logs sem áudio/texto, auditoria de falhas/limites, Sentry quando configurado. | Must |
| RNF-07 | Acessibilidade/UI/UX | Estados acessíveis (`aria-live`, foco, labels), alvos ≥44px, compatível com teclado, mensagens claras, digitação sempre possível. | Must |
| RNF-08 | Compatibilidade | Suporte aos browsers modernos (Chrome/Android, Safari/iOS via `MediaRecorder`); fallback informativo quando indisponível. | Must |

---

## 6. Histórias de usuário e critérios de aceite (Gherkin)

> Critérios aprovados (D-62 a D-70 aprovadas pelo PO em 30/12/2026).

### US-01 — Ditar texto em um campo elegível
**Como** síndico autenticado, **quero** ditar em vez de digitar em campos de texto livre, **para** ganhar tempo e conforto no celular e no desktop.
- RF-01..RF-05 · D-62, D-63, D-64, D-68 · Must
```gherkin
Cenário: Ditado com sucesso
  Dado que estou em um campo de texto livre elegível (ex.: pergunta do Assistente, notas da Ata, descrição de Tarefa)
  Quando inicio a gravação, falo e paro
  Então o sistema envia o áudio ao endpoint autenticado e obtém a transcrição em pt-BR
  E insere o texto no campo de forma editável, sem enviar o formulário
  E o texto já existente é preservado

Cenário: Cancelar gravação
  Dado que estou gravando
  Quando cancelo
  Então a gravação é descartada e nada é enviado ou inserido no campo

Cenário: Limite de duração/campo
  Dado que gravo até 2 minutos ou o campo atinge o limite de caracteres
  Então a gravação para/insere o que couber e o sistema informa claramente ao usuário
```

### US-02 — Privacidade e consentimento
- RF-06, RF-07, RF-10 · D-65, D-67 · Must
```gherkin
Cenário: Primeiro uso no navegador
  Dado que nunca usei o ditado neste navegador
  Quando aciono o microfone
  Então vejo o aviso de que o áudio é enviado para transcrição e não é armazenado
  E só continuo após aceitar o consentimento

Cenário: Áudio não armazenado
  Dado que concluo uma transcrição
  Então o áudio não é gravado em Storage, banco, disco, log ou auditoria
  E apenas o texto transcrito é devolvido ao campo
```

### US-03 — Limites, erros e indisponibilidade
- RF-05, RF-08, RF-09, RF-11 · D-64, D-65, D-66 · Must
```gherkin
Cenário: Limite atingido
  Dado que atingi o limite de transcrições/minutos do período
  Quando tento transcrever
  Então vejo mensagem clara em pt-BR e nenhuma chamada ao provedor é feita

Cenário: Falha do provedor/timeout/áudio inválido
  Dado que o provedor falha ou o áudio é inválido/inaudível
  Quando paro a gravação
  Então vejo mensagem amigável com opção de tentar novamente
  E o texto já digitado no campo é preservado

Cenário: Permissão negada ou browser sem suporte
  Dado que nego a permissão de microfone ou o browser não suporta MediaRecorder
  Quando tento usar o ditado
  Então vejo mensagem clara e o campo continua digitável
```

### US-04 — Campos não elegíveis permanecem sem ditado
- RF-01 · D-62, D-69 · Must
```gherkin
Cenário: Campo sensível/estruturado
  Dado um campo de senha, e-mail, OTP, data, select, busca, número ou título de uma linha
  Então o botão de ditado não é exibido/ habilitado nesse campo
```

---

## 7. Regras de negócio

| ID | Regra | Decisão |
|---|---|---|
| RN-01 | Ditado disponível apenas em campos de texto livre multilinha; campos sensíveis/estruturados/curtos não têm ditado. | D-62 |
| RN-02 | A transcrição é inserida como texto editável e **nunca** dispara envio/salvamento automático. | D-63, D-68 |
| RN-03 | Áudio nunca é armazenado; transcrição não é persistida no servidor; sem conteúdo em logs/auditoria/`ai_usage`. | D-65, D-67 |
| RN-04 | Uso do microfone exige consentimento no primeiro uso por navegador. | D-67 |
| RN-05 | Limites 20/h/usuário e 300 min/mês/org (configuráveis) aplicados antes do provedor; falhas/timeout contam. | D-66 |
| RN-06 | Provedor OpenAI; idioma pt-BR; sem fallback; falha controlada e texto do campo preservado. | D-64 |
| RN-07 | Autenticação/isolamento multi-tenant no endpoint; cross-tenant negado e auditado. | D-65 |
| RN-08 | Servidor valida MIME/tamanho (≤10 MB) e limite de duração (≈2 min). | D-65 |

---

## 8. Tratamento de erros e exceções

| ID | Cenário | Comportamento | Prior. |
|---|---|---|---|
| ER-01 | Microfone negado/indisponível | Mensagem clara; digitação continua; sem chamada ao servidor | Must |
| ER-02 | Browser sem suporte a `MediaRecorder` | Ocultar/desabilitar com explicação; digitação continua | Must |
| ER-03 | Áudio vazio/curto/inaudível ou transcrição vazia | Mensagem amigável + nova tentativa; nada inserido | Must |
| ER-04 | MIME/tamanho/tempo inválidos | Rejeitar no cliente e no servidor com mensagem clara; nada persistido | Must |
| ER-05 | Provedor indisponível/timeout | Mensagem amigável, texto do campo preservado, retry; sem fallback; registrar falha | Must |
| ER-06 | Limite excedido | Mensagem com período do limite; sem chamada ao provedor | Must |
| ER-07 | Sessão inválida | Redirecionar para login; nenhum dado exposto | Must |
| ER-08 | Acesso cross-tenant/negado | Mensagem genérica + `security.access_denied` | Must |
| ER-09 | Campo atinge `maxLength` | Inserir o que couber e avisar | Must |
| ER-10 | Consentimento não aceito | Não iniciar gravação; reexibir aviso | Must |

---

## 9. Dependências

| ID | Dependência | Situação |
|---|---|---|
| DEP-01 | Incrementos 1–5 e Design System entregues em produção | ✅ |
| DEP-02 | OpenAI + `OPENAI_API_KEY` na Vercel (D-15) e SDK `openai` instalado (suporta transcrição de áudio) | ✅ reutilizar |
| DEP-03 | Padrões de `ai_usage`/RPCs de limite/auditoria (Incrementos 3–5) | ✅ reutilizar/estender aditivamente |
| DEP-04 | Aprovação de D-62 a D-70 pelo PO | **Pendente** |
| DEP-05 | Migração(ões) aditivas via MCP `supabase-condo` (ADR-008) para `ai_usage.kind='transcription'` e RPCs de limite/resumo de minutos | Planejamento técnico |
| DEP-06 | Nova variável opcional `OPENAI_TRANSCRIBE_MODEL` (default no código) e limites `TRANSCRIPTION_*` (opcional; defaults no código) | Planejamento/Vercel opcional |
| DEP-07 | PL-09 (LGPD/DPA) antes de produção com dados reais | Adiado (parking lot) |

---

## 10. Riscos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| R6-01 | Exposição indevida de áudio (dado pessoal) | Alto | Não persistir áudio/transcrição; sem logs de conteúdo; TLS; endpoint autenticado; consentimento/aviso; PL-09/DPA |
| R6-02 | Transcrição equivocada/ruído prejudicar conteúdo salvo | Médio | Texto editável, sem auto-submit; usuário revisa; mensagem para áudio inaudível |
| R6-03 | Abuso/custo de transcrição | Médio | Limites D-66 + `ai_usage` + teto US$ 50/mês da OpenAI |
| R6-04 | Incompatibilidade de browser/codec (iOS) | Médio | Testes de compatibilidade, fallback informativo, digitação sempre disponível |
| R6-05 | Prompt injection/instruções faladas inseridas em campos de IA | Médio | Texto transcrito tratado como entrada comum; guardrails existentes dos fluxos de IA |
| R6-06 | Vazamento cross-tenant/abuso do endpoint | Crítico | Autenticação, validação de tenant, limite, auditoria; testes T6 |
| R6-07 | Regressão em formulários ao adicionar o botão | Médio | Componente isolado, testes RTL/E2E, envio manual preservado |

---

## 11. Priorização MoSCoW

**Must:** RF-01 a RF-11; RNF-01 a RNF-08; US-01 a US-04; ER-01 a ER-10.
**Should:** RF-12 documentação no design system; mensagens de dica/atalho.
**Could:** RF-13 indicador de consumo de transcrição; atalho de teclado; pré-visualização antes de inserir.
**Won't:** streaming/tempo real; wake word; comandos por voz; gravação em background; armazenamento/histórico de áudio; diarização; tradução; voz em campos não elegíveis; app nativo/telefonia; WhatsApp/n8n; white-label.

---

## 12. Validação e próximos passos

1. ✅ Concluído — Product Owner aprovou **D-62 a D-70** em 30/12/2026 (“aprovado”), com registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`.
2. ✅ Concluído — este documento é a **v1.0 APPROVED**; **PL-14** no parking lot atualizado para “em andamento”.
3. Engineer elabora o **planejamento técnico do Incremento 6** (componente `VoiceInput`, endpoint de transcrição, validação de mídia/limites, integração OpenAI transcription, migração aditiva `ai_usage`/RPCs, testes/matriz T6, documentação no design system) + ADRs (numeração a partir de ADR-020).
4. Implementação somente após validação do plano e autorização explícita do PO, em entregas pequenas com PR e deploy.
5. Itens adiados permanecem em `workspace/backlog/PARKING_LOT.md`.

---

## 13. Histórico de versões

| Versão | Data | Autor | Descrição |
|---|---|---|---|
| 0.1 | 30/12/2026 | Product Manager | Rascunho inicial do Incremento 6 (Entrada por Voz — PL-14) a partir da avaliação aprovada pelo PO (Opção A); decisões D-62 a D-70 propostas e marcadas como pendentes |
| 1.0 | 30/12/2026 | Product Manager | Aprovado pelo Product Owner em 30/12/2026 (“aprovado”); D-62 a D-70 aprovadas conforme recomendação (registro em `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ_v1.0.md`) |
