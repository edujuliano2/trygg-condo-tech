import { describe, expect, it } from "vitest";

import {
  generateMinuteSchema,
  minuteAgendaSchema,
  minuteBodySchema,
  minuteGenerationInputSchema,
  minuteMeetingDateSchema,
  minuteMeetingTimeSchema,
  minuteParticipantsSchema,
  minuteSearchSchema,
  minuteTitleSchema,
  updateMinuteDraftSchema,
} from "@/lib/validation/minute";

const CONDO = "11111111-1111-4111-8111-111111111111";
const MINUTE = "22222222-2222-4222-8222-222222222222";

const BASE_MEETING = {
  meetingType: "ago" as const,
  meetingDate: "2026-12-30",
  participants: [{ name: "Ana Silva", role: "Síndica" }],
  agendaItems: ["Aprovação do orçamento"],
  deliberations: "Orçamento aprovado por unanimidade.",
  notes: "Reunião realizada no salão.",
};

describe("validação de atas", () => {
  it("aceita entrada estruturada válida e normaliza opcionais", () => {
    const parsed = minuteGenerationInputSchema.parse({
      ...BASE_MEETING,
      meetingTypeOther: "",
      meetingTime: "",
      location: "",
      participants: [
        { name: "  Ana Silva  ", role: "" },
        { name: "Bruno", role: null },
      ],
      notes: "",
    });

    expect(parsed).toEqual({
      meetingType: "ago",
      meetingTypeOther: undefined,
      meetingDate: "2026-12-30",
      meetingTime: null,
      location: null,
      participants: [
        { name: "Ana Silva", role: null },
        { name: "Bruno", role: null },
      ],
      agendaItems: ["Aprovação do orçamento"],
      deliberations: "Orçamento aprovado por unanimidade.",
      notes: null,
    });
  });

  it("exige texto coerente para tipo Outro", () => {
    expect(
      minuteGenerationInputSchema.safeParse({
        ...BASE_MEETING,
        meetingType: "outro",
        meetingTypeOther: "Assembleia de moradores",
      }).success,
    ).toBe(true);
    expect(
      minuteGenerationInputSchema.safeParse({
        ...BASE_MEETING,
        meetingType: "outro",
      }).success,
    ).toBe(false);
    expect(
      minuteGenerationInputSchema.safeParse({
        ...BASE_MEETING,
        meetingType: "ago",
        meetingTypeOther: "Não deveria",
      }).success,
    ).toBe(false);
    expect(
      minuteGenerationInputSchema.safeParse({
        ...BASE_MEETING,
        meetingType: "outro",
        meetingTypeOther: "a".repeat(81),
      }).success,
    ).toBe(false);
  });

  it("valida data obrigatória e horário HH:MM", () => {
    expect(minuteMeetingDateSchema.safeParse("2026-12-30").success).toBe(true);
    expect(minuteMeetingDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(minuteMeetingDateSchema.safeParse("").success).toBe(false);
    expect(minuteMeetingTimeSchema.parse("19:30")).toBe("19:30");
    expect(minuteMeetingTimeSchema.parse("")).toBeNull();
    expect(minuteMeetingTimeSchema.safeParse("25:00").success).toBe(false);
    expect(minuteMeetingTimeSchema.safeParse("7:30").success).toBe(false);
  });

  it("valida limites de participantes e pautas", () => {
    expect(minuteParticipantsSchema.safeParse([]).success).toBe(true);
    expect(
      minuteParticipantsSchema.safeParse(
        Array.from({ length: 101 }, (_, index) => ({ name: `Pessoa ${index}` })),
      ).success,
    ).toBe(false);
    expect(minuteParticipantsSchema.safeParse([{ name: "" }]).success).toBe(false);
    expect(minuteParticipantsSchema.safeParse([{ name: "a".repeat(121) }]).success).toBe(false);
    expect(
      minuteParticipantsSchema.safeParse([{ name: "Ana", role: "r".repeat(81) }]).success,
    ).toBe(false);

    expect(minuteAgendaSchema.safeParse([]).success).toBe(false);
    expect(minuteAgendaSchema.safeParse(["Aprovação do orçamento"]).success).toBe(true);
    expect(minuteAgendaSchema.safeParse(["a".repeat(201)]).success).toBe(false);
    expect(
      minuteAgendaSchema.safeParse(Array.from({ length: 51 }, (_, index) => `Pauta ${index + 1}`))
        .success,
    ).toBe(false);
  });

  it("valida título, corpo e payload de geração/edição", () => {
    expect(minuteTitleSchema.safeParse("").success).toBe(false);
    expect(minuteTitleSchema.safeParse("a".repeat(151)).success).toBe(false);
    expect(minuteBodySchema.safeParse("a".repeat(20001)).success).toBe(false);
    expect(minuteBodySchema.safeParse("Ata da reunião.").success).toBe(true);

    expect(
      generateMinuteSchema.safeParse({
        condominiumId: CONDO,
        ...BASE_MEETING,
      }).success,
    ).toBe(true);

    expect(
      generateMinuteSchema.safeParse({
        condominiumId: "inválido",
        ...BASE_MEETING,
      }).success,
    ).toBe(false);

    expect(
      updateMinuteDraftSchema.safeParse({
        condominiumId: CONDO,
        minuteId: MINUTE,
        expectedLockVersion: "2",
        title: "Título",
        body: "Corpo",
      }).success,
    ).toBe(true);

    expect(
      updateMinuteDraftSchema.safeParse({
        condominiumId: CONDO,
        minuteId: MINUTE,
        expectedLockVersion: 0,
        title: "Título",
        body: "Corpo",
      }).success,
    ).toBe(false);
  });

  it("normaliza filtros do histórico", () => {
    expect(
      minuteSearchSchema.parse({
        q: "  conselho ",
        type: "conselho",
        status: "approved",
        from: "2026-01-01",
        to: "2026-12-31",
        page: "2",
      }),
    ).toEqual({
      q: "conselho",
      type: "conselho",
      status: "approved",
      from: "2026-01-01",
      to: "2026-12-31",
      page: 2,
    });
    expect(minuteSearchSchema.safeParse({ type: "invalid" }).success).toBe(false);
    expect(minuteSearchSchema.safeParse({ status: "invalid" }).success).toBe(false);
    expect(minuteSearchSchema.safeParse({ from: "ontem" }).success).toBe(false);
  });
});
