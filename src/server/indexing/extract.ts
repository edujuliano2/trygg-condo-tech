import "server-only";

import mammoth from "mammoth";
import { extractText } from "unpdf";

import type { ChunkSourcePage } from "@/server/indexing/chunker";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export type IndexingExtractionErrorCode =
  "invalid_content" | "extraction_failed" | "no_extractable_text";

export class IndexingExtractionError extends Error {
  readonly code: IndexingExtractionErrorCode;

  constructor(code: IndexingExtractionErrorCode) {
    super(code);
    this.name = "IndexingExtractionError";
    this.code = code;
  }
}

export interface ExtractedDocumentText {
  pages: ChunkSourcePage[];
}

/**
 * Extrai texto por tipo (D-16): PDF (`unpdf`, por página), DOCX (`mammoth`,
 * texto corrido) e TXT (UTF-8). Formatos não indexáveis são rejeitados.
 */
export async function extractDocumentText(input: {
  buffer: Buffer;
  mimeType: string;
}): Promise<ExtractedDocumentText> {
  try {
    if (input.mimeType === "application/pdf") {
      const result = await extractText(new Uint8Array(input.buffer), { mergePages: false });
      const texts = Array.isArray(result.text) ? result.text : [result.text];

      return {
        pages: texts.map((text, index) => ({
          pageNumber: index + 1,
          text: typeof text === "string" ? text : "",
        })),
      };
    }

    if (input.mimeType === DOCX_MIME) {
      const result = await mammoth.extractRawText({ buffer: input.buffer });

      return {
        pages: [{ pageNumber: null, text: result.value ?? "" }],
      };
    }

    if (input.mimeType === "text/plain") {
      const decoded = new TextDecoder("utf-8", { fatal: false }).decode(input.buffer);

      return {
        pages: [{ pageNumber: null, text: decoded }],
      };
    }

    throw new IndexingExtractionError("invalid_content");
  } catch (error) {
    if (error instanceof IndexingExtractionError) {
      throw error;
    }

    throw new IndexingExtractionError("extraction_failed");
  }
}
