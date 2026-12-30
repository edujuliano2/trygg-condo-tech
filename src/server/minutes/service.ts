import "server-only";

import { getMinuteAiConfig, type MinuteAiConfig } from "@/lib/ai/config";
import { MINUTE_PAGE_SIZE } from "@/lib/minutes/constants";
import { AppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAiProvider, isAiConfigured } from "@/server/ai/provider";
import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";
import { parseMinuteOutput } from "@/server/minutes/parser";
import { buildMinuteUserPrompt, MINUTE_SYSTEM_PROMPT } from "@/server/minutes/prompts";
import type {
  GenerateMinuteOutcome,
  MeetingMinuteRow,
  MeetingMinuteVersionRow,
  MinuteDetailView,
  MinuteErrorCode,
  MinuteFlags,
  MinuteInputSnapshot,
  MinuteListItem,
  MinuteMutationOutcome,
  MinuteParticipant,
  MinuteSections,
  MinuteStatus,
  MinuteStructuredInput,
  MinuteUsageSummary,
} from "@/server/minutes/types";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const MINUTE_SELECT =
  "id, organization_id, condominium_id, title, body, meeting_type, meeting_type_other, meeting_date, meeting_time, location, participants, agenda_items, deliberations, notes, status, current_version, lock_version, created_by, created_by_name, approved_by, approved_by_name, approved_at, approved_version, created_at, updated_at";

const MINUTE_VERSION_SELECT =
  "id, minute_id, condominium_id, organization_id, version_number, title, body, status, origin, sections, input_snapshot, gaps, flags, provider, model, input_tokens, output_tokens, duration_ms, author_id, author_name, updated_by, updated_by_name, created_at, updated_at";

const MINUTE_LIST_SELECT =
  "id, condominium_id, title, meeting_type, meeting_type_other, meeting_date, status, current_version, lock_version, created_by_name, approved_at, created_at, updated_at";

export const MINUTE_MESSAGES = {
  NOT_CONFIGURED: "O gerador de atas por IA não está configurado neste ambiente.",
  PROVIDER_UNAVAILABLE:
    "Não foi possível gerar a ata agora. Suas informações foram mantidas; tente novamente em instantes.",
  CONFLICT: "Esta ata foi alterada após a sua abertura. Recarregue a página e tente novamente.",
  NOT_FOUND: "Ata não encontrada.",
  INVALID_STATE: "Esta ação não está disponível para o estado atual da ata.",
  SERVICE_UNAVAILABLE: "Não foi possível concluir a operação agora. Tente novamente em instantes.",
  TOO_LONG:
    "As informações da reunião excedem o limite de tamanho para geração. Reduza o texto de notas/deliberações ou a quantidade de itens e tente novamente.",
  SAVE_SUCCESS: "Rascunho salvo com sucesso.",
  APPROVE_SUCCESS: "Ata aprovada com sucesso.",
  DELETE_SUCCESS: "Ata excluída com sucesso.",
  REVISION_SUCCESS: "Nova versão em rascunho criada para edição.",
} as const;

export interface MinuteServiceDependencies {
  provider?: AiProvider;
  config?: MinuteAiConfig;
  now?: () => number;
}

function normalizeStatus(value: unknown): MinuteStatus {
  return value === "approved" ? "approved" : "draft";
}

function normalizeParticipants(value: unknown): MinuteParticipant[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      name: typeof item.name === "string" ? item.name : "",
      role: typeof item.role === "string" && item.role.trim().length > 0 ? item.role : null,
    }))
    .filter((item) => item.name.trim().length > 0);
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function normalizeSections(value: unknown): MinuteSections {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  return {
    header: typeof record.header === "string" ? record.header : "",
    participants: normalizeStringArray(record.participants),
    agenda: normalizeStringArray(record.agenda),
    deliberations: typeof record.deliberations === "string" ? record.deliberations : "",
    decisions: normalizeStringArray(record.decisions),
    closing: typeof record.closing === "string" ? record.closing : "",
  };
}

