import { describe, expect, it } from "vitest";

import { fieldErrorsFromZod } from "@/lib/validation/helpers";
import {
  confirmDocumentUploadSchema,
  documentActionIdsSchema,
  documentMetadataSchema,
  normalizeDocumentDescription,
  prepareDocumentUploadSchema,
  resolveDocumentTitle,
} from "@/lib/validation/document";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("documentMetadataSchema", () => {
  it("valida título e descrição com limites", () => {
    expect(
      documentMetadataSchema.safeParse({ title: "Contrato", description: "Teste" }).success,
    ).toBe(true);
    expect(
      documentMetadataSchema.safeParse({ title: "a".repeat(151), description: "" }).success,
    ).toBe(false);
    expect(
      documentMetadataSchema.safeParse({ title: "ok", description: "a".repeat(501) }).success,
    ).toBe(false);
  });

  it("resolve título padrão pelo nome do arquivo e normaliza descrição", () => {
    expect(resolveDocumentTitle("", "contrato.pdf")).toBe("contrato.pdf");
    expect(resolveDocumentTitle("  Meu título  ", "contrato.pdf")).toBe("Meu título");
    expect(resolveDocumentTitle("", "a".repeat(200) + ".pdf")).toHaveLength(150);
    expect(normalizeDocumentDescription("   ")).toBeNull();
    expect(normalizeDocumentDescription("  Descrição  ")).toBe("Descrição");
  });
});

describe("prepareDocumentUploadSchema", () => {
  const valid = {
    condominiumId: ID,
    title: "Contrato",
    description: "",
    originalFilename: "contrato.pdf",
    mimeType: "application/pdf",
    sizeBytes: "1024",
  };

  it("aceita upload válido e converte sizeBytes", () => {
    const result = prepareDocumentUploadSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sizeBytes).toBe(1024);
      expect(result.data.originalFilename).toBe("contrato.pdf");
    }
  });

  it("rejeita formato não permitido e MIME divergente", () => {
    const badExt = prepareDocumentUploadSchema.safeParse({
      ...valid,
      originalFilename: "malware.exe",
    });
    expect(badExt.success).toBe(false);
    if (!badExt.success) {
      expect(fieldErrorsFromZod(badExt.error).originalFilename?.[0]).toMatch(/formato/i);
    }

    const badMime = prepareDocumentUploadSchema.safeParse({ ...valid, mimeType: "image/png" });
    expect(badMime.success).toBe(false);
    if (!badMime.success) {
      expect(fieldErrorsFromZod(badMime.error).mimeType?.[0]).toMatch(/não corresponde/i);
    }
  });

  it("rejeita arquivo acima de 20 MB ou vazio", () => {
    const tooLarge = prepareDocumentUploadSchema.safeParse({
      ...valid,
      sizeBytes: String(20 * 1024 * 1024 + 1),
    });
    expect(tooLarge.success).toBe(false);
    const empty = prepareDocumentUploadSchema.safeParse({ ...valid, sizeBytes: "0" });
    expect(empty.success).toBe(false);
  });

  it("sanitiza nome original com caminho", () => {
    const result = prepareDocumentUploadSchema.safeParse({
      ...valid,
      originalFilename: "C:\\tmp\\doc.pdf",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.originalFilename).toBe("doc.pdf");
    }
  });
});

describe("confirmDocumentUploadSchema / documentActionIdsSchema", () => {
  it("valida confirmação com IDs/caminho", () => {
    const result = confirmDocumentUploadSchema.safeParse({
      condominiumId: ID,
      documentId: ID,
      storagePath: `${ID}/${ID}/${ID}/obj.pdf`,
      title: "Doc",
      description: "",
      originalFilename: "doc.pdf",
      mimeType: "application/pdf",
      sizeBytes: "10",
    });
    expect(result.success).toBe(true);
  });

  it("valida IDs de ação", () => {
    expect(documentActionIdsSchema.safeParse({ condominiumId: ID, documentId: ID }).success).toBe(
      true,
    );
    expect(documentActionIdsSchema.safeParse({ condominiumId: "x", documentId: ID }).success).toBe(
      false,
    );
  });
});
