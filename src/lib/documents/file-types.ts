/**
 * Tipos de arquivo permitidos (D-08), limites (D-08), validação de
 * extensão/MIME/magic bytes (D-13) e utilitários de caminho/Storage.
 * Módulo puro (client/server).
 */

export const DOCUMENT_BUCKET = "condominium-documents";
export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20.971.520
export const MAX_ORGANIZATION_STORAGE_BYTES = 5 * 1024 * 1024 * 1024; // 5.368.709.120
export const SIGNED_DOWNLOAD_EXPIRES_IN_SECONDS = 60;
export const DOCUMENT_PAGE_SIZE = 20;

export type DocumentExtension = "pdf" | "docx" | "xlsx" | "pptx" | "txt" | "png" | "jpg";

export interface AllowedDocumentType {
  extension: DocumentExtension;
  mimeType: string;
  label: string;
}

export const ALLOWED_DOCUMENT_TYPES: readonly AllowedDocumentType[] = [
  { extension: "pdf", mimeType: "application/pdf", label: "PDF" },
  {
    extension: "docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    label: "DOCX",
  },
  {
    extension: "xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    label: "XLSX",
  },
  {
    extension: "pptx",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    label: "PPTX",
  },
  { extension: "txt", mimeType: "text/plain", label: "TXT" },
  { extension: "png", mimeType: "image/png", label: "PNG" },
  { extension: "jpg", mimeType: "image/jpeg", label: "JPG/JPEG" },
];

export const DOCUMENT_ACCEPT_ATTRIBUTE =
  ".pdf,.docx,.xlsx,.pptx,.txt,.png,.jpg,.jpeg," +
  ALLOWED_DOCUMENT_TYPES.map((type) => type.mimeType).join(",");

export const ALLOWED_MIME_TYPES = ALLOWED_DOCUMENT_TYPES.map((type) => type.mimeType);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function getCanonicalExtension(filename: string): DocumentExtension | null {
  const base = filename.trim().split(/[\\/]/).pop() ?? "";
  const dotIndex = base.lastIndexOf(".");

  if (dotIndex <= 0 || dotIndex === base.length - 1) {
    return null;
  }

  const raw = base.slice(dotIndex + 1).toLowerCase();
  const normalized = raw === "jpeg" ? "jpg" : raw;
  const allowed = ALLOWED_DOCUMENT_TYPES.find((type) => type.extension === normalized);
  return allowed ? allowed.extension : null;
}

export function getAllowedDocumentType(extension: string): AllowedDocumentType | null {
  const normalized = extension.toLowerCase() === "jpeg" ? "jpg" : extension.toLowerCase();
  return ALLOWED_DOCUMENT_TYPES.find((type) => type.extension === normalized) ?? null;
}

export function normalizeMimeType(mimeType: string | null | undefined): string {
  return (mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

/**
 * Resolve o tipo permitido pela extensão + MIME declarado.
 * MIME vazio/octet-stream é inferido pela extensão permitida; MIME divergente é rejeitado.
 */
export function resolveAllowedDocumentType(
  filename: string,
  declaredMimeType?: string | null,
): AllowedDocumentType | null {
  const extension = getCanonicalExtension(filename);
  if (!extension) {
    return null;
  }

  const type = getAllowedDocumentType(extension);
  if (!type) {
    return null;
  }

  const normalized = normalizeMimeType(declaredMimeType);
  if (!normalized || normalized === "application/octet-stream") {
    return type;
  }

  return normalized === type.mimeType ? type : null;
}

export function getDocumentTypeLabel(mimeType: string): string {
  return ALLOWED_DOCUMENT_TYPES.find((type) => type.mimeType === mimeType)?.label ?? "Arquivo";
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const formatted = value.toLocaleString("pt-BR", {
    maximumFractionDigits: value < 10 ? 1 : 0,
  });

  return `${formatted} ${units[unitIndex]}`;
}

function startsWithBytes(bytes: Uint8Array, expected: number[]): boolean {
  if (bytes.length < expected.length) {
    return false;
  }

  return expected.every((value, index) => bytes[index] === value);
}

function asciiBytes(text: string): number[] {
  return Array.from(text).map((char) => char.charCodeAt(0));
}

/**
 * Valida assinatura binária (D-13) quando aplicável ao formato.
 * OOXML (DOCX/XLSX/PPTX) são containers ZIP (assinatura PK\\x03\\x04).
 * TXT não possui assinatura; rejeita bytes NUL na amostra.
 */
export function validateMagicBytes(extension: DocumentExtension, bytes: Uint8Array): boolean {
  if (bytes.length === 0) {
    return false;
  }

  switch (extension) {
    case "pdf":
      return startsWithBytes(bytes, asciiBytes("%PDF-"));
    case "png":
      return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
    case "docx":
    case "xlsx":
    case "pptx":
      return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]);
    case "txt":
      for (const byte of bytes) {
        if (byte === 0) {
          return false;
        }
      }
      return true;
  }
}

export function buildDocumentStoragePath(params: {
  organizationId: string;
  condominiumId: string;
  documentId: string;
  extension: DocumentExtension;
  objectId?: string;
}): string {
  const objectId = params.objectId ?? crypto.randomUUID();
  return `${params.organizationId}/${params.condominiumId}/${params.documentId}/${objectId}.${params.extension}`;
}

/**
 * Confere se o caminho pertence exatamente a organização/condomínio/documento
 * e tem extensão permitida (defesa contra path tampering vindo do cliente).
 */
export function isValidDocumentStoragePath(
  path: string,
  expected: {
    organizationId: string;
    condominiumId: string;
    documentId: string;
    extension: DocumentExtension;
  },
): boolean {
  const prefix = `${expected.organizationId}/${expected.condominiumId}/${expected.documentId}/`;

  if (!path.startsWith(prefix) || path.length > 1024) {
    return false;
  }

  const remainder = path.slice(prefix.length);
  const pattern = new RegExp(
    `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.${expected.extension}$`,
    "i",
  );

  return pattern.test(remainder);
}

export function sanitizeOriginalFilename(value: string): string {
  const base = value.trim().split(/[\\/]/).pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
}
