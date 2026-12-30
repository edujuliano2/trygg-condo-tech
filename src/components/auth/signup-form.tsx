"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { UserPlus } from "lucide-react";

import { signUpAction } from "@/app/(auth)/cadastro/actions";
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
import { signUpSchema, type SignUpInput } from "@/lib/validation/auth";

const FIELD_NAMES = ["full_name", "email", "password", "confirmPassword"] as const;
type FieldName = (typeof FIELD_NAMES)[number];

function isFieldName(value: string): value is FieldName {
  return (FIELD_NAMES as readonly string[]).includes(value);
}

export function SignUpForm() {
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: SignUpInput) {
    setFormError(null);

    const formData = new FormData();
    formData.set("full_name", values.full_name);
    formData.set("email", values.email);
    formData.set("password", values.password);
    formData.set("confirmPassword", values.confirmPassword);

    const result = await signUpAction(formData);

    if (result && !result.ok) {
      setFormError(
        result.formError ??
          "Não foi possível concluir o cadastro. Verifique os dados e tente novamente.",
      );

      if (result.fieldErrors) {
        for (const [field, messages] of Object.entries(result.fieldErrors)) {
          if (messages?.[0] && isFieldName(field)) {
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
          Criar conta
        </CardTitle>
        <CardDescription>
          Cadastre-se como síndico. Sua organização inicial será criada automaticamente.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-5">
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="signup-full-name">Nome completo</Label>
            <Input
              id="signup-full-name"
              type="text"
              autoComplete="name"
              maxLength={150}
              aria-invalid={Boolean(errors.full_name) || undefined}
              aria-describedby={errors.full_name ? "signup-full-name-error" : undefined}
              {...register("full_name")}
            />
            {errors.full_name ? (
              <p
                id="signup-full-name-error"
                role="alert"
                className="text-sm text-destructive-strong"
              >
                {errors.full_name.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="signup-email">E-mail</Label>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com"
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={errors.email ? "signup-email-error" : undefined}
              {...register("email")}
            />
            {errors.email ? (
              <p id="signup-email-error" role="alert" className="text-sm text-destructive-strong">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="signup-password">Senha</Label>
            <Input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password) || undefined}
              aria-describedby={errors.password ? "signup-password-error" : "signup-password-hint"}
              {...register("password")}
            />
            {errors.password ? (
              <p
                id="signup-password-error"
                role="alert"
                className="text-sm text-destructive-strong"
              >
                {errors.password.message}
              </p>
            ) : (
              <p id="signup-password-hint" className="text-xs text-muted-foreground">
                Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="signup-confirm-password">Confirmar senha</Label>
            <Input
              id="signup-confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword) || undefined}
              aria-describedby={
                errors.confirmPassword ? "signup-confirm-password-error" : undefined
              }
              {...register("confirmPassword")}
            />
            {errors.confirmPassword ? (
              <p
                id="signup-confirm-password-error"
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
            <UserPlus className="size-4" aria-hidden="true" />
            {isSubmitting ? "Cadastrando..." : "Criar conta"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Já tem conta?{" "}
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Entrar
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
