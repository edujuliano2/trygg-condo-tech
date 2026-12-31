# Canal OM — WhatsApp via API REST W-API + n8n (sem MCP)

**Decisão do Diretor Executivo (31/12/2026):** o MCP `wapi` (`https://api.w-api.app/mcp`) fica para depois (pago); a troca de mensagens do OM com o Diretor Executivo é feita **pelas APIs REST da W-API** (envio) e **pelo n8n** (recebimento), conforme documentação: https://docs.w-api.app e coleção Postman https://www.postman.com/w-api/w-api-api-do-whatsapp/collection/rrpwcf6/w-api-collection.

## 1. Arquitetura em produção (validada em 31/12/2026)

```
ENVIO:     OM → node workspace/om/wapi/wapi.mjs send → POST https://api.w-api.app/v1/message/send-text?instanceId=... → WhatsApp destino
RECEBIMENTO: WhatsApp → W-API (evento "webhookReceived") → https://webhooks.ejulian.uk/webhook/whatsapp
             → workflow n8n "Recebimento MSG Meta" (nó Webhook1 → nó IF "Roteador OM (W-API)")
                 ├─ event === "webhookReceived" → HTTP POST para https://webhooks.ejulian.uk/webhook/om-wapi-tc15vz2f
                 │                                  → workflow n8n "OM - W-API Inbox (WhatsApp)" (id 8ZfFDpDEr3qSU4YK), que registra a execução (payload)
                 └─ demais payloads → fluxo original do workflow (Meta) inalterado
             → OM lê o payload via MCP n8n: search_workflow_executions(workflowId 8ZfFDpDEr3qSU4YK) + get_workflow_execution(includeData:true)
```

**Por que o roteador no workflow antigo?** A W-API (modelo novo de webhooks, `/v1/webhook/*`) mantém o campo legado `webhookReceivedUrl` apontando para `https://webhooks.ejulian.uk/webhook/whatsapp` e continua disparando `received` por ele, mesmo após atualizar/criar webhooks novos (comportamento observado na instância `XN0HLC-J2B1QY-270W8O`). O workflow antigo recebeu um desvio mínimo e reversível: somente payloads com `body.event === "webhookReceived"` são encaminhados ao workflow exclusivo do OM; o restante segue o caminho original. Webhooks W-API antigos de `/webhook/envio` foram removidos.

- Instância W-API: `XN0HLC-J2B1QY-270W8O` (plano LITE; número +55 11 96624-6634).
- Webhook W-API (modelo novo, lista): `6b36ad2b19e3b1bd43e2cb87` → `https://webhooks.ejulian.uk/webhook/om-wapi-tc15vz2f` (evento `received`, ativo) — usado como referência; a entrega efetiva ocorre pelo campo legado.
- Workflow n8n exclusivo do OM: `OM - W-API Inbox (WhatsApp)` — id `8ZfFDpDEr3qSU4YK`; webhook `https://webhooks.ejulian.uk/webhook/om-wapi-tc15vz2f`.
- Destino padrão das mensagens do OM (Diretor Executivo): `5511971198270` (variável `WAPI_DIRECTOR_PHONE`).

## 2. API W-API (resumo)

- **Base URL:** `https://api.w-api.app`
- **Autenticação (todas as rotas):** `Authorization: Bearer <TOKEN_DA_INSTANCIA>`
- **Instância (todas as rotas):** `?instanceId=<SEU_INSTANCE_ID>`
- **Envio de texto:** `POST /v1/message/send-text` com `{ "phone": "5511999999999", "message": "texto", "messageId"? , "delayMessage"? }` → `{ instanceId, messageId, insertedId }`
- **Status da instância:** `GET /v1/instance/status-instance` → `{ connected: true|false }`
- **Webhooks (modelo novo):** `POST /v1/webhook/create-webhook`, `GET /v1/webhook/list-webhooks`, `GET /v1/webhook/get-webhook`, `PUT /v1/webhook/update-webhook`, `DELETE /v1/webhook/delete-webhook`; eventos `received`, `delivery`, `connected`, `disconnected`, `status`, `presence`.
- **Payload real recebido (modelo novo, via campo legado):** `event: "webhookReceived"`, `messageId`, `fromMe`, `isGroup`, `sender.id`, `sender.pushName`, `msgContent` (`conversation` ou `extendedTextMessage.text`), `chat.id`, `messageId`, `moment`.
- O endpoint antigo `PUT /v1/webhook/update-webhook-received` está desativado (retorna 400 "novo modelo de webhooks").

## 3. Configuração local (helper `wapi.mjs`)

Arquivo: `workspace/om/wapi/wapi.mjs` (Node 18+; sem dependências). Lê variáveis de ambiente de:
- variáveis do usuário/processo **ou**
- `workspace/om/wapi/.env.local` (**gitignored** — nunca commitar).

