import { describe, expect, it } from "vitest";

import {
  extractMinuteGapMarkers,
  normalizeMinuteGaps,
  parseMinuteOutput,
} from "@/server/minutes/parser";

const SECTIONS = {
  header: "Ata da Assembleia Geral Ordinária de 30/12/2026.",
  participants: ["Ana Silva — Síndica", "Bruno Souza"],
  agenda: ["Aprovação do orçamento"],
  deliberations: "Orçamento aprovado por unanimidade.",
  decisions: ["Aprovar o orçamento de 2027."],
  closing: "Nada mais havendo a tratar, encerrou-se a reunião.",
};

function json(value: unknown): string {
  return JSON.stringify(value);
}

describe("parser de atas", () => {
  it("valida JSON estruturado com title/body/sections/gaps e sem fontes", () => {
    const result = parseMinuteOutput(
      json({
        title: "Ata da AGO de 30/12/2026",
        body: "Ata da reunião...\nDecisões...",
        sections: SECTIONS,
        gaps: [],
      }),
      { inputText: "Aprovação do orçamento" },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.title).toBe("Ata da AGO de 30/12/2026");
    expect(result.data.sections).toEqual(SECTIONS);
    expect(result.data.gaps).toEqual([]);
    expect(result.data.flags).toEqual({ sensitive_topics: ["financeiro"] });
    expect(result.data).not.toHaveProperty("sources");
  });

  it("aceita JSON dentro de code fence e texto ao redor", () => {
    const raw = `Segue a ata:\n\`\`\`json\n${json({
      title: "Ata",
      body: "Corpo da ata.",
      sections: SECTIONS,
      gaps: [],
    })}\n\`\`\``;

    const result = parseMinuteOutput(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.title).toBe("Ata");
    }
  });

  it("falha de forma controlada para JSON inválido, campos ausentes ou fora dos limites", () => {
    expect(parseMinuteOutput("não é json")).toEqual({
      ok: false,
      errorCode: "invalid_json",
    });
    expect(
      parseMinuteOutput(json({ title: "", body: "Corpo", sections: SECTIONS, gaps: [] })),
    ).toEqual({ ok: false, errorCode: "invalid_output" });
    expect(
      parseMinuteOutput(
        json({ title: "Ata", body: "a".repeat(20001), sections: SECTIONS, gaps: [] }),
      ),
    ).toEqual({ ok: false, errorCode: "invalid_output" });
    expect(parseMinuteOutput(json({ title: "Ata", body: "Corpo", gaps: [] }))).toEqual({
      ok: false,
      errorCode: "invalid_output",
    });
    expect(
      parseMinuteOutput(
        json({
          title: "Ata",
          body: "Corpo",
          sections: { ...SECTIONS, decisions: "não é array" },
          gaps: [],
        }),
      ),
    ).toEqual({ ok: false, errorCode: "invalid_output" });
  });

  it("une gaps do JSON e marcadores [A CONFIRMAR]/[A EXPLICAR] do corpo e seções, deduplicando", () => {
    const result = parseMinuteOutput(
      json({
        title: "Ata",
        body: "Data da próxima reunião: [A CONFIRMAR: data da próxima reunião].",
        sections: {
          ...SECTIONS,
          deliberations:
            "Quórum: [A EXPLICAR: quórum da votação]. Repetido: [A CONFIRMAR: Data da próxima reunião].",
        },
        gaps: ["Data da próxima reunião", "Responsável pela manutenção"],
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.gaps).toEqual([
      "Data da próxima reunião",
      "Responsável pela manutenção",
      "quórum da votação",
    ]);
    expect(extractMinuteGapMarkers("Texto [A CONFIRMAR: local] e [A EXPLICAR: valor].")).toEqual([
      "local",
      "valor",
    ]);
    expect(
      normalizeMinuteGaps(
        ["a"],
        ["[A CONFIRMAR: A]", "[A CONFIRMAR: b]", "[A CONFIRMAR: c]"],
      ).slice(0, 3),
    ).toEqual(["a", "b", "c"]);
  });

  it("marca temas sensíveis nas flags a partir da entrada e da saída", () => {
    const result = parseMinuteOutput(
      json({
        title: "Ata",
        body: "Deliberação sobre multa e conflito entre vizinhos.",
        sections: SECTIONS,
        gaps: [],
      }),
      { inputText: "Aplicar multa" },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.flags.sensitive_topics).toEqual(
        expect.arrayContaining(["multas", "conflitos"]),
      );
    }
  });
});
