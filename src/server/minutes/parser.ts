import { z } from "zod";

import {
  MINUTE_AGENDA_ITEM_MAX_CHARS,
  MINUTE_BODY_MAX_CHARS,
  MINUTE_MAX_GAPS,
  MINUTE_MAX_GAP_CHARS,
  MINUTE_TITLE_MAX_CHARS,
} from "@/lib/minutes/constants";
import { buildMinuteFlags } from "@/lib/minutes/guardrails";
import type { GeneratedMinuteData, MinuteSections } from "@/server/minutes/types";

/**
 * Parser seguro da saída estruturada da IA para atas (D-43/D-44/D-60; V5-04/V5-05).
 * Extração tolerante + Zod; falha controlada (sem persistir rascunho parcial).
 */

const sectionsSchema = z.object({
  header: z.string().trim().max(4000),
  participants: z.array(z.string().trim().max(200)).max(100),
  agenda: z.array(z.string().trim().max(MINUTE_AGENDA_ITEM_MAX_CHARS)).max(50),
  deliberations: z.string().trim().max(12000),
  decisions: z.array(z.string().trim().max(500)).max(50),
  closing: z.string().trim().max(4000),
});

const modelOutputSchema = z.object({
  title: z.string().trim().min(1).max(MINUTE_TITLE_MAX_CHARS),
  body: z.string().trim().min(1).max(MINUTE_BODY_MAX_CHARS),
  sections: sectionsSchema,
  gaps: z
    .array(z.string())
    .max(MINUTE_MAX_GAPS * 2)
    .optional()
    .default([]),
});

export function extractMinuteJsonObject(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!trimmed) {
    return null;
  }

  try {
    JSON.parse(trimmed);
    return trimmed;
  } catch {
    // tenta extrair o primeiro objeto JSON balanceado
  }

  const start = trimmed.indexOf("{");
  if (start < 0) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < trimmed.length; index += 1) {
    const char = trimmed[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return trimmed.slice(start, index + 1);
      }
    }
  }

  return null;
}

const GAP_MARKER_REGEX = /\[A\s+(?:CONFIRMAR|EXPLICAR):\s*([^\]]+)\]/gi;

export function extractMinuteGapMarkers(text: string): string[] {
  const gaps: string[] = [];
  let match: RegExpExecArray | null;

  GAP_MARKER_REGEX.lastIndex = 0;
  while ((match = GAP_MARKER_REGEX.exec(text)) !== null) {
    const value = match[1]?.replace(/\s+/g, " ").trim();
    if (value) {
      gaps.push(value.slice(0, MINUTE_MAX_GAP_CHARS));
    }
  }

  return gaps;
}

export function normalizeMinuteGaps(
  explicitGaps: readonly string[] | undefined,
  texts: readonly string[],
): string[] {
  const values = [
    ...(explicitGaps ?? []),
    ...texts.flatMap((text) => extractMinuteGapMarkers(text)),
  ];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    if (typeof raw !== "string") {
      continue;
    }

    const gap = raw.replace(/\s+/g, " ").trim().slice(0, MINUTE_MAX_GAP_CHARS);
    if (!gap) {
      continue;
    }

    const key = gap.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(gap);

    if (result.length >= MINUTE_MAX_GAPS) {
      break;
    }
  }

  return result;
}

export type ParseMinuteResult =
  | { ok: true; data: GeneratedMinuteData }
  | { ok: false; errorCode: "invalid_json" | "invalid_output" };

export function parseMinuteOutput(
  rawOutput: string,
  options: { inputText?: string } = {},
): ParseMinuteResult {
  const jsonText = extractMinuteJsonObject(rawOutput);

  if (!jsonText) {
    return { ok: false, errorCode: "invalid_json" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, errorCode: "invalid_json" };
  }

  const validated = modelOutputSchema.safeParse(parsed);

  if (!validated.success) {
    return { ok: false, errorCode: "invalid_output" };
  }

  const sections: MinuteSections = {
    header: validated.data.sections.header,
    participants: validated.data.sections.participants.filter((item) => item.length > 0),
    agenda: validated.data.sections.agenda.filter((item) => item.length > 0),
    deliberations: validated.data.sections.deliberations,
    decisions: validated.data.sections.decisions.filter((item) => item.length > 0),
    closing: validated.data.sections.closing,
  };

  const title = validated.data.title.trim();
  const body = validated.data.body.trim();

  if (!title || !body) {
    return { ok: false, errorCode: "invalid_output" };
  }

  const gaps = normalizeMinuteGaps(validated.data.gaps, [
    body,
    sections.header,
    sections.deliberations,
    sections.closing,
    ...sections.participants,
    ...sections.agenda,
    ...sections.decisions,
  ]);

  const flags = buildMinuteFlags(
    options.inputText,
    title,
    body,
    sections.header,
    sections.deliberations,
    sections.closing,
  );

  return {
    ok: true,
    data: { title, body, sections, gaps, flags },
  };
}
