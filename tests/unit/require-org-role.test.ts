import { beforeEach, describe, expect, it, vi } from "vitest";

const { writeAuditLogMock } = vi.hoisted(() => ({
  writeAuditLogMock: vi.fn(),
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

import { hasOrgRole, requireOrgRole } from "@/server/auth/require-org-role";
import type { AuthContext, OrgRole } from "@/server/auth/get-auth-context";

function makeContext(role: OrgRole, organizationId = "org-a"): AuthContext {
  return {
    user: { id: "user-1" } as AuthContext["user"],
    membership: {
      id: "member-1",
      organization_id: organizationId,
      user_id: "user-1",
      role,
    },
    organization: { id: organizationId, name: "Organização A" },
    role,
  };
}

describe("hasOrgRole", () => {
  it("valida papel na organização do contexto", () => {
    const owner = makeContext("owner");
    expect(hasOrgRole(owner, "org-a", ["owner"])).toBe(true);
    expect(hasOrgRole(owner, "org-a", ["member"])).toBe(false);
    expect(hasOrgRole(owner, "org-b", ["owner"])).toBe(false);
  });
});

describe("requireOrgRole", () => {
  beforeEach(() => {
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("não registra auditoria quando o papel é permitido", async () => {
    await expect(
      requireOrgRole(makeContext("owner"), "org-a", ["owner"], {
        operation: "update_organization",
        resourceType: "organization",
        resourceId: "org-a",
      }),
    ).resolves.toBeUndefined();

    expect(writeAuditLogMock).not.toHaveBeenCalled();
  });

  it("nega member em operação de owner e registra security.role_denied (ER-09)", async () => {
    await expect(
      requireOrgRole(makeContext("member"), "org-a", ["owner"], {
        operation: "update_organization",
        resourceType: "organization",
        resourceId: "org-a",
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      code: "ROLE_DENIED",
      userMessage: "Você não tem permissão para esta operação.",
    });

    expect(writeAuditLogMock).toHaveBeenCalledTimes(1);
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-a",
      action: "security.role_denied",
      resourceType: "organization",
      resourceId: "org-a",
      metadata: {
        operation: "update_organization",
        required_role: "owner",
      },
    });
  });

  it("nega acesso quando a organização não é a do contexto", async () => {
    await expect(
      requireOrgRole(makeContext("owner"), "org-b", ["owner"], {
        operation: "update_organization",
        resourceType: "organization",
      }),
    ).rejects.toMatchObject({ code: "ROLE_DENIED" });

    expect(writeAuditLogMock).toHaveBeenCalledTimes(1);
  });
});
