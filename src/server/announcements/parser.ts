import { z } from "zod";

import {
  ANNOUNCEMENT_BODY_MAX_CHARS,
  ANNOUNCEMENT_MAX_GAPS,
  ANNOUNCEMENT_MAX_GAP_CHARS,
  ANNOUNCEMENT_SUBJECT_MAX_CHARS,
  ANNOUNCEMENT_TITLE_MAX_CHARS,
} from "@/lib/announcements/constants";
import { buildAnnouncementFlags } from "@/lib/announcements/guardrails";
import type { RetrievedChunk } from "@/server/assistant/types";
import type {
  AnnouncementSource,
  GeneratedAnnouncementData,
  ParsedGenerationResult,
} from "@/server/announcements/types";

/**
 * Parser seguro da saída estruturada da IA (D-37/D-38; plano técnico §5.3).
 * Extração tolerante + Zod; falha controlada (sem conteúdo parcial inventado).
 */

const modelOutputSchema = z.object({
  title: z.string().trim().min(1).max(ANNOUNCEMENT_TITLE_MAX_CHARS),
  subject: z.string().trim().min(1).max(ANNOUNCEMENT_SUBJECT_MAX_CHARS),
  body: z.string().trim().min(1).max(ANNOUNCEMENT_BODY_MAX_CHARS),
  gaps: z
    .array(z.string())
    .max(ANNOUNCEMENT_MAX_GAPS * 2)
    .optional()
    .default([]),
});

function normalizeExcerpt(content: string, maxLength = 300): string {
  const normalized = content.replace(/\s+/g, " ").trim();

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export function extractJsonObject(raw: string): string | null {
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

/**
 * Mapeia marcadores [n] somente para os trechos efetivamente enviados
 * (mesma lógica de mapAnswerCitations do assistente). Marcadores inválidos
 * são removidos; fontes são montadas no servidor sem URL.
 */
export function mapAnnouncementCitations(
  rawText: string,
  chunks: readonly RetrievedChunk[],
): ParsedGenerationResult {
  const byIndex = new Map<number, RetrievedChunk>();
  chunks.forEach((chunk, position) => byIndex.set(position + 1, chunk));

  const usedIndexes = new Set<number>();
  const cleaned = rawText
    .replace(/\[(\d{1,2})\]/g, (match, digits: string) => {
      const index = Number.parseInt(digits, 10);
      if (byIndex.has(index)) {
        usedIndexes.add(index);
        return `[${index}]`;
      }
      return "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,;:!?])/g, "$1")
    .trim();

  const content = cleaned.length > 0 ? cleaned : rawText.trim();
  const sources: AnnouncementSource[] = [...usedIndexes]
    .sort((left, right) => left - right)
    .map((index) => {
      const chunk = byIndex.get(index);
      return {
        index,
        document_id: chunk?.documentId ?? "",
        document_title: chunk?.documentTitle ?? "",
        page_number: chunk?.pageNumber ?? null,
        chunk_index: chunk?.chunkIndex ?? 0,
        excerpt: normalizeExcerpt(chunk?.content ?? ""),
      };
    })
    .filter((source) => source.document_id.length > 0);

  return { content, sources, usedIndexes: [...usedIndexes].sort((a, b) => a - b) };
}

const GAP_MARKER_REGEX = /\[A\s+(?:CONFIRMAR|EXPLICAR):\s*([^\]]+)\]/gi;

export function extractGapMarkers(text: string): string[] {
  const gaps: string[] = [];
  let match: RegExpExecArray | null;

  GAP_MARKER_REGEX.lastIndex = 0;
  while ((match = GAP_MARKER_REGEX.exec(text)) !== null) {
    const value = match[1]?.replace(/\s+/g, " ").trim();
    if (value) {
      gaps.push(value.slice(0, ANNOUNCEMENT_MAX_GAP_CHARS));
    }
  }

  return gaps;
}

export function normalizeGaps(explicitGaps: readonly string[] | undefined, body: string): string[] {
  const values = [...(explicitGaps ?? []), ...extractGapMarkers(body)];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    if (typeof raw !== "string") {
      continue;
    }

    const gap = raw.replace(/\s+/g, " ").trim().slice(0, ANNOUNCEMENT_MAX_GAP_CHARS);
    if (!gap) {
      continue;
    }

    const key = gap.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(gap);

    if (result.length >= ANNOUNCEMENT_MAX_GAPS) {
      break;
    }
  }

  return result;
}

export type ParseAnnouncementResult =
  | { ok: true; data: GeneratedAnnouncementData }
  | { ok: false; errorCode: "invalid_json" | "invalid_output" };

export function parseAnnouncementOutput(
  rawOutput: string,
  chunks: readonly RetrievedChunk[],
  options: { solicitation?: string } = {},
): ParseAnnouncementResult {
  const jsonText = extractJsonObject(rawOutput);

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

  const titleResult = mapAnnouncementCitations(validated.data.title, chunks);
  const bodyResult = mapAnnouncementCitations(validated.data.body, chunks);

  if (!titleResult.content || !bodyResult.content) {
    return { ok: false, errorCode: "invalid_output" };
  }

  const usedIndexes = new Set<number>([...titleResult.usedIndexes, ...bodyResult.usedIndexes]);
  const sources = bodyResult.sources.length ? bodyResult.sources : titleResult.sources;
  const mergedSources: AnnouncementSource[] = [];
  const seenSources = new Set<string>();

  for (const source of [...titleResult.sources, ...bodyResult.sources]) {
    if (
      usedIndexes.has(source.index) &&
      !seenSources.has(`${source.index}:${source.document_id}`)
    ) {
      seenSources.add(`${source.index}:${source.document_id}`);
      mergedSources.push(source);
    }
  }

  // Mantém a ordem dos índices usados, priorizando o mapeamento do corpo
  const orderedSources = [...usedIndexes]
    .sort((a, b) => a - b)
    .map((index) => mergedSources.find((source) => source.index === index))
    .filter((source): source is AnnouncementSource => Boolean(source));

  const body = bodyResult.content;
  const gaps = normalizeGaps(validated.data.gaps, body);
  const flags = buildAnnouncementFlags(
    options.solicitation,
    titleResult.content,
    validated.data.subject,
    body,
  );

  return {
    ok: true,
    data: {
      title: titleResult.content,
      subject: validated.data.subject,
      body,
      gaps,
      sources: orderedSources.length > 0 ? orderedSources : sources,
      flags,
    },
  };
}
