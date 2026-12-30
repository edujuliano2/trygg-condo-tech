"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";

import { deleteTaskAction } from "@/app/(app)/condominios/[id]/tarefas/actions";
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
import type { TaskRow } from "@/server/tasks/types";

interface DeleteTaskDialogProps {
  condominiumId: string;
  task: TaskRow;
}

export function DeleteTaskDialog({ condominiumId, task }: DeleteTaskDialogProps) {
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
      formData.set("taskId", task.id);

      const result = await deleteTaskAction(formData);

      if (!result.ok) {
        setError(result.formError ?? "Não foi possível excluir a tarefa agora. Tente novamente.");
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError("Não foi possível excluir a tarefa agora. Tente novamente.");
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
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-11 sm:h-10"
          aria-label={`Excluir tarefa ${task.title}`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Excluir
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Excluir tarefa?</DialogTitle>
          <DialogDescription>
            A tarefa <span className="font-medium text-foreground">{task.title}</span> será removida
            definitivamente. Esta ação não pode ser desfeita.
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
