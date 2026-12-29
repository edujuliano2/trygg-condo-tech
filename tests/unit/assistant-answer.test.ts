import { describe, expect, it } from "vitest";

import { ABSTENTION_MESSAGE, mapAnswerCitations } from "@/server/assistant/answer";
import type { RetrievedChunk } from "@/server/assistant/types";

const chunks: RetrievedChunk[] = [
  {
    chunkId: "c1",
    documentId: "doc-1",
    documentTitle: "Contrato",
    content: "A portaria funciona 24 horas por dia. ".repeat(20),
    pageNumber: 1,
    chunkIndex: 0,
    similarity: 0.9,
  },
  {
    chunkId: "c2",
    documentId: "doc-2",
    documentTitle: "Regimento",
    content: "Mudanças permitidas das 9h às 18h.",
    pageNumber: null,
    chunkIndex: 1,
    similarity: 0.8,
  },
];

describe("mapAnswerCitations", () => {
  it("mantém marcadores válidos e gera citações ordenadas com trecho limitado", () => {
    const result = mapAnswerCitations("A portaria funciona 24h [1] e mudanças [2].", chunks);

    expect(result.content).toBe("A portaria funciona 24h [1] e mudanças [2].");
    expect(result.citations).toHaveLength(2);
    expect(result.citations[0]).toMatchObject({
      index: 1,
      document_id: "doc-1",
      document_title: "Contrato",
      page_number: 1,
      chunk_index: 0,
    });
    expect(result.citations[0]?.excerpt.length).toBeLessThanOrEqual(301);
    expect(result.citations[1]).toMatchObject({
      index: 2,
      document_id: "doc-2",
      page_number: null,
    });
  });

  it("remove marcadores inexistentes e não inventa fontes", () => {
    const result = mapAnswerCitations("Resposta sem base [9] e com base [2].", chunks);

    expect(result.content).toBe("Resposta sem base e com base [2].");
    expect(result.citations.map((citation) => citation.index)).toEqual([2]);
  });

  it("retorna citações vazias quando não há marcadores", () => {
    const result = mapAnswerCitations("Resposta sem citações.", chunks);
    expect(result.citations).toEqual([]);
    expect(result.content).toBe("Resposta sem citações.");
  });

  it("expõe mensagem de abstenção em pt-BR", () => {
    expect(ABSTENTION_MESSAGE).toMatch(/Não encontrei informações suficientes/);
  });
});
