import { beforeEach, describe, expect, it, vi } from "vitest";

const { createSupabaseServerClientMock, redirectMock } = vi.hoisted(() => ({
  createSupabaseServerClientMock: vi.fn(),
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: createSupabaseServerClientMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

import type { User } from "@supabase/supabase-js";

import {
  getActionAuthContext,
  getAuthContext,
  resolveAuthContext,
} from "@/server/auth/get-auth-context";

function makeUser(id = "user-1"): User {
  return { id } as User;
}

interface FakeSupabaseOptions {
  memberships?: unknown[];
  membershipsError?: unknown;
  organization?: unknown;
  organizationError?: unknown;
}

function makeFakeSupabase(options: FakeSupabaseOptions) {
  const membershipLimit = vi.fn().mockResolvedValue({
    data: options.memberships ?? [],
    error: options.membershipsError ?? null,
  });
  const membershipOrder = vi.fn(() => ({ order: membershipOrder, limit: membershipLimit }));
  const membershipEq = vi.fn(() => ({ order: membershipOrder }));
  const membershipSelect = vi.fn(() => ({ eq: membershipEq }));

  const organizationMaybeSingle = vi.fn().mockResolvedValue({
    data: options.organization ?? null,
    error: options.organizationError ?? null,
  });
  const organizationEq = vi.fn(() => ({ maybeSingle: organizationMaybeSingle }));
  const organizationSelect = vi.fn(() => ({ eq: organizationEq }));

  const from = vi.fn((table: string) => {
    if (table === "organization_members") {
      return { select: membershipSelect };
    }
    if (table === "organizations") {
      return { select: organizationSelect };
    }
    throw new Error(`Tabela inesperada: ${table}`);
  });

  return {
    client: { from } as never,
    from,
    membershipLimit,
    organizationMaybeSingle,
  };
}

const validMembership = {
  id: "member-1",
  organization_id: "org-a",
  user_id: "user-1",
  role: "owner",
};

const validOrganization = { id: "org-a", name: "Organização A" };

describe("resolveAuthContext", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("retorna usuário, vínculo, organização e papel", async () => {
    const fake = makeFakeSupabase({
      memberships: [validMembership],
      organization: validOrganization,
    });

    const context = await resolveAuthContext(fake.client, makeUser());

    expect(context.user.id).toBe("user-1");
    expect(context.role).toBe("owner");
    expect(context.organization).toEqual(validOrganization);
    expect(context.membership.id).toBe("member-1");
  });

  it("sem vínculo lança NO_ORGANIZATION (situação anômala)", async () => {
    const fake = makeFakeSupabase({ memberships: [], organization: validOrganization });

    await expect(resolveAuthContext(fake.client, makeUser())).rejects.toMatchObject({
      name: "AppError",
      code: "NO_ORGANIZATION",
    });
  });

  it("com múltiplos vínculos escolhe o mais antigo e registra aviso", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const secondMembership = {
      ...validMembership,
      id: "member-2",
      organization_id: "org-b",
      role: "member",
    };

    const fake = makeFakeSupabase({
      memberships: [validMembership, secondMembership],
      organization: validOrganization,
    });

    const context = await resolveAuthContext(fake.client, makeUser());

    expect(context.organization.id).toBe("org-a");
    expect(context.role).toBe("owner");

    const logged = warnSpy.mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain("auth_context.multiple_memberships");
  });

  it("erro na consulta de vínculos vira SERVICE_UNAVAILABLE", async () => {
    const fake = makeFakeSupabase({
      membershipsError: { code: "PGRST000", message: "network failure" },
    });

    await expect(resolveAuthContext(fake.client, makeUser())).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("organização ausente lança NO_ORGANIZATION", async () => {
    const fake = makeFakeSupabase({
      memberships: [validMembership],
      organization: null,
    });

    await expect(resolveAuthContext(fake.client, makeUser())).rejects.toMatchObject({
      code: "NO_ORGANIZATION",
    });
  });
});

describe("getAuthContext / getActionAuthContext", () => {
  beforeEach(() => {
    createSupabaseServerClientMock.mockReset();
    redirectMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("redireciona para /login?next= sem sessão (ER-04)", async () => {
    createSupabaseServerClientMock.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      },
    });

    redirectMock.mockImplementation((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    });

    await expect(getAuthContext("/perfil")).rejects.toThrow("REDIRECT:/login?next=%2Fperfil");
    expect(redirectMock).toHaveBeenCalledWith("/login?next=%2Fperfil");
  });

  it("getActionAuthContext retorna UNAUTHENTICATED sem sessão", async () => {
    createSupabaseServerClientMock.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      },
    });

    const result = await getActionAuthContext();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("getAuthContext retorna contexto com sessão válida", async () => {
    const fake = makeFakeSupabase({
      memberships: [validMembership],
      organization: validOrganization,
    });

    createSupabaseServerClientMock.mockResolvedValue({
      ...(fake.client as object),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: makeUser() }, error: null }),
      },
    });

    const context = await getAuthContext("/painel");
    expect(context.organization.name).toBe("Organização A");
    expect(context.role).toBe("owner");
  });
});
