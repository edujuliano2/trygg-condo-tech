#!/usr/bin/env node
// Canal OM <-> Diretor Executivo via WhatsApp usando a API REST da W-API (https://docs.w-api.app).
// Sem dependências externas (Node 18+ / fetch global).
//
// Variáveis de ambiente (também lidas de workspace/om/wapi/.env.local, que é gitignored):
//   WAPI_INSTANCE_ID        (obrigatória) ID da instância na W-API (ex.: T34398-VYR3QD-MS29SL)
//   WAPI_TOKEN              (obrigatória) Token da instância (Bearer) - NUNCA commitar/exibir
//   WAPI_DIRECTOR_PHONE     (opcional)    destino padrão (DDI+DDD, ex.: 5511999999999)
//   WAPI_WEBHOOK_TOKEN      (opcional)    segredo do webhook (header X-OM-Webhook-Token e/ou ?token=)
//   WAPI_BASE_URL           (opcional)    default https://api.w-api.app
//
// Uso:
//   node workspace/om/wapi/wapi.mjs status
//   node workspace/om/wapi/wapi.mjs send --to 5511999999999 --message "texto"
//   node workspace/om/wapi/wapi.mjs send --message "texto"          (usa WAPI_DIRECTOR_PHONE)
//   node workspace/om/wapi/wapi.mjs create-webhook --url "https://<publica>/wapi/inbox"
//   node workspace/om/wapi/wapi.mjs list-webhooks
//   node workspace/om/wapi/wapi.mjs update-webhook --id <webhookId> [--url ...] [--disable|--enable]
//   node workspace/om/wapi/wapi.mjs serve --port 8787 [--host 127.0.0.1]
//   node workspace/om/wapi/wapi.mjs inbox --limit 10

import { createServer } from "node:http";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ENV_LOCAL = join(here, ".env.local");
const INBOX_FILE = join(here, "inbox.jsonl");
const WEBHOOK_HEADER = "x-om-webhook-token";

