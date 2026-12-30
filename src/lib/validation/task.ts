import { z } from "zod";

import {
  TASK_DESCRIPTION_MAX_CHARS,
  TASK_PRIORITY_VALUES,
  TASK_SORT_VALUES,
  TASK_STATUS_VALUES,
  TASK_TITLE_MAX_CHARS,
  TASK_TITLE_MIN_CHARS,
  TASK_VIEW_VALUES,
} from "@/lib/tasks/constants";
import { isValidDateOnly } from "@/lib/validation/date-only";
import { documentUuidSchema } from "@/lib/validation/document";

/**
 * Validação de tarefas e pendências (Incremento 5 — D-48 a D-52; V5-11).
 */

export const taskUuidSchema = documentUuidSchema;

export const taskTitleSchema = z
  .string()
  .trim()
  .min(TASK_TITLE_MIN_CHARS, { message: "Informe o título da tarefa." })
  .max(TASK_TITLE_MAX_CHARS, {
    message: `O título deve ter no máximo ${TASK_TITLE_MAX_CHARS} caracteres.`,
  });

export const taskDescriptionSchema = z
  .string()
  .trim()
  .max(TASK_DESCRIPTION_MAX_CHARS, {
    message: `A descrição deve ter no máximo ${TASK_DESCRIPTION_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
  })
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

export const taskDueDateSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine((value) => value === null || isValidDateOnly(value), {
    message: "Informe um prazo válido (DD/MM/AAAA).",
  });

export const taskPrioritySchema = z.enum(TASK_PRIORITY_VALUES, {
  message: "Selecione uma prioridade válida.",
});

export const taskStatusSchema = z.enum(TASK_STATUS_VALUES, {
  message: "Selecione um status válido.",
});

export const createTaskSchema = z.object({
  condominiumId: taskUuidSchema,
  title: taskTitleSchema,
  description: taskDescriptionSchema,
  dueDate: taskDueDateSchema,
  priority: taskPrioritySchema.optional().default("medium"),
});

export const updateTaskSchema = z.object({
  condominiumId: taskUuidSchema,
  taskId: taskUuidSchema,
  expectedLockVersion: z.coerce.number().int().min(1),
  title: taskTitleSchema,
  description: taskDescriptionSchema,
  dueDate: taskDueDateSchema,
  priority: taskPrioritySchema,
});

export const updateTaskStatusSchema = z.object({
  condominiumId: taskUuidSchema,
  taskId: taskUuidSchema,
  expectedLockVersion: z.coerce.number().int().min(1),
  status: taskStatusSchema,
});

export const taskActionIdsSchema = z.object({
  condominiumId: taskUuidSchema,
  taskId: taskUuidSchema,
});

export const taskSearchSchema = z.object({
  view: z.enum(TASK_VIEW_VALUES).optional(),
  priority: z.enum(["all", ...TASK_PRIORITY_VALUES]).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(TASK_SORT_VALUES).optional(),
  page: z.coerce.number().int().min(1).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
export type TaskSearchFilters = z.infer<typeof taskSearchSchema>;
