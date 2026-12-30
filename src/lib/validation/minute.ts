import { z } from "zod";

import {
  MINUTE_AGENDA_ITEM_MAX_CHARS,
  MINUTE_BODY_MAX_CHARS,
  MINUTE_BODY_MIN_CHARS,
  MINUTE_DELIBERATIONS_MAX_CHARS,
  MINUTE_LOCATION_MAX_CHARS,
  MINUTE_MAX_AGENDA_ITEMS,
  MINUTE_MAX_PARTICIPANTS,
  MINUTE_MEETING_TYPE_OTHER_MAX_CHARS,
  MINUTE_MEETING_TYPE_VALUES,
  MINUTE_NOTES_MAX_CHARS,
  MINUTE_PARTICIPANT_NAME_MAX_CHARS,
  MINUTE_PARTICIPANT_ROLE_MAX_CHARS,
  MINUTE_TITLE_MAX_CHARS,
  MINUTE_TITLE_MIN_CHARS,
} from "@/lib/minutes/constants";
import { isValidDateOnly } from "@/lib/validation/date-only";
import { documentUuidSchema } from "@/lib/validation/document";

/**
 * Validação do Gerador de Atas (Incremento 5 — D-42/D-43/D-59; V5-01/V5-02).
 */

export const minuteUuidSchema = documentUuidSchema;

export const minuteMeetingTypeSchema = z.enum(MINUTE_MEETING_TYPE_VALUES, {
  message: "Selecione o tipo de reunião.",
});

export const minuteMeetingTypeOtherSchema = z
  .string()
  .trim()
  .max(MINUTE_MEETING_TYPE_OTHER_MAX_CHARS, {
    message: `Descreva o tipo de reunião em até ${MINUTE_MEETING_TYPE_OTHER_MAX_CHARS} caracteres.`,
  })
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const minuteMeetingDateSchema = z
  .string()
  .trim()
  .min(1, { message: "Informe a data da reunião." })
  .refine((value) => isValidDateOnly(value), {
    message: "Informe uma data válida (DD/MM/AAAA).",
  });

export const minuteMeetingTimeSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine((value) => value === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(value), {
    message: "Informe o horário no formato HH:MM.",
  });

const optionalTrimmedText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, { message })
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

export const minuteLocationSchema = optionalTrimmedText(
  MINUTE_LOCATION_MAX_CHARS,
  `O local deve ter no máximo ${MINUTE_LOCATION_MAX_CHARS} caracteres.`,
);

export const minuteDeliberationsSchema = optionalTrimmedText(
  MINUTE_DELIBERATIONS_MAX_CHARS,
  `As deliberações devem ter no máximo ${MINUTE_DELIBERATIONS_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
);

export const minuteNotesSchema = optionalTrimmedText(
  MINUTE_NOTES_MAX_CHARS,
  `As notas devem ter no máximo ${MINUTE_NOTES_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
);

export const minuteParticipantSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { message: "Informe o nome do participante." })
    .max(MINUTE_PARTICIPANT_NAME_MAX_CHARS, {
      message: `O nome do participante deve ter no máximo ${MINUTE_PARTICIPANT_NAME_MAX_CHARS} caracteres.`,
    }),
  role: z
    .union([
      z
        .string()
        .trim()
        .max(MINUTE_PARTICIPANT_ROLE_MAX_CHARS, {
          message: `O papel/unidade deve ter no máximo ${MINUTE_PARTICIPANT_ROLE_MAX_CHARS} caracteres.`,
        }),
      z.null(),
    ])
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export const minuteParticipantsSchema = z
  .array(minuteParticipantSchema)
  .max(MINUTE_MAX_PARTICIPANTS, {
    message: `Informe no máximo ${MINUTE_MAX_PARTICIPANTS} participantes.`,
  });

export const minuteAgendaItemSchema = z
  .string()
  .trim()
  .min(1, { message: "Descreva a pauta." })
  .max(MINUTE_AGENDA_ITEM_MAX_CHARS, {
    message: `Cada pauta deve ter no máximo ${MINUTE_AGENDA_ITEM_MAX_CHARS} caracteres.`,
  });

