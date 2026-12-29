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
  scheduleDocumentIndexingMock,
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
  scheduleDocumentIndexingMock: vi.fn(),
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

vi.mock("@/server/indexing/service", () => ({
  scheduleDocumentIndexing: scheduleDocumentIndexingMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { ERROR_MESSAGES } from "@/lib/errors";
import {
  confirmDocumentUploadAction,
  retryDocumentIndexingAction,
} from "@/app/(app)/condominios/[id]/documentos/actions";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OBJECT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PATH = `${ORG}/${CONDO}/${DOC}/${OBJECT}.pdf`;

const baseDoc = {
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
  indexing_status: "failed" as const,
  indexing_error: "extraction_failed",
  indexing_started_at: null,
  indexed_at: null,
  created_at: "2026-12-29T00:00:00Z",
  updated_at: "2026-12-29T00:00:00Z",
};

function setupAuth(options: { session?: { access_token?: string } | null } = {}) {
  const getSession = vi.fn(async () => ({
    data: { session: options.session === undefined ? { access_token: "tok" } : options.session },
  }));
  const auth = {
    ok: true as const,
    supabase: { from: vi.fn(), auth: { getSession } },
    context: {
      user: { id: "user-1", email: "user@example.com" },
      organization: { id: ORG, name: "Organização A" },
      membership: { id: "m1", organization_id: ORG, user_id: "user-1", role: "owner" as const },
      role: "owner" as const,
    },
  };
  getActionAuthContextMock.mockResolvedValue(auth);
  return { auth, getSession };
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

const ids = { condominiumId: CONDO, documentId: DOC };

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
  verifyStoredDocumentObjectMock.mockReset();
  verifyStoredDocumentObjectMock.mockResolvedValue(undefined);
  writeAuditLogMock.mockReset();
  writeAuditLogMock.mockResolvedValue(true);
  revalidatePathMock.mockReset();
  captureExceptionMock.mockReset();
  scheduleDocumentIndexingMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("retryDocumentIndexingAction", () => {
  it("agenda indexação para documento em falha do próprio tenant", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: { ...baseDoc, indexing_status: "failed" },
    });

    const result = await retryDocumentIndexingAction(makeFormData(ids));

    expect(result).toEqual({ ok: true, message: "Indexação solicitada." });
    expect(scheduleDocumentIndexingMock).toHaveBeenCalledWith({
      condominiumId: CONDO,
      documentId: DOC,
      userId: "user-1",
      accessToken: "tok",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/documentos/${DOC}`);
  });

  it("nega documento de outro tenant com auditoria", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue(null);

    const result = await retryDocumentIndexingAction(makeFormData(ids));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
    }
    expect(scheduleDocumentIndexingMock).not.toHaveBeenCalled();
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "document",
        resourceId: DOC,
      }),
    );
  });

  it("rejeita formato não indexável (D-16)", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: {
        ...baseDoc,
        mime_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        indexing_status: "not_indexed",
      },
    });

    const result = await retryDocumentIndexingAction(makeFormData(ids));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.DOCUMENT_NOT_INDEXABLE);
    }
    expect(scheduleDocumentIndexingMock).not.toHaveBeenCalled();
  });

  it("não reagenda documento já indexado", async () => {
    setupAuth();
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: { ...baseDoc, indexing_status: "indexed", indexed_at: "2026-12-29T00:00:00Z" },
    });

    const result = await retryDocumentIndexingAction(makeFormData(ids));

    expect(result).toEqual({ ok: true, message: "Documento já está indexado." });
    expect(scheduleDocumentIndexingMock).not.toHaveBeenCalled();
  });

  it("não reagenda indexação em andamento recente, mas permite quando stale (>10 min)", async () => {
    setupAuth();
    const recent = new Date(Date.now() - 60_000).toISOString();
    const stale = new Date(Date.now() - 11 * 60_000).toISOString();

    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: { ...baseDoc, indexing_status: "indexing", indexing_started_at: recent },
    });
    const recentResult = await retryDocumentIndexingAction(makeFormData(ids));
    expect(recentResult).toEqual({ ok: true, message: "A indexação já está em andamento." });
    expect(scheduleDocumentIndexingMock).not.toHaveBeenCalled();

    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: { ...baseDoc, indexing_status: "indexing", indexing_started_at: stale },
    });
    const staleResult = await retryDocumentIndexingAction(makeFormData(ids));
    expect(staleResult).toEqual({ ok: true, message: "Indexação solicitada." });
    expect(scheduleDocumentIndexingMock).toHaveBeenCalledTimes(1);
  });

  it("retorna erro controlado quando não há token de sessão para agendar", async () => {
    setupAuth({ session: null });
    getDocumentForCondominiumMock.mockResolvedValue({
      condominium: { id: CONDO, name: "Bloco A" },
      document: { ...baseDoc, indexing_status: "failed" },
    });

    const result = await retryDocumentIndexingAction(makeFormData(ids));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toMatch(/Não foi possível iniciar a indexação/i);
    }
    expect(scheduleDocumentIndexingMock).not.toHaveBeenCalled();
  });
});

describe("agendamento da indexação após upload", () => {
  it("agenda indexação ao confirmar upload de PDF (D-17)", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    createDocumentRecordMock.mockResolvedValue(baseDoc);

    const result = await confirmDocumentUploadAction(
      makeFormData({
        condominiumId: CONDO,
        documentId: DOC,
        storagePath: PATH,
        title: "Contrato",
        description: "",
        originalFilename: "contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: "1024",
      }),
    );

    expect(result.ok).toBe(true);
    expect(scheduleDocumentIndexingMock).toHaveBeenCalledWith({
      condominiumId: CONDO,
      documentId: DOC,
      userId: "user-1",
      accessToken: "tok",
    });
  });

  it("usa o id persistido retornado pelo banco no retorno e na indexação (regressão de redirect/auditoria)", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getOrganizationStorageUsageMock.mockResolvedValue(0);
    const persistedId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    createDocumentRecordMock.mockResolvedValue({ ...baseDoc, id: persistedId });

    const result = await confirmDocumentUploadAction(
      makeFormData({
        condominiumId: CONDO,
        documentId: DOC,
        storagePath: PATH,
        title: "Contrato",
        description: "",
        originalFilename: "contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: "1024",
      }),
    );

    expect(result).toEqual({
      ok: true,
      documentId: persistedId,
      message: "Documento enviado com sucesso.",
    });
    expect(createDocumentRecordMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ id: DOC }),
    );
    expect(scheduleDocumentIndexingMock).toHaveBeenCalledWith({
      condominiumId: CONDO,
      documentId: persistedId,
      userId: "user-1",
      accessToken: "tok",
    });
  });
});
