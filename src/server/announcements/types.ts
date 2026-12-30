export type AnnouncementStatus = "draft" | "approved";
export type AnnouncementOrigin = "ai_generation" | "manual_edit";

export interface AnnouncementFlags {
  sensitive_topics?: string[];
}

export interface AnnouncementSource {
  index: number;
  document_id: string;
  document_title: string;
  page_number: number | null;
  chunk_index: number;
  excerpt: string;
}

export interface AnnouncementRow {
  id: string;
  organization_id: string;
  condominium_id: string;
  title: string;
  subject: string;
  body: string;
  status: AnnouncementStatus;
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

export interface AnnouncementVersionRow {
  id: string;
  announcement_id: string;
  condominium_id: string;
  organization_id: string;
  version_number: number;
  title: string;
  subject: string;
  body: string;
  status: AnnouncementStatus;
  origin: AnnouncementOrigin;
  solicitation: string | null;
  sources: AnnouncementSource[];
  gaps: string[];
  flags: AnnouncementFlags;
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

export interface AnnouncementListItem {
  id: string;
  condominium_id: string;
  title: string;
  subject: string;
  status: AnnouncementStatus;
  current_version: number;
  lock_version: number;
  created_by_name: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementDetailView {
  announcement: AnnouncementRow;
  currentVersion: AnnouncementVersionRow;
  versions: AnnouncementVersionRow[];
}

export interface AnnouncementUsageSummary {
  userUsedHour: number;
  userLimitHour: number;
  orgUsedMonth: number;
  orgLimitMonth: number;
}

export interface GeneratedAnnouncementData {
  title: string;
  subject: string;
  body: string;
  gaps: string[];
  sources: AnnouncementSource[];
  flags: AnnouncementFlags;
}

export interface ParsedGenerationResult {
  content: string;
  sources: AnnouncementSource[];
  usedIndexes: number[];
}

export interface AnnouncementActionState {
  ok: boolean;
  message?: string;
  formError?: string;
  fieldErrors?: Record<string, string[]>;
  conflict?: boolean;
  announcementId?: string;
  versionNumber?: number;
  lockVersion?: number;
  currentLockVersion?: number;
}

export type AnnouncementErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_USAGE_LIMIT_EXCEEDED"
  | "AI_PROVIDER_UNAVAILABLE"
  | "CONFLICT"
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "SERVICE_UNAVAILABLE"
  | "VALIDATION_ERROR";

export type GenerateAnnouncementOutcome =
  | {
      ok: true;
      announcementId: string;
      versionNumber: number;
      lockVersion: number;
    }
  | {
      ok: false;
      code: AnnouncementErrorCode;
      message: string;
      currentLockVersion?: number;
    };

export type AnnouncementMutationOutcome =
  | { ok: true; message?: string; lockVersion?: number; versionNumber?: number }
  | { ok: false; code: AnnouncementErrorCode; message: string; currentLockVersion?: number };
