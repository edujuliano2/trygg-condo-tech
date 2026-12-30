"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";

import { deleteMinuteAction } from "@/app/(app)/condominios/[id]/atas/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface DeleteMinuteDialogProps {
  condominiumId: string;
  minuteId: string;
  minuteTitle: string;
}

export function DeleteMinuteDialog({
  condominiumId,
  minuteId,
  minuteTitle,
}: DeleteMinuteDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (isDeleting) {
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("minuteId", minuteId);

      const result = await deleteMinuteAction(formData);

      if (!result.ok) {
        setError(result.formError ?? "Não foi possível excluir a ata agora. Tente novamente.");
        return;
      }

      setOpen(false);
      router.push(`/condominios/${condominiumId}/atas`);
      router.refresh();
    } catch {
      setError("Não foi possível excluir a ata agora. Tente novamente.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-11 sm:h-10">
          <Trash2 className="size-4" aria-hidden="true" />
          Excluir ata
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Excluir ata?</DialogTitle>
          <DialogDescription>
            A ata <span className="font-medium text-foreground">{minuteTitle}</span> e todas as suas
            versões serão removidas definitivamente. Esta ação não pode ser desfeita.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isDeleting}
          >
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? "Excluindo..." : "Confirmar exclusão"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
