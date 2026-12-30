import { z } from "zod";

import {
  ANNOUNCEMENT_BODY_MAX_CHARS,
  ANNOUNCEMENT_BODY_MIN_CHARS,
  ANNOUNCEMENT_MAX_SOLICITATION_CHARS,
  ANNOUNCEMENT_SUBJECT_MAX_CHARS,
  ANNOUNCEMENT_SUBJECT_MIN_CHARS,
  ANNOUNCEMENT_TITLE_MAX_CHARS,
  ANNOUNCEMENT_TITLE_MIN_CHARS,
} from "@/lib/announcements/constants";
import { documentUuidSchema } from "@/lib/validation/document";

/**
 * Validação do Gerador de Comunicados (Incremento 4 — D-26/D-27/D-29/ER-01/ER-02).
 */

export const announcementUuidSchema = documentUuidSchema;

export const announcementSolicitationSchema = z
  .string()
  .trim()
  .min(1, { message: "Digite a solicitação do comunicado." })
  .max(ANNOUNCEMENT_MAX_SOLICITATION_CHARS, {
    message: `A solicitação deve ter no máximo ${ANNOUNCEMENT_MAX_SOLICITATION_CHARS.toLocaleString("pt-BR")} caracteres.`,
  });

export const announcementTitleSchema = z
  .string()
  .trim()
  .min(ANNOUNCEMENT_TITLE_MIN_CHARS, { message: "Informe o título do comunicado." })
  .max(ANNOUNCEMENT_TITLE_MAX_CHARS, {
    message: `O título deve ter no máximo ${ANNOUNCEMENT_TITLE_MAX_CHARS} caracteres.`,
  });

export const announcementSubjectSchema = z
  .string()
  .trim()
  .min(ANNOUNCEMENT_SUBJECT_MIN_CHARS, { message: "Informe o assunto do comunicado." })
  .max(ANNOUNCEMENT_SUBJECT_MAX_CHARS, {
    message: `O assunto deve ter no máximo ${ANNOUNCEMENT_SUBJECT_MAX_CHARS} caracteres.`,
  });

export const announcementBodySchema = z
  .string()
  .trim()
  .min(ANNOUNCEMENT_BODY_MIN_CHARS, { message: "Informe o corpo do comunicado." })
  .max(ANNOUNCEMENT_BODY_MAX_CHARS, {
    message: `O corpo deve ter no máximo ${ANNOUNCEMENT_BODY_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
  });

export const generateAnnouncementSchema = z.object({
  condominiumId: announcementUuidSchema,
  announcementId: announcementUuidSchema.optional(),
  expectedLockVersion: z.coerce.number().int().min(1).optional(),
  solicitation: announcementSolicitationSchema,
});

export const updateAnnouncementDraftSchema = z.object({
  condominiumId: announcementUuidSchema,
  announcementId: announcementUuidSchema,
  expectedLockVersion: z.coerce.number().int().min(1),
  title: announcementTitleSchema,
  subject: announcementSubjectSchema,
  body: announcementBodySchema,
});

export const announcementActionIdsSchema = z.object({
  condominiumId: announcementUuidSchema,
  announcementId: announcementUuidSchema,
  expectedLockVersion: z.coerce.number().int().min(1).optional(),
});

export interface AnnouncementSearchFilters {
  q?: string;
  status?: "all" | "draft" | "approved";
  subject?: string;
  page?: number;
}

export const announcementSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["all", "draft", "approved"]).optional(),
  subject: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
});

export type GenerateAnnouncementInput = z.infer<typeof generateAnnouncementSchema>;
export type UpdateAnnouncementDraftInput = z.infer<typeof updateAnnouncementDraftSchema>;
