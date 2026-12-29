"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  confirmDocumentReplaceAction,
  prepareDocumentReplaceAction,
} from "@/app/(app)/condominios/[id]/documentos/actions";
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
  formatFileSize,
} from "@/lib/documents/file-types";
import { validateDocumentFile } from "@/lib/documents/validate-file";
import { ERROR_MESSAGES } from "@/lib/errors";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

interface DocumentReplaceFormProps {
  condominiumId: string;
  documentId: string;
  currentFilename: string;
  currentMimeType: string;
  currentSizeBytes: number;
}

type ReplacePhase = "idle" | "validating" | "preparing" | "uploading" | "confirming";

const PHASE_LABEL: Record<ReplacePhase, string> = {
  idle: "",
  validating: "Validando arquivo...",
  preparing: "Preparando envio...",
  uploading: "Enviando arquivo...",
  confirming: "Confirmando substituição...",
};

export function DocumentReplaceForm({
  condominiumId,
  documentId,
  currentFilename,
  currentMimeType,
  currentSizeBytes,
}: DocumentReplaceFormProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<ReplacePhase>("idle");
  const [isLocked, setIsLocked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileMeta, setFileMeta] = useState<{
    mimeType: string;
    originalFilename: string;
    sizeBytes: number;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isBusy = phase !== "idle" || isLocked;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFormError(null);
    setSuccessMessage(null);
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
        return;
      }

      setFile(selected);
      setFileMeta({
        mimeType: result.mimeType,
        originalFilename: result.originalFilename,
        sizeBytes: result.sizeBytes,
      });
    } catch {
      setFileError("Não foi possível validar o arquivo selecionado. Tente novamente.");
    } finally {
      setPhase("idle");
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isLocked) {
      return;
    }

    setFormError(null);
    setSuccessMessage(null);

    if (!file || !fileMeta) {
      setFileError("Selecione um arquivo para substituir o documento atual.");
      document.getElementById("replace-file")?.focus();
      return;
    }

    setIsLocked(true);
    setPhase("preparing");

    try {
      const prepareForm = new FormData();
      prepareForm.set("condominiumId", condominiumId);
      prepareForm.set("documentId", documentId);
      prepareForm.set("originalFilename", fileMeta.originalFilename);
      prepareForm.set("mimeType", fileMeta.mimeType);
      prepareForm.set("sizeBytes", String(fileMeta.sizeBytes));

      const prepared = await prepareDocumentReplaceAction(prepareForm);

      if (!prepared.ok) {
        const fieldErrors = prepared.fieldErrors ?? {};
        const fileMessage =
          fieldErrors.originalFilename?.[0] ??
          fieldErrors.mimeType?.[0] ??
          fieldErrors.sizeBytes?.[0] ??
          fieldErrors.storagePath?.[0];

        if (fileMessage) {
          setFileError(fileMessage);
        }

        setFormError(
          prepared.formError ??
            (fileMessage ? null : "Não foi possível preparar a substituição. Tente novamente."),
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
      confirmForm.set("documentId", documentId);
      confirmForm.set("storagePath", upload.storagePath);
      confirmForm.set("originalFilename", upload.originalFilename);
      confirmForm.set("mimeType", upload.mimeType);
      confirmForm.set("sizeBytes", String(upload.sizeBytes));

      const confirmed = await confirmDocumentReplaceAction(confirmForm);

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

        setFormError(
          confirmed.formError ??
            (fileMessage ? null : "Não foi possível substituir o documento. Tente novamente."),
        );
        return;
      }

      setFile(null);
      setFileMeta(null);
      setSuccessMessage(
        `${confirmed.message ?? "Documento substituído com sucesso."} A indexação automática do novo arquivo foi iniciada.`,
      );
      const input = document.getElementById("replace-file") as HTMLInputElement | null;
      if (input) {
        input.value = "";
      }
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
        <CardTitle>Substituir arquivo</CardTitle>
        <CardDescription>
          Envie um novo arquivo para este documento. O arquivo anterior será substituído; não há
          histórico de versões. A substituição só é efetivada se o novo arquivo for válido.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit}>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 rounded-md border bg-muted/40 p-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Arquivo atual
            </p>
            <p className="text-sm font-medium break-words">{currentFilename}</p>
            <p className="text-xs text-muted-foreground break-all">
              {currentMimeType} · {formatFileSize(currentSizeBytes)}
            </p>
          </div>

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
            <Label htmlFor="replace-file">Novo arquivo</Label>
            <Input
              id="replace-file"
              type="file"
              accept={DOCUMENT_ACCEPT_ATTRIBUTE}
              onChange={handleFileChange}
              disabled={isBusy}
              aria-required="true"
              aria-invalid={Boolean(fileError) || undefined}
              aria-describedby={fileError ? "replace-file-error" : "replace-file-hint"}
            />
            {fileError ? (
              <p id="replace-file-error" className="text-sm text-destructive-strong">
                {fileError}
              </p>
            ) : (
              <p id="replace-file-hint" className="text-xs text-muted-foreground">
                PDF, DOCX, XLSX, PPTX, TXT, PNG ou JPG/JPEG, até 20 MB.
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
            {isBusy ? "Enviando..." : "Substituir arquivo"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
