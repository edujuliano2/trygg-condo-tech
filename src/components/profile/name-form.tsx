"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { updateNameAction } from "@/app/(app)/perfil/actions";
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
import { updateNameSchema, type UpdateNameInput } from "@/lib/validation/profile";

interface NameFormProps {
  initialName: string;
}

export function NameForm({ initialName }: NameFormProps) {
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
  } = useForm<UpdateNameInput>({
    resolver: zodResolver(updateNameSchema),
    defaultValues: { full_name: initialName },
  });

  async function onSubmit(values: UpdateNameInput) {
    if (isLocked) {
      return;
    }

    setIsLocked(true);
    setFormError(null);
    setSuccessMessage(null);

    try {
      const formData = new FormData();
      formData.set("full_name", values.full_name);

      const result = await updateNameAction(formData);

      if (!result || !result.ok) {
        const fieldMessage = result?.fieldErrors?.full_name?.[0];

        if (fieldMessage) {
          setError("full_name", { message: fieldMessage });
          setFocus("full_name");
        }

        setFormError(
          result?.formError ??
            (fieldMessage ? null : "Não foi possível salvar o nome. Tente novamente."),
        );
        return;
      }

      setSuccessMessage(result.message ?? "Nome atualizado com sucesso.");
      reset({ full_name: values.full_name.trim() });
      router.refresh();
    } finally {
      setIsLocked(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Atualizar nome</CardTitle>
        <CardDescription>Nome exibido na sua conta e usado na plataforma.</CardDescription>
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
            <Label htmlFor="profile-full-name">Nome completo</Label>
            <Input
              id="profile-full-name"
              type="text"
              autoComplete="name"
              maxLength={150}
              aria-invalid={Boolean(errors.full_name) || undefined}
              aria-describedby={
                errors.full_name ? "profile-full-name-error" : "profile-full-name-hint"
              }
              {...register("full_name")}
            />
            {errors.full_name ? (
              <p id="profile-full-name-error" className="text-sm text-destructive-strong">
                {errors.full_name.message}
              </p>
            ) : (
              <p id="profile-full-name-hint" className="text-xs text-muted-foreground">
                Entre 1 e 150 caracteres.
              </p>
            )}
          </div>
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" disabled={isSubmitting || isLocked}>
            {isSubmitting ? "Salvando..." : "Salvar nome"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
