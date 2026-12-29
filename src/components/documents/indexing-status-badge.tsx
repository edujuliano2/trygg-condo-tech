import { INDEXING_STATUS_LABELS, normalizeIndexingStatus } from "@/lib/indexing/status";
import type { IndexingStatus } from "@/lib/indexing/status";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<IndexingStatus, string> = {
  indexed: "border-primary/20 bg-primary/10 text-primary",
  pending: "border-border bg-secondary text-secondary-foreground",
  indexing: "border-border bg-secondary text-secondary-foreground",
  failed: "border-destructive/30 bg-destructive/10 text-destructive-strong",
  not_indexed: "border-border bg-muted text-muted-foreground",
};

interface IndexingStatusBadgeProps {
  status: IndexingStatus | string | null | undefined;
  className?: string;
}

export function IndexingStatusBadge({ status, className }: IndexingStatusBadgeProps) {
  const normalized = normalizeIndexingStatus(status);

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        STATUS_STYLES[normalized],
        className,
      )}
    >
      {INDEXING_STATUS_LABELS[normalized]}
    </span>
  );
}
