import { AlertTriangle } from "lucide-react";

import { getMinuteSensitiveTopicLabels } from "@/lib/minutes/guardrails";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { MinuteFlags } from "@/server/minutes/types";

interface MinuteSensitiveThemeAlertProps {
  flags: MinuteFlags | null | undefined;
}

export function MinuteSensitiveThemeAlert({ flags }: MinuteSensitiveThemeAlertProps) {
  const labels = getMinuteSensitiveTopicLabels(flags);

  if (labels.length === 0) {
    return null;
  }

  return (
    <Alert variant="warning" data-slot="minute-sensitive-theme-alert">
      <AlertTriangle className="size-4" aria-hidden="true" />
      <AlertTitle>Tema sensível identificado</AlertTitle>
      <AlertDescription>
        Esta ata envolve tema sensível ({labels.join(", ")}). Revise o texto com atenção antes de
        aprovar; em temas jurídicos, financeiros, multas ou conflitos, avalie a necessidade de
        validação por profissional habilitado. A IA não toma decisões nem aprova a ata.
      </AlertDescription>
    </Alert>
  );
}
