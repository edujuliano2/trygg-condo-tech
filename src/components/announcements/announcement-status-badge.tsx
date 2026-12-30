import { ANNOUNCEMENT_STATUS_LABELS } from "@/lib/announcements/constants";
import { Badge } from "@/components/ui/badge";
import type { AnnouncementStatus } from "@/server/announcements/types";

interface AnnouncementStatusBadgeProps {
  status: AnnouncementStatus | string | null | undefined;
  className?: string;
}

export function AnnouncementStatusBadge({ status, className }: AnnouncementStatusBadgeProps) {
  const normalized: AnnouncementStatus = status === "approved" ? "approved" : "draft";

  return (
    <Badge
      variant={normalized === "approved" ? "success" : "secondary"}
      className={className}
      data-slot="announcement-status-badge"
    >
      {ANNOUNCEMENT_STATUS_LABELS[normalized]}
    </Badge>
  );
}
