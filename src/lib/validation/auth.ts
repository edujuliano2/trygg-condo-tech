import { z } from "zod";

/**
 * Esquemas de validação de autenticação (compartilhados cliente/servidor).
 * O servidor SEMPRE revalida; o Supabase Auth é a barreira final (ADR-005).
 */

export const fullNameSchema = z
  .string()
  .trim()
  .min(1, { message: "Informe seu nome completo." })
  .max(150, { message: "O nome deve ter no máximo 150 caracteres." });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, { message: "Informe seu e-mail." })
  .pipe(z.email({ error: "Informe um e-mail válido." }));

/**
 * V-02 (aprovada): mínimo 8 caracteres, com letra minúscula, letra maiúscula e dígito.
 * Símbolos são permitidos, porém não obrigatórios.
 */
export const passwordSchema = z
  .string()
  .min(8, { message: "A senha deve ter no mínimo 8 caracteres." })
  .regex(/[a-z]/, { message: "A senha deve conter ao menos uma letra minúscula." })
  .regex(/[A-Z]/, { message: "A senha deve conter ao menos uma letra maiúscula." })
  .regex(/[0-9]/, { message: "A senha deve conter ao menos um número." });

export const signUpSchema = z
  .object({
    full_name: fullNameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, { message: "Confirme sua senha." }),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "As senhas não coincidem.",
      });
    }

    const normalizedPassword = data.password.toLowerCase();

    if (normalizedPassword === data.email.toLowerCase()) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "A senha não pode ser igual ao e-mail.",
      });
    }

    if (data.full_name.length > 0 && normalizedPassword === data.full_name.toLowerCase()) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "A senha não pode ser igual ao nome.",
      });
    }
  });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: "Informe sua senha." }),
});

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, { message: "Confirme sua senha." }),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "As senhas não coincidem.",
      });
    }
  });

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
