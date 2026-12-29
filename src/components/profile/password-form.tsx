"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { changePasswordAction } from "@/app/(app)/perfil/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePasswordSchema, type ChangePasswordInput } from "@/lib/validation/profile";

const FIELD_NAMES = ["currentPassword", "newPassword", "confirmPassword"] as const;
type FieldName = (typeof FIELD_NAMES)[number];

function isFieldName(value: string): value is FieldName {
  return (FIELD_NAMES as readonly string[]).includes(value);
}

export function PasswordForm() {
  const [isLocked, setIsLocked] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit(values: ChangePasswordInput) {
    if (isLocked) {
      return;
    }

    setIsLocked(true);
    setFormError(null);
    setSuccessMessage(null);

    try {
      const formData = new FormData();
      formData.set("currentPassword", values.currentPassword);
      formData.set("newPassword", values.newPassword);
      formData.set("confirmPassword", values.confirmPassword);

      const result = await changePasswordAction(formData);

      if (!result || !result.ok) {
        let firstInvalidField: FieldName | null = null;

        if (result?.fieldErrors) {
          for (const [field, messages] of Object.entries(result.fieldErrors)) {
            const message = messages?.[0];

            if (message && isFieldName(field)) {
              setError(field, { message });
              if (!firstInvalidField) {
                firstInvalidField = field;
              }
            }
          }
        }

        if (firstInvalidField) {
          setFocus(firstInvalidField);
        }

        setFormError(
          result?.formError ??
            (firstInvalidField ? null : "Não foi possível alterar a senha. Tente novamente."),
        );
        return;
      }

      setSuccessMessage(result.message ?? "Senha alterada com sucesso.");
      reset();
    } finally {
      setIsLocked(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Alterar senha</CardTitle>
        <CardDescription>
          Por segurança, informe sua senha atual antes de definir uma nova senha.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-4">
          {successMessage ? (
            <Alert>
              <AlertDescription>{successMessage}</AlertDescription>
            </Alert>
          ) : null}

          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-current-password">Senha atual</Label>
            <Input
              id="profile-current-password"
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.currentPassword) || undefined}
              aria-describedby={
                errors.currentPassword ? "profile-current-password-error" : undefined
              }
              {...register("currentPassword")}
            />
            {errors.currentPassword ? (
              <p id="profile-current-password-error" className="text-sm text-destructive-strong">
                {errors.currentPassword.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-new-password">Nova senha</Label>
            <Input
              id="profile-new-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.newPassword) || undefined}
              aria-describedby={
                errors.newPassword ? "profile-new-password-error" : "profile-new-password-hint"
              }
              {...register("newPassword")}
            />
            {errors.newPassword ? (
              <p id="profile-new-password-error" className="text-sm text-destructive-strong">
                {errors.newPassword.message}
              </p>
            ) : (
              <p id="profile-new-password-hint" className="text-xs text-muted-foreground">
                Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-confirm-password">Confirmar nova senha</Label>
            <Input
              id="profile-confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword) || undefined}
              aria-describedby={
                errors.confirmPassword ? "profile-confirm-password-error" : undefined
              }
              {...register("confirmPassword")}
            />
            {errors.confirmPassword ? (
              <p id="profile-confirm-password-error" className="text-sm text-destructive-strong">
                {errors.confirmPassword.message}
              </p>
            ) : null}
          </div>
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" disabled={isSubmitting || isLocked}>
            {isSubmitting ? "Salvando..." : "Alterar senha"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
