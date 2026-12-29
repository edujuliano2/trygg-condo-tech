"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title?: string;
  description?: React.ReactNode;
  retryHref?: string;
  retryLabel?: string;
  onRetry?: () => void;
  action?: React.ReactNode;
  className?: string;
}

export function ErrorState({
  title = "Não foi possível carregar",
  description = "Ocorreu uma falha inesperada. Tente novamente em instantes.",
  retryHref,
  retryLabel = "Tentar novamente",
  onRetry,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      data-slot="error-state"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/25 bg-card px-6 py-10 text-center",
        className,
      )}
    >
      <div
        className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive"
        aria-hidden="true"
      >
        <AlertTriangle className="size-5" />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {retryHref ? (
          <Button asChild>
            <Link href={retryHref}>{retryLabel}</Link>
          </Button>
        ) : null}
        {onRetry ? (
          <Button type="button" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
        {action}
      </div>
    </div>
  );
}
