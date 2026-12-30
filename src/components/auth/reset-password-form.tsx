"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { KeyRound } from "lucide-react";

import { resetPasswordAction } from "@/app/(auth)/redefinir-senha/actions";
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
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validation/auth";

export function ResetPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  async function onSubmit(values: ResetPasswordInput) {
    setFormError(null);

    const formData = new FormData();
    formData.set("password", values.password);
    formData.set("confirmPassword", values.confirmPassword);

    const result = await resetPasswordAction(formData);

    if (result && !result.ok) {
      setFormError(result.formError ?? "Não foi possível redefinir a senha. Tente novamente.");

      if (result.fieldErrors) {
        for (const [field, messages] of Object.entries(result.fieldErrors)) {
          if (messages?.[0] && (field === "password" || field === "confirmPassword")) {
            setError(field, { message: messages[0] });
          }
        }
      }
    }
  }

  return (
    <Card className="shadow-md">
      <CardHeader className="gap-2">
        <CardTitle as="h1" className="text-xl">
          Redefinir senha
        </CardTitle>
        <CardDescription>Escolha uma nova senha para sua conta.</CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-5">
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-password">Nova senha</Label>
            <Input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password) || undefined}
              aria-describedby={errors.password ? "reset-password-error" : "reset-password-hint"}
              {...register("password")}
            />
            {errors.password ? (
              <p id="reset-password-error" role="alert" className="text-sm text-destructive-strong">
                {errors.password.message}
              </p>
            ) : (
              <p id="reset-password-hint" className="text-xs text-muted-foreground">
                Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-confirm-password">Confirmar nova senha</Label>
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword) || undefined}
              aria-describedby={errors.confirmPassword ? "reset-confirm-password-error" : undefined}
              {...register("confirmPassword")}
            />
            {errors.confirmPassword ? (
              <p
                id="reset-confirm-password-error"
                role="alert"
                className="text-sm text-destructive-strong"
              >
                {errors.confirmPassword.message}
              </p>
            ) : null}
          </div>
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-4">
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            <KeyRound className="size-4" aria-hidden="true" />
            {isSubmitting ? "Salvando..." : "Redefinir senha"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Voltar para o login
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
