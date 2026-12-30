"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Mail } from "lucide-react";

import { requestPasswordResetAction } from "@/app/(auth)/recuperar-senha/actions";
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
import { requestPasswordResetSchema, type RequestPasswordResetInput } from "@/lib/validation/auth";

export function ForgotPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RequestPasswordResetInput>({
    resolver: zodResolver(requestPasswordResetSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: RequestPasswordResetInput) {
    setFormError(null);
    setSuccessMessage(null);

    const formData = new FormData();
    formData.set("email", values.email);

    const result = await requestPasswordResetAction(formData);

    if (!result) {
      return;
    }

    if (result.ok) {
      setSuccessMessage(
        result.message ??
          "Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.",
      );
      reset();
      return;
    }

    setFormError(
      result.formError ?? "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
    );

    if (result.fieldErrors?.email?.[0]) {
      setError("email", { message: result.fieldErrors.email[0] });
    }
  }

  return (
    <Card className="shadow-md">
      <CardHeader className="gap-2">
        <CardTitle as="h1" className="text-xl">
          Recuperar senha
        </CardTitle>
        <CardDescription>
          Informe seu e-mail para receber as instruções de redefinição de senha.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-5">
          {successMessage ? (
            <Alert variant="success">
              <AlertDescription>{successMessage}</AlertDescription>
            </Alert>
          ) : null}

          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="forgot-email">E-mail</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com"
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={errors.email ? "forgot-email-error" : undefined}
              {...register("email")}
            />
            {errors.email ? (
              <p id="forgot-email-error" role="alert" className="text-sm text-destructive-strong">
                {errors.email.message}
              </p>
            ) : null}
          </div>
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-4">
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            <Mail className="size-4" aria-hidden="true" />
            {isSubmitting ? "Enviando..." : "Enviar instruções"}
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
