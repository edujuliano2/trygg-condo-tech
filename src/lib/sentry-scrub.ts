/**
 * Scrubbing de PII/segredos para eventos do Sentry (client, server e edge).
 *
 * Regras (ADR-006 / RT-10 / RN-12):
 * - nunca enviar senhas, tokens, cookies, authorization, e-mails ou query strings sensíveis;
 * - manter apenas `user.id` quando disponível (sem e-mail/nome/IP/username);
 * - funções são defensivas: qualquer falha retorna o objeto original sem lançar.
 */

export const REDACTED_VALUE = "[Filtered]";

const SENSITIVE_KEY_PATTERN =
  /pass(word|wd)?|senha|token|secret|authorization|cookie|api[-_]?key|apikey|service[-_]?role|jwt|session|otp|recovery|confirmation|credential|e-?mail/i;

const SENSITIVE_QUERY_KEY_PATTERN =
  /^(?:access_?token|refresh_?token|id_?token|token|code|email|e-?mail|password|senha|secret|key|apikey|session|otp|auth|jwt|recovery|confirmation|challenge)$/i;

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const QUERY_SECRET_PATTERN =
  /([?&](?:access_?token|refresh_?token|id_?token|token|code|email|e-?mail|password|senha|secret|key|apikey|session|otp|auth|jwt|recovery|confirmation|challenge)=)[^&#\s]*/gi;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Remove e-mails, JWTs, tokens Bearer e parâmetros sensíveis de query string
 * de um texto livre.
 */
export function redactString(value: string): string {
  try {
    return value
      .replace(EMAIL_PATTERN, REDACTED_VALUE)
      .replace(JWT_PATTERN, REDACTED_VALUE)
      .replace(BEARER_PATTERN, `Bearer ${REDACTED_VALUE}`)
      .replace(QUERY_SECRET_PATTERN, `$1${REDACTED_VALUE}`);
  } catch {
    return REDACTED_VALUE;
  }
}

function scrubValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (depth > 8) {
    return "[MaxDepth]";
  }

  if (typeof value === "string") {
    return redactString(value);
  }

  if (value === null || typeof value !== "object") {
    return value;
  }

  if (seen.has(value)) {
    return "[Circular]";
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1, seen));
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
      stack: value.stack ? redactString(value.stack) : undefined,
    };
  }

  const result: Record<string, unknown> = {};

  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = REDACTED_VALUE;
    } else {
      result[key] = scrubValue(item, depth + 1, seen);
    }
  }

  return result;
}

function scrubQuery(query: unknown): unknown {
  if (typeof query === "string") {
    return redactString(query);
  }

  if (isRecord(query)) {
    const result: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(query)) {
      result[key] = SENSITIVE_QUERY_KEY_PATTERN.test(key)
        ? REDACTED_VALUE
        : scrubValue(value, 0, new WeakSet());
    }

    return result;
  }

  return query;
}

function scrubRequest(request: unknown): unknown {
  if (!isRecord(request)) {
    return request;
  }

  const result: Record<string, unknown> = { ...request };

  if (typeof result.url === "string") {
    result.url = redactString(result.url);
  }

  if ("query_string" in result) {
    result.query_string = scrubQuery(result.query_string);
  }

  if (isRecord(result.headers)) {
    const headers: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(result.headers)) {
      if (key.toLowerCase() === "authorization" || key.toLowerCase() === "proxy-authorization") {
        headers[key] = REDACTED_VALUE;
      } else if (key.toLowerCase() === "cookie" || key.toLowerCase() === "set-cookie") {
        headers[key] = REDACTED_VALUE;
      } else {
        headers[key] = scrubValue(value, 0, new WeakSet());
      }
    }

    result.headers = headers;
  }

  if (isRecord(result.cookies)) {
    const cookies: Record<string, unknown> = {};
    for (const key of Object.keys(result.cookies)) {
      cookies[key] = REDACTED_VALUE;
    }
    result.cookies = cookies;
  }

  if ("data" in result) {
    result.data = scrubValue(result.data, 0, new WeakSet());
  }

  return result;
}

function scrubUser(user: unknown): unknown {
  if (!isRecord(user)) {
    return user;
  }

  const id = user.id;

  if (typeof id === "string" || typeof id === "number") {
    return { id };
  }

  return {};
}

/**
 * Aplica scrubbing em um breadcrumb do Sentry.
 */
export function scrubBreadcrumb<T>(breadcrumb: T): T {
  try {
    if (!isRecord(breadcrumb)) {
      return breadcrumb;
    }

    const record: Record<string, unknown> = breadcrumb;

    if (typeof record.message === "string") {
      record.message = redactString(record.message);
    }

    if (isRecord(record.data)) {
      record.data = scrubValue(record.data, 0, new WeakSet()) as Record<string, unknown>;
    }

    return record as T;
  } catch {
    return breadcrumb;
  }
}

/**
 * Aplica scrubbing em um evento/transação do Sentry.
 */
export function scrubEvent<T>(event: T): T {
  try {
    if (!isRecord(event)) {
      return event;
    }

    const record: Record<string, unknown> = event;

    if ("request" in record) {
      record.request = scrubRequest(record.request);
    }

    if ("user" in record) {
      record.user = scrubUser(record.user);
    }

    if ("extra" in record) {
      record.extra = scrubValue(record.extra, 0, new WeakSet()) as Record<string, unknown>;
    }

    if ("contexts" in record) {
      record.contexts = scrubValue(record.contexts, 0, new WeakSet()) as Record<string, unknown>;
    }

    if ("tags" in record) {
      record.tags = scrubValue(record.tags, 0, new WeakSet()) as Record<string, unknown>;
    }

    if (typeof record.message === "string") {
      record.message = redactString(record.message);
    }

    if (isRecord(record.logentry)) {
      const logentry = { ...record.logentry };
      if (typeof logentry.message === "string") {
        logentry.message = redactString(logentry.message);
      }
      if (typeof logentry.formatted === "string") {
        logentry.formatted = redactString(logentry.formatted);
      }
      record.logentry = logentry;
    }

    if (isRecord(record.exception) && Array.isArray(record.exception.values)) {
      const values = record.exception.values.map((exception) => {
        if (!isRecord(exception)) {
          return exception;
        }

        const next = { ...exception };

        if (typeof next.value === "string") {
          next.value = redactString(next.value);
        }

        if (isRecord(next.stacktrace) && Array.isArray(next.stacktrace.frames)) {
          next.stacktrace = {
            ...next.stacktrace,
            frames: next.stacktrace.frames.map((frame) => {
              if (!isRecord(frame)) {
                return frame;
              }
              const nextFrame = { ...frame };
              if ("vars" in nextFrame) {
                nextFrame.vars = scrubValue(nextFrame.vars, 0, new WeakSet());
              }
              return nextFrame;
            }),
          };
        }

        return next;
      });

      record.exception = { ...record.exception, values };
    }

    if (Array.isArray(record.breadcrumbs)) {
      record.breadcrumbs = record.breadcrumbs.map((breadcrumb) => scrubBreadcrumb(breadcrumb));
    }

    return record as T;
  } catch {
    return event;
  }
}
export function beforeSend<T>(event: T): T {
  return scrubEvent(event);
}

export function beforeSendTransaction<T>(event: T): T {
  return scrubEvent(event);
}

export function beforeBreadcrumb<T>(breadcrumb: T): T {
  return scrubBreadcrumb(breadcrumb);
}
