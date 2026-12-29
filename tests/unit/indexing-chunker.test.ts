import { describe, expect, it } from "vitest";

import {
  chunkDocumentPages,
  INDEXING_CHUNK_SIZE_CHARS,
  INDEXING_MAX_CHARS,
  INDEXING_MAX_CHUNKS,
  INDEXING_MAX_PAGES,
  normalizeText,
} from "@/server/indexing/chunker";

describe("normalizeText", () => {
  it("normaliza Unicode, BOM, quebras de linha, controles e espaços", () => {
    const raw = "\uFEFF  Contrato\r\n\r\n\r\n  Cláusula\u0000  1\t\tvalor  \r\n";
    const normalized = normalizeText(raw);

    expect(normalized).toBe("Contrato\n\nCláusula 1 valor");
    expect(normalized.normalize("NFC")).toBe(normalized);
  });

  it("retorna string vazia para texto apenas com espaços/controles", () => {
    expect(normalizeText("   \n\t\u0000  ")).toBe("");
  });
});

describe("chunkDocumentPages", () => {
  it("gera um único chunk para texto curto preservando página e índice", () => {
    const result = chunkDocumentPages([
      { pageNumber: 1, text: "Contrato de portaria: funcionamento 24 horas por dia." },
    ]);

    expect(result.truncated).toBe(false);
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0]).toMatchObject({ chunkIndex: 0, pageNumber: 1 });
    expect(result.chunks[0]?.content).toContain("portaria");
  });

  it("gera múltiplos chunks com overlap e tamanho máximo respeitado", () => {
    const paragraph = "O condomínio estabelece regras de convivência para todos os moradores. ";
    const text = paragraph.repeat(40);
    const result = chunkDocumentPages([{ pageNumber: 1, text }]);

    expect(result.chunks.length).toBeGreaterThan(1);
    result.chunks.forEach((chunk, index) => {
      expect(chunk.chunkIndex).toBe(index);
      expect(chunk.content.length).toBeLessThanOrEqual(INDEXING_CHUNK_SIZE_CHARS);
      expect(chunk.content.length).toBeGreaterThan(0);
    });

    const first = result.chunks[0]?.content ?? "";
    const second = result.chunks[1]?.content ?? "";
    const firstTail = first.slice(-80);
    expect(second).toContain(firstTail.trim().slice(0, 40));
  });

  it("não cruza páginas em PDF e ignora páginas vazias", () => {
    const result = chunkDocumentPages([
      { pageNumber: 1, text: "Conteúdo da página um sobre a portaria e ocorrências." },
      { pageNumber: 2, text: "   " },
      { pageNumber: 3, text: "Conteúdo da página três sobre mudanças e mudanças de móveis." },
    ]);

    expect(result.chunks.map((chunk) => chunk.pageNumber)).toEqual([1, 3]);
    expect(result.chunks[0]?.chunkIndex).toBe(0);
    expect(result.chunks[1]?.chunkIndex).toBe(1);
  });

  it("mantém pageNumber nulo para DOCX/TXT", () => {
    const result = chunkDocumentPages([
      { pageNumber: null, text: "Regimento interno: piscina aberta das 8h às 22h todos os dias." },
    ]);

    expect(result.chunks[0]?.pageNumber).toBeNull();
  });

  it("trunca em INDEXING_MAX_PAGES", () => {
    const pages = Array.from({ length: INDEXING_MAX_PAGES + 5 }, (_, index) => ({
      pageNumber: index + 1,
      text: `Página ${index + 1} com conteúdo suficiente para indexação.`,
    }));

    const result = chunkDocumentPages(pages);

    expect(result.truncated).toBe(true);
    const pageNumbers = new Set(result.chunks.map((chunk) => chunk.pageNumber));
    expect(pageNumbers.has(INDEXING_MAX_PAGES + 1)).toBe(false);
  });

  it("limita caracteres e chunks por documento", () => {
    const huge = "palavra ".repeat(60_000); // ~480k chars
    const result = chunkDocumentPages([{ pageNumber: 1, text: huge }]);

    expect(result.truncated).toBe(true);
    expect(result.totalChars).toBeLessThanOrEqual(INDEXING_MAX_CHARS);
    expect(result.chunks.length).toBeLessThanOrEqual(INDEXING_MAX_CHUNKS);
  });

  it("retorna vazio para documento sem texto", () => {
    const result = chunkDocumentPages([{ pageNumber: 1, text: "" }]);
    expect(result.chunks).toEqual([]);
    expect(result.totalChars).toBe(0);
  });
});