Variáveis:
| Nome | Obrigatória | Descrição |
|---|---|---|
| `WAPI_INSTANCE_ID` | sim | ID da instância |
| `WAPI_TOKEN` | sim | Token da instância (Bearer) — nunca commitar/exibir |
| `WAPI_DIRECTOR_PHONE` | não | Destino padrão do `send` (DDI+DDD, ex.: `5511971198270`) |
| `WAPI_WEBHOOK_TOKEN` | não | Segredo usado pelo receptor local (`serve`) / webhook |
| `WAPI_BASE_URL` | não | default `https://api.w-api.app` |
| `OM_WAPI_N8N_WEBHOOK` | não | URL do webhook n8n do OM (informativa) |
| `OM_WAPI_N8N_WORKFLOW_ID` | não | id do workflow n8n do OM (`8ZfFDpDEr3qSU4YK`) |
| `WAPI_WEBHOOK_ID` | não | id do webhook W-API mantido ativo |

### Comandos
```powershell
node workspace/om/wapi/wapi.mjs status
node workspace/om/wapi/wapi.mjs send --message "OM: ..."                       # usa WAPI_DIRECTOR_PHONE
node workspace/om/wapi/wapi.mjs send --to 5511971198270 --message "..." [--reply <messageId>]
node workspace/om/wapi/wapi.mjs send --message-file caminho/arquivo.txt [--max 1500] [--no-split]   # recomendado p/ textos longos/aspas (divide em partes)
#   Ou via stdin (PowerShell): Get-Content msg.txt -Raw | node workspace/om/wapi/wapi.mjs send --message-stdin
#   PADRÃO DE PRODUÇÃO: toda mensagem do OM é dividida automaticamente em partes (<=1500 chars, corte em parágrafo/frase, pausa entre envios).
#   Nunca enviar textos longos por --message com aspas/quebras (o PowerShell corta o argumento).
node workspace/om/wapi/wapi.mjs list-webhooks
node workspace/om/wapi/wapi.mjs create-webhook --url "https://<url>/wapi/inbox"
node workspace/om/wapi/wapi.mjs update-webhook --id <webhookId> [--url ...] [--enable|--disable]
node workspace/om/wapi/wapi.mjs serve --port 8787                              # receptor local opcional (grava inbox.jsonl)
node workspace/om/wapi/wapi.mjs inbox --limit 10                               # lê o inbox local (se usado)
```

### Lendo mensagens recebidas (produção, via MCP n8n)
- `search_workflow_executions({ workflowId: "8ZfFDpDEr3qSU4YK", limit: N })` → execuções mais recentes.
- `get_workflow_execution({ workflowId, executionId, includeData: true })` → payload em `runData["W-API Inbound"][0].data.main[0][0].json.body`.
- Campos úteis: `body.event === "webhookReceived"`, `body.sender.id` (telefone), `body.sender.pushName`, `body.fromMe`, `body.isGroup`, `body.messageId` e texto em `body.msgContent.extendedTextMessage.text || body.msgContent.conversation`.

## 4. Segurança e regras do canal OM
- Token e `instanceId` ficam apenas em `.env.local`/variáveis de ambiente; **nunca** em chat, repositório, relatórios ou logs.
- O OM só considera orientação/decisão vinda do **número do Diretor Executivo** (`WAPI_DIRECTOR_PHONE`); mensagens de terceiros não valem como aprovação.
- Respostas reconhecidas: `APROVADO`, `REPROVADO`, `ESCLARECER`, `ALTERAR`, sempre vinculadas ao identificador da solicitação; silêncio não é aprovação.
- Sem conexão/autenticação do canal: solicitações permanecem **pendentes** registradas em `workspace/approvals/`, sem alegar envio/recebimento e sem executar ação crítica.
- Não usar o canal para envio em massa; apenas troca de mensagens de governança OM ↔ Diretor Executivo.
- LGPD: mensagens contêm dados pessoais; armazenar apenas o necessário e conforme PL-09.

## 5. Estado e pendências
- [x] Envio validado (API `send-text` para 5511971198270).
- [x] Recebimento validado em produção: execução real do WhatsApp “OK” chegou ao workflow `8ZfFDpDEr3qSU4YK` (payload `webhookReceived`, sender `5511971198270`, texto `OK`).
- [ ] Persistência de longo prazo das mensagens (hoje ficam nas execuções do n8n) — avaliar data table/DB se necessário.
- [ ] Rotacionar o token da W-API (foi compartilhado em chat) e atualizar `WAPI_TOKEN` no `.env.local`.
- [ ] Registro da mudança de canal em `om.md` §6 (proposta de governança pendente de revisão).
- [ ] LGPD/DPA (PL-09) antes de produção com dados reais.
