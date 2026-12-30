"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Printer } from "lucide-react";

import { startMinuteRevisionAction } from "@/app/(app)/condominios/[id]/atas/actions";
import { CopyMinuteButton } from "@/components/minutes/copy-minute-button";
import { DeleteMinuteDialog } from "@/components/minutes/delete-minute-dialog";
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

interface MinuteApprovedActionsProps {
  condominiumId: string;
  minuteId: string;
  expectedLockVersion: number;
  minuteTitle: string;
  copyText: string;
}

export function MinuteApprovedActions({
  condominiumId,
  minuteId,
  expectedLockVersion,
  minuteTitle,
  copyText,
}: MinuteApprovedActionsProps) {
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
      formData.set("minuteId", minuteId);
      formData.set("expectedLockVersion", String(expectedLockVersion));

      const result = await startMinuteRevisionAction(formData);

      if (!result.ok) {
        setError(
          result.formError ??
            "Não foi possível iniciar a edição da ata agora. Tente novamente em instantes.",
        );
        return;
      }

      setEditOpen(false);
      router.refresh();
    } catch {
      setError("Não foi possível iniciar a edição da ata agora. Tente novamente.");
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
        <CopyMinuteButton text={copyText} />

        <Button asChild variant="outline" className="h-11 sm:h-10">
          <Link href={`/condominios/${condominiumId}/atas/${minuteId}/imprimir`}>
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
              Editar ata
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Editar ata aprovada?</DialogTitle>
              <DialogDescription>
                Será criada uma nova versão em rascunho a partir da versão aprovada atual. A ata
                deixará de ser considerada aprovada até uma nova aprovação explícita. A versão
                aprovada anterior permanece no histórico.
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

        <DeleteMinuteDialog
          condominiumId={condominiumId}
          minuteId={minuteId}
          minuteTitle={minuteTitle}
        />
      </div>
    </div>
  );
}
