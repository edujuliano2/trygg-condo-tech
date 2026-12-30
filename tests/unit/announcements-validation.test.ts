import { describe, expect, it } from "vitest";

import {
  announcementBodySchema,
  announcementSearchSchema,
  announcementSolicitationSchema,
  announcementSubjectSchema,
  announcementTitleSchema,
  generateAnnouncementSchema,
  updateAnnouncementDraftSchema,
} from "@/lib/validation/announcement";

const CONDO = "11111111-1111-4111-8111-111111111111";
const ANNOUNCEMENT = "22222222-2222-4222-8222-222222222222";

describe("validação de comunicados", () => {
  it("aceita solicitação válida e rejeita vazia ou acima de 2.000 caracteres", () => {
    expect(announcementSolicitationSchema.parse("  Aviso de manutenção  ")).toBe(
      "Aviso de manutenção",
    );
    expect(announcementSolicitationSchema.safeParse("   ").success).toBe(false);
    expect(announcementSolicitationSchema.safeParse("a".repeat(2001)).success).toBe(false);
    expect(announcementSolicitationSchema.safeParse("a".repeat(2000)).success).toBe(true);
  });

  it("valida limites de título, assunto e corpo", () => {
    expect(announcementTitleSchema.safeParse("").success).toBe(false);
    expect(announcementTitleSchema.safeParse("a".repeat(151)).success).toBe(false);
    expect(announcementSubjectSchema.safeParse("a".repeat(101)).success).toBe(false);
    expect(announcementBodySchema.safeParse("a".repeat(10001)).success).toBe(false);
    expect(announcementBodySchema.safeParse("Texto do comunicado.").success).toBe(true);
  });

  it("valida payload de geração e edição", () => {
    expect(
      generateAnnouncementSchema.safeParse({
        condominiumId: CONDO,
        solicitation: "Avisar sobre manutenção do elevador",
      }).success,
    ).toBe(true);

    expect(
      generateAnnouncementSchema.safeParse({
        condominiumId: "inválido",
        solicitation: "x",
      }).success,
    ).toBe(false);

    expect(
      updateAnnouncementDraftSchema.safeParse({
        condominiumId: CONDO,
        announcementId: ANNOUNCEMENT,
        expectedLockVersion: "2",
        title: "Título",
        subject: "Avisos de manutenção",
        body: "Corpo",
      }).success,
    ).toBe(true);

    expect(
      updateAnnouncementDraftSchema.safeParse({
        condominiumId: CONDO,
        announcementId: ANNOUNCEMENT,
        expectedLockVersion: 0,
        title: "Título",
        subject: "Assunto",
        body: "Corpo",
      }).success,
    ).toBe(false);
  });

  it("normaliza filtros de busca", () => {
    expect(
      announcementSearchSchema.parse({ q: "  obras ", status: "approved", page: "2" }),
    ).toEqual({
      q: "obras",
      status: "approved",
      page: 2,
    });
    expect(announcementSearchSchema.safeParse({ status: "invalid" }).success).toBe(false);
  });
});
