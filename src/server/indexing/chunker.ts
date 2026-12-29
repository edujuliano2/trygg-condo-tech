/**
 * Extração/normalização e fragmentação (chunking) de texto para RAG.
 * Módulo puro (sem dependências de servidor) — testável isoladamente.
 * Parâmetros aprovados (V3-03): chunk ~1.000 chars, overlap ~150,
 * máx. 300 páginas / 300.000 chars / 300 chunks por documento.
 */

export const INDEXING_MAX_PAGES = 300;
export const INDEXING_MAX_CHARS = 300_000;
export const INDEXING_MAX_CHUNKS = 300;
export const INDEXING_CHUNK_SIZE_CHARS = 1000;
export const INDEXING_CHUNK_OVERLAP_CHARS = 150;
export const INDEXING_MIN_TEXT_CHARS = 20;
export const INDEXING_MAX_CHUNK_CONTENT_CHARS = 8000;

export interface ChunkSourcePage {
  pageNumber: number | null;
  text: string;
}

export interface DocumentChunk {
  chunkIndex: number;
  pageNumber: number | null;
  content: string;
}

export interface ChunkingResult {
  chunks: DocumentChunk[];
  totalChars: number;
  truncated: boolean;
}

/**
 * Normaliza texto extraído: Unicode NFC, remove BOM/caracteres de controle,
 * normaliza quebras de linha e espaços.
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findBoundary(window: string): number {
  const minIndex = Math.floor(window.length * 0.4);
  const preferred = ["\n\n", "\n", ". ", "! ", "? ", "; "];

  for (const separator of preferred) {
    const index = window.lastIndexOf(separator);
    if (index >= minIndex) {
      return index + separator.length;
    }
  }

  const lastSpace = window.lastIndexOf(" ");
  if (lastSpace >= minIndex) {
    return lastSpace + 1;
  }

  return window.length;
}

/**
 * Fragmenta o texto de uma página em chunks com overlap, respeitando
 * limites de caracteres e de quantidade máxima de chunks.
 */
function chunkPage(
  sourceText: string,
  pageNumber: number | null,
  global: { chunks: DocumentChunk[]; truncated: boolean },
): void {
  const text = normalizeText(sourceText);

  if (!text) {
    return;
  }

  let position = 0;

  while (position < text.length) {
    if (global.chunks.length >= INDEXING_MAX_CHUNKS) {
      global.truncated = true;
      return;
    }

    const remaining = text.length - position;
    let cut: number;

    if (remaining <= INDEXING_CHUNK_SIZE_CHARS) {
      cut = text.length;
    } else {
      const window = text.slice(position, position + INDEXING_CHUNK_SIZE_CHARS);
      cut = position + findBoundary(window);
    }

    if (cut <= position) {
      cut = Math.min(text.length, position + INDEXING_CHUNK_SIZE_CHARS);
    }

    const content = text.slice(position, cut).trim();

    if (content.length > 0) {
      global.chunks.push({
        chunkIndex: global.chunks.length,
        pageNumber,
        content: content.slice(0, INDEXING_MAX_CHUNK_CONTENT_CHARS),
      });
    }

    if (cut >= text.length) {
      return;
    }

    const nextPosition = Math.max(cut - INDEXING_CHUNK_OVERLAP_CHARS, position + 1);
    position = nextPosition > position ? nextPosition : cut;
  }
}

/**
 * Fragmenta as páginas extraídas de um documento (PDF com páginas; DOCX/TXT
 * com `pageNumber = null`), aplicando os limites aprovados.
 */
export function chunkDocumentPages(pages: readonly ChunkSourcePage[]): ChunkingResult {
  const state: { chunks: DocumentChunk[]; truncated: boolean } = {
    chunks: [],
    truncated: false,
  };
  let totalChars = 0;
  let processedPages = 0;

  for (const page of pages) {
    if (processedPages >= INDEXING_MAX_PAGES) {
      state.truncated = true;
      break;
    }

    const pageText = normalizeText(page.text ?? "");

    if (!pageText) {
      processedPages += 1;
      continue;
    }

    const remainingBudget = INDEXING_MAX_CHARS - totalChars;

    if (remainingBudget <= 0) {
      state.truncated = true;
      break;
    }

    let textToProcess = pageText;

    if (pageText.length > remainingBudget) {
      textToProcess = pageText.slice(0, remainingBudget);
      state.truncated = true;
    }

    totalChars += textToProcess.length;
    processedPages += 1;
    chunkPage(textToProcess, page.pageNumber ?? null, state);

    if (state.truncated) {
      break;
    }
  }

  return {
    chunks: state.chunks,
    totalChars,
    truncated: state.truncated,
  };
}
