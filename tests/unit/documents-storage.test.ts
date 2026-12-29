import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchWithTimeoutMock } = vi.hoisted(() => ({
  fetchWithTimeoutMock: vi.fn(),
}));

vi.mock("@/lib/supabase/http", () => ({
  fetchWithTimeout: fetchWithTimeoutMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

import {
  createSignedDownloadUrl,
  createSignedUploadUrl,
  getStoredObjectInfo,
  removeDocumentObject,
  verifyStoredDocumentObject,
} from "@/server/documents/storage";

const PATH = "org/condo/doc/object.pdf";

function setupStorage(overrides: {
  createSignedUploadUrl?: ReturnType<typeof vi.fn>;
  createSignedUrl?: ReturnType<typeof vi.fn>;
  info?: ReturnType<typeof vi.fn>;
  remove?: ReturnType<typeof vi.fn>;
}) {
  const storage = {
    from: vi.fn(() => ({
      createSignedUploadUrl:
        overrides.createSignedUploadUrl ??
        vi.fn().mockResolvedValue({
          data: { path: PATH, token: "token-1", signedUrl: "https://storage/signed-upload" },
          error: null,
        }),
      createSignedUrl:
        overrides.createSignedUrl ??
        vi.fn().mockResolvedValue({
          data: { signedUrl: "https://storage/signed-download" },
          error: null,
        }),
      info:
        overrides.info ??
        vi.fn().mockResolvedValue({
          data: { size: 10, content_type: "application/pdf" },
          error: null,
        }),
      remove: overrides.remove ?? vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
  };
  return { client: { storage } as never, storage };
}

describe("storage helpers", () => {
  beforeEach(() => {
    fetchWithTimeoutMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("createSignedUploadUrl retorna path/token/url e mapeia erro", async () => {
    const { client } = setupStorage({});
    await expect(createSignedUploadUrl(client, PATH)).resolves.toEqual({
      path: PATH,
      token: "token-1",
      signedUrl: "https://storage/signed-upload",
    });

    const { client: failing } = setupStorage({
      createSignedUploadUrl: vi.fn().mockResolvedValue({
        data: null,
        error: { message: "storage down" },
      }),
    });
    await expect(createSignedUploadUrl(failing, PATH)).rejects.toMatchObject({
      code: "STORAGE_UNAVAILABLE",
    });
  });

  it("createSignedDownloadUrl solicita expiração de 60 s com filename", async () => {
    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://signed" },
      error: null,
    });
    const { client } = setupStorage({ createSignedUrl });

    await expect(createSignedDownloadUrl(client, PATH, "contrato.pdf")).resolves.toBe(
      "https://signed",
    );
    expect(createSignedUrl).toHaveBeenCalledWith(PATH, 60, { download: "contrato.pdf" });
  });

  it("getStoredObjectInfo retorna null quando objeto não encontrado e lança em erro de rede", async () => {
    const { client } = setupStorage({
      info: vi.fn().mockResolvedValue({ data: null, error: { message: "Object not found" } }),
    });
    await expect(getStoredObjectInfo(client, PATH)).resolves.toBeNull();

    const { client: network } = setupStorage({
      info: vi.fn().mockResolvedValue({ data: null, error: { message: "Failed to fetch" } }),
    });
    await expect(getStoredObjectInfo(network, PATH)).rejects.toMatchObject({
      code: "STORAGE_UNAVAILABLE",
    });
  });

  it("verifyStoredDocumentObject valida tamanho, MIME e magic bytes", async () => {
    fetchWithTimeoutMock.mockResolvedValue({
      ok: true,
      status: 206,
      arrayBuffer: async () => new TextEncoder().encode("%PDF-1.7").buffer,
    });
    const { client } = setupStorage({});
    await expect(
      verifyStoredDocumentObject(client, PATH, {
        extension: "pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).resolves.toBeUndefined();
    const call = fetchWithTimeoutMock.mock.calls[0] as [
      string,
      { headers: Record<string, string> },
    ];
    expect(call[1].headers.Range).toBe("bytes=0-16383");
  });

  it("verifyStoredDocumentObject rejeita magic bytes/tamanho/MIME divergentes", async () => {
    fetchWithTimeoutMock.mockResolvedValue({
      ok: true,
      status: 206,
      arrayBuffer: async () => new TextEncoder().encode("not-a-pdf").buffer,
    });
    const { client } = setupStorage({});
    await expect(
      verifyStoredDocumentObject(client, PATH, {
        extension: "pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).rejects.toMatchObject({ code: "FILE_CONTENT_MISMATCH" });

    const { client: sizeMismatch } = setupStorage({
      info: vi
        .fn()
        .mockResolvedValue({ data: { size: 999, content_type: "application/pdf" }, error: null }),
    });
    await expect(
      verifyStoredDocumentObject(sizeMismatch, PATH, {
        extension: "pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).rejects.toMatchObject({ code: "FILE_CONTENT_MISMATCH" });

    const { client: mimeMismatch } = setupStorage({
      info: vi
        .fn()
        .mockResolvedValue({ data: { size: 10, content_type: "image/png" }, error: null }),
    });
    await expect(
      verifyStoredDocumentObject(mimeMismatch, PATH, {
        extension: "pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).rejects.toMatchObject({ code: "FILE_CONTENT_MISMATCH" });

    const { client: missing } = setupStorage({
      info: vi.fn().mockResolvedValue({ data: null, error: null }),
    });
    await expect(
      verifyStoredDocumentObject(missing, PATH, {
        extension: "pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).rejects.toMatchObject({ code: "UPLOAD_CONFIRMATION_FAILED" });
  });

  it("removeDocumentObject retorna boolean e não lança", async () => {
    const { client } = setupStorage({});
    await expect(removeDocumentObject(client, PATH)).resolves.toBe(true);

    const { client: failing } = setupStorage({
      remove: vi.fn().mockResolvedValue({ data: null, error: { message: "fail" } }),
    });
    await expect(removeDocumentObject(failing, PATH)).resolves.toBe(false);
  });
});
