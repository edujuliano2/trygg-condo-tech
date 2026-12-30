import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, condominiumMock, transcribeMock, auditMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  condominiumMock: vi.fn(),
  transcribeMock: vi.fn(),
  auditMock: vi.fn(async () => true),
}));

vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: authMock,
}));
vi.mock("@/server/documents/service", () => ({
  getCondominiumForOrganization: condominiumMock,
}));
vi.mock("@/server/audit/audit-logger", () => ({ writeAuditLog: auditMock }));
vi.mock("@/server/transcription/service", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/server/transcription/service")>();
  return {
    ...original,
    transcribeAudio: transcribeMock,
  };
});

import { AppError } from "@/lib/errors";
import { POST, GET } from "@/app/api/transcriptions/route";

const CONDO = "11111111-1111-4111-8111-111111111111";

const authContext = {
  ok: true as const,
  supabase: {},
  context: {
    organization: { id: "org-1", name: "Org" },
    user: { id: "user-1" },
    role: "member" as const,
  },
};

interface FakeFile {
  name: string;
  type: string;
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

function makeAudioFile(
  mime = "audio/webm;codecs=opus",
  size = 2048,
  prefix: number[] = [0x1a, 0x45, 0xdf, 0xa3],
): FakeFile {
  const buffer = new ArrayBuffer(size);
  const bytes = new Uint8Array(buffer);
  prefix.forEach((value, index) => {
    if (index < bytes.length) {
      bytes[index] = value;
    }
  });
  return {
    name: "audio.webm",
    type: mime,
    size,
    arrayBuffer: async () => buffer,
  };
}

function buildRequest(
  options: {
    file?: FakeFile | null;
    condominiumId?: string | null;
    durationMs?: string;
    headers?: Record<string, string>;
    formDataThrows?: boolean;
  } = {},
): Request {
  const entries = new Map<string, unknown>();
  if (options.condominiumId !== null) {
    entries.set("condominiumId", options.condominiumId ?? CONDO);
  }
  entries.set("durationMs", options.durationMs ?? "5000");
  if (options.file !== null) {
    entries.set("file", options.file ?? makeAudioFile());
  }

  const headers = new Headers({
    "content-type": "multipart/form-data; boundary=test",
    ...(options.headers ?? {}),
  });

  return {
    headers,
    formData: async () => {
      if (options.formDataThrows) {
        throw new Error("invalid form data");
      }
      return {
        get: (key: string) => entries.get(key) ?? null,
      };
    },
  } as unknown as Request;
}

beforeEach(() => {
  authMock.mockReset();
  condominiumMock.mockReset();
  transcribeMock.mockReset();
  auditMock.mockClear();
  authMock.mockResolvedValue(authContext);
  condominiumMock.mockResolvedValue({ id: CONDO, name: "Condomínio Alfa" });
  transcribeMock.mockResolvedValue({ ok: true, text: "Texto transcrito" });
});

describe("POST /api/transcriptions", () => {
  it("nega sem sessão com 401 e não chama serviço", async () => {
    authMock.mockResolvedValue({ ok: false, error: new AppError("UNAUTHENTICATED") });

    const response = await POST(buildRequest());
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("nega condomínio de outra organização com 404 genérico e auditoria", async () => {
    condominiumMock.mockResolvedValue(null);

    const response = await POST(buildRequest());
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(transcribeMock).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "condominium",
        resourceId: CONDO,
      }),
    );
  });

  it("retorna 200 somente com { text } e Cache-Control no-store", async () => {
    const response = await POST(buildRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ text: "Texto transcrito" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(transcribeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        condominiumId: CONDO,
        userId: "user-1",
        organizationId: "org-1",
        durationMs: 5000,
        mimeType: "audio/webm",
      }),
    );
  });

  it("rejeita método diferente de POST com 405", async () => {
    const response = GET();
    expect(response.status).toBe(405);
    expect(await response.json()).toMatchObject({ ok: false, code: "METHOD_NOT_ALLOWED" });
  });

  it("rejeita Content-Type inválido, campos ausentes e multipart inválido", async () => {
    const nonMultipart = await POST(
      buildRequest({ headers: { "content-type": "application/json" } }),
    );
    expect(nonMultipart.status).toBe(400);

    const invalidMultipart = await POST(buildRequest({ formDataThrows: true }));
    expect(invalidMultipart.status).toBe(400);

    const missingFile = await POST(buildRequest({ file: null }));
    expect(missingFile.status).toBe(400);

    const invalidCondo = await POST(buildRequest({ condominiumId: "inválido" }));
    expect(invalidCondo.status).toBe(400);

    const invalidDuration = await POST(buildRequest({ durationMs: "100" }));
    expect(invalidDuration.status).toBe(400);
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("rejeita MIME não suportado/assinatura inválida, tamanho acima de 4 MB e áudio curto", async () => {
    const badMime = await POST(buildRequest({ file: makeAudioFile("text/plain") }));
    expect(badMime.status).toBe(415);
    expect((await badMime.json()).code).toBe("UNSUPPORTED_MEDIA_TYPE");

    const badSignature = await POST(
      buildRequest({ file: makeAudioFile("audio/webm;codecs=opus", 2048, [0, 0, 0, 0]) }),
    );
    expect(badSignature.status).toBe(415);

    const tooLarge = await POST(
      buildRequest({ file: makeAudioFile("audio/webm;codecs=opus", 4_000_001) }),
    );
    expect(tooLarge.status).toBe(413);
    expect((await tooLarge.json()).code).toBe("FILE_TOO_LARGE");

    const tooShort = await POST(
      buildRequest({ file: makeAudioFile("audio/webm;codecs=opus", 100) }),
    );
    expect(tooShort.status).toBe(422);
    expect((await tooShort.json()).code).toBe("AUDIO_INVALID");
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("rejeita por Content-Length excedente antes de processar", async () => {
    const response = await POST(buildRequest({ headers: { "content-length": "5000000" } }));
    expect(response.status).toBe(413);
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("mapeia limites/erros do serviço para respostas padronizadas", async () => {
    transcribeMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      code: "AI_USAGE_LIMIT_EXCEEDED",
      message: "Limite de transcrições atingido nesta hora (20/20).",
    });

    const response = await POST(buildRequest());
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({
      ok: false,
      code: "AI_USAGE_LIMIT_EXCEEDED",
    });
  });
});