function loadEnvLocal() {
  if (!existsSync(ENV_LOCAL)) return;
  for (const raw of readFileSync(ENV_LOCAL, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnvLocal();

const BASE = (process.env.WAPI_BASE_URL || "https://api.w-api.app").replace(/\/+$/, "");
const INSTANCE = process.env.WAPI_INSTANCE_ID || "";
const TOKEN = process.env.WAPI_TOKEN || "";
const DIRECTOR = process.env.WAPI_DIRECTOR_PHONE || "";
const WEBHOOK_TOKEN = process.env.WAPI_WEBHOOK_TOKEN || "";

function args() {
  const out = { _: [] };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const cur = a[i];
    if (cur.startsWith("--")) {
      const key = cur.slice(2);
      const next = a[i + 1];
      if (next === undefined || next.startsWith("--")) out[key] = true;
      else {
        out[key] = next;
        i++;
      }
    } else out._.push(cur);
  }
  return out;
}

function requireCreds() {
  if (!INSTANCE || !TOKEN) {
    console.error(
      "ERRO: configure WAPI_INSTANCE_ID e WAPI_TOKEN em workspace/om/wapi/.env.local (gitignored) ou nas variáveis de ambiente do usuário. Nunca cole o token em chat/repositório.",
    );
    process.exit(2);
  }
}

function onlyDigits(v) {
  return String(v || "").replace(/\D+/g, "");
}

async function wapi(method, path, body) {
  requireCreds();
  const sep = path.includes("?") ? "&" : "?";
  const url = `${BASE}${path}${sep}instanceId=${encodeURIComponent(INSTANCE)}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail = typeof data === "string" ? data.slice(0, 300) : JSON.stringify(data).slice(0, 300);
    throw new Error(`W-API HTTP ${res.status}: ${detail}`);
  }
  return data;
}

function safeWebhookView(data) {
  try {
    const clone = JSON.parse(JSON.stringify(data));
    const scrub = (obj) => {
      if (!obj || typeof obj !== "object") return;
      for (const k of Object.keys(obj)) {
        if (/secret|token|password|headerValue/i.test(k)) obj[k] = "<oculto>";
        else if (typeof obj[k] === "object") scrub(obj[k]);
      }
    };
    scrub(clone);
    return clone;
  } catch {
    return data;
  }
}

function pickText(obj) {
  if (!obj || typeof obj !== "object") return "";
  const m = obj.message ?? obj;
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.ephemeralMessage?.message?.extendedTextMessage?.text ||
    m.ephemeralMessage?.message?.conversation ||
    obj.text ||
    obj.body ||
    ""
  );
}

async function cmdStatus() {
  const data = await wapi("GET", "/v1/instance/status-instance");
  console.log(JSON.stringify(data));
}

function chunkText(text, max = 1500) {
  const clean = String(text).replace(/\r\n/g, "\n").trim();
  if (clean.length <= max) return [clean];
  const parts = [];
  let rest = clean;
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n\n", max);
    if (cut < max * 0.4) cut = rest.lastIndexOf("\n", max);
    if (cut < max * 0.4) cut = rest.lastIndexOf(". ", max);
    if (cut < max * 0.4) cut = rest.lastIndexOf(" ", max);
    if (cut <= 0) cut = max;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

async function cmdSend(a) {
  const to = onlyDigits(a.to || DIRECTOR);
  let message = typeof a.message === "string" ? a.message : "";
  if (typeof a["message-file"] === "string") {
    message = readFileSync(a["message-file"], "utf8");
  }
  if (a["message-stdin"]) {
    message = readFileSync(0, "utf8");
  }
  if (!to || !message.trim()) {
    console.error("Uso: send --to <phone DDI+DDD> (--message \"texto\" | --message-file <arquivo> | --message-stdin) [--max 1500] [--no-split]");
    process.exit(2);
  }
  const chunks = a["no-split"] ? [message] : chunkText(message, Number(a.max || 1500));
  const results = [];
  for (let i = 0; i < chunks.length; i++) {
    const data = await wapi("POST", "/v1/message/send-text", {
      phone: to,
      message: chunks[i],
      ...(a.reply && i === 0 ? { messageId: String(a.reply) } : {}),
    });
    results.push({ part: i + 1, chars: chunks[i].length, messageId: data?.messageId || null, insertedId: data?.insertedId || null });
    if (i < chunks.length - 1) await new Promise((r) => setTimeout(r, 1200));
  }
  console.log(JSON.stringify({ ok: true, to: to.slice(0, 4) + "***", parts: results.length, results }));
}

async function cmdCreateWebhook(a) {
  const url = typeof a.url === "string" ? a.url : "";
  if (!url) {
    console.error("Uso: create-webhook --url \"https://<url-publica>/wapi/inbox\"");
    process.exit(2);
  }
  const body = {
    url,
    events: ["received"],
    active: true,
  };
  if (WEBHOOK_TOKEN) {
    body.authType = "header";
    body.authConfig = { headerName: "X-OM-Webhook-Token", headerValue: WEBHOOK_TOKEN };
  }
  const data = await wapi("POST", "/v1/webhook/create-webhook", body);
  console.log(JSON.stringify(safeWebhookView(data)));
}

async function cmdListWebhooks() {
  const data = await wapi("GET", "/v1/webhook/list-webhooks");
  console.log(JSON.stringify(safeWebhookView(data)));
}

async function cmdUpdateWebhook(a) {
  const id = typeof a.id === "string" ? a.id : "";
  if (!id) {
    console.error("Uso: update-webhook --id <webhookId> [--url <url>] [--enable|--disable]");
    process.exit(2);
  }
  const body = {};
  if (typeof a.url === "string") body.url = a.url;
  if (a.disable) body.active = false;
  if (a.enable) body.active = true;
  if (a.events) body.events = ["received"];
  const data = await wapi(
    "PUT",
    `/v1/webhook/update-webhook?webhookId=${encodeURIComponent(id)}`,
    body,
  );
  console.log(JSON.stringify(safeWebhookView(data)));
}

function cmdServe(a) {
  const port = Number(a.port || process.env.WAPI_WEBHOOK_PORT || 8787);
  const host = String(a.host || "127.0.0.1");
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.method !== "POST" || url.pathname !== "/wapi/inbox") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "not_found" }));
      return;
    }
    if (WEBHOOK_TOKEN) {
      const query = url.searchParams.get("token");
      const header = req.headers[WEBHOOK_HEADER];
      if (query !== WEBHOOK_TOKEN && header !== WEBHOOK_TOKEN) {
        console.log(JSON.stringify({ at: new Date().toISOString(), unauthorized: true, hasHeader: Boolean(header), headerNames: Object.keys(req.headers).filter((h) => h.startsWith("x-")) }));
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "unauthorized" }));
        return;
      }
    }
    console.log(JSON.stringify({ at: new Date().toISOString(), hit: `${req.method} ${url.pathname}` }));
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 1_000_000) req.destroy();
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(raw || "{}");
        const data = body?.data && typeof body.data === "object" ? body.data : body;
        const event = body.event || body.type || data.event || null;
        const isMessageEvent =
          !event || /received/i.test(String(event)) || event === "message.received";
        const text = pickText(data) || pickText(data.msgContent);
        const fromMe = Boolean(data.fromMe ?? body.fromMe ?? false);
        const phoneRaw =
          data.phone ||
          data.from ||
          data.sender?.id ||
          data.sender?.senderLid ||
          (typeof data.sender === "string" ? data.sender : "") ||
          data.chatId ||
          data.remoteJid ||
          data.chat?.id ||
          "";
        const phone = onlyDigits(String(phoneRaw).split("@")[0]);
        const isGroup =
          Boolean(data.isGroup ?? body.isGroup ?? false) || String(phoneRaw).includes("@g.us");
        const msgId = data.messageId || body.messageId || data.id || null;
        if (isMessageEvent && !fromMe && !isGroup && phone && text) {
          const record = {
            receivedAt: new Date().toISOString(),
            event,
            phone,
            pushName: data.pushName || data.sender?.pushName || body.pushName || null,
            messageId: msgId,
            timestamp: data.timestamp || body.timestamp || null,
            text: String(text).slice(0, 4000),
          };
          appendFileSync(INBOX_FILE, JSON.stringify(record) + "\n", "utf8");
          console.log(JSON.stringify({ stored: true, from: phone.slice(0, 4) + "***" }));
        } else {
          console.log(JSON.stringify({ stored: false, event, reason: "ignored_or_not_message" }));
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "bad_json" }));
      }
    });
  });
  server.listen(port, host, () => {
    console.log(`Webhook local ouvindo em http://${host}:${port}/wapi/inbox (token: ${WEBHOOK_TOKEN ? "exigido via header/query" : "NÃO configurado"})`);
  });
}

