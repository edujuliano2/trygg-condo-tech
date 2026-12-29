"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { retryDocumentIndexingAction } from "@/app/(app)/condominios/[id]/documentos/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface DocumentRetryIndexingButtonProps {
  condominiumId: string;
  documentId: string;
  label?: string;
}

export function DocumentRetryIndexingButton({
  condominiumId,
  documentId,
  label = "Tentar novamente",
}: DocumentRetryIndexingButtonProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleClick() {
    if (isPending) {
      return;
    }

    setIsPending(true);
    setError(null);
    setMessage(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("documentId", documentId);

      const result = await retryDocumentIndexingAction(formData);

      if (!result.ok) {
        setError(
          result.formError ??
            "Não foi possível iniciar a indexação agora. Tente novamente em instantes.",
        );
        return;
      }

      setMessage(result.message);
      router.refresh();
    } catch {
      setError("Não foi possível iniciar a indexação agora. Tente novamente em instantes.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" variant="outline" onClick={handleClick} disabled={isPending}>
        {isPending ? "Solicitando..." : label}
      </Button>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {message ? (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
