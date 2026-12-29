import * as React from "react";

import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

type BrandMarkVariant = "full" | "compact";
type BrandMarkSize = "sm" | "md" | "lg";

const GLYPH_SIZES: Record<BrandMarkSize, string> = {
  sm: "size-7",
  md: "size-8",
  lg: "size-10",
};

const WORDMARK_SIZES: Record<BrandMarkSize, string> = {
  sm: "text-sm",
  md: "text-sm",
  lg: "text-base",
};

type BrandMarkTone = "default" | "inverse";

interface BrandMarkProps {
  variant?: BrandMarkVariant;
  size?: BrandMarkSize;
  tone?: BrandMarkTone;
  className?: string;
}

function BrandGlyph({
  className,
  decorative,
  tone,
}: {
  className?: string;
  decorative: boolean;
  tone: BrandMarkTone;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn(
        "shrink-0",
        tone === "inverse" ? "text-primary-foreground" : "text-primary",
        className,
      )}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : BRAND.productName}
      focusable="false"
      data-slot="brand-glyph"
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" />
      <path
        d="M9 11.5 16 7l7 4.5v3.2L16 10.2 9 14.7z"
        className={tone === "inverse" ? "text-primary" : "text-primary-foreground"}
        fill="currentColor"
        opacity="0.92"
      />
      <path
        d="M9 18.8 16 14.3l7 4.5v3.2L16 17.5 9 22z"
        className="text-copper"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Marca da plataforma: monograma geométrico (primary + copper) + wordmark
 * "Síndico Assistente IA". Variante `compact` exibe apenas o monograma
 * (com nome acessível); na variante completa, o monograma é decorativo.
 */
export function BrandMark({
  variant = "full",
  size = "md",
  tone = "default",
  className,
}: BrandMarkProps) {
  const compact = variant === "compact";

  return (
    <span
      className={cn("inline-flex min-w-0 items-center gap-2.5", className)}
      data-slot="brand-mark"
      data-variant={variant}
    >
      <BrandGlyph className={GLYPH_SIZES[size]} decorative={!compact} tone={tone} />
      {compact ? (
        <span className="sr-only">{BRAND.productName}</span>
      ) : (
        <span
          className={cn(
            "truncate font-display leading-none font-semibold tracking-tight",
            tone === "inverse" ? "text-primary-foreground" : "text-foreground",
            WORDMARK_SIZES[size],
          )}
          data-slot="brand-wordmark"
        >
          {BRAND.productName}
        </span>
      )}
    </span>
  );
}
