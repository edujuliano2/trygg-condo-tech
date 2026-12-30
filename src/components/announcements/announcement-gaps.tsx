import { AlertCircle } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface AnnouncementGapsProps {
  gaps: readonly string[];
}

export function AnnouncementGaps({ gaps }: AnnouncementGapsProps) {
  if (gaps.length === 0) {
    return null;
  }

  return (
    <Alert variant="warning" data-slot="announcement-gaps">
      <AlertCircle className="size-4" aria-hidden="true" />
      <AlertTitle>Pontos para confirmar antes de aprovar</AlertTitle>
      <AlertDescription>
        <p>
          A IA não encontrou todas as informações necessárias e marcou lacunas no rascunho com{" "}
          <span className="font-mono text-xs">[A CONFIRMAR: ...]</span>. Complete os dados e edite o
          texto (ou gere uma nova versão com a solicitação complementada).
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-foreground">
          {gaps.map((gap, index) => (
            <li key={`${gap}-${index}`} className="break-words">
              {gap}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
