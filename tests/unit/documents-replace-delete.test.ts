import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getActionAuthContextMock,
  getCondominiumForOrganizationMock,
  getDocumentForCondominiumMock,
  getOrganizationStorageUsageMock,
  createDocumentRecordMock,
  updateDocumentFileRecordMock,
  deleteDocumentRecordMock,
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
  updateDocumentFileRecordMock: vi.fn(),
  deleteDocumentRecordMock: vi.fn(),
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
  updateDocumentFileRecord: updateDocumentFileRecordMock,
  deleteDocumentRecord: deleteDocumentRecordMock,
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
  confirmDocumentReplaceAction,
  deleteDocumentAction,
  prepareDocumentReplaceAction,
} from "@/app/(app)/condominios/[id]/documentos/actions";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OBJECT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const OLD_PATH = `${ORG}/${CONDO}/${DOC}/old-object.pdf`;
const NEW_PATH = `${ORG}/${CONDO}/${DOC}/${OBJECT}.pdf`;

const docRow = {
  id: DOC,
  condominium_id: CONDO,
  title: "Contrato",
  description: null,
  storage_bucket: "condominium-documents",
  storage_path: OLD_PATH,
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

const fileValues = {
  condominiumId: CONDO,
  documentId: DOC,
  originalFilename: "novo.pdf",
  mimeType: "application/pdf",
  sizeBytes: "2048",
};

beforeEach(() => {
  getActionAuthContextMock.mockReset();
  getCondominiumForOrganizationMock.mockReset();
  getDocumentForCondominiumMock.mockReset();
  getOrganizationStorageUsageMock.mockReset();
  createDocumentRecordMock.mockReset();
  updateDocumentFileRecordMock.mockReset();
  deleteDocumentRecordMock.mockReset();
  createSignedUploadUrlMock.mockReset();
  createSignedDownloadUrlMock.mockReset();
  removeDocumentObjectMock.mockReset();
  removeDocumentObjectMock.mockResolvedValue(true);
  verifyStoredDocumentObjectMock.mockReset();
  verifyStoredDocumentObjectMock.mockResolvedValue(undefined);
  writeAuditLogMock.mockReset();
  writeAuditLogMock.mockResolvedValue(true);
  revalidatePathMock.mockReset();
  captureExceptionMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("prepareDocumentReplaceAction", () => {
  it("valida campos antes de autenticar", async () => {
    const result = await prepareDocumentReplaceAction(
      makeFormData({ ...fileValues, documentId: "invalido", originalFilename: "x.exe" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.documentId).toBeDefined();
      expect(result.fieldErrors?.originalFilename).toBeDefined();
    }
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("nega documento de outra organização com auditoria", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue(null);

    const result = await prepareDocumentReplaceAction(makeFormData(fileValues));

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
  });

  it("considera o desconto do arquivo atual na cota", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    getOrganizationStorageUsageMock.mockResolvedValue(MAX_ORGANIZATION_STORAGE_BYTES - 2000);
    createSignedUploadUrlMock.mockImplementation(async (_client: unknown, path: string) => ({
      path,
      token: "tok",
      signedUrl: "https://upload",
    }));

    const result = await prepareDocumentReplaceAction(makeFormData(fileValues));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.upload.storagePath).toMatch(
        new RegExp(`^${ORG}/${CONDO}/${DOC}/[0-9a-f-]{36}\\.pdf$`),
      );
      expect(result.upload.storagePath).not.toBe(OLD_PATH);
      expect(result.upload.documentId).toBe(DOC);
    }
  });

  it("rejeita substituição que excederia a cota mesmo descontando o atual", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    getOrganizationStorageUsageMock.mockResolvedValue(MAX_ORGANIZATION_STORAGE_BYTES);

    const result = await prepareDocumentReplaceAction(
      makeFormData({ ...fileValues, sizeBytes: String(docRow.size_bytes + 1) }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.STORAGE_QUOTA_EXCEEDED);
    }
    expect(createSignedUploadUrlMock).not.toHaveBeenCalled();
  });
});

describe("confirmDocumentReplaceAction", () => {
  const confirmValues = { ...fileValues, storagePath: NEW_PATH };

  it("rejeita path divergente do documento", async () => {
    setupAuth();
    const result = await confirmDocumentReplaceAction(
      makeFormData({ ...confirmValues, storagePath: `${ORG}/${CONDO}/${DOC}/outro.pdf` }),
    );
    expect(result.ok).toBe(false);
    expect(verifyStoredDocumentObjectMock).not.toHaveBeenCalled();
  });

  it("atualiza registro, remove objeto antigo e revalida", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    getOrganizationStorageUsageMock.mockResolvedValue(1024);
    updateDocumentFileRecordMock.mockResolvedValue(true);

    const result = await confirmDocumentReplaceAction(makeFormData(confirmValues));

    expect(result).toEqual({
      ok: true,
      documentId: DOC,
      message: "Documento substituído com sucesso.",
    });
    expect(updateDocumentFileRecordMock).toHaveBeenCalledWith(expect.anything(), CONDO, DOC, {
      storagePath: NEW_PATH,
      originalFilename: "novo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
    });
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), OLD_PATH);
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/documentos`);
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/documentos/${DOC}`);
  });

  it("remove novo objeto quando validação falha", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    getOrganizationStorageUsageMock.mockResolvedValue(1024);
    verifyStoredDocumentObjectMock.mockRejectedValue(new AppError("FILE_CONTENT_MISMATCH"));

    const result = await confirmDocumentReplaceAction(makeFormData(confirmValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.FILE_CONTENT_MISMATCH);
    }
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), NEW_PATH);
    expect(updateDocumentFileRecordMock).not.toHaveBeenCalled();
  });

  it("remove novo objeto e audita quando documento some antes da confirmação", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue(null);

    const result = await confirmDocumentReplaceAction(makeFormData(confirmValues));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
    }
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), NEW_PATH);
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "security.access_denied", resourceType: "document" }),
    );
  });
});

describe("deleteDocumentAction", () => {
  it("exclui registro, remove objeto best effort e revalida", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    deleteDocumentRecordMock.mockResolvedValue(true);

    const result = await deleteDocumentAction(
      makeFormData({ condominiumId: CONDO, documentId: DOC }),
    );

    expect(result).toEqual({ ok: true, message: "Documento excluído com sucesso." });
    expect(deleteDocumentRecordMock).toHaveBeenCalledWith(expect.anything(), CONDO, DOC);
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(expect.anything(), OLD_PATH);
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/documentos`);
  });

  it("mantém sucesso lógico se a remoção física retornar false", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: docRow,
    });
    deleteDocumentRecordMock.mockResolvedValue(true);
    removeDocumentObjectMock.mockResolvedValue(false);

    const result = await deleteDocumentAction(
      makeFormData({ condominiumId: CONDO, documentId: DOC }),
    );

    expect(result.ok).toBe(true);
  });

  it("nega exclusão de documento de outra organização com auditoria", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue(null);

    const result = await deleteDocumentAction(
      makeFormData({ condominiumId: CONDO, documentId: DOC }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
    }
    expect(deleteDocumentRecordMock).not.toHaveBeenCalled();
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "document",
        metadata: expect.objectContaining({ operation: "delete_document" }),
      }),
    );
  });
});