function normalizeInputSnapshot(value: unknown): MinuteInputSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const meetingType = record.meeting_type;
  const meetingDate = record.meeting_date;

  if (
    typeof meetingType !== "string" ||
    !["ago", "age", "conselho", "administrativa", "outro"].includes(meetingType) ||
    typeof meetingDate !== "string" ||
    meetingDate.trim().length === 0
  ) {
    return null;
  }

  return {
    meeting_type: meetingType as MinuteInputSnapshot["meeting_type"],
    meeting_type_other:
      typeof record.meeting_type_other === "string" && record.meeting_type_other.trim().length > 0
        ? record.meeting_type_other
        : null,
    meeting_date: meetingDate,
    meeting_time:
      typeof record.meeting_time === "string" && record.meeting_time.trim().length > 0
        ? record.meeting_time
        : null,
    location:
      typeof record.location === "string" && record.location.trim().length > 0
        ? record.location
        : null,
    participants: normalizeParticipants(record.participants),
    agenda_items: normalizeStringArray(record.agenda_items),
    deliberations:
      typeof record.deliberations === "string" && record.deliberations.trim().length > 0
        ? record.deliberations
        : null,
    notes: typeof record.notes === "string" && record.notes.trim().length > 0 ? record.notes : null,
  };
}

function normalizeGaps(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function normalizeFlags(value: unknown): MinuteFlags {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const record = value as Record<string, unknown>;
  const topics = Array.isArray(record.sensitive_topics)
    ? record.sensitive_topics.filter((topic): topic is string => typeof topic === "string")
    : [];

  return topics.length > 0 ? { sensitive_topics: topics } : {};
}

function normalizeMeetingType(value: unknown): MeetingMinuteRow["meeting_type"] {
  switch (value) {
    case "ago":
    case "age":
    case "conselho":
    case "administrativa":
    case "outro":
      return value;
    default:
      return "outro";
  }
}

function mapVersionRow(row: Record<string, unknown>): MeetingMinuteVersionRow {
  return {
    id: String(row.id ?? ""),
    minute_id: String(row.minute_id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    organization_id: String(row.organization_id ?? ""),
    version_number: Number(row.version_number ?? 0),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    status: normalizeStatus(row.status),
    origin: row.origin === "manual_edit" ? "manual_edit" : "ai_generation",
    sections: normalizeSections(row.sections),
    input_snapshot: normalizeInputSnapshot(row.input_snapshot),
    gaps: normalizeGaps(row.gaps),
    flags: normalizeFlags(row.flags),
    provider: typeof row.provider === "string" ? row.provider : null,
    model: typeof row.model === "string" ? row.model : null,
    input_tokens: typeof row.input_tokens === "number" ? row.input_tokens : null,
    output_tokens: typeof row.output_tokens === "number" ? row.output_tokens : null,
    duration_ms: typeof row.duration_ms === "number" ? row.duration_ms : null,
    author_id: typeof row.author_id === "string" ? row.author_id : null,
    author_name: String(row.author_name ?? ""),
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
    updated_by_name: typeof row.updated_by_name === "string" ? row.updated_by_name : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapMinuteRow(row: Record<string, unknown>): MeetingMinuteRow {
  return {
    id: String(row.id ?? ""),
    organization_id: String(row.organization_id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    meeting_type: normalizeMeetingType(row.meeting_type),
    meeting_type_other: typeof row.meeting_type_other === "string" ? row.meeting_type_other : null,
    meeting_date: String(row.meeting_date ?? ""),
    meeting_time: typeof row.meeting_time === "string" ? row.meeting_time : null,
    location: typeof row.location === "string" ? row.location : null,
    participants: normalizeParticipants(row.participants),
    agenda_items: normalizeStringArray(row.agenda_items),
    deliberations: typeof row.deliberations === "string" ? row.deliberations : null,
    notes: typeof row.notes === "string" ? row.notes : null,
    status: normalizeStatus(row.status),
    current_version: Number(row.current_version ?? 1),
    lock_version: Number(row.lock_version ?? 1),
    created_by: typeof row.created_by === "string" ? row.created_by : null,
    created_by_name: String(row.created_by_name ?? ""),
    approved_by: typeof row.approved_by === "string" ? row.approved_by : null,
    approved_by_name: typeof row.approved_by_name === "string" ? row.approved_by_name : null,
    approved_at: typeof row.approved_at === "string" ? row.approved_at : null,
    approved_version: typeof row.approved_version === "number" ? row.approved_version : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapListItem(row: Record<string, unknown>): MinuteListItem {
  return {
    id: String(row.id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    title: String(row.title ?? ""),
    meeting_type: normalizeMeetingType(row.meeting_type),
    meeting_type_other: typeof row.meeting_type_other === "string" ? row.meeting_type_other : null,
    meeting_date: String(row.meeting_date ?? ""),
    status: normalizeStatus(row.status),
    current_version: Number(row.current_version ?? 1),
    lock_version: Number(row.lock_version ?? 1),
    created_by_name: String(row.created_by_name ?? ""),
    approved_at: typeof row.approved_at === "string" ? row.approved_at : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export interface ListMinutesOptions {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: "all" | "draft" | "approved";
  type?: "all" | MeetingMinuteRow["meeting_type"];
  from?: string;
  to?: string;
}

export async function listMinutes(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  options: ListMinutesOptions = {},
): Promise<{ items: MinuteListItem[]; total: number; page: number; pageSize: number }> {
  const page =
    Number.isFinite(options.page) && (options.page ?? 0) >= 1 ? Math.floor(options.page ?? 1) : 1;
  const pageSize = Math.min(
    Math.max(Math.floor(options.pageSize ?? MINUTE_PAGE_SIZE) || MINUTE_PAGE_SIZE, 1),
    50,
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("meeting_minutes")
    .select(MINUTE_LIST_SELECT, { count: "exact" })
    .eq("condominium_id", condominiumId);

  if (options.status && options.status !== "all") {
    query = query.eq("status", options.status);
  }

  if (options.type && options.type !== "all") {
    query = query.eq("meeting_type", options.type);
  }

  if (options.from) {
    query = query.gte("meeting_date", options.from);
  }

  if (options.to) {
    query = query.lte("meeting_date", options.to);
  }

  const search = options.q?.trim();
  if (search) {
    query = query.ilike("title", `%${escapeIlike(search)}%`);
  }

  const { data, error, count } = await query
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) {
    logger.error("minutes.list_failed", {
      errorCode: "MINUTES_LIST_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  const items = ((data ?? []) as unknown as Array<Record<string, unknown>>).map(mapListItem);
  return { items, total: count ?? items.length, page, pageSize };
}

export async function getMinuteDetail(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  minuteId: string,
): Promise<MinuteDetailView | null> {
  const { data: minuteData, error: minuteError } = await supabase
    .from("meeting_minutes")
    .select(MINUTE_SELECT)
    .eq("id", minuteId)
    .eq("condominium_id", condominiumId)
    .maybeSingle();

  if (minuteError) {
    logger.error("minutes.detail_query_failed", {
      errorCode: "MINUTE_DETAIL_FAILED",
      ...describeError(minuteError),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: minuteError });
  }

  if (!minuteData) {
    return null;
  }

  const minute = mapMinuteRow(minuteData as unknown as Record<string, unknown>);

  const { data: versionsData, error: versionsError } = await supabase
    .from("meeting_minute_versions")
    .select(MINUTE_VERSION_SELECT)
    .eq("minute_id", minuteId)
    .eq("condominium_id", condominiumId)
    .order("version_number", { ascending: false });

  if (versionsError) {
    logger.error("minutes.versions_query_failed", {
      errorCode: "MINUTE_VERSIONS_FAILED",
      ...describeError(versionsError),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: versionsError });
  }

  const versions = ((versionsData ?? []) as unknown as Array<Record<string, unknown>>).map(
    mapVersionRow,
  );
  const currentVersion =
    versions.find((version) => version.version_number === minute.current_version) ?? versions[0];

  if (!currentVersion) {
    return null;
  }

  return { minute, currentVersion, versions };
}

export async function getMinuteUsageSummary(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  limits: { userHourlyLimit: number; orgMonthlyLimit: number },
): Promise<MinuteUsageSummary | null> {
  try {
    const { data, error } = await supabase.rpc("get_meeting_minute_usage_summary", {
      p_condominium_id: condominiumId,
      p_user_hour_limit: limits.userHourlyLimit,
      p_org_month_limit: limits.orgMonthlyLimit,
    });

    if (error || !data || typeof data !== "object") {
      return null;
    }

    const record = data as Record<string, unknown>;
    return {
      userUsedHour: Number(record.user_used_hour ?? 0),
      userLimitHour: Number(record.user_limit_hour ?? limits.userHourlyLimit),
      orgUsedMonth: Number(record.org_used_month ?? 0),
      orgLimitMonth: Number(record.org_limit_month ?? limits.orgMonthlyLimit),
    };
  } catch {
    return null;
  }
}

async function finalizeGenerationUsage(params: {
  supabase: ServerSupabaseClient;
  usageId: string;
  status: "success" | "error" | "timeout";
  errorCode?: string | null;
  provider?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  durationMs?: number | null;
}): Promise<void> {
  try {
    await params.supabase.rpc("finalize_meeting_minute_generation", {
      p_usage_id: params.usageId,
      p_status: params.status,
      p_error_code: params.errorCode ?? null,
      p_provider: params.provider ?? null,
      p_model: params.model ?? null,
      p_input_tokens:
        typeof params.inputTokens === "number" && params.inputTokens >= 0
          ? params.inputTokens
          : null,
      p_output_tokens:
        typeof params.outputTokens === "number" && params.outputTokens >= 0
          ? params.outputTokens
          : null,
      p_duration_ms:
        typeof params.durationMs === "number" && params.durationMs >= 0 ? params.durationMs : null,
    });
  } catch (error) {
    logger.warn("minutes.finalize_usage_failed", describeError(error));
  }
}

function providerErrorCode(error: unknown): string {
  if (error instanceof AiProviderError) {
    return error.code;
  }

  return "provider_error";
}

function providerFailureStatus(error: unknown): "error" | "timeout" {
  return error instanceof AiProviderError && error.kind === "timeout" ? "timeout" : "error";
}

function meetingInputText(meeting: MinuteStructuredInput): string {
  return [
    meeting.meetingTypeOther,
    meeting.location,
    ...meeting.participants.flatMap((participant) => [participant.name, participant.role]),
    ...meeting.agendaItems,
    meeting.deliberations,
    meeting.notes,
  ]
    .filter((value): value is string => Boolean(value))
    .join("\n");
}

export interface GenerateMinuteParams {
  supabase: ServerSupabaseClient;
  condominiumId: string;
  condominiumName: string;
  userId: string;
  organizationId: string;
  minuteId?: string | null;
  expectedLockVersion?: number | null;
  meeting: MinuteStructuredInput;
  dependencies?: MinuteServiceDependencies;
}

/**
 * Fluxo completo de geração de ata (D-42/D-43/D-44/D-47/D-60):
 * validação de tamanho → reserva de limite → prompt sem RAG → OpenAI →
 * parser/estrutura/lacunas/flags → persistência atômica → consumo/auditoria sem conteúdo.
 */
export async function generateMinute(params: GenerateMinuteParams): Promise<GenerateMinuteOutcome> {
  const config = params.dependencies?.config ?? getMinuteAiConfig();
  const now = params.dependencies?.now ?? (() => Date.now());
  const provider = params.dependencies?.provider ?? (isAiConfigured() ? getAiProvider() : null);

  if (!provider) {
    return {
      ok: false,
      code: "AI_NOT_CONFIGURED",
      message: MINUTE_MESSAGES.NOT_CONFIGURED,
    };
  }

  const prompt = buildMinuteUserPrompt({
    condominiumName: params.condominiumName,
    meeting: params.meeting,
  });

  if (prompt.length > config.maxPromptChars) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: MINUTE_MESSAGES.TOO_LONG,
    };
  }

  let reservation: Record<string, unknown>;
  try {
    const { data, error } = await params.supabase.rpc("reserve_meeting_minute_generation", {
      p_condominium_id: params.condominiumId,
      p_user_hour_limit: config.userHourlyLimit,
      p_org_month_limit: config.orgMonthlyLimit,
    });

    if (error || !data || typeof data !== "object") {
      logger.error("minutes.reserve_failed", {
        errorCode: "MINUTE_RESERVE_FAILED",
        ...describeError(error),
      });
      return {
        ok: false,
        code: "SERVICE_UNAVAILABLE",
        message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
      };
    }

    reservation = data as Record<string, unknown>;
  } catch (error) {
    logger.error("minutes.reserve_exception", {
      errorCode: "MINUTE_RESERVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  if (reservation.allowed !== true) {
    const scope = reservation.scope === "org_month" ? "org_month" : "user_hour";
    const limit = Number(reservation.limit ?? 0);
    const used = Number(reservation.used ?? 0);
    const retryAfter = Number(reservation.retry_after_seconds ?? 0);

    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
      resourceType: "meeting_minute",
      resourceId: params.minuteId ?? null,
      metadata: { feature: "meeting_minute", scope, limit, used },
    });

    const message =
      scope === "org_month"
        ? `Limite de gerações de atas da organização atingido neste mês (${used}/${limit}). Tente novamente no próximo mês.`
        : `Limite de gerações de atas atingido nesta hora (${used}/${limit}).${
            retryAfter > 0
              ? ` Tente novamente em cerca de ${Math.ceil(retryAfter / 60)} minuto(s).`
              : " Tente novamente mais tarde."
          }`;

    return { ok: false, code: "AI_USAGE_LIMIT_EXCEEDED", message };
  }

  const usageId = typeof reservation.usage_id === "string" ? reservation.usage_id : null;
  if (!usageId) {
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  const startedAt = now();
  let chatResult: Awaited<ReturnType<AiProvider["generateAnswer"]>>;

  try {
    chatResult = await provider.generateAnswer({
      system: MINUTE_SYSTEM_PROMPT,
      history: [],
      question: prompt,
      maxOutputTokens: config.maxOutputTokens,
      temperature: 0.2,
    });
  } catch (error) {
    const code = providerErrorCode(error);
    const status = providerFailureStatus(error);
    const isNotConfigured = error instanceof AiProviderError && error.kind === "not_configured";

    logger.warn("minutes.provider_failed", {
      errorCode: code,
      condominiumId: params.condominiumId,
      action: "meeting_minute_generation_chat",
    });
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status,
      errorCode: code,
      provider: provider.name,
      model: config.chatModel,
      durationMs: now() - startedAt,
    });
    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
      resourceType: "meeting_minute",
      resourceId: params.minuteId ?? null,
      metadata: { feature: "meeting_minute", stage: "chat", error_code: code },
    });

    return {
      ok: false,
      code: isNotConfigured ? "AI_NOT_CONFIGURED" : "AI_PROVIDER_UNAVAILABLE",
      message: isNotConfigured
        ? MINUTE_MESSAGES.NOT_CONFIGURED
        : MINUTE_MESSAGES.PROVIDER_UNAVAILABLE,
    };
  }

  const parsed = parseMinuteOutput(chatResult.content, {
    inputText: meetingInputText(params.meeting),
  });

  if (!parsed.ok) {
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "error",
      errorCode: "invalid_response",
      provider: provider.name,
      model: chatResult.model,
      inputTokens: chatResult.usage?.inputTokens ?? null,
      outputTokens: chatResult.usage?.outputTokens ?? null,
      durationMs: now() - startedAt,
    });
    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
      resourceType: "meeting_minute",
      resourceId: params.minuteId ?? null,
      metadata: { feature: "meeting_minute", stage: "parse", error_code: parsed.errorCode },
    });
    return {
      ok: false,
      code: "AI_PROVIDER_UNAVAILABLE",
      message: MINUTE_MESSAGES.PROVIDER_UNAVAILABLE,
    };
  }

  const data = parsed.data;
  const durationMs = now() - startedAt;
  const contentParams = {
    p_title: data.title,
    p_body: data.body,
    p_meeting_type: params.meeting.meetingType,
    p_meeting_type_other: params.meeting.meetingTypeOther,
    p_meeting_date: params.meeting.meetingDate,
    p_meeting_time: params.meeting.meetingTime,
    p_location: params.meeting.location,
    p_participants: params.meeting.participants,
    p_agenda_items: params.meeting.agendaItems,
    p_deliberations: params.meeting.deliberations,
    p_notes: params.meeting.notes,
    p_sections: data.sections,
    p_gaps: data.gaps,
    p_flags: data.flags,
    p_provider: provider.name,
    p_model: chatResult.model,
    p_input_tokens: chatResult.usage?.inputTokens ?? null,
    p_output_tokens: chatResult.usage?.outputTokens ?? null,
    p_duration_ms: durationMs,
  };

  try {
    if (params.minuteId) {
      const { data: rpcData, error: rpcError } = await params.supabase.rpc(
        "create_meeting_minute_version",
        {
          p_minute_id: params.minuteId,
          p_condominium_id: params.condominiumId,
          p_expected_lock_version: params.expectedLockVersion ?? 0,
          ...contentParams,
        },
      );

      if (rpcError) {
        throw rpcError;
      }

      const result = (rpcData ?? {}) as Record<string, unknown>;

      if (result.ok !== true) {
        await finalizeGenerationUsage({
          supabase: params.supabase,
          usageId,
          status: "success",
          provider: provider.name,
          model: chatResult.model,
          inputTokens: chatResult.usage?.inputTokens ?? null,
          outputTokens: chatResult.usage?.outputTokens ?? null,
          durationMs,
        });
        return {
          ok: false,
          code: "CONFLICT",
          message: MINUTE_MESSAGES.CONFLICT,
          currentLockVersion:
            typeof result.current_lock_version === "number"
              ? result.current_lock_version
              : undefined,
        };
      }

      await finalizeGenerationUsage({
        supabase: params.supabase,
        usageId,
        status: "success",
        provider: provider.name,
        model: chatResult.model,
        inputTokens: chatResult.usage?.inputTokens ?? null,
        outputTokens: chatResult.usage?.outputTokens ?? null,
        durationMs,
      });

      return {
        ok: true,
        minuteId: typeof result.minute_id === "string" ? result.minute_id : params.minuteId,
        versionNumber: Number(result.version_number ?? 0),
        lockVersion: Number(result.lock_version ?? 0),
      };
    }

    const { data: rpcData, error: rpcError } = await params.supabase.rpc(
      "create_meeting_minute_draft",
      {
        p_condominium_id: params.condominiumId,
        ...contentParams,
      },
    );

    if (rpcError) {
      throw rpcError;
    }

    const result = (rpcData ?? {}) as Record<string, unknown>;

    if (result.ok !== true || typeof result.minute_id !== "string") {
      throw new Error("minute_persist_failed");
    }

    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "success",
      provider: provider.name,
      model: chatResult.model,
      inputTokens: chatResult.usage?.inputTokens ?? null,
      outputTokens: chatResult.usage?.outputTokens ?? null,
      durationMs,
    });

    return {
      ok: true,
      minuteId: result.minute_id,
      versionNumber: Number(result.version_number ?? 1),
      lockVersion: Number(result.lock_version ?? 1),
    };
  } catch (error) {
    logger.error("minutes.persist_failed", {
      errorCode: "MINUTE_PERSIST_FAILED",
      ...describeError(error),
    });
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "error",
      errorCode: "persistence_failed",
      provider: provider.name,
      model: chatResult.model,
      inputTokens: chatResult.usage?.inputTokens ?? null,
      outputTokens: chatResult.usage?.outputTokens ?? null,
      durationMs,
    });
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export function minuteInputFromVersion(
  version: Pick<MeetingMinuteVersionRow, "input_snapshot">,
  minute: Pick<
    MeetingMinuteRow,
    | "meeting_type"
    | "meeting_type_other"
    | "meeting_date"
    | "meeting_time"
    | "location"
    | "participants"
    | "agenda_items"
    | "deliberations"
    | "notes"
  >,
): MinuteStructuredInput | null {
  if (!version.input_snapshot) {
    if (!minute.meeting_date) {
      return null;
    }

    return {
      meetingType: minute.meeting_type,
      meetingTypeOther: minute.meeting_type_other,
      meetingDate: minute.meeting_date,
      meetingTime: minute.meeting_time,
      location: minute.location,
      participants: minute.participants,
      agendaItems: minute.agenda_items,
      deliberations: minute.deliberations,
      notes: minute.notes,
    };
  }

  const snapshot = version.input_snapshot;

  return {
    meetingType: snapshot.meeting_type,
    meetingTypeOther: snapshot.meeting_type_other,
    meetingDate: snapshot.meeting_date,
    meetingTime: snapshot.meeting_time,
    location: snapshot.location,
    participants: snapshot.participants,
    agendaItems: snapshot.agenda_items,
    deliberations: snapshot.deliberations,
    notes: snapshot.notes,
  };
}

function mapRpcFailure(
  error: unknown,
  fallbackMessage: string,
): { code: MinuteErrorCode; message: string } {
  const record = (error ?? {}) as { code?: string; message?: string };
  const message = (record.message ?? "").toLowerCase();

  if (record.code === "42501" || message.includes("forbidden")) {
    return { code: "NOT_FOUND", message: MINUTE_MESSAGES.NOT_FOUND };
  }

  if (record.code === "P0002" || message.includes("not_found")) {
    return { code: "NOT_FOUND", message: MINUTE_MESSAGES.NOT_FOUND };
  }

  if (record.code === "22023" || message.includes("invalid_state")) {
    return { code: "INVALID_STATE", message: MINUTE_MESSAGES.INVALID_STATE };
  }

  if (message.includes("invalid_")) {
    return { code: "VALIDATION_ERROR", message: fallbackMessage };
  }

  return { code: "SERVICE_UNAVAILABLE", message: fallbackMessage };
}

function parseMutationResult(data: unknown, successMessage: string): MinuteMutationOutcome {
  const result = (data ?? {}) as Record<string, unknown>;

  if (result.ok === false && result.reason === "conflict") {
    return {
      ok: false,
      code: "CONFLICT",
      message: MINUTE_MESSAGES.CONFLICT,
      currentLockVersion:
        typeof result.current_lock_version === "number" ? result.current_lock_version : undefined,
    };
  }

  if (result.ok !== true) {
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  return {
    ok: true,
    message: successMessage,
    lockVersion: typeof result.lock_version === "number" ? result.lock_version : undefined,
    versionNumber: typeof result.version_number === "number" ? result.version_number : undefined,
  };
}

export async function updateMinuteDraft(
  supabase: ServerSupabaseClient,
  input: {
    minuteId: string;
    condominiumId: string;
    expectedLockVersion: number;
    title: string;
    body: string;
  },
): Promise<MinuteMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("update_meeting_minute_draft", {
      p_minute_id: input.minuteId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
      p_title: input.title,
      p_body: input.body,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, MINUTE_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, MINUTE_MESSAGES.SAVE_SUCCESS);
  } catch (error) {
    logger.error("minutes.update_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function startMinuteRevision(
  supabase: ServerSupabaseClient,
  input: { minuteId: string; condominiumId: string; expectedLockVersion: number },
): Promise<MinuteMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("start_meeting_minute_revision", {
      p_minute_id: input.minuteId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, MINUTE_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, MINUTE_MESSAGES.REVISION_SUCCESS);
  } catch (error) {
    logger.error("minutes.revision_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function approveMinuteRecord(
  supabase: ServerSupabaseClient,
  input: { minuteId: string; condominiumId: string; expectedLockVersion: number },
): Promise<MinuteMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("approve_meeting_minute", {
      p_minute_id: input.minuteId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, MINUTE_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, MINUTE_MESSAGES.APPROVE_SUCCESS);
  } catch (error) {
    logger.error("minutes.approve_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function deleteMinuteRecord(
  supabase: ServerSupabaseClient,
  input: { minuteId: string; condominiumId: string },
): Promise<MinuteMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("delete_meeting_minute", {
      p_minute_id: input.minuteId,
      p_condominium_id: input.condominiumId,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, MINUTE_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    if (data !== true) {
      return { ok: false, code: "NOT_FOUND", message: MINUTE_MESSAGES.NOT_FOUND };
    }

    return { ok: true, message: MINUTE_MESSAGES.DELETE_SUCCESS };
  } catch (error) {
    logger.error("minutes.delete_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: MINUTE_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}
