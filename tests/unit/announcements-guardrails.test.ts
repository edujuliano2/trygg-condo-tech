import { describe, expect, it } from "vitest";

import {
  buildAnnouncementFlags,
  classifySensitiveTopics,
  getSensitiveTopicLabels,
} from "@/lib/announcements/guardrails";

describe("guardrails de tema sensível", () => {
  it("classifica temas jurídico, financeiro, multas e conflitos", () => {
    expect(classifySensitiveTopics("Aviso sobre ação judicial e advogado")).toContain("juridico");
    expect(classifySensitiveTopics("Reajuste de taxa extra e cobrança")).toContain("financeiro");
    expect(classifySensitiveTopics("Aplicação de multa por infração")).toContain("multas");
    expect(classifySensitiveTopics("Conflito entre vizinhos por barulho")).toContain("conflitos");
    expect(classifySensitiveTopics("Aviso de manutenção do elevador")).toEqual([]);
  });

  it("retorna flags vazias quando não há tema sensível e rótulos legíveis quando há", () => {
    expect(buildAnnouncementFlags("Aviso de pintura da fachada")).toEqual({});

    const flags = buildAnnouncementFlags("Cobrança de multa e conflito entre vizinhos");
    expect(flags.sensitive_topics).toEqual(
      expect.arrayContaining(["financeiro", "multas", "conflitos"]),
    );
    expect(getSensitiveTopicLabels(flags)).toEqual(
      expect.arrayContaining(["financeiro", "multas", "conflitos"]),
    );
  });

  it("lida com flags ausentes ou inválidas", () => {
    expect(getSensitiveTopicLabels(null)).toEqual([]);
    expect(getSensitiveTopicLabels({})).toEqual([]);
    expect(getSensitiveTopicLabels({ sensitive_topics: ["desconhecido"] })).toEqual([
      "desconhecido",
    ]);
  });
});
