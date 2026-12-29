import { describe, expect, it } from "vitest";

import {
  ALLOWED_DOCUMENT_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_ORGANIZATION_STORAGE_BYTES,
  buildDocumentStoragePath,
  formatFileSize,
  getCanonicalExtension,
  getDocumentTypeLabel,
  isValidDocumentStoragePath,
  resolveAllowedDocumentType,
  sanitizeOriginalFilename,
  validateMagicBytes,
} from "@/lib/documents/file-types";

describe("constantes D-08", () => {
  it("usa base binária aprovada", () => {
    expect(MAX_FILE_SIZE_BYTES).toBe(20 * 1024 * 1024);
    expect(MAX_ORGANIZATION_STORAGE_BYTES).toBe(5 * 1024 * 1024 * 1024);
  });

  it("tem os 7 tipos aprovados", () => {
    expect(ALLOWED_DOCUMENT_TYPES.map((type) => type.extension)).toEqual([
      "pdf",
      "docx",
      "xlsx",
      "pptx",
      "txt",
      "png",
      "jpg",
    ]);
  });
});

describe("extensão/MIME", () => {
  it("normaliza jpeg para jpg e ignora caixa", () => {
    expect(getCanonicalExtension("CONTRATO.JPEG")).toBe("jpg");
    expect(getCanonicalExtension("foto.JPG")).toBe("jpg");
    expect(getCanonicalExtension("arquivo.pdf")).toBe("pdf");
    expect(getCanonicalExtension("semextensao")).toBeNull();
    expect(getCanonicalExtension("arquivo.exe")).toBeNull();
  });

  it("aceita tipo permitido e rejeita divergência de MIME", () => {
    expect(resolveAllowedDocumentType("doc.pdf", "application/pdf")?.extension).toBe("pdf");
    expect(
      resolveAllowedDocumentType(
        "doc.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      )?.extension,
    ).toBe("docx");
    expect(resolveAllowedDocumentType("doc.pdf", "image/png")).toBeNull();
    expect(resolveAllowedDocumentType("doc.exe", "application/pdf")).toBeNull();
    // MIME vazio/octet-stream é inferido pela extensão permitida
    expect(resolveAllowedDocumentType("doc.pdf", "")?.mimeType).toBe("application/pdf");
    expect(resolveAllowedDocumentType("doc.pdf", "application/octet-stream")?.mimeType).toBe(
      "application/pdf",
    );
  });

  it("retorna rótulo do tipo", () => {
    expect(getDocumentTypeLabel("application/pdf")).toBe("PDF");
    expect(getDocumentTypeLabel("image/jpeg")).toBe("JPG/JPEG");
    expect(getDocumentTypeLabel("application/x-unknown")).toBe("Arquivo");
  });
});

describe("magic bytes", () => {
  it("valida assinaturas de PDF, PNG, JPEG, OOXML e TXT", () => {
    const text = (value: string) => new TextEncoder().encode(value);

    expect(validateMagicBytes("pdf", text("%PDF-1.7"))).toBe(true);
    expect(validateMagicBytes("pdf", text("not-pdf"))).toBe(false);
    expect(
      validateMagicBytes("png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe(true);
    expect(validateMagicBytes("jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(validateMagicBytes("docx", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))).toBe(true);
    expect(validateMagicBytes("xlsx", new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(validateMagicBytes("pptx", new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(validateMagicBytes("docx", text("%PDF-1.7"))).toBe(false);
    expect(validateMagicBytes("txt", text("conteúdo texto"))).toBe(true);
    expect(validateMagicBytes("txt", new Uint8Array([0x61, 0x00, 0x62]))).toBe(false);
    expect(validateMagicBytes("pdf", new Uint8Array([]))).toBe(false);
  });
});

describe("caminho/Storage", () => {
  const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const condo = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const doc = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  it("gera caminho org/condomínio/documento/uuid.ext", () => {
    const path = buildDocumentStoragePath({
      organizationId: org,
      condominiumId: condo,
      documentId: doc,
      extension: "pdf",
      objectId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    });

    expect(path).toBe(`${org}/${condo}/${doc}/dddddddd-dddd-4ddd-8ddd-dddddddddddd.pdf`);
  });

  it("valida caminho esperado e rejeita path tampering/extensão divergente", () => {
    const valid = `${org}/${condo}/${doc}/dddddddd-dddd-4ddd-8ddd-dddddddddddd.pdf`;
    expect(
      isValidDocumentStoragePath(valid, {
        organizationId: org,
        condominiumId: condo,
        documentId: doc,
        extension: "pdf",
      }),
    ).toBe(true);
    expect(
      isValidDocumentStoragePath(valid, {
        organizationId: org,
        condominiumId: condo,
        documentId: doc,
        extension: "png",
      }),
    ).toBe(false);
    expect(
      isValidDocumentStoragePath(`${org}/${condo}/${doc}/../x.pdf`, {
        organizationId: org,
        condominiumId: condo,
        documentId: doc,
        extension: "pdf",
      }),
    ).toBe(false);
    expect(
      isValidDocumentStoragePath(`${org}/${condo}/other/u.pdf`, {
        organizationId: org,
        condominiumId: condo,
        documentId: doc,
        extension: "pdf",
      }),
    ).toBe(false);
  });

  it("sanitiza nome original e formata tamanho", () => {
    expect(sanitizeOriginalFilename("  C:\\pasta\\contrato.pdf ")).toBe("contrato.pdf");
    expect(sanitizeOriginalFilename("a\u0000b.pdf")).toBe("ab.pdf");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1,5 KB");
    expect(formatFileSize(20971520)).toBe("20 MB");
  });
});
