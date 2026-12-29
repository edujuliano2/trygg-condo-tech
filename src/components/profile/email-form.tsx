"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { changeEmailAction } from "@/app/(app)/perfil/actions";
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
import { changeEmailSchema, type ChangeEmailInput } from "@/lib/validation/profile";

interface EmailFormProps {
  currentEmail: string;
  pendingEmail?: string | null;
}

export function EmailForm({ currentEmail, pendingEmail }: EmailFormProps) {
  const router = useRouter();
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
  } = useForm<ChangeEmailInput>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { newEmail: "", currentPassword: "" },
  });

  async function onSubmit(values: ChangeEmailInput) {
    if (isLocked) {
      return;
    }

    if (values.newEmail.trim().toLowerCase() === currentEmail.trim().toLowerCase()) {
      setSuccessMessage(null);
      setFormError(null);
      setError("newEmail", { message: "Informe um e-mail diferente do atual." });
      setFocus("newEmail");
      return;
    }

    setIsLocked(true);
    setFormError(null);
    setSuccessMessage(null);

    try {
      const formData = new FormData();
      formData.set("newEmail", values.newEmail);
      formData.set("currentPassword", values.currentPassword);

      const result = await changeEmailAction(formData);

      if (!result || !result.ok) {
        let firstInvalidField: "newEmail" | "currentPassword" | null = null;

        if (result?.fieldErrors?.newEmail?.[0]) {
          setError("newEmail", { message: result.fieldErrors.newEmail[0] });
          firstInvalidField = "newEmail";
        }

        if (result?.fieldErrors?.currentPassword?.[0]) {
          setError("currentPassword", { message: result.fieldErrors.currentPassword[0] });
          if (!firstInvalidField) {
            firstInvalidField = "currentPassword";
          }
        }

        if (firstInvalidField) {
          setFocus(firstInvalidField);
        }

        setFormError(
          result?.formError ??
            (firstInvalidField
              ? null
              : "Não foi possível iniciar a alteração de e-mail. Tente novamente."),
        );
        return;
      }

      setSuccessMessage(
        result.message ??
          "Solicitação registrada. Confirme a alteração nos e-mails enviados. O e-mail atual continua ativo até a confirmação.",
      );
      reset();
      router.refresh();
    } finally {
      setIsLocked(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Alterar e-mail</CardTitle>
        <CardDescription>
          A alteração só é efetivada após a confirmação. O e-mail atual permanece ativo até lá.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-4">
          {pendingEmail ? (
            <Alert>
              <AlertDescription>
                Alteração de e-mail pendente de confirmação para{" "}
                <span className="font-medium break-all">{pendingEmail}</span>. Confirme nos e-mails
                enviados para o endereço atual e para o novo endereço.
              </AlertDescription>
            </Alert>
          ) : null}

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

          <div className="flex flex-col gap-1">
            <p className="text-sm leading-none font-medium">E-mail atual</p>
            <p className="text-sm break-all text-muted-foreground">{currentEmail}</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-new-email">Novo e-mail</Label>
            <Input
              id="profile-new-email"
              type="email"
              autoComplete="email"
              placeholder="novo@exemplo.com"
              aria-invalid={Boolean(errors.newEmail) || undefined}
              aria-describedby={errors.newEmail ? "profile-new-email-error" : undefined}
              {...register("newEmail")}
            />
            {errors.newEmail ? (
              <p id="profile-new-email-error" className="text-sm text-destructive-strong">
                {errors.newEmail.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-email-password">Senha atual</Label>
            <Input
              id="profile-email-password"
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.currentPassword) || undefined}
              aria-describedby={errors.currentPassword ? "profile-email-password-error" : undefined}
              {...register("currentPassword")}
            />
            {errors.currentPassword ? (
              <p id="profile-email-password-error" className="text-sm text-destructive-strong">
                {errors.currentPassword.message}
              </p>
            ) : null}
          </div>
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" disabled={isSubmitting || isLocked}>
            {isSubmitting ? "Enviando..." : "Solicitar alteração"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
