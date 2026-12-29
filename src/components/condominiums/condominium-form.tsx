"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { createCondominiumAction, updateCondominiumAction } from "@/app/(app)/condominios/actions";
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
import { condominiumSchema, type CondominiumInput } from "@/lib/validation/condominium";

const FIELD_NAMES = ["name", "address"] as const;
type FieldName = (typeof FIELD_NAMES)[number];

function isFieldName(value: string): value is FieldName {
  return (FIELD_NAMES as readonly string[]).includes(value);
}

interface CondominiumFormProps {
  mode: "create" | "edit";
  condominium?: {
    id: string;
    name: string;
    address: string | null;
  };
}

export function CondominiumForm({ mode, condominium }: CondominiumFormProps) {
  const router = useRouter();
  const [isLocked, setIsLocked] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isEdit = mode === "edit" && Boolean(condominium);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CondominiumInput>({
    resolver: zodResolver(condominiumSchema),
    defaultValues: {
      name: condominium?.name ?? "",
      address: condominium?.address ?? "",
    },
  });

  async function onSubmit(values: CondominiumInput) {
    if (isLocked) {
      return;
    }

    setIsLocked(true);
    setFormError(null);
    setSuccessMessage(null);

    try {
      const formData = new FormData();
      formData.set("name", values.name);
      formData.set("address", values.address);

      if (isEdit && condominium) {
        formData.set("id", condominium.id);
      }

      const result = isEdit
        ? await updateCondominiumAction(formData)
        : await createCondominiumAction(formData);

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
            (firstInvalidField ? null : "Não foi possível salvar o condomínio. Tente novamente."),
        );
        return;
      }

      if (isEdit) {
        setSuccessMessage(result.message ?? "Condomínio atualizado com sucesso.");
        reset({ name: values.name.trim(), address: values.address.trim() });
        router.refresh();
      } else {
        setSuccessMessage(result.message ?? "Condomínio cadastrado com sucesso.");
      }
    } finally {
      setIsLocked(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isEdit ? "Editar condomínio" : "Novo condomínio"}</CardTitle>
        <CardDescription>
          {isEdit
            ? "Atualize o nome ou o endereço do condomínio."
            : "Informe o nome do condomínio. O endereço é opcional."}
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
            <Label htmlFor="condominium-name">Nome do condomínio</Label>
            <Input
              id="condominium-name"
              type="text"
              autoComplete="off"
              maxLength={150}
              aria-required="true"
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby={errors.name ? "condominium-name-error" : "condominium-name-hint"}
              {...register("name")}
            />
            {errors.name ? (
              <p id="condominium-name-error" className="text-sm text-destructive-strong">
                {errors.name.message}
              </p>
            ) : (
              <p id="condominium-name-hint" className="text-xs text-muted-foreground">
                Obrigatório. Entre 1 e 150 caracteres; o nome deve ser único na sua organização.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="condominium-address">Endereço (opcional)</Label>
            <Input
              id="condominium-address"
              type="text"
              autoComplete="street-address"
              maxLength={500}
              aria-invalid={Boolean(errors.address) || undefined}
              aria-describedby={
                errors.address ? "condominium-address-error" : "condominium-address-hint"
              }
              {...register("address")}
            />
            {errors.address ? (
              <p id="condominium-address-error" className="text-sm text-destructive-strong">
                {errors.address.message}
              </p>
            ) : (
              <p id="condominium-address-hint" className="text-xs text-muted-foreground">
                Opcional. Texto livre, até 500 caracteres.
              </p>
            )}
          </div>
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" disabled={isSubmitting || isLocked}>
            {isSubmitting ? "Salvando..." : isEdit ? "Salvar alterações" : "Cadastrar condomínio"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
