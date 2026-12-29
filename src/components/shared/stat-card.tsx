import * as React from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatTrend = "up" | "down" | "neutral";

const TREND_STYLES: Record<StatTrend, string> = {
  up: "text-success-strong",
  down: "text-destructive-strong",
  neutral: "text-muted-foreground",
};

const TREND_ICONS: Record<StatTrend, React.ElementType> = {
  up: TrendingUp,
  down: TrendingDown,
  neutral: Minus,
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  trend?: StatTrend;
  trendLabel?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  trend,
  trendLabel,
  className,
}: StatCardProps) {
  const TrendIcon = trend ? TREND_ICONS[trend] : null;

  return (
    <Card className={cn("gap-4 py-5", className)} data-slot="stat-card">
      <div className="flex items-start justify-between gap-3 px-5">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p className="font-display text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
        </div>
        {icon ? (
          <div
            className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-5"
            aria-hidden="true"
          >
            {icon}
          </div>
        ) : null}
      </div>
      {trend && TrendIcon ? (
        <div
          className={cn("flex items-center gap-1.5 px-5 text-xs font-medium", TREND_STYLES[trend])}
        >
          <TrendIcon className="size-3.5" aria-hidden="true" />
          {trendLabel ? <span>{trendLabel}</span> : null}
        </div>
      ) : null}
      {hint ? <p className="px-5 text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}
