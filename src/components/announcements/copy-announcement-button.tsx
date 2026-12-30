"use client";

import { useState } from "react";
import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";

interface CopyAnnouncementButtonProps {
  text: string;
  label?: string;
}

export function CopyAnnouncementButton({
  text,
  label = "Copiar texto",
}: CopyAnnouncementButtonProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCopy() {
    setStatus(null);
    setError(null);

    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("clipboard_unavailable");
      }

      await navigator.clipboard.writeText(text);
      setStatus("Texto copiado para a área de transferência.");
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.");
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant="outline" onClick={handleCopy} className="h-11 sm:h-10">
        <Copy className="size-4" aria-hidden="true" />
        {label}
      </Button>
      {status ? (
        <p role="status" aria-live="polite" className="text-xs text-success-strong">
          {status}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-destructive-strong">
          {error}
        </p>
      ) : null}
    </div>
  );
}
