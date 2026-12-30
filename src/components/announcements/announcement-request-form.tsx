"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sparkles } from "lucide-react";

import { generateAnnouncementAction } from "@/app/(app)/condominios/[id]/comunicados/actions";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ANNOUNCEMENT_MAX_SOLICITATION_CHARS } from "@/lib/announcements/constants";
import type { AnnouncementUsageSummary } from "@/server/announcements/types";

interface AnnouncementRequestFormProps {
  condominiumId: string;
  hasIndexedDocuments: boolean;
  usage: AnnouncementUsageSummary | null;
}

export function AnnouncementRequestForm({
  condominiumId,
  hasIndexedDocuments,
  usage,
}: AnnouncementRequestFormProps) {
  const router = useRouter();
  const [solicitation, setSolicitation] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const trimmed = solicitation.trim();
  const limitReached = Boolean(
    usage &&
    (usage.userUsedHour >= usage.userLimitHour || usage.orgUsedMonth >= usage.orgLimitMonth),
  );
  const canSubmit = !isGenerating && !limitReached && trimmed.length > 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isGenerating) {
      return;
    }

    setFormError(null);
    setFieldError(null);

    if (trimmed.length === 0) {
      setFieldError("Digite a solicitação do comunicado.");
      document.getElementById("announcement-solicitation")?.focus();
      return;
    }

    if (trimmed.length > ANNOUNCEMENT_MAX_SOLICITATION_CHARS) {
      setFieldError(
        `A solicitação deve ter no máximo ${ANNOUNCEMENT_MAX_SOLICITATION_CHARS.toLocaleString("pt-BR")} caracteres.`,
      );
      return;
    }

    if (limitReached) {
      setFormError(
        "Limite de gerações atingido neste período. Aguarde a renovação do limite para gerar novos comunicados.",
      );
      return;
    }

    setIsGenerating(true);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("solicitation", solicitation);

      const result = await generateAnnouncementAction(formData);

      if (!result.ok) {
        setFieldError(result.fieldErrors?.solicitation?.[0] ?? null);
        setFormError(
          result.formError ??
            (result.fieldErrors?.solicitation?.[0]
              ? null
              : "Não foi possível gerar o comunicado agora. Sua solicitação foi mantida; tente novamente em instantes."),
        );
        if (result.fieldErrors?.solicitation?.[0]) {
          document.getElementById("announcement-solicitation")?.focus();
        }
        return;
      }

      if (result.announcementId) {
        router.push(`/condominios/${condominiumId}/comunicados/${result.announcementId}`);
        router.refresh();
      }
    } catch {
      setFormError(
        "Não foi possível gerar o comunicado agora. Sua solicitação foi mantida; tente novamente em instantes.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-4"
      aria-busy={isGenerating}
    >
      {limitReached ? (
        <Alert variant="warning">
          <AlertDescription>
            Limite de gerações atingido neste período. Aguarde a renovação do limite para gerar
            novos comunicados.
          </AlertDescription>
        </Alert>
      ) : null}

      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="announcement-solicitation">Solicitação do comunicado</Label>
        <VoiceInput
          id="announcement-solicitation"
          name="solicitation"
          value={solicitation}
          onChange={setSolicitation}
          rows={6}
          maxLength={ANNOUNCEMENT_MAX_SOLICITATION_CHARS}
          condominiumId={condominiumId}
          label="solicitação do comunicado"
          placeholder="Ex.: Avisar os moradores sobre a manutenção preventiva do elevador social na próxima semana, informando data e horário."
          disabled={isGenerating}
          aria-required
          aria-invalid={Boolean(fieldError) || undefined}
          aria-describedby="announcement-solicitation-hint announcement-solicitation-count"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="announcement-solicitation-hint" className="text-xs text-muted-foreground">
            Descreva em linguagem natural o que precisa ser comunicado. O assunto será sugerido pela
            IA e poderá ser editado antes da aprovação.{" "}
            {hasIndexedDocuments
              ? "Documentos indexados do condomínio poderão ser usados como contexto, com fontes."
              : "Este condomínio não possui documentos indexados; o texto será gerado apenas a partir da sua solicitação."}
          </p>
          <p id="announcement-solicitation-count" className="text-xs text-muted-foreground">
            {solicitation.length}/{ANNOUNCEMENT_MAX_SOLICITATION_CHARS}
          </p>
        </div>
        {fieldError ? (
          <p role="alert" className="text-sm text-destructive-strong">
            {fieldError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">
          {usage
            ? `Gerações: ${usage.userUsedHour}/${usage.userLimitHour} nesta hora · ${usage.orgUsedMonth}/${usage.orgLimitMonth} neste mês`
            : null}
        </p>
        <Button type="submit" disabled={!canSubmit}>
          <Sparkles className="size-4" aria-hidden="true" />
          {isGenerating ? "Gerando comunicado..." : "Gerar comunicado"}
        </Button>
      </div>
    </form>
  );
}
