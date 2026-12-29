import "server-only";

import { redactString } from "@/lib/sentry-scrub";

/**
 * Logger estruturado (server-only) — uma linha JSON por evento no stdout/stderr.
 *
 * Regras:
 * - Nunca registrar senhas, tokens, cookies, links de e-mail, e-mails ou PII desnecessária.
 * - Apenas campos conhecidos (allowlist) são serializados; propriedades extras são ignoradas.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogFields {
  requestId?: string;
  route?: string;
  action?: string;
  userId?: string;
  organizationId?: string;
  condominiumId?: string;
  documentId?: string;
  conversationId?: string;
  durationMs?: number;
  downloadMs?: number;
  extractMs?: number;
  chunkMs?: number;
  embedMs?: number;
  saveMs?: number;
  chunkCount?: number;
  errorCode?: string;
  errorName?: string;
  errorMessage?: string;
}

export interface LogRecord extends LogFields {
  timestamp: string;
  level: LogLevel;
  event: string;
}

const ALLOWED_FIELDS: ReadonlyArray<keyof LogFields> = [
  "requestId",
  "route",
  "action",
  "userId",
  "organizationId",
  "condominiumId",
  "documentId",
  "conversationId",
  "durationMs",
  "downloadMs",
  "extractMs",
  "chunkMs",
  "embedMs",
  "saveMs",
  "chunkCount",
  "errorCode",
  "errorName",
  "errorMessage",
];

function buildRecord(level: LogLevel, event: string, fields: LogFields = {}): LogRecord {
  const record: LogRecord = {
    timestamp: new Date().toISOString(),
    level,
    event,
  };

  for (const key of ALLOWED_FIELDS) {
    const value = fields[key];
    if (value !== undefined) {
      // Mensagens de erro internas podem conter e-mail/token; redige antes de logar.
      const safeValue =
        key === "errorMessage" && typeof value === "string" ? redactString(value) : value;
      // Atribuição por índice preserva apenas a allowlist definida acima.
      (record as unknown as Record<string, unknown>)[key] = safeValue;
    }
  }

  return record;
}

function write(level: LogLevel, event: string, fields?: LogFields) {
  const line = JSON.stringify(buildRecord(level, event, fields));

  switch (level) {
    case "error":
      console.error(line);
      break;
    case "warn":
      console.warn(line);
      break;
    case "debug":
      console.debug(line);
      break;
    default:
      console.info(line);
      break;
  }
}

export const logger = {
  debug: (event: string, fields?: LogFields) => write("debug", event, fields),
  info: (event: string, fields?: LogFields) => write("info", event, fields),
  warn: (event: string, fields?: LogFields) => write("warn", event, fields),
  error: (event: string, fields?: LogFields) => write("error", event, fields),
};

/**
 * Extrai somente nome/código/mensagem de um erro para registro interno,
 * sem stack trace nem dados sensíveis.
 */
export function describeError(error: unknown): Pick<LogFields, "errorName" | "errorMessage"> {
  if (error instanceof Error) {
    return { errorName: error.name, errorMessage: error.message };
  }

  return { errorName: "UnknownError" };
}
