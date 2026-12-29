import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createDocumentRecord,
  deleteDocumentRecord,
  getCondominiumForOrganization,
  getDocumentForCondominium,
  getOrganizationStorageUsage,
  listDocumentsForCondominium,
  updateDocumentFileRecord,
} from "@/server/documents/service";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const docRow = {
  id: DOC,
  condominium_id: CONDO,
  title: "Contrato",
  description: null,
  storage_bucket: "condominium-documents",
  storage_path: `${ORG}/${CONDO}/${DOC}/d.pdf`,
  original_filename: "contrato.pdf",
  mime_type: "application/pdf",
  size_bytes: 1024,
  uploaded_by: "user-1",
  uploaded_by_name: "User 1",
  created_at: "2026-12-29T00:00:00Z",
  updated_at: "2026-12-29T00:00:00Z",
};

function setupCondo(data: unknown, error: unknown = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error });
  const secondEq = vi.fn(() => ({ maybeSingle }));
  const firstEq = vi.fn(() => ({ eq: secondEq }));
  const select = vi.fn(() => ({ eq: firstEq }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as never, from, firstEq, secondEq };
}

describe("getCondominiumForOrganization", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("escopa condomínio por id e organização", async () => {
    const fake = setupCondo({ id: CONDO, name: "Bloco A" });
    const result = await getCondominiumForOrganization(fake.client, ORG, CONDO);
    expect(result).toEqual({ id: CONDO, name: "Bloco A" });
    expect(fake.firstEq).toHaveBeenCalledWith("id", CONDO);
    expect(fake.secondEq).toHaveBeenCalledWith("organization_id", ORG);
  });

  it("retorna null quando ausente/outra organização", async () => {
    const fake = setupCondo(null);
    await expect(getCondominiumForOrganization(fake.client, ORG, CONDO)).resolves.toBeNull();
  });
});

describe("listDocumentsForCondominium", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("pagina e ordena por created_at desc", async () => {
    const range = vi.fn().mockResolvedValue({ data: [docRow], error: null, count: 1 });
    const order = vi.fn(() => ({ range }));
    const eq = vi.fn(() => ({ order }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const client = { from } as never;

    const result = await listDocumentsForCondominium(client, CONDO, { page: 2, pageSize: 10 });

    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.page).toBe(2);
    expect(eq).toHaveBeenCalledWith("condominium_id", CONDO);
    expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(range).toHaveBeenCalledWith(10, 19);
  });

  it("clampa pageSize e lança SERVICE_UNAVAILABLE em erro", async () => {
    const range = vi
      .fn()
      .mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" }, count: null });
    const order = vi.fn(() => ({ range }));
    const eq = vi.fn(() => ({ order }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const client = { from } as never;

    await expect(
      listDocumentsForCondominium(client, CONDO, { page: 1, pageSize: 200 }),
    ).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });
});

describe("getDocumentForCondominium", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("retorna documento + condomínio quando autorizado", async () => {
    const condoMaybe = vi
      .fn()
      .mockResolvedValue({ data: { id: CONDO, name: "Bloco A" }, error: null });
    const condoEq2 = vi.fn(() => ({ maybeSingle: condoMaybe }));
    const condoEq1 = vi.fn(() => ({ eq: condoEq2 }));
    const condoSelect = vi.fn(() => ({ eq: condoEq1 }));

    const docMaybe = vi.fn().mockResolvedValue({ data: docRow, error: null });
    const docEq2 = vi.fn(() => ({ maybeSingle: docMaybe }));
    const docEq1 = vi.fn(() => ({ eq: docEq2 }));
    const docSelect = vi.fn(() => ({ eq: docEq1 }));

    let call = 0;
    const from = vi.fn(() => {
      call += 1;
      return call === 1 ? { select: condoSelect } : { select: docSelect };
    });

    const result = await getDocumentForCondominium({ from } as never, ORG, CONDO, DOC);

    expect(result?.condominium.name).toBe("Bloco A");
    expect(result?.document.id).toBe(DOC);
    expect(docEq1).toHaveBeenCalledWith("id", DOC);
    expect(docEq2).toHaveBeenCalledWith("condominium_id", CONDO);
  });

  it("retorna null quando documento ausente", async () => {
    const condoMaybe = vi
      .fn()
      .mockResolvedValue({ data: { id: CONDO, name: "Bloco A" }, error: null });
    const condoEq2 = vi.fn(() => ({ maybeSingle: condoMaybe }));
    const condoEq1 = vi.fn(() => ({ eq: condoEq2 }));
    const condoSelect = vi.fn(() => ({ eq: condoEq1 }));
    const docMaybe = vi.fn().mockResolvedValue({ data: null, error: null });
    const docEq2 = vi.fn(() => ({ maybeSingle: docMaybe }));
    const docEq1 = vi.fn(() => ({ eq: docEq2 }));
    const docSelect = vi.fn(() => ({ eq: docEq1 }));
    let call = 0;
    const from = vi.fn(() => {
      call += 1;
      return call === 1 ? { select: condoSelect } : { select: docSelect };
    });

    await expect(getDocumentForCondominium({ from } as never, ORG, CONDO, DOC)).resolves.toBeNull();
  });
});

describe("getOrganizationStorageUsage", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("soma size_bytes dos documentos da organização", async () => {
    const eq = vi.fn().mockResolvedValue({
      data: [
        { condominium_documents: [{ size_bytes: 100 }, { size_bytes: "200" }] },
        { condominium_documents: [] },
      ],
      error: null,
    });
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));

    const total = await getOrganizationStorageUsage({ from } as never, ORG);
    expect(total).toBe(300);
    expect(eq).toHaveBeenCalledWith("organization_id", ORG);
  });
});

