"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";

import { deleteAnnouncementAction } from "@/app/(app)/condominios/[id]/comunicados/actions";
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

interface DeleteAnnouncementDialogProps {
  condominiumId: string;
  announcementId: string;
  announcementTitle: string;
}

export function DeleteAnnouncementDialog({
  condominiumId,
  announcementId,
  announcementTitle,
}: DeleteAnnouncementDialogProps) {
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
      formData.set("announcementId", announcementId);

      const result = await deleteAnnouncementAction(formData);

      if (!result.ok) {
        setError(
          result.formError ?? "Não foi possível excluir o comunicado agora. Tente novamente.",
        );
        return;
      }

      setOpen(false);
      router.push(`/condominios/${condominiumId}/comunicados`);
      router.refresh();
    } catch {
      setError("Não foi possível excluir o comunicado agora. Tente novamente.");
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
          Excluir comunicado
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Excluir comunicado?</DialogTitle>
          <DialogDescription>
            O comunicado <span className="font-medium text-foreground">{announcementTitle}</span> e
            todas as suas versões serão removidos definitivamente. Esta ação não pode ser desfeita.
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
