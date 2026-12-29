import { describe, expect, it, vi } from "vitest";

import {
  REDACTED_VALUE,
  beforeBreadcrumb,
  beforeSend,
  beforeSendTransaction,
  redactString,
  scrubBreadcrumb,
  scrubEvent,
} from "@/lib/sentry-scrub";
import { getSentryTracesSampleRate, sentryDataCollection } from "@/lib/sentry-options";

const JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEifQ.abcdefghijklmnopqrstuvwxyz123456";

describe("redactString", () => {
  it("remove e-mails, JWTs, tokens Bearer e query strings sensíveis", () => {
    const input = `Falha para maria@example.com token ${JWT} Authorization Bearer abc123 https://app.test/callback?code=xyz&next=/painel&email=a@b.com`;
    const output = redactString(input);

    expect(output).not.toContain("maria@example.com");
    expect(output).not.toContain("a@b.com");
    expect(output).not.toContain(JWT);
    expect(output).not.toContain("Bearer abc123");
    expect(output).not.toContain("code=xyz");
    expect(output).toContain(`code=${REDACTED_VALUE}`);
    expect(output).toContain("next=/painel");
  });

  it("mantém texto comum", () => {
    expect(redactString("Condomínio Bloco A")).toBe("Condomínio Bloco A");
  });
});

describe("scrubEvent", () => {
  it("remove PII/segredos de usuário, requisição, extras, tags, exceções e breadcrumbs", () => {
    const event = {
      message: "Falha para maria@example.com",
      user: {
        id: "user-1",
        email: "maria@example.com",
        username: "maria",
        ip_address: "203.0.113.10",
      },
      request: {
        url: "https://app.test/auth/callback?code=abc123&next=/painel&email=maria@example.com",
        query_string: { code: "abc123", next: "/painel" },
        headers: {
          authorization: "Bearer secret-token",
          cookie: "sb-access-token=abc",
          "user-agent": "vitest",
        },
        cookies: { sb: "abc" },
        data: { password: "Senha123", name: "Maria Silva" },
      },
      extra: {
        email: "maria@example.com",
        token: "secret",
        nested: { password: "Senha123", note: "contato maria@example.com" },
        changed_fields: ["name"],
      },
      contexts: {
        trace: { trace_id: "trace-1" },
        custom: { secret: "segredo" },
      },
      tags: {
        errorCode: "INVALID_CREDENTIALS",
        email: "maria@example.com",
      },
      exception: {
        values: [
          {
            type: "Error",
            value: "Falha para maria@example.com; Bearer abc123",
            stacktrace: {
              frames: [
                {
                  filename: "src/app.ts",
                  vars: { password: "Senha123", userId: "user-1" },
                },
              ],
            },
          },
        ],
      },
      breadcrumbs: [
        {
          message: "login maria@example.com",
          data: {
            url: "https://app.test/login?token=abc123",
            email: "maria@example.com",
            ok: true,
          },
        },
      ],
    };

    const result = scrubEvent(event) as typeof event;

    expect(result.user).toEqual({ id: "user-1" });
    expect(result.message).not.toContain("maria@example.com");
    expect(result.request.url).not.toContain("code=abc123");
    expect(result.request.url).not.toContain("maria@example.com");
    expect(result.request.url).toContain("next=/painel");
    expect(result.request.query_string).toEqual({
      code: REDACTED_VALUE,
      next: "/painel",
    });
    expect(result.request.headers.authorization).toBe(REDACTED_VALUE);
    expect(result.request.headers.cookie).toBe(REDACTED_VALUE);
    expect(result.request.headers["user-agent"]).toBe("vitest");
    expect(result.request.cookies.sb).toBe(REDACTED_VALUE);
    expect(result.request.data.password).toBe(REDACTED_VALUE);
    expect(result.request.data.name).toBe("Maria Silva");
    expect(result.extra.email).toBe(REDACTED_VALUE);
    expect(result.extra.token).toBe(REDACTED_VALUE);
    expect(result.extra.nested.password).toBe(REDACTED_VALUE);
    expect(result.extra.nested.note).not.toContain("maria@example.com");
    expect(result.extra.changed_fields).toEqual(["name"]);
    expect(result.contexts.trace.trace_id).toBe("trace-1");
    expect(result.contexts.custom.secret).toBe(REDACTED_VALUE);
    expect(result.tags.errorCode).toBe("INVALID_CREDENTIALS");
    expect(result.tags.email).toBe(REDACTED_VALUE);
    expect(result.exception.values[0]?.value).not.toContain("maria@example.com");
    expect(result.exception.values[0]?.value).not.toContain("Bearer abc123");
    expect(result.exception.values[0]?.stacktrace.frames[0]?.vars.password).toBe(REDACTED_VALUE);
    expect(result.exception.values[0]?.stacktrace.frames[0]?.vars.userId).toBe("user-1");
    expect(result.breadcrumbs[0]?.message).not.toContain("maria@example.com");
    expect(result.breadcrumbs[0]?.data.url).not.toContain("token=abc123");
    expect(result.breadcrumbs[0]?.data.email).toBe(REDACTED_VALUE);
    expect(result.breadcrumbs[0]?.data.ok).toBe(true);
  });

  it("remove user quando não há id e lida com ciclos sem lançar", () => {
    const circular: Record<string, unknown> = { email: "x@y.com" };
    circular.self = circular;

    const result = scrubEvent({
      user: { email: "x@y.com" },
      extra: circular,
    }) as { user: unknown; extra: Record<string, unknown> };

    expect(result.user).toEqual({});
    expect(result.extra.email).toBe(REDACTED_VALUE);
    expect(result.extra.self).toBe("[Circular]");
  });

  it("beforeSend/beforeSendTransaction/beforeBreadcrumb aplicam scrubbing", () => {
    expect((beforeSend({ message: "email a@b.com" }) as { message: string }).message).not.toContain(
      "a@b.com",
    );
    expect(
      (beforeSendTransaction({ message: "Authorization: Bearer abc123" }) as { message: string })
        .message,
    ).not.toContain("abc123");
    expect(
      (beforeBreadcrumb({ data: { email: "a@b.com" } }) as { data: { email: string } }).data.email,
    ).toBe(REDACTED_VALUE);
    expect(
      (scrubBreadcrumb({ data: { token: "abc" } }) as { data: { token: string } }).data.token,
    ).toBe(REDACTED_VALUE);
  });
});

describe("sentry options", () => {
  it("desabilita coleta de PII/segredos e usa amostragem conservadora em produção", () => {
    expect(sentryDataCollection.userInfo).toBe(false);
    expect(sentryDataCollection.cookies).toBe(false);
    expect(sentryDataCollection.httpHeaders).toBe(false);
    expect(sentryDataCollection.httpBodies).toEqual([]);
    expect(sentryDataCollection.urlQueryParams).toBe(false);
    expect(sentryDataCollection.stackFrameVariables).toBe(false);
    expect(sentryDataCollection.databaseQueryData).toBe(false);

    const original = process.env.NODE_ENV;
    try {
      vi.stubEnv("NODE_ENV", "production");
      expect(getSentryTracesSampleRate()).toBe(0.1);
    } finally {
      if (original !== undefined) {
        vi.stubEnv("NODE_ENV", original);
      }
    }
  });
});
