"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const REFRESH_INTERVAL_MS = 5000;
const MAX_REFRESHES = 24;

interface AssistantIndexingAutoRefreshProps {
  active: boolean;
}

/**
 * Atualiza a página do assistente enquanto há documentos em indexação
 * (limite de ~2 min), liberando o chat automaticamente ao concluir.
 */
export function AssistantIndexingAutoRefresh({ active }: AssistantIndexingAutoRefreshProps) {
  const router = useRouter();
  const refreshCountRef = useRef(0);

  useEffect(() => {
    if (!active) {
      return;
    }

    refreshCountRef.current = 0;
    const intervalId = window.setInterval(() => {
      if (refreshCountRef.current >= MAX_REFRESHES) {
        window.clearInterval(intervalId);
        return;
      }

      refreshCountRef.current += 1;
      router.refresh();
    }, REFRESH_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [active, router]);

  if (!active) {
    return null;
  }

  return (
    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
      Indexação automática em andamento — a página será atualizada automaticamente.
    </p>
  );
}
