import { z } from "zod";

import { emailSchema, fullNameSchema, passwordSchema } from "@/lib/validation/auth";

/**
 * Esquemas de validação de perfil (compartilhados cliente/servidor).
 * O servidor sempre revalida (ADR-005, D-06, V-02).
 */

export const updateNameSchema = z.object({
  full_name: fullNameSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { message: "Informe sua senha atual." }),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, { message: "Confirme a nova senha." }),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "As senhas não coincidem.",
      });
    }

    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "A nova senha deve ser diferente da senha atual.",
      });
    }
  });

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1, { message: "Informe sua senha atual." }),
});

export type UpdateNameInput = z.infer<typeof updateNameSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;
