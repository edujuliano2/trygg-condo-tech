import { beforeEach, describe, expect, it, vi } from "vitest";

const { extractTextMock, extractRawTextMock } = vi.hoisted(() => ({
  extractTextMock: vi.fn(),
  extractRawTextMock: vi.fn(),
}));

vi.mock("unpdf", () => ({
  extractText: extractTextMock,
}));

vi.mock("mammoth", () => ({
  default: { extractRawText: extractRawTextMock },
}));

import { extractDocumentText, IndexingExtractionError } from "@/server/indexing/extract";

beforeEach(() => {
  extractTextMock.mockReset();
  extractRawTextMock.mockReset();
});

describe("extractDocumentText", () => {
  it("extrai PDF por página com pageNumber 1..N", async () => {
    extractTextMock.mockResolvedValue({
      totalPages: 2,
      text: ["Texto da página 1", "Texto da página 2"],
    });

    const result = await extractDocumentText({
      buffer: Buffer.from("%PDF-1.7 fake"),
      mimeType: "application/pdf",
    });

    expect(extractTextMock).toHaveBeenCalledWith(expect.any(Uint8Array), {
      mergePages: false,
    });
    expect(result.pages).toEqual([
      { pageNumber: 1, text: "Texto da página 1" },
      { pageNumber: 2, text: "Texto da página 2" },
    ]);
  });

  it("extrai DOCX como texto corrido (pageNumber nulo)", async () => {
    extractRawTextMock.mockResolvedValue({ value: "Contrato em DOCX" });

    const result = await extractDocumentText({
      buffer: Buffer.from("PK\u0003\u0004 fake"),
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    expect(result.pages).toEqual([{ pageNumber: null, text: "Contrato em DOCX" }]);
  });

  it("decodifica TXT em UTF-8", async () => {
    const result = await extractDocumentText({
      buffer: Buffer.from("Regimento interno: portaria 24h. Acentuação ção.", "utf8"),
      mimeType: "text/plain",
    });

    expect(result.pages).toEqual([
      { pageNumber: null, text: "Regimento interno: portaria 24h. Acentuação ção." },
    ]);
  });

  it("rejeita mime não indexável com invalid_content", async () => {
    await expect(
      extractDocumentText({
        buffer: Buffer.from("fake"),
        mimeType: "image/png",
      }),
    ).rejects.toMatchObject({ code: "invalid_content" });
  });

  it("mapeia erro do extrator para extraction_failed sem expor detalhes", async () => {
    extractRawTextMock.mockRejectedValue(new Error("detalhe interno do arquivo"));

    const error = await extractDocumentText({
      buffer: Buffer.from("PK fake"),
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(IndexingExtractionError);
    expect((error as IndexingExtractionError).code).toBe("extraction_failed");
    expect((error as Error).message).toBe("extraction_failed");
  });
});