describe("createDocumentRecord", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("insere registro e retorna linha", async () => {
    const single = vi.fn().mockResolvedValue({ data: docRow, error: null });
    const select = vi.fn(() => ({ single }));
    const insert = vi.fn(() => ({ select }));
    const from = vi.fn(() => ({ insert }));
    const client = { from } as never;

    const result = await createDocumentRecord(client, {
      id: DOC,
      condominiumId: CONDO,
      title: "Contrato",
      description: null,
      storagePath: `${ORG}/${CONDO}/${DOC}/d.pdf`,
      originalFilename: "contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    });

    expect(result.id).toBe(DOC);
    expect(insert).toHaveBeenCalledWith({
      id: DOC,
      condominium_id: CONDO,
      title: "Contrato",
      description: null,
      storage_bucket: "condominium-documents",
      storage_path: `${ORG}/${CONDO}/${DOC}/d.pdf`,
      original_filename: "contrato.pdf",
      mime_type: "application/pdf",
      size_bytes: 1024,
    });
  });

  it("mapeia quota do trigger (P0001 storage_quota_exceeded)", async () => {
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "storage_quota_exceeded" },
    });
    const select = vi.fn(() => ({ single }));
    const insert = vi.fn(() => ({ select }));
    const from = vi.fn(() => ({ insert }));

    await expect(
      createDocumentRecord({ from } as never, {
        id: DOC,
        condominiumId: CONDO,
        title: "Contrato",
        description: null,
        storagePath: `${ORG}/${CONDO}/${DOC}/d.pdf`,
        originalFilename: "contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
      }),
    ).rejects.toMatchObject({
      code: "STORAGE_QUOTA_EXCEEDED",
      userMessage: "Limite de armazenamento da organização (5 GB) atingido.",
    });
  });
});

describe("updateDocumentFileRecord / deleteDocumentRecord", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("atualiza apenas campos do arquivo escopados por id e condom?nio", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { id: DOC }, error: null });
    const select = vi.fn(() => ({ maybeSingle }));
    const secondEq = vi.fn(() => ({ select }));
    const firstEq = vi.fn(() => ({ eq: secondEq }));
    const update = vi.fn(() => ({ eq: firstEq }));
    const from = vi.fn(() => ({ update }));

    const updated = await updateDocumentFileRecord({ from } as never, CONDO, DOC, {
      storagePath: `${ORG}/${CONDO}/${DOC}/novo.pdf`,
      originalFilename: "novo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
    });

    expect(updated).toBe(true);
    expect(update).toHaveBeenCalledWith({
      storage_path: `${ORG}/${CONDO}/${DOC}/novo.pdf`,
      original_filename: "novo.pdf",
      mime_type: "application/pdf",
      size_bytes: 2048,
    });
    expect(firstEq).toHaveBeenCalledWith("id", DOC);
    expect(secondEq).toHaveBeenCalledWith("condominium_id", CONDO);
  });

  it("exclui registro escopado e mapeia erro", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { id: DOC }, error: null });
    const select = vi.fn(() => ({ maybeSingle }));
    const secondEq = vi.fn(() => ({ select }));
    const firstEq = vi.fn(() => ({ eq: secondEq }));
    const del = vi.fn(() => ({ eq: firstEq }));
    const from = vi.fn(() => ({ delete: del }));

    await expect(deleteDocumentRecord({ from } as never, CONDO, DOC)).resolves.toBe(true);
    expect(del).toHaveBeenCalledTimes(1);

    const failingMaybe = vi
      .fn()
      .mockResolvedValue({ data: null, error: { code: "42501", message: "permission denied" } });
    const failingSelect = vi.fn(() => ({ maybeSingle: failingMaybe }));
    const failingEq2 = vi.fn(() => ({ select: failingSelect }));
    const failingEq1 = vi.fn(() => ({ eq: failingEq2 }));
    const failingDel = vi.fn(() => ({ eq: failingEq1 }));
    const failingFrom = vi.fn(() => ({ delete: failingDel }));

    await expect(
      deleteDocumentRecord({ from: failingFrom } as never, CONDO, DOC),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
