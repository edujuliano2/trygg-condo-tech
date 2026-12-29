import { beforeEach, describe, expect, it, vi } from "vitest";

import { getProfileForUser, updateProfileName } from "@/server/profile/service";

interface ServiceMockOptions {
  profileData?: unknown;
  profileError?: unknown;
  updateData?: unknown;
  updateError?: unknown;
}

function setupSupabase(options: ServiceMockOptions = {}) {
  const profileMaybeSingle = vi.fn().mockResolvedValue({
    data: options.profileData ?? null,
    error: options.profileError ?? null,
  });
  const profileEq = vi.fn(() => ({ maybeSingle: profileMaybeSingle }));
  const profileSelect = vi.fn(() => ({ eq: profileEq }));

  const updateMaybeSingle = vi.fn().mockResolvedValue({
    data: options.updateData ?? null,
    error: options.updateError ?? null,
  });
  const updateSelect = vi.fn(() => ({ maybeSingle: updateMaybeSingle }));
  const updateEq = vi.fn(() => ({ select: updateSelect }));
  const update = vi.fn(() => ({ eq: updateEq }));

  const from = vi.fn(() => ({
    select: profileSelect,
    update,
  }));

  return {
    client: { from } as never,
    from,
    profileEq,
    update,
    updateEq,
  };
}

describe("getProfileForUser", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("retorna o próprio perfil", async () => {
    const fake = setupSupabase({
      profileData: { id: "user-1", full_name: "Maria Silva", email: "maria@example.com" },
    });

    const profile = await getProfileForUser(fake.client, "user-1");

    expect(profile).toEqual({
      id: "user-1",
      full_name: "Maria Silva",
      email: "maria@example.com",
    });
    expect(fake.from).toHaveBeenCalledWith("users");
    expect(fake.profileEq).toHaveBeenCalledWith("id", "user-1");
  });

  it("retorna null quando o registro não existe", async () => {
    const fake = setupSupabase({ profileData: null });
    await expect(getProfileForUser(fake.client, "user-1")).resolves.toBeNull();
  });

  it("retorna null quando o registro tem formato inválido", async () => {
    const fake = setupSupabase({ profileData: { id: "user-1" } });
    await expect(getProfileForUser(fake.client, "user-1")).resolves.toBeNull();
  });

  it("lança SERVICE_UNAVAILABLE em erro de consulta sem expor detalhes", async () => {
    const fake = setupSupabase({
      profileError: { code: "42501", message: "permission denied for table users" },
    });

    await expect(getProfileForUser(fake.client, "user-1")).rejects.toMatchObject({
      name: "AppError",
      code: "SERVICE_UNAVAILABLE",
    });

    const logged = vi
      .mocked(console.error)
      .mock.calls.map((call) => String(call[0]))
      .join("\n");
    expect(logged).toContain("profile.load_failed");
  });
});

describe("updateProfileName", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("atualiza apenas o nome do próprio usuário", async () => {
    const fake = setupSupabase({ updateData: { id: "user-1" } });

    const updated = await updateProfileName(fake.client, "user-1", "Maria Souza");

    expect(updated).toBe(true);
    expect(fake.update).toHaveBeenCalledWith({ full_name: "Maria Souza" });
    expect(fake.updateEq).toHaveBeenCalledWith("id", "user-1");
  });

  it("retorna false quando nenhuma linha é atualizada", async () => {
    const fake = setupSupabase({ updateData: null });
    await expect(updateProfileName(fake.client, "user-1", "Maria Souza")).resolves.toBe(false);
  });

  it("mapeia erro de permissão para AppError FORBIDDEN", async () => {
    const fake = setupSupabase({
      updateError: { code: "42501", message: "permission denied for table users" },
    });

    await expect(updateProfileName(fake.client, "user-1", "Maria Souza")).rejects.toMatchObject({
      name: "AppError",
      code: "FORBIDDEN",
    });
  });
});
