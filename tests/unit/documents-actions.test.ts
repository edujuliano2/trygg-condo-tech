import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getActionAuthContextMock,
  getCondominiumForOrganizationMock,
  getDocumentForCondominiumMock,
  getOrganizationStorageUsageMock,
  createDocumentRecordMock,
  createSignedUploadUrlMock,
  createSignedDownloadUrlMock,
  removeDocumentObjectMock,
  verifyStoredDocumentObjectMock,
  writeAuditLogMock,
  revalidatePathMock,
  captureExceptionMock,
} = vi.hoisted(() => ({
  getActionAuthContextMock: vi.fn(),
  getCondominiumForOrganizationMock: vi.fn(),
  getDocumentForCondominiumMock: vi.fn(),
  getOrganizationStorageUsageMock: vi.fn(),
  createDocumentRecordMock: vi.fn(),
  createSignedUploadUrlMock: vi.fn(),
  createSignedDownloadUrlMock: vi.fn(),
  removeDocumentObjectMock: vi.fn(),
  verifyStoredDocumentObjectMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: getActionAuthContextMock,
}));

vi.mock("@/server/documents/service", () => ({
  getCondominiumForOrganization: getCondominiumForOrganizationMock,
  getDocumentForCondominium: getDocumentForCondominiumMock,
  getOrganizationStorageUsage: getOrganizationStorageUsageMock,
  createDocumentRecord: createDocumentRecordMock,
}));

