"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

import { approveAnnouncementAction } from "@/app/(app)/condominios/[id]/comunicados/actions";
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

interface ApproveAnnouncementDialogProps {
  condominiumId: string;
  announcementId: string;
  expectedLockVersion: number;
  announcementTitle: string;
}

export function ApproveAnnouncementDialog({
  condominiumId,
  announcementId,
  expectedLockVersion,
  announcementTitle,
}: ApproveAnnouncementDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  async function handleApprove() {
    if (isApproving) {
      return;
    }

    setIsApproving(true);
    setError(null);
    setConflict(false);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("announcementId", announcementId);
      formData.set("expectedLockVersion", String(expectedLockVersion));

      const result = await approveAnnouncementAction(formData);

      if (!result.ok) {
        setConflict(Boolean(result.conflict));
        setError(
          result.formError ??
            "Não foi possível aprovar o comunicado agora. Tente novamente em instantes.",
        );
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError("Não foi possível aprovar o comunicado agora. Tente novamente em instantes.");
    } finally {
      setIsApproving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setError(null);
          setConflict(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" className="h-11 sm:h-10">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          Aprovar comunicado
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Aprovar comunicado?</DialogTitle>
          <DialogDescription>
            Confirme que você revisou o texto, as fontes e os pontos marcados com [A CONFIRMAR] do
            comunicado <span className="font-medium text-foreground">{announcementTitle}</span>. A
            aprovação registra seu nome e a data; a IA não aprova nem publica comunicados.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {error}
              {conflict ? (
                <span className="mt-2 block">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => window.location.reload()}
                  >
                    Recarregar comunicado
                  </Button>
                </span>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isApproving}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={handleApprove} disabled={isApproving}>
            {isApproving ? "Aprovando..." : "Confirmar aprovação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
