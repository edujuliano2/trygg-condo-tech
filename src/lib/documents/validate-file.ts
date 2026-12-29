import { ERROR_MESSAGES } from "@/lib/errors";

import {
  MAX_FILE_SIZE_BYTES,
  getCanonicalExtension,
  resolveAllowedDocumentType,
  validateMagicBytes,
  type AllowedDocumentType,
  type DocumentExtension,
} from "@/lib/documents/file-types";

export type DocumentFileValidationResult =
  | {
      ok: true;
      type: AllowedDocumentType;
      extension: DocumentExtension;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
    }
  | {
      ok: false;
      message: string;
    };

/**
 * Validação de arquivo no cliente (D-08/D-13): extensão + MIME + tamanho +
 * magic bytes dos primeiros 16 KB. O servidor revalida (barreira final).
 */
export async function validateDocumentFile(file: File): Promise<DocumentFileValidationResult> {
  if (!file || file.size <= 0) {
    return { ok: false, message: "O arquivo está vazio." };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { ok: false, message: ERROR_MESSAGES.FILE_TOO_LARGE };
  }

  const extension = getCanonicalExtension(file.name);

  if (!extension) {
    return { ok: false, message: ERROR_MESSAGES.FILE_TYPE_NOT_ALLOWED };
  }

  const allowed = resolveAllowedDocumentType(file.name, file.type);

  if (!allowed) {
    return { ok: false, message: "O tipo do arquivo não corresponde à extensão informada." };
  }

  let head: Uint8Array;

  try {
    const slice = file.slice(0, 16384);
    const buffer = await slice.arrayBuffer();
    head = new Uint8Array(buffer);
  } catch {
    return {
      ok: false,
      message: "Não foi possível ler o arquivo selecionado. Tente novamente.",
    };
  }

  if (!validateMagicBytes(extension, head)) {
    return { ok: false, message: ERROR_MESSAGES.FILE_CONTENT_MISMATCH };
  }

  return {
    ok: true,
    type: allowed,
    extension,
    originalFilename: file.name
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 255),
    mimeType: allowed.mimeType,
    sizeBytes: file.size,
  };
}
