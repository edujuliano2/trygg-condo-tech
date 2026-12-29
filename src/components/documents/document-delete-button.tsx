"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { deleteDocumentAction } from "@/app/(app)/condominios/[id]/documentos/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface DocumentDeleteButtonProps {
  condominiumId: string;
  documentId: string;
  documentTitle: string;
}

export function DocumentDeleteButton({
  condominiumId,
  documentId,
  documentTitle,
}: DocumentDeleteButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (confirming) {
      document.getElementById("confirm-delete-document")?.focus();
    }
  }, [confirming]);

  async function handleDelete() {
    if (isPending) {
      return;
    }

    setIsPending(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("documentId", documentId);

      const result = await deleteDocumentAction(formData);

      if (!result.ok) {
        setError(
          result.formError ?? "Não foi possível excluir o documento agora. Tente novamente.",
        );
        return;
      }

      router.push(`/condominios/${condominiumId}/documentos`);
      router.refresh();
    } catch {
      setError("Não foi possível excluir o documento agora. Tente novamente.");
    } finally {
      setIsPending(false);
    }
  }

  if (!confirming) {
    return (
      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
          Excluir documento
        </Button>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    );
  }

  return (
    <Alert variant="destructive" className="max-w-xl">
      <AlertTitle>Confirmar exclusão</AlertTitle>
      <AlertDescription>
        <p>
          Excluir definitivamente o documento <span className="font-medium">{documentTitle}</span>?
          O registro e o arquivo serão removidos. Esta ação não pode ser desfeita.
        </p>
        {error ? <p>{error}</p> : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            id="confirm-delete-document"
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
          >
            {isPending ? "Excluindo..." : "Confirmar exclusão"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirming(false);
              setError(null);
            }}
            disabled={isPending}
          >
            Cancelar
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
