import Link from "next/link";

import { AnnouncementStatusBadge } from "@/components/announcements/announcement-status-badge";
import { ANNOUNCEMENT_ORIGIN_LABELS } from "@/lib/announcements/constants";
import { formatDateTimePtBr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AnnouncementVersionRow } from "@/server/announcements/types";

interface AnnouncementVersionHistoryProps {
  condominiumId: string;
  announcementId: string;
  versions: readonly AnnouncementVersionRow[];
  currentVersionNumber: number;
  selectedVersionNumber: number;
}

export function AnnouncementVersionHistory({
  condominiumId,
  announcementId,
  versions,
  currentVersionNumber,
  selectedVersionNumber,
}: AnnouncementVersionHistoryProps) {
  const baseHref = `/condominios/${condominiumId}/comunicados/${announcementId}`;

  return (
    <ol className="flex flex-col gap-2" data-slot="announcement-version-history">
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
              <AnnouncementStatusBadge status={version.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {ANNOUNCEMENT_ORIGIN_LABELS[version.origin]} · {version.author_name} ·{" "}
              {formatDateTimePtBr(version.created_at)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {version.sources.length} fonte(s) · {version.gaps.length} lacuna(s)
            </p>
          </li>
        );
      })}
    </ol>
  );
}
