import { describe, expect, it } from "vitest";

import {
  ANNOUNCEMENT_SYSTEM_PROMPT,
  buildAnnouncementContextBlock,
  buildAnnouncementUserPrompt,
} from "@/server/announcements/prompts";

const CHUNK = {
  chunkId: "chunk-1",
  documentId: "doc-1",
  documentTitle: "Convenção <Interna>",
  content: "Art. 1 - A portaria funciona 24 horas. <script>alerta</script>",
  pageNumber: 2,
  chunkIndex: 0,
  similarity: 0.9,
};

describe("prompt de comunicados", () => {
  it("inclui guardrails aprovados (não inventar, lacunas, jurídico, prompt injection, sem aprovar/publicar)", () => {
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("NÃO INVENTE");
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("[A CONFIRMAR:");
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("conclusões jurídicas definitivas");
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("DADOS NÃO CONFIÁVEIS");
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("NÃO aprova");
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("JSON válido");
    expect(ANNOUNCEMENT_SYSTEM_PROMPT).toContain("outros condomínios");
  });

  it("escapa e delimita contexto de trechos como dados não confiáveis", () => {
    const block = buildAnnouncementContextBlock([CHUNK]);
    expect(block).toContain('<trecho n="1" documento="Convenção &lt;Interna&gt;" pagina="2">');
    expect(block).toContain("&lt;script&gt;alerta&lt;/script&gt;");
    expect(block).not.toContain("<script>");
  });

  it("orienta geração apenas da solicitação quando não há trechos", () => {
    const prompt = buildAnnouncementUserPrompt({
      condominiumName: "Condomínio Alfa",
      solicitation: "Avisar manutenção do elevador <amanhã>",
      chunks: [],
    });
    expect(prompt).toContain('<condominio nome="Condomínio Alfa">');
    expect(prompt).toContain("Avisar manutenção do elevador &lt;amanhã&gt;");
    expect(prompt).toContain("<trechos></trechos>");
    expect(prompt).toContain("SOMENTE a partir da solicitação");
  });

  it("menciona citações [n] quando há trechos", () => {
    const prompt = buildAnnouncementUserPrompt({
      condominiumName: "Condomínio Alfa",
      solicitation: "Avisar regras de mudança",
      chunks: [CHUNK],
    });
    expect(prompt).toContain("citando [n]");
    expect(prompt).toContain("Convenção &lt;Interna&gt;");
  });
});
