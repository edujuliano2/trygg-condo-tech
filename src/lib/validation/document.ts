import { z } from "zod";

import { ERROR_MESSAGES } from "@/lib/errors";
import {
  MAX_FILE_SIZE_BYTES,
  getCanonicalExtension,
  resolveAllowedDocumentType,
  sanitizeOriginalFilename,
} from "@/lib/documents/file-types";

/**
 * Esquemas de validação de documentos (cliente/servidor).
 * D-08 (formatos/limites), D-09 (título/descrição), D-13 (extensão/MIME).
 */

export const documentUuidSchema = z
  .string()
  .trim()
  .min(1, { message: "Identificador inválido." })
  .pipe(z.uuid({ error: "Identificador inválido." }));

export const documentTitleInputSchema = z
  .string()
  .trim()
  .max(150, { message: "O título deve ter no máximo 150 caracteres." });

export const documentDescriptionInputSchema = z
  .string()
  .trim()
  .max(500, { message: "A descrição deve ter no máximo 500 caracteres." });

export const documentMetadataSchema = z.object({
  title: documentTitleInputSchema,
  description: documentDescriptionInputSchema,
});

export const documentOriginalFilenameSchema = z
  .string()
  .transform((value) => sanitizeOriginalFilename(value))
  .pipe(
    z
      .string()
      .min(1, { message: "Selecione um arquivo." })
      .max(255, { message: "O nome do arquivo deve ter no máximo 255 caracteres." }),
  );

export const documentMimeTypeSchema = z
  .string()
  .trim()
  .min(1, { message: "Tipo de arquivo inválido." });

export const documentSizeSchema = z.coerce
  .number()
  .int({ message: "Tamanho de arquivo inválido." })
  .positive({ message: "O arquivo está vazio." })
  .max(MAX_FILE_SIZE_BYTES, { message: ERROR_MESSAGES.FILE_TOO_LARGE });

export const documentStoragePathSchema = z
  .string()
  .trim()
  .min(1, { message: "Caminho de arquivo inválido." })
  .max(1024, { message: "Caminho de arquivo inválido." });

const fileFields = {
  originalFilename: documentOriginalFilenameSchema,
  mimeType: documentMimeTypeSchema,
  sizeBytes: documentSizeSchema,
};

function refineAllowedFile(
  data: { originalFilename: string; mimeType: string },
  ctx: z.RefinementCtx,
) {
  const extension = getCanonicalExtension(data.originalFilename);

  if (!extension) {
    ctx.addIssue({
      code: "custom",
      path: ["originalFilename"],
      message: ERROR_MESSAGES.FILE_TYPE_NOT_ALLOWED,
    });
    return;
  }

  const allowed = resolveAllowedDocumentType(data.originalFilename, data.mimeType);

  if (!allowed) {
    ctx.addIssue({
      code: "custom",
      path: ["mimeType"],
      message: "O tipo do arquivo não corresponde à extensão informada.",
    });
  }
}

export const documentFileSchema = z.object(fileFields).superRefine(refineAllowedFile);

export const prepareDocumentUploadSchema = z
  .object({
    condominiumId: documentUuidSchema,
    title: documentTitleInputSchema,
    description: documentDescriptionInputSchema,
    ...fileFields,
  })
  .superRefine(refineAllowedFile);

export const confirmDocumentUploadSchema = z
  .object({
    condominiumId: documentUuidSchema,
    documentId: documentUuidSchema,
    storagePath: documentStoragePathSchema,
    title: documentTitleInputSchema,
    description: documentDescriptionInputSchema,
    ...fileFields,
  })
  .superRefine(refineAllowedFile);

export const prepareDocumentReplaceSchema = z
  .object({
    condominiumId: documentUuidSchema,
    documentId: documentUuidSchema,
    ...fileFields,
  })
  .superRefine(refineAllowedFile);

export const confirmDocumentReplaceSchema = z
  .object({
    condominiumId: documentUuidSchema,
    documentId: documentUuidSchema,
    storagePath: documentStoragePathSchema,
    ...fileFields,
  })
  .superRefine(refineAllowedFile);

export const documentActionIdsSchema = z.object({
  condominiumId: documentUuidSchema,
  documentId: documentUuidSchema,
});

export type DocumentMetadataInput = z.infer<typeof documentMetadataSchema>;
export type PrepareDocumentUploadInput = z.infer<typeof prepareDocumentUploadSchema>;
export type ConfirmDocumentUploadInput = z.infer<typeof confirmDocumentUploadSchema>;

export function resolveDocumentTitle(title: string, originalFilename: string): string {
  const trimmedTitle = title.trim();

  if (trimmedTitle.length > 0) {
    return trimmedTitle;
  }

  return originalFilename.trim().slice(0, 150);
}

export function normalizeDocumentDescription(description: string): string | null {
  const trimmed = description.trim();
  return trimmed.length > 0 ? trimmed : null;
}
