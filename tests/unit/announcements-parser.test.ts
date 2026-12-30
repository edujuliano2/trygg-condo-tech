import { describe, expect, it } from "vitest";

import type { RetrievedChunk } from "@/server/assistant/types";
import {
  extractGapMarkers,
  mapAnnouncementCitations,
  parseAnnouncementOutput,
} from "@/server/announcements/parser";

function chunk(
  overrides: Partial<RetrievedChunk> & { chunkId: string; documentId: string },
): RetrievedChunk {
  return {
    documentTitle: "Convenção",
    content: "Conteúdo do documento",
    pageNumber: 1,
    chunkIndex: 0,
    similarity: 0.9,
    ...overrides,
  } as RetrievedChunk;
}

const CHUNKS: RetrievedChunk[] = [
  chunk({
    chunkId: "c1",
    documentId: "doc-1",
    documentTitle: "Convenção Interna",
    content: "Art. 1 - A portaria funciona 24 horas por dia. ".repeat(20),
    pageNumber: 2,
  }),
  chunk({
    chunkId: "c2",
    documentId: "doc-2",
    documentTitle: "Regimento",
    content: "Art. 2 - Mudanças das 9h às 18h.",
    pageNumber: null,
    chunkIndex: 3,
  }),
];

function json(value: unknown): string {
  return JSON.stringify(value);
}

describe("parser de comunicados", () => {
  it("valida JSON, mapeia citações reais e ignora marcadores inválidos", () => {
    const result = parseAnnouncementOutput(
      json({
        title: "Aviso de portaria [1]",
        subject: "Avisos de manutenção",
        body: "A portaria funciona 24 horas [1]. Citação inválida [9]. Mudanças às 9h [2].",
        gaps: [],
      }),
      CHUNKS,
      { solicitation: "Informar horário da portaria" },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.title).toBe("Aviso de portaria [1]");
    expect(result.data.body).not.toContain("[9]");
    expect(result.data.sources).toHaveLength(2);
    expect(result.data.sources[0]).toMatchObject({
      index: 1,
      document_id: "doc-1",
      document_title: "Convenção Interna",
      page_number: 2,
      chunk_index: 0,
    });
    expect(result.data.sources[0]?.excerpt.length).toBeLessThanOrEqual(300);
    expect(result.data.sources[1]).toMatchObject({
      index: 2,
      document_id: "doc-2",
      page_number: null,
      chunk_index: 3,
    });
    expect(JSON.stringify(result.data.sources)).not.toContain("http");
  });

  it("aceita JSON dentro de code fence e texto ao redor", () => {
    const raw = `Segue o comunicado:\n\`\`\`json\n${json({
      title: "Título",
      subject: "Comunicados sobre eventos",
      body: "Corpo do evento.",
      gaps: [],
    })}\n\`\`\``;

    const result = parseAnnouncementOutput(raw, []);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.title).toBe("Título");
      expect(result.data.sources).toEqual([]);
    }
  });

  it("falha de forma controlada para JSON inválido ou campos fora dos limites", () => {
    expect(parseAnnouncementOutput("não é json", [])).toEqual({
      ok: false,
      errorCode: "invalid_json",
    });
    expect(parseAnnouncementOutput(json({ title: "", subject: "x", body: "y" }), [])).toEqual({
      ok: false,
      errorCode: "invalid_output",
    });
    expect(
      parseAnnouncementOutput(
        json({ title: "T", subject: "S", body: "a".repeat(10001), gaps: [] }),
        [],
      ),
    ).toEqual({ ok: false, errorCode: "invalid_output" });
  });

  it("une gaps do JSON e marcadores [A CONFIRMAR]/[A EXPLICAR], deduplicando", () => {
    const raw = json({
      title: "Manutenção",
      subject: "Avisos de manutenção",
      body: "A manutenção será em [A CONFIRMAR: data]. Horário: [A EXPLICAR: horário de início]. Repetido [A CONFIRMAR: Data].",
      gaps: ["Data", "Responsável técnico"],
    });

    const result = parseAnnouncementOutput(raw, []);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.gaps).toEqual(["Data", "Responsável técnico", "horário de início"]);
    expect(extractGapMarkers("Texto [A CONFIRMAR: local] e [A EXPLICAR: valor].")).toEqual([
      "local",
      "valor",
    ]);
  });

  it("marca temas sensíveis nas flags", () => {
    const result = parseAnnouncementOutput(
      json({
        title: "Aviso",
        subject: "Orientações aos moradores",
        body: "Sobre multa e conflito entre vizinhos.",
        gaps: [],
      }),
      [],
      { solicitation: "Aplicar multa" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.flags.sensitive_topics).toEqual(
        expect.arrayContaining(["multas", "conflitos"]),
      );
    }
  });

  it("remove citações quando não há trechos e remove citações inválidas do título", () => {
    const mapped = mapAnnouncementCitations("Título [1] [x] texto [2].", CHUNKS.slice(0, 1));
    expect(mapped.content).toBe("Título [1] [x] texto.");
    expect(mapped.sources).toHaveLength(1);

    const result = parseAnnouncementOutput(
      json({ title: "Sem [1]", subject: "S", body: "Texto [1].", gaps: [] }),
      [],
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.title).toBe("Sem");
      expect(result.data.body).toBe("Texto.");
      expect(result.data.sources).toEqual([]);
    }
  });
});
