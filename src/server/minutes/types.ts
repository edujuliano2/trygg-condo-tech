import type { MinuteMeetingType } from "@/lib/minutes/constants";

export type MinuteStatus = "draft" | "approved";
export type MinuteOrigin = "ai_generation" | "manual_edit";

export interface MinuteFlags {
  sensitive_topics?: string[];
}

export interface MinuteParticipant {
  name: string;
  role: string | null;
}

export interface MinuteSections {
  header: string;
  participants: string[];
  agenda: string[];
  deliberations: string;
  decisions: string[];
  closing: string;
}

export interface MinuteInputSnapshot {
  meeting_type: MinuteMeetingType;
  meeting_type_other: string | null;
  meeting_date: string;
  meeting_time: string | null;
  location: string | null;
  participants: MinuteParticipant[];
  agenda_items: string[];
  deliberations: string | null;
  notes: string | null;
}

export interface MinuteStructuredInput {
  meetingType: MinuteMeetingType;
  meetingTypeOther: string | null;
  meetingDate: string;
  meetingTime: string | null;
  location: string | null;
  participants: MinuteParticipant[];
  agendaItems: string[];
  deliberations: string | null;
  notes: string | null;
}

export interface MeetingMinuteRow {
  id: string;
  organization_id: string;
  condominium_id: string;
  title: string;
  body: string;
  meeting_type: MinuteMeetingType;
  meeting_type_other: string | null;
  meeting_date: string;
  meeting_time: string | null;
  location: string | null;
  participants: MinuteParticipant[];
  agenda_items: string[];
  deliberations: string | null;
  notes: string | null;
  status: MinuteStatus;
  current_version: number;
  lock_version: number;
  created_by: string | null;
  created_by_name: string;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  approved_version: number | null;
  created_at: string;
  updated_at: string;
}

export interface MeetingMinuteVersionRow {
  id: string;
  minute_id: string;
  condominium_id: string;
  organization_id: string;
  version_number: number;
  title: string;
  body: string;
  status: MinuteStatus;
  origin: MinuteOrigin;
  sections: MinuteSections;
  input_snapshot: MinuteInputSnapshot | null;
  gaps: string[];
  flags: MinuteFlags;
  provider: string | null;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  duration_ms: number | null;
  author_id: string | null;
  author_name: string;
  updated_by: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface MinuteListItem {
  id: string;
  condominium_id: string;
  title: string;
  meeting_type: MinuteMeetingType;
  meeting_type_other: string | null;
  meeting_date: string;
  status: MinuteStatus;
  current_version: number;
  lock_version: number;
  created_by_name: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MinuteDetailView {
  minute: MeetingMinuteRow;
  currentVersion: MeetingMinuteVersionRow;
  versions: MeetingMinuteVersionRow[];
}

export interface MinuteUsageSummary {
  userUsedHour: number;
  userLimitHour: number;
  orgUsedMonth: number;
  orgLimitMonth: number;
}

export interface GeneratedMinuteData {
  title: string;
  body: string;
  sections: MinuteSections;
  gaps: string[];
  flags: MinuteFlags;
}

export interface MinuteActionState {
  ok: boolean;
  message?: string;
  formError?: string;
  fieldErrors?: Record<string, string[]>;
  conflict?: boolean;
  minuteId?: string;
  versionNumber?: number;
  lockVersion?: number;
  currentLockVersion?: number;
}

export type MinuteErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_USAGE_LIMIT_EXCEEDED"
  | "AI_PROVIDER_UNAVAILABLE"
  | "CONFLICT"
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "SERVICE_UNAVAILABLE"
  | "VALIDATION_ERROR";

export type GenerateMinuteOutcome =
  | {
      ok: true;
      minuteId: string;
      versionNumber: number;
      lockVersion: number;
    }
  | {
      ok: false;
      code: MinuteErrorCode;
      message: string;
      currentLockVersion?: number;
    };

export type MinuteMutationOutcome =
  | { ok: true; message?: string; lockVersion?: number; versionNumber?: number }
  | { ok: false; code: MinuteErrorCode; message: string; currentLockVersion?: number };