export const minuteAgendaSchema = z
  .array(minuteAgendaItemSchema)
  .min(1, { message: "Informe ao menos uma pauta da reunião." })
  .max(MINUTE_MAX_AGENDA_ITEMS, {
    message: `Informe no máximo ${MINUTE_MAX_AGENDA_ITEMS} pautas.`,
  });

export const minuteTitleSchema = z
  .string()
  .trim()
  .min(MINUTE_TITLE_MIN_CHARS, { message: "Informe o título da ata." })
  .max(MINUTE_TITLE_MAX_CHARS, {
    message: `O título deve ter no máximo ${MINUTE_TITLE_MAX_CHARS} caracteres.`,
  });

export const minuteBodySchema = z
  .string()
  .trim()
  .min(MINUTE_BODY_MIN_CHARS, { message: "Informe o corpo da ata." })
  .max(MINUTE_BODY_MAX_CHARS, {
    message: `O corpo deve ter no máximo ${MINUTE_BODY_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
  });

function refineMeetingTypeOther(
  data: { meetingType?: string; meetingTypeOther?: string },
  ctx: z.RefinementCtx,
) {
  if (data.meetingType === "outro") {
    if (!data.meetingTypeOther) {
      ctx.addIssue({
        code: "custom",
        path: ["meetingTypeOther"],
        message: "Descreva o tipo de reunião quando selecionar “Outro”.",
      });
    }
  } else if (data.meetingTypeOther) {
    ctx.addIssue({
      code: "custom",
      path: ["meetingTypeOther"],
      message: "O texto de “Outro” deve ser usado apenas quando o tipo for Outro.",
    });
  }
}

export const minuteGenerationInputSchema = z
  .object({
    meetingType: minuteMeetingTypeSchema,
    meetingTypeOther: minuteMeetingTypeOtherSchema,
    meetingDate: minuteMeetingDateSchema,
    meetingTime: minuteMeetingTimeSchema,
    location: minuteLocationSchema,
    participants: minuteParticipantsSchema,
    agendaItems: minuteAgendaSchema,
    deliberations: minuteDeliberationsSchema,
    notes: minuteNotesSchema,
  })
  .superRefine(refineMeetingTypeOther);

export const generateMinuteSchema = z
  .object({
    condominiumId: minuteUuidSchema,
    minuteId: minuteUuidSchema.optional(),
    expectedLockVersion: z.coerce.number().int().min(1).optional(),
    meetingType: minuteMeetingTypeSchema,
    meetingTypeOther: minuteMeetingTypeOtherSchema,
    meetingDate: minuteMeetingDateSchema,
    meetingTime: minuteMeetingTimeSchema,
    location: minuteLocationSchema,
    participants: minuteParticipantsSchema,
    agendaItems: minuteAgendaSchema,
    deliberations: minuteDeliberationsSchema,
    notes: minuteNotesSchema,
  })
  .superRefine(refineMeetingTypeOther);

export const updateMinuteDraftSchema = z.object({
  condominiumId: minuteUuidSchema,
  minuteId: minuteUuidSchema,
  expectedLockVersion: z.coerce.number().int().min(1),
  title: minuteTitleSchema,
  body: minuteBodySchema,
});

export const minuteActionIdsSchema = z.object({
  condominiumId: minuteUuidSchema,
  minuteId: minuteUuidSchema,
  expectedLockVersion: z.coerce.number().int().min(1).optional(),
});

export const minuteSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(["all", ...MINUTE_MEETING_TYPE_VALUES]).optional(),
  status: z.enum(["all", "draft", "approved"]).optional(),
  from: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isValidDateOnly(value), {
      message: "Data inicial inválida.",
    }),
  to: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isValidDateOnly(value), {
      message: "Data final inválida.",
    }),
  page: z.coerce.number().int().min(1).optional(),
});

export type MinuteGenerationInput = z.infer<typeof minuteGenerationInputSchema>;
export type GenerateMinuteInput = z.infer<typeof generateMinuteSchema>;
export type UpdateMinuteDraftInput = z.infer<typeof updateMinuteDraftSchema>;
export type MinuteSearchFilters = z.infer<typeof minuteSearchSchema>;
