import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createCondominium,
  getCondominiumById,
  listCondominiums,
  updateCondominium,
} from "@/server/condominiums/service";

const ORG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO_ID = "11111111-1111-4111-8111-111111111111";

function setupList(data: unknown, error: unknown = null) {
  const order = vi.fn().mockResolvedValue({ data, error });
  const eq = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as never, from, select, eq, order };
}

function setupGet(data: unknown, error: unknown = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error });
  const secondEq = vi.fn(() => ({ maybeSingle }));
  const firstEq = vi.fn(() => ({ eq: secondEq }));
  const select = vi.fn(() => ({ eq: firstEq }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as never, from, select, firstEq, secondEq, maybeSingle };
}

function setupCreate(data: unknown, error: unknown = null) {
  const single = vi.fn().mockResolvedValue({ data, error });
  const select = vi.fn(() => ({ single }));
  const insert = vi.fn(() => ({ select }));
  const from = vi.fn(() => ({ insert }));
  return { client: { from } as never, from, insert, select, single };
}

function setupUpdate(data: unknown, error: unknown = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error });
  const select = vi.fn(() => ({ maybeSingle }));
  const secondEq = vi.fn(() => ({ select }));
  const firstEq = vi.fn(() => ({ eq: secondEq }));
  const update = vi.fn(() => ({ eq: firstEq }));
  const from = vi.fn(() => ({ update }));
  return { client: { from } as never, from, update, firstEq, secondEq, select, maybeSingle };
}

describe("listCondominiums", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("filtra pela organização e ordena por nome", async () => {
    const rows = [
      { id: CONDO_ID, name: "Bloco A", address: null, updated_at: "2026-12-29T00:00:00Z" },
    ];
    const fake = setupList(rows);

    const result = await listCondominiums(fake.client, ORG_ID);

    expect(result).toEqual(rows);
    expect(fake.from).toHaveBeenCalledWith("condominiums");
    expect(fake.eq).toHaveBeenCalledWith("organization_id", ORG_ID);
    expect(fake.order).toHaveBeenCalledWith("name", { ascending: true });
  });

  it("lança SERVICE_UNAVAILABLE em erro inesperado sem expor detalhes", async () => {
    const fake = setupList(null, { code: "XX000", message: "boom" });

    await expect(listCondominiums(fake.client, ORG_ID)).rejects.toMatchObject({
      name: "AppError",
      code: "SERVICE_UNAVAILABLE",
      userMessage: "Não foi possível concluir agora. Tente novamente em instantes.",
    });
  });
});

describe("getCondominiumById", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("escopa a busca por id e organização", async () => {
    const row = {
      id: CONDO_ID,
      organization_id: ORG_ID,
      name: "Bloco A",
      address: null,
      created_by: "user-1",
      created_at: "2026-12-29T00:00:00Z",
      updated_at: "2026-12-29T00:00:00Z",
    };
    const fake = setupGet(row);

    const result = await getCondominiumById(fake.client, ORG_ID, CONDO_ID);

    expect(result).toEqual(row);
    expect(fake.firstEq).toHaveBeenCalledWith("id", CONDO_ID);
    expect(fake.secondEq).toHaveBeenCalledWith("organization_id", ORG_ID);
  });

  it("retorna null quando não encontrado (outra organização/inexistente)", async () => {
    const fake = setupGet(null);
    await expect(getCondominiumById(fake.client, ORG_ID, CONDO_ID)).resolves.toBeNull();
  });

  it("mapeia erro de permissão para FORBIDDEN", async () => {
    const fake = setupGet(null, { code: "42501", message: "permission denied" });
    await expect(getCondominiumById(fake.client, ORG_ID, CONDO_ID)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("createCondominium", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("insere com organization_id do contexto e retorna o id criado", async () => {
    const fake = setupCreate({ id: CONDO_ID });

    const id = await createCondominium(fake.client, ORG_ID, {
      name: "Bloco A",
      address: "Rua A, 1",
    });

    expect(id).toBe(CONDO_ID);
    expect(fake.insert).toHaveBeenCalledWith({
      organization_id: ORG_ID,
      name: "Bloco A",
      address: "Rua A, 1",
    });
  });

  it("mapeia violação de unicidade (23505) para erro de campo no nome", async () => {
    const fake = setupCreate(null, {
      code: "23505",
      message: 'duplicate key value violates unique constraint "condominiums_org_name_unique_idx"',
    });

    await expect(
      createCondominium(fake.client, ORG_ID, { name: "Bloco A", address: null }),
    ).rejects.toMatchObject({
      name: "AppError",
      code: "CONFLICT",
      userMessage: "Já existe um condomínio com este nome nesta organização.",
      fieldErrors: { name: ["Já existe um condomínio com este nome nesta organização."] },
    });
  });

  it("falha quando o insert não retorna id", async () => {
    const fake = setupCreate(null);
    await expect(
      createCondominium(fake.client, ORG_ID, { name: "Bloco A", address: null }),
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

describe("updateCondominium", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("atualiza apenas nome/endereço escopado por id e organização", async () => {
    const fake = setupUpdate({ id: CONDO_ID });

    const updated = await updateCondominium(fake.client, ORG_ID, CONDO_ID, {
      name: "Bloco A Editado",
      address: null,
    });

    expect(updated).toBe(true);
    expect(fake.update).toHaveBeenCalledWith({
      name: "Bloco A Editado",
      address: null,
    });
    expect(fake.firstEq).toHaveBeenCalledWith("id", CONDO_ID);
    expect(fake.secondEq).toHaveBeenCalledWith("organization_id", ORG_ID);
  });

  it("retorna false quando nenhuma linha é atualizada", async () => {
    const fake = setupUpdate(null);
    await expect(
      updateCondominium(fake.client, ORG_ID, CONDO_ID, { name: "X", address: null }),
    ).resolves.toBe(false);
  });

  it("mapeia duplicidade para erro de campo no nome", async () => {
    const fake = setupUpdate(null, { code: "23505", message: "duplicate key" });
    await expect(
      updateCondominium(fake.client, ORG_ID, CONDO_ID, { name: "Bloco A", address: null }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      fieldErrors: { name: ["Já existe um condomínio com este nome nesta organização."] },
    });
  });
});
