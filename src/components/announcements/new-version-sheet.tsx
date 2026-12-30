"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";

import { generateAnnouncementAction } from "@/app/(app)/condominios/[id]/comunicados/actions";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ANNOUNCEMENT_MAX_SOLICITATION_CHARS } from "@/lib/announcements/constants";
import type { AnnouncementUsageSummary } from "@/server/announcements/types";

interface NewVersionSheetProps {
  condominiumId: string;
  announcementId: string;
  expectedLockVersion: number;
  initialSolicitation: string;
  usage: AnnouncementUsageSummary | null;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
}

export function NewVersionSheet({
  condominiumId,
  announcementId,
  expectedLockVersion,
  initialSolicitation,
  usage,
  triggerLabel = "Gerar nova versão por IA",
  triggerVariant = "outline",
}: NewVersionSheetProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [solicitation, setSolicitation] = useState(initialSolicitation);
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const trimmed = solicitation.trim();
  const limitReached = Boolean(
    usage &&
    (usage.userUsedHour >= usage.userLimitHour || usage.orgUsedMonth >= usage.orgLimitMonth),
  );
  const canSubmit = !isGenerating && !limitReached && trimmed.length > 0;

  async function handleGenerate() {
    if (isGenerating) {
      return;
    }

    setFormError(null);
    setFieldError(null);
    setConflict(false);

    if (trimmed.length === 0) {
      setFieldError("Digite a solicitação para gerar a nova versão.");
      return;
    }

    setIsGenerating(true);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("announcementId", announcementId);
      formData.set("expectedLockVersion", String(expectedLockVersion));
      formData.set("solicitation", solicitation);

      const result = await generateAnnouncementAction(formData);

      if (!result.ok) {
        setFieldError(result.fieldErrors?.solicitation?.[0] ?? null);
        setConflict(Boolean(result.conflict));
        setFormError(
          result.formError ??
            (result.fieldErrors?.solicitation?.[0]
              ? null
              : "Não foi possível gerar a nova versão agora. Sua solicitação foi mantida; tente novamente em instantes."),
        );
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setFormError(
        "Não foi possível gerar a nova versão agora. Sua solicitação foi mantida; tente novamente em instantes.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant={triggerVariant} className="h-11 sm:h-10">
          <Sparkles className="size-4" aria-hidden="true" />
          {triggerLabel}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full max-w-xl gap-0 p-0">
        <SheetHeader className="border-b border-border px-6 py-5">
          <SheetTitle>Gerar nova versão por IA</SheetTitle>
          <SheetDescription>
            A nova versão será salva como rascunho e as versões anteriores serão preservadas. Ajuste
            a solicitação se necessário.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          {limitReached ? (
            <Alert variant="warning">
              <AlertDescription>
                Limite de gerações atingido neste período. Aguarde a renovação do limite.
              </AlertDescription>
            </Alert>
          ) : null}

          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>
                {formError}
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

          <div className="flex flex-col gap-2">
            <Label htmlFor="new-version-solicitation">Solicitação</Label>
            <VoiceInput
              id="new-version-solicitation"
              value={solicitation}
              onChange={setSolicitation}
              rows={6}
              maxLength={ANNOUNCEMENT_MAX_SOLICITATION_CHARS}
              condominiumId={condominiumId}
              label="solicitação de nova versão"
              disabled={isGenerating}
              aria-invalid={Boolean(fieldError) || undefined}
              aria-describedby="new-version-solicitation-hint new-version-solicitation-count"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p id="new-version-solicitation-hint" className="text-xs text-muted-foreground">
                A IA gera um novo rascunho a partir desta solicitação; revise antes de aprovar.
              </p>
              <p id="new-version-solicitation-count" className="text-xs text-muted-foreground">
                {solicitation.length}/{ANNOUNCEMENT_MAX_SOLICITATION_CHARS}
              </p>
            </div>
            {fieldError ? (
              <p role="alert" className="text-sm text-destructive-strong">
                {fieldError}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-border px-6 py-4">
          <p className="text-xs text-muted-foreground">
            {usage
              ? `Gerações: ${usage.userUsedHour}/${usage.userLimitHour} nesta hora · ${usage.orgUsedMonth}/${usage.orgLimitMonth} neste mês`
              : null}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isGenerating}
            >
              Cancelar
            </Button>
            <Button type="button" onClick={handleGenerate} disabled={!canSubmit}>
              <RefreshCw className="size-4" aria-hidden="true" />
              {isGenerating ? "Gerando nova versão..." : "Gerar nova versão"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
