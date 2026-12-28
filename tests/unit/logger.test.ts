import { describe, expect, it, vi } from "vitest";

import { describeError, logger } from "@/lib/logger";

describe("logger", () => {
  it("escreve uma linha JSON estruturada no nível correspondente", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    logger.info("condominium.created", {
      requestId: "req-1",
      route: "/condominios",
      action: "createCondominiumAction",
      userId: "user-1",
      organizationId: "org-1",
      durationMs: 42,
    });

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const line = infoSpy.mock.calls[0]?.[0] as string;
    expect(line).not.toContain("\n");

    const parsed = JSON.parse(line) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      level: "info",
      event: "condominium.created",
      requestId: "req-1",
      route: "/condominios",
      action: "createCondominiumAction",
      userId: "user-1",
      organizationId: "org-1",
      durationMs: 42,
    });
    expect(typeof parsed.timestamp).toBe("string");
    expect(Number.isNaN(Date.parse(parsed.timestamp as string))).toBe(false);
  });

  it("utiliza console.error para nível error e aceita errorCode", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logger.error("audit_write_failed", {
      errorCode: "AUDIT_WRITE_FAILED",
      action: "changePasswordAction",
    });

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(errorSpy.mock.calls[0]?.[0] as string) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      level: "error",
      event: "audit_write_failed",
      errorCode: "AUDIT_WRITE_FAILED",
    });
  });

  it("descarta campos fora da allowlist (sem PII/senhas/tokens)", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    logger.info("auth.login", {
      userId: "user-1",
      email: "user@example.com",
      password: "SenhaSegura123",
      token: "secret-token",
    } as unknown as Parameters<typeof logger.info>[1]);

    const parsed = JSON.parse(infoSpy.mock.calls[0]?.[0] as string) as Record<string, unknown>;
    expect(parsed.userId).toBe("user-1");
    expect(parsed).not.toHaveProperty("email");
    expect(parsed).not.toHaveProperty("password");
    expect(parsed).not.toHaveProperty("token");
  });

  it("describeError extrai apenas nome e mensagem", () => {
    const error = new TypeError("falha interna");
    expect(describeError(error)).toEqual({
      errorName: "TypeError",
      errorMessage: "falha interna",
    });

    expect(describeError("string qualquer")).toEqual({ errorName: "UnknownError" });
  });
});
