import { describe, expect, it } from "vitest";

import { buildMinuteFlags, getMinuteSensitiveTopicLabels } from "@/lib/minutes/guardrails";

describe("guardrails de tema sensível em atas", () => {
  it("reutiliza categorias jurídico/financeiro/multas/conflitos sem bloquear", () => {
    expect(buildMinuteFlags("Deliberação sobre ação judicial e advogado")).toEqual({
      sensitive_topics: ["juridico"],
    });
    expect(buildMinuteFlags("Reajuste de taxa extra e cobrança")).toEqual({
      sensitive_topics: ["financeiro"],
    });
    expect(buildMinuteFlags("Aplicação de multa por infração")).toEqual({
      sensitive_topics: ["multas"],
    });
    expect(buildMinuteFlags("Conflito entre vizinhos por barulho")).toEqual({
      sensitive_topics: ["conflitos"],
    });
    expect(buildMinuteFlags("Reunião sobre manutenção do elevador")).toEqual({});
  });

  it("retorna rótulos legíveis e tolera flags inválidas", () => {
    expect(
      getMinuteSensitiveTopicLabels({
        sensitive_topics: ["financeiro", "multas", "desconhecido"],
      }),
    ).toEqual(["financeiro", "multas", "desconhecido"]);
    expect(getMinuteSensitiveTopicLabels(null)).toEqual([]);
    expect(getMinuteSensitiveTopicLabels({})).toEqual([]);
  });
});
