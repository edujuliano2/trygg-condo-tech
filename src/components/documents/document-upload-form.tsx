"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import {
  confirmDocumentUploadAction,
  prepareDocumentUploadAction,
} from "@/app/(app)/condominios/[id]/documentos/actions";
import { VoiceInput } from "@/components/shared/voice-input";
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
import {
  DOCUMENT_ACCEPT_ATTRIBUTE,
  DOCUMENT_BUCKET,
  getCanonicalExtension,
  resolveAllowedDocumentType,
  type DocumentExtension,
} from "@/lib/documents/file-types";
import { validateDocumentFile } from "@/lib/documents/validate-file";
import { ERROR_MESSAGES } from "@/lib/errors";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { documentMetadataSchema, type DocumentMetadataInput } from "@/lib/validation/document";

interface DocumentUploadFormProps {
  condominiumId: string;
  condominiumName: string;
}

type UploadPhase = "idle" | "validating" | "preparing" | "uploading" | "confirming";

const PHASE_LABEL: Record<UploadPhase, string> = {
  idle: "",
  validating: "Validando arquivo...",
  preparing: "Preparando envio...",
  uploading: "Enviando arquivo...",
  confirming: "Confirmando envio...",
};

export function DocumentUploadForm({ condominiumId, condominiumName }: DocumentUploadFormProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [isLocked, setIsLocked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileMeta, setFileMeta] = useState<{
    extension: DocumentExtension;
    mimeType: string;
    originalFilename: string;
    sizeBytes: number;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors },
  } = useForm<DocumentMetadataInput>({
    resolver: zodResolver(documentMetadataSchema),
    defaultValues: { title: "", description: "" },
  });

  const isBusy = phase !== "idle" || isLocked;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFormError(null);
    setFileError(null);
    setFileMeta(null);
    setFile(null);

    if (!selected) {
      return;
    }

    setPhase("validating");

    try {
      const result = await validateDocumentFile(selected);

      if (!result.ok) {
        setFileError(result.message);
        setPhase("idle");
        return;
      }

      setFile(selected);
      setFileMeta({
        extension: result.extension,
        mimeType: result.mimeType,
        originalFilename: result.originalFilename,
        sizeBytes: result.sizeBytes,
      });

      const currentTitle =
        (document.getElementById("document-title") as HTMLInputElement | null)?.value ?? "";
      if (!currentTitle.trim()) {
        setValue("title", result.originalFilename.slice(0, 150), { shouldValidate: false });
      }
    } catch {
      setFileError("Não foi possível validar o arquivo selecionado. Tente novamente.");
    } finally {
      setPhase("idle");
    }
  }

  async function onSubmit(values: DocumentMetadataInput) {
    if (isLocked) {
      return;
    }

    setFormError(null);

    if (!file || !fileMeta) {
      setFileError("Selecione um arquivo para enviar.");
      document.getElementById("document-file")?.focus();
      return;
    }

    const extension = getCanonicalExtension(file.name);
    const allowed = resolveAllowedDocumentType(file.name, fileMeta.mimeType);

    if (!extension || !allowed) {
      setFileError(ERROR_MESSAGES.FILE_TYPE_NOT_ALLOWED);
      return;
    }

    setIsLocked(true);
    setPhase("preparing");

    try {
      const prepareForm = new FormData();
      prepareForm.set("condominiumId", condominiumId);
      prepareForm.set("title", values.title);
      prepareForm.set("description", values.description);
      prepareForm.set("originalFilename", fileMeta.originalFilename);
      prepareForm.set("mimeType", fileMeta.mimeType);
      prepareForm.set("sizeBytes", String(fileMeta.sizeBytes));

      const prepared = await prepareDocumentUploadAction(prepareForm);

      if (!prepared.ok) {
        const fieldErrors = prepared.fieldErrors ?? {};
        const fileKeys = ["originalFilename", "mimeType", "sizeBytes", "storagePath"];
        const firstFileError = fileKeys
          .map((key) => fieldErrors[key]?.[0])
          .find((message): message is string => Boolean(message));

        if (firstFileError) {
          setFileError(firstFileError);
        }

        if (fieldErrors.title?.[0]) {
          setError("title", { message: fieldErrors.title[0] });
        }

        if (fieldErrors.description?.[0]) {
          setError("description", { message: fieldErrors.description[0] });
        }

        setFormError(
          prepared.formError ??
            (firstFileError ? null : "Não foi possível preparar o envio. Tente novamente."),
        );
        return;
      }

      const upload = prepared.upload;
      setPhase("uploading");

      try {
        const supabase = createSupabaseBrowserClient();
        const { error: uploadError } = await supabase.storage
          .from(DOCUMENT_BUCKET)
          .uploadToSignedUrl(upload.storagePath, upload.token, file, {
            contentType: upload.mimeType,
          });

        if (uploadError) {
          setFormError(ERROR_MESSAGES.STORAGE_UNAVAILABLE);
          return;
        }
      } catch {
        setFormError(ERROR_MESSAGES.STORAGE_UNAVAILABLE);
        return;
      }

      setPhase("confirming");

      const confirmForm = new FormData();
      confirmForm.set("condominiumId", condominiumId);
      confirmForm.set("documentId", upload.documentId);
      confirmForm.set("storagePath", upload.storagePath);
      confirmForm.set("title", values.title);
      confirmForm.set("description", values.description);
      confirmForm.set("originalFilename", upload.originalFilename);
      confirmForm.set("mimeType", upload.mimeType);
      confirmForm.set("sizeBytes", String(upload.sizeBytes));

      const confirmed = await confirmDocumentUploadAction(confirmForm);

      if (!confirmed.ok) {
        const fieldErrors = confirmed.fieldErrors ?? {};
        const fileMessage =
          fieldErrors.originalFilename?.[0] ??
          fieldErrors.mimeType?.[0] ??
          fieldErrors.sizeBytes?.[0] ??
          fieldErrors.storagePath?.[0];

        if (fileMessage) {
          setFileError(fileMessage);
        }

        if (fieldErrors.title?.[0]) {
          setError("title", { message: fieldErrors.title[0] });
        }

        if (fieldErrors.description?.[0]) {
          setError("description", { message: fieldErrors.description[0] });
        }

        setFormError(
          confirmed.formError ??
            (fileMessage ? null : "Não foi possível confirmar o envio. Tente novamente."),
        );
        return;
      }

      router.push(`/condominios/${condominiumId}/documentos/${confirmed.documentId}`);
      router.refresh();
    } catch {
      setFormError(ERROR_MESSAGES.GENERIC);
    } finally {
      setPhase("idle");
      setIsLocked(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Enviar documento</CardTitle>
        <CardDescription>
          Envie um arquivo para <span className="font-medium">{condominiumName}</span>. Formatos
          aceitos: PDF, DOCX, XLSX, PPTX, TXT, PNG e JPG/JPEG, até 20 MB.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-4">
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="document-file">Arquivo</Label>
            <Input
              id="document-file"
              type="file"
              accept={DOCUMENT_ACCEPT_ATTRIBUTE}
              onChange={handleFileChange}
              disabled={isBusy}
              aria-required="true"
              aria-invalid={Boolean(fileError) || undefined}
              aria-describedby={fileError ? "document-file-error" : "document-file-hint"}
            />
            {fileError ? (
              <p id="document-file-error" className="text-sm text-destructive-strong">
                {fileError}
              </p>
            ) : (
              <p id="document-file-hint" className="text-xs text-muted-foreground">
                Máximo de 20 MB por arquivo. O conteúdo é validado no envio.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="document-title">Título</Label>
            <Input
              id="document-title"
              type="text"
              autoComplete="off"
              maxLength={150}
              placeholder="Padrão: nome do arquivo"
              disabled={isBusy}
              aria-invalid={Boolean(errors.title) || undefined}
              aria-describedby={errors.title ? "document-title-error" : "document-title-hint"}
              {...register("title")}
            />
            {errors.title ? (
              <p id="document-title-error" className="text-sm text-destructive-strong">
                {errors.title.message}
              </p>
            ) : (
              <p id="document-title-hint" className="text-xs text-muted-foreground">
                Opcional; se vazio, usaremos o nome do arquivo (máx. 150 caracteres).
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="document-description">Descrição (opcional)</Label>
            <Controller
              control={control}
              name="description"
              render={({ field }) => (
                <VoiceInput
                  id="document-description"
                  name={field.name}
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  textareaRef={field.ref}
                  maxLength={500}
                  condominiumId={condominiumId}
                  label="descrição do documento"
                  rows={3}
                  disabled={isBusy}
                  aria-invalid={Boolean(errors.description) || undefined}
                  aria-describedby={
                    errors.description ? "document-description-error" : "document-description-hint"
                  }
                />
              )}
            />
            {errors.description ? (
              <p id="document-description-error" className="text-sm text-destructive-strong">
                {errors.description.message}
              </p>
            ) : (
              <p id="document-description-hint" className="text-xs text-muted-foreground">
                Opcional, até 500 caracteres.
              </p>
            )}
          </div>

          {phase !== "idle" ? (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {PHASE_LABEL[phase]}
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" disabled={isBusy}>
            {isBusy ? "Enviando..." : "Enviar documento"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
