import { AlertTriangle } from "lucide-react";

import { getSensitiveTopicLabels } from "@/lib/announcements/guardrails";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { AnnouncementFlags } from "@/server/announcements/types";

interface SensitiveThemeAlertProps {
  flags: AnnouncementFlags | null | undefined;
}

export function SensitiveThemeAlert({ flags }: SensitiveThemeAlertProps) {
  const labels = getSensitiveTopicLabels(flags);

  if (labels.length === 0) {
    return null;
  }

  return (
    <Alert variant="warning" data-slot="sensitive-theme-alert">
      <AlertTriangle className="size-4" aria-hidden="true" />
      <AlertTitle>Tema sensível identificado</AlertTitle>
      <AlertDescription>
        Este comunicado envolve tema sensível ({labels.join(", ")}). Revise o texto com atenção
        antes de aprovar; em temas jurídicos, financeiros, multas ou conflitos, avalie a necessidade
        de validação por profissional habilitado. A IA não toma decisões nem aprova o comunicado.
      </AlertDescription>
    </Alert>
  );
}
