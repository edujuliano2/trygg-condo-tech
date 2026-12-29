"use client";

import { useState } from "react";

import { requestDocumentDownloadAction } from "@/app/(app)/condominios/[id]/documentos/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface DocumentDownloadButtonProps {
  condominiumId: string;
  documentId: string;
  label?: string;
  size?: "default" | "sm" | "lg";
  variant?: "default" | "outline" | "secondary" | "ghost" | "link" | "destructive";
}

export function DocumentDownloadButton({
  condominiumId,
  documentId,
  label = "Baixar documento",
  size = "default",
  variant = "default",
}: DocumentDownloadButtonProps) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload() {
    if (isPending) {
      return;
    }

    setIsPending(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("documentId", documentId);

      const result = await requestDocumentDownloadAction(formData);

      if (!result.ok) {
        setError(result.formError ?? "Não foi possível baixar o documento agora. Tente novamente.");
        return;
      }

      const anchor = document.createElement("a");
      anchor.href = result.url;
      anchor.rel = "noopener noreferrer";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      setError("Não foi possível baixar o documento agora. Tente novamente.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        size={size}
        variant={variant}
        onClick={handleDownload}
        disabled={isPending}
      >
        {isPending ? "Preparando download..." : label}
      </Button>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
