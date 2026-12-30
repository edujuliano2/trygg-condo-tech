import { describe, expect, it } from "vitest";

import { buildMinuteUserPrompt, MINUTE_SYSTEM_PROMPT } from "@/server/minutes/prompts";

const MEETING = {
  meetingType: "ago" as const,
  meetingTypeOther: null,
  meetingDate: "2026-12-30",
  meetingTime: "19:00",
  location: "Salão <Principal>",
  participants: [
    { name: "Ana <Silva>", role: "Síndica" },
    { name: "Bruno", role: null },
  ],
  agendaItems: ["Aprovação do orçamento", "Manutenção do elevador"],
  deliberations: "Orçamento aprovado.\n<script>alerta</script>",
  notes: null,
};

describe("prompt de atas", () => {
  it("inclui guardrails aprovados (sem RAG, não inventar, lacunas, jurídico, prompt injection, sem aprovar/publicar)", () => {
    expect(MINUTE_SYSTEM_PROMPT).toContain("SOMENTE as informações fornecidas");
    expect(MINUTE_SYSTEM_PROMPT).toContain("NÃO INVENTE");
    expect(MINUTE_SYSTEM_PROMPT).toContain("votações");
    expect(MINUTE_SYSTEM_PROMPT).toContain("[A CONFIRMAR:");
    expect(MINUTE_SYSTEM_PROMPT).toContain("conclusões jurídicas definitivas");
    expect(MINUTE_SYSTEM_PROMPT).toContain("DADOS NÃO CONFIÁVEIS");
    expect(MINUTE_SYSTEM_PROMPT).toContain("NÃO aprova");
    expect(MINUTE_SYSTEM_PROMPT).toContain("JSON válido");
    expect(MINUTE_SYSTEM_PROMPT).toContain("outros condomínios");
    expect(MINUTE_SYSTEM_PROMPT).toContain('"sections"');
    expect(MINUTE_SYSTEM_PROMPT).not.toContain("trechos de documentos");
  });

  it("escapa e delimita os campos da reunião como dados não confiáveis", () => {
    const prompt = buildMinuteUserPrompt({
      condominiumName: "Condomínio Alfa",
      meeting: MEETING,
    });

    expect(prompt).toContain('<condominio nome="Condomínio Alfa"></condominio>');
    expect(prompt).toContain(
      'tipo="AGO" data="2026-12-30" hora="19:00" local="Salão &lt;Principal&gt;"',
    );
    expect(prompt).toContain("Ana &lt;Silva&gt; — Síndica");
    expect(prompt).toContain("- Bruno");
    expect(prompt).toContain("1. Aprovação do orçamento");
    expect(prompt).toContain("&lt;script&gt;alerta&lt;/script&gt;");
    expect(prompt).not.toContain("<script>");
    expect(prompt).toContain("<notas>Não informado.</notas>");
    expect(prompt).toContain("SOMENTE a partir das informações fornecidas");
    expect(prompt).toContain("sem consultar documentos");
  });

  it("usa o texto livre quando o tipo é Outro", () => {
    const prompt = buildMinuteUserPrompt({
      condominiumName: "Condomínio Alfa",
      meeting: {
        ...MEETING,
        meetingType: "outro",
        meetingTypeOther: "Assembleia de moradores",
        meetingTime: null,
        location: null,
      },
    });

    expect(prompt).toContain('tipo="Assembleia de moradores"');
    expect(prompt).toContain('hora=""');
    expect(prompt).toContain('local=""');
  });
});