function cmdInbox(a) {
  if (!existsSync(INBOX_FILE)) {
    console.log("(inbox vazio)");
    return;
  }
  const limit = Number(a.limit || 10);
  const lines = readFileSync(INBOX_FILE, "utf8").trim().split(/\r?\n/).filter(Boolean);
  for (const line of lines.slice(-limit)) {
    try {
      const r = JSON.parse(line);
      console.log(`[${r.receivedAt}] ${r.phone} (${r.pushName || "-"})${r.messageId ? " id=" + r.messageId : ""}:\n${r.text}\n`);
    } catch {
      /* ignore */
    }
  }
}

const a = args();
const cmd = a._[0];
try {
  if (cmd === "status") await cmdStatus();
  else if (cmd === "send") await cmdSend(a);
  else if (cmd === "create-webhook") await cmdCreateWebhook(a);
  else if (cmd === "list-webhooks") await cmdListWebhooks();
  else if (cmd === "update-webhook") await cmdUpdateWebhook(a);
  else if (cmd === "serve") cmdServe(a);
  else if (cmd === "inbox") cmdInbox(a);
  else {
    console.log(`W-API (canal OM) — comandos:
  status                                                              Verifica se a instância está conectada
  send --to <phone> --message "<texto>" [--reply <messageId>]         Envia mensagem de texto
  create-webhook --url "<url-publica>/wapi/inbox"                     Cria webhook (evento received, auth por header X-OM-Webhook-Token)
  list-webhooks                                                       Lista webhooks da instância
  update-webhook --id <webhookId> [--url ...] [--enable|--disable]    Atualiza webhook
  serve --port 8787 [--host 127.0.0.1]                                Receptor local do webhook (grava inbox.jsonl)
  inbox --limit 10                                                    Lista mensagens recebidas (inbox.jsonl)`);
  }
} catch (e) {
  console.error(String(e?.message || e));
  process.exit(1);
}
