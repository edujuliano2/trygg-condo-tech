import { Badge } from "@/components/ui/badge";
import { MINUTE_STATUS_LABELS } from "@/lib/minutes/constants";
import type { MinuteStatus } from "@/server/minutes/types";

interface MinuteStatusBadgeProps {
  status: MinuteStatus | string | null | undefined;
  className?: string;
}

export function MinuteStatusBadge({ status, className }: MinuteStatusBadgeProps) {
  const normalized: MinuteStatus = status === "approved" ? "approved" : "draft";

  return (
    <Badge
      variant={normalized === "approved" ? "success" : "secondary"}
      className={className}
      data-slot="minute-status-badge"
    >
      {MINUTE_STATUS_LABELS[normalized]}
    </Badge>
  );
}
