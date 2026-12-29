"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { deleteConversationAction } from "@/app/(app)/condominios/[id]/assistente/actions";
import { Button } from "@/components/ui/button";

interface ConversationDeleteButtonProps {
  condominiumId: string;
  conversationId: string;
  conversationTitle: string;
}

export function ConversationDeleteButton({
  condominiumId,
  conversationId,
  conversationTitle,
}: ConversationDeleteButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (confirming) {
      document.getElementById(`confirm-delete-conversation-${conversationId}`)?.focus();
    }
  }, [confirming, conversationId]);

  async function handleDelete() {
    if (isPending) {
      return;
    }

    setIsPending(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("conversationId", conversationId);

      const result = await deleteConversationAction(formData);

      if (!result.ok) {
        setError(result.formError ?? "Não foi possível excluir a conversa agora. Tente novamente.");
        return;
      }

      router.push(`/condominios/${condominiumId}/assistente`);
      router.refresh();
    } catch {
      setError("Não foi possível excluir a conversa agora. Tente novamente.");
    } finally {
      setIsPending(false);
    }
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setConfirming(true)}
        aria-label={`Excluir conversa ${conversationTitle}`}
      >
        Excluir
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5" role="group" aria-label="Confirmar exclusão">
      <p className="text-xs text-destructive-strong">
        Excluir esta conversa e suas mensagens? Ação irreversível.
      </p>
      {error ? (
        <p className="text-xs text-destructive-strong" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          id={`confirm-delete-conversation-${conversationId}`}
          type="button"
          variant="destructive"
          size="sm"
          onClick={handleDelete}
          disabled={isPending}
        >
          {isPending ? "Excluindo..." : "Confirmar"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          disabled={isPending}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
