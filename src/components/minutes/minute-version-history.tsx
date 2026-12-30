import Link from "next/link";

import { MinuteStatusBadge } from "@/components/minutes/minute-status-badge";
import { MINUTE_ORIGIN_LABELS } from "@/lib/minutes/constants";
import { formatDateTimePtBr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MeetingMinuteVersionRow } from "@/server/minutes/types";

interface MinuteVersionHistoryProps {
  condominiumId: string;
  minuteId: string;
  versions: readonly MeetingMinuteVersionRow[];
  currentVersionNumber: number;
  selectedVersionNumber: number;
}

export function MinuteVersionHistory({
  condominiumId,
  minuteId,
  versions,
  currentVersionNumber,
  selectedVersionNumber,
}: MinuteVersionHistoryProps) {
  const baseHref = `/condominios/${condominiumId}/atas/${minuteId}`;

  return (
    <ol className="flex flex-col gap-2" data-slot="minute-version-history">
      {versions.map((version) => {
        const isSelected = version.version_number === selectedVersionNumber;
        const isCurrent = version.version_number === currentVersionNumber;
        const href = isCurrent ? baseHref : `${baseHref}?versao=${version.version_number}`;

        return (
          <li
            key={version.id}
            className={cn(
              "rounded-md border border-border p-3 text-sm",
              isSelected && "border-primary/40 bg-accent/60",
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={href}
                aria-current={isSelected ? "page" : undefined}
                className="font-medium underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Versão {version.version_number}
                {isCurrent ? " (atual)" : ""}
              </Link>
              <MinuteStatusBadge status={version.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {MINUTE_ORIGIN_LABELS[version.origin]} · {version.author_name} ·{" "}
              {formatDateTimePtBr(version.created_at)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{version.gaps.length} lacuna(s)</p>
          </li>
        );
      })}
    </ol>
  );
}
