"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const REFRESH_INTERVAL_MS = 5000;
const MAX_REFRESHES = 12;

interface DocumentIndexingAutoRefreshProps {
  active: boolean;
  message?: string;
}

/**
 * Atualiza o Server Component periodicamente enquanto o documento está
 * pendente/indexando (limite de ~60 s para evitar polling indefinido).
 */
export function DocumentIndexingAutoRefresh({
  active,
  message = "Atualizando o status automaticamente…",
}: DocumentIndexingAutoRefreshProps) {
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
    <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
      {message}
    </p>
  );
}
