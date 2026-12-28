import { beforeEach, describe, expect, it, vi } from "vitest";

const { createAdminMock, captureExceptionMock } = vi.hoisted(() => ({
  createAdminMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: createAdminMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { writeAuditLog } from "@/server/audit/audit-logger";

function setupInsertResult(error: unknown = null) {
  const insert = vi.fn().mockResolvedValue({ error });
  const from = vi.fn(() => ({ insert }));
  createAdminMock.mockReturnValue({ from });
  return { from, insert };
}

describe("writeAuditLog", () => {
  beforeEach(() => {
    createAdminMock.mockReset();
    captureExceptionMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("insere evento de auditoria sanitizando metadata proibida", async () => {
    const { insert } = setupInsertResult(null);

    const result = await writeAuditLog({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "auth.login",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {
        operation: "login",
        email: "x@example.com",
        password: "Senha123",
        token: "secret",
        link: "https://example.com",
        changed_fields: ["name"],
      },
      requestId: "req-1",
    });

    expect(result).toBe(true);
    expect(insert).toHaveBeenCalledTimes(1);

    const payload = insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      actor_user_id: "user-1",
      organization_id: "org-1",
      action: "auth.login",
      resource_type: "user",
      resource_id: "user-1",
      request_id: "req-1",
    });
    expect(payload.metadata).toEqual({
      operation: "login",
      changed_fields: ["name"],
    });
  });

  it("em falha de escrita retorna false, registra log e Sentry sem lançar", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    setupInsertResult({ code: "42501", message: "permission denied for table audit_logs" });

    const result = await writeAuditLog({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "auth.logout",
      resourceType: "user",
      resourceId: "user-1",
    });

    expect(result).toBe(false);
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock.mock.calls[0]?.[1]).toMatchObject({
      tags: { audit_write_failed: "true", action: "auth.logout" },
    });

    const loggedLine = errorSpy.mock.calls[0]?.[0] as string;
    const parsed = JSON.parse(loggedLine) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      level: "error",
      event: "audit_write_failed",
      action: "auth.logout",
      errorCode: "FORBIDDEN",
    });
  });

  it("em exceção do cliente administrativo retorna false", async () => {
    createAdminMock.mockImplementation(() => {
      throw new Error("missing env");
    });

    const result = await writeAuditLog({
      action: "auth.login",
      resourceType: "user",
    });

    expect(result).toBe(false);
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
  });
});