vi.mock("@/server/documents/storage", () => ({
  createSignedUploadUrl: createSignedUploadUrlMock,
  createSignedDownloadUrl: createSignedDownloadUrlMock,
  removeDocumentObject: removeDocumentObjectMock,
  verifyStoredDocumentObject: verifyStoredDocumentObjectMock,
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { AppError, ERROR_MESSAGES } from "@/lib/errors";
import { MAX_ORGANIZATION_STORAGE_BYTES } from "@/lib/documents/file-types";
import {
  confirmDocumentUploadAction,
  prepareDocumentUploadAction,
  requestDocumentDownloadAction,
} from "@/app/(app)/condominios/[id]/documentos/actions";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OBJECT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PATH = `${ORG}/${CONDO}/${DOC}/${OBJECT}.pdf`;

const docRow = {
  id: DOC,
  condominium_id: CONDO,
  title: "Contrato",
  description: null,
  storage_bucket: "condominium-documents",
  storage_path: PATH,
  original_filename: "contrato.pdf",
  mime_type: "application/pdf",
  size_bytes: 1024,
  uploaded_by: "user-1",
  uploaded_by_name: "User 1",
  created_at: "2026-12-29T00:00:00Z",
  updated_at: "2026-12-29T00:00:00Z",
};

function setupAuth() {
  const auth = {
    ok: true as const,
    supabase: { from: vi.fn() },
    context: {
      user: { id: "user-1", email: "user@example.com" },
      organization: { id: ORG, name: "Organização A" },
      membership: { id: "m1", organization_id: ORG, user_id: "user-1", role: "owner" as const },
      role: "owner" as const,
    },
  };
  getActionAuthContextMock.mockResolvedValue(auth);
  return auth;
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

const uploadValues = {
  condominiumId: CONDO,
  title: "Contrato",
  description: "",
  originalFilename: "contrato.pdf",
  mimeType: "application/pdf",
  sizeBytes: "1024",
};

beforeEach(() => {
  getActionAuthContextMock.mockReset();
  getCondominiumForOrganizationMock.mockReset();
  getDocumentForCondominiumMock.mockReset();
  getOrganizationStorageUsageMock.mockReset();
  createDocumentRecordMock.mockReset();
  createSignedUploadUrlMock.mockReset();
  createSignedDownloadUrlMock.mockReset();
  removeDocumentObjectMock.mockReset();
  removeDocumentObjectMock.mockResolvedValue(true);
  verifyStoredDocumentObjectMock.mockReset();
  writeAuditLogMock.mockReset();
  writeAuditLogMock.mockResolvedValue(true);
  revalidatePathMock.mockReset();
  captureExceptionMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("prepareDocumentUploadAction", () => {
  it("valida metadados/formato antes de autenticar", async () => {
    const result = await prepareDocumentUploadAction(
      makeFormData({ ...uploadValues, originalFilename: "malware.exe", title: "a".repeat(151) }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.originalFilename).toBeDefined();
      expect(result.fieldErrors?.title).toBeDefined();
    }
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("nega condomínio de outra organização com auditoria security.access_denied", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue(null);

    const result = await prepareDocumentUploadAction(makeFormData(uploadValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.NOT_FOUND);
    }
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        actorUserId: "user-1",
        organizationId: ORG,
        resourceType: "condominium",
        resourceId: CONDO,
      }),
    );
  });

  it("rejeita quando excede a cota da organização (5 GiB)", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(MAX_ORGANIZATION_STORAGE_BYTES);

    const result = await prepareDocumentUploadAction(makeFormData(uploadValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.STORAGE_QUOTA_EXCEEDED);
    }
    expect(createSignedUploadUrlMock).not.toHaveBeenCalled();
  });

  it("prepara upload com path org/condo/doc/uuid.ext e dados normalizados", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    createSignedUploadUrlMock.mockImplementation(async (_client: unknown, path: string) => ({
      path,
      token: "upload-token",
      signedUrl: "https://storage/upload",
    }));

    const result = await prepareDocumentUploadAction(
      makeFormData({ ...uploadValues, title: "  ", description: "  Descrição  " }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.upload.storagePath).toMatch(
        new RegExp(`^${ORG}/${CONDO}/${result.upload.documentId}/[0-9a-f-]{36}\\.pdf$`),
      );
      expect(result.upload.title).toBe("contrato.pdf");
      expect(result.upload.description).toBe("Descrição");
      expect(result.upload.token).toBe("upload-token");
      expect(result.upload.mimeType).toBe("application/pdf");
    }
  });

  it("propaga STORAGE_UNAVAILABLE em falha do Storage", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    createSignedUploadUrlMock.mockRejectedValue(new AppError("STORAGE_UNAVAILABLE"));

    const result = await prepareDocumentUploadAction(makeFormData(uploadValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.STORAGE_UNAVAILABLE);
    }
    // O helper de Storage já captura a exceção; a ação não duplica o envio.
    expect(captureExceptionMock).not.toHaveBeenCalled();
  });
});

describe("confirmDocumentUploadAction", () => {
  const confirmValues = {
    ...uploadValues,
    documentId: DOC,
    storagePath: PATH,
  };

  it("rejeita caminho que não corresponde a org/condomínio/documento", async () => {
    setupAuth();
    const result = await confirmDocumentUploadAction(
      makeFormData({ ...confirmValues, storagePath: `${ORG}/${CONDO}/${DOC}/outro.pdf` }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.UPLOAD_CONFIRMATION_FAILED);
    }
    expect(verifyStoredDocumentObjectMock).not.toHaveBeenCalled();
  });

  it("confirma upload válido, cria registro e revalida lista", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    verifyStoredDocumentObjectMock.mockResolvedValue(undefined);
    createDocumentRecordMock.mockResolvedValue(docRow);

    const result = await confirmDocumentUploadAction(makeFormData(confirmValues));

    expect(result).toEqual({
      ok: true,
      documentId: DOC,
      message: "Documento enviado com sucesso.",
    });
    expect(verifyStoredDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), PATH, {
      extension: "pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    });
    expect(createDocumentRecordMock).toHaveBeenCalledWith(expect.anything(), {
      id: DOC,
      condominiumId: CONDO,
      title: "Contrato",
      description: null,
      storagePath: PATH,
      originalFilename: "contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    });
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/documentos`);
  });

  it("remove objeto enviado quando magic bytes/tamanho não conferem", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    verifyStoredDocumentObjectMock.mockRejectedValue(new AppError("FILE_CONTENT_MISMATCH"));

    const result = await confirmDocumentUploadAction(makeFormData(confirmValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.FILE_CONTENT_MISMATCH);
    }
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), PATH);
    expect(createDocumentRecordMock).not.toHaveBeenCalled();
  });

  it("remove objeto e retorna cota quando trigger de quota rejeita", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    verifyStoredDocumentObjectMock.mockResolvedValue(undefined);
    createDocumentRecordMock.mockRejectedValue(new AppError("STORAGE_QUOTA_EXCEEDED"));

    const result = await confirmDocumentUploadAction(makeFormData(confirmValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.STORAGE_QUOTA_EXCEEDED);
    }
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), PATH);
  });
});

describe("requestDocumentDownloadAction", () => {
  it("gera URL assinada e audita document.downloaded sem URL", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    createSignedDownloadUrlMock.mockResolvedValue("https://storage/signed-download");

    const result = await requestDocumentDownloadAction(
      makeFormData({ condominiumId: CONDO, documentId: DOC }),
    );

    expect(result).toEqual({ ok: true, url: "https://storage/signed-download" });
    expect(createSignedDownloadUrlMock).toHaveBeenCalledWith(
      expect.anything(),
      PATH,
      "contrato.pdf",
    );
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: ORG,
      action: "document.downloaded",
      resourceType: "document",
      resourceId: DOC,
      metadata: {},
    });
    expect(JSON.stringify(writeAuditLogMock.mock.calls[0]?.[0])).not.toContain("signed-download");
  });

  it("nega download de documento de outra organização com auditoria e mensagem genérica", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue(null);

    const result = await requestDocumentDownloadAction(
      makeFormData({ condominiumId: CONDO, documentId: DOC }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
    }
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "document",
        resourceId: DOC,
      }),
    );
    expect(createSignedDownloadUrlMock).not.toHaveBeenCalled();
  });
});
