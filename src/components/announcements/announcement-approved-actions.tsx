"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Printer } from "lucide-react";

import { startAnnouncementRevisionAction } from "@/app/(app)/condominios/[id]/comunicados/actions";
import { CopyAnnouncementButton } from "@/components/announcements/copy-announcement-button";
import { DeleteAnnouncementDialog } from "@/components/announcements/delete-announcement-dialog";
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

interface AnnouncementApprovedActionsProps {
  condominiumId: string;
  announcementId: string;
  expectedLockVersion: number;
  announcementTitle: string;
  copyText: string;
}

export function AnnouncementApprovedActions({
  condominiumId,
  announcementId,
  expectedLockVersion,
  announcementTitle,
  copyText,
}: AnnouncementApprovedActionsProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStartRevision() {
    if (isStarting) {
      return;
    }

    setIsStarting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("announcementId", announcementId);
      formData.set("expectedLockVersion", String(expectedLockVersion));

      const result = await startAnnouncementRevisionAction(formData);

      if (!result.ok) {
        setError(
          result.formError ??
            "Não foi possível iniciar a edição do comunicado agora. Tente novamente em instantes.",
        );
        return;
      }

      setEditOpen(false);
      router.refresh();
    } catch {
      setError("Não foi possível iniciar a edição do comunicado agora. Tente novamente.");
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <CopyAnnouncementButton text={copyText} />

        <Button asChild variant="outline" className="h-11 sm:h-10">
          <Link href={`/condominios/${condominiumId}/comunicados/${announcementId}/imprimir`}>
            <Printer className="size-4" aria-hidden="true" />
            Imprimir / Salvar em PDF
          </Link>
        </Button>

        <Dialog
          open={editOpen}
          onOpenChange={(next) => {
            setEditOpen(next);
            if (!next) setError(null);
          }}
        >
          <DialogTrigger asChild>
            <Button type="button" variant="outline" className="h-11 sm:h-10">
              <Pencil className="size-4" aria-hidden="true" />
              Editar comunicado
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Editar comunicado aprovado?</DialogTitle>
              <DialogDescription>
                Será criada uma nova versão em rascunho a partir da versão aprovada atual. O
                comunicado deixará de ser considerado aprovado até uma nova aprovação explícita. A
                versão aprovada anterior permanece no histórico.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
                disabled={isStarting}
              >
                Cancelar
              </Button>
              <Button type="button" onClick={handleStartRevision} disabled={isStarting}>
                {isStarting ? "Criando rascunho..." : "Criar nova versão em rascunho"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <DeleteAnnouncementDialog
          condominiumId={condominiumId}
          announcementId={announcementId}
          announcementTitle={announcementTitle}
        />
      </div>
    </div>
  );
}
