import { describe, expect, it } from "vitest";

import { isValidDateOnly, todayInSaoPaulo } from "@/lib/validation/date-only";
import {
  createTaskSchema,
  taskDescriptionSchema,
  taskDueDateSchema,
  taskSearchSchema,
  taskTitleSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from "@/lib/validation/task";

const CONDO = "11111111-1111-4111-8111-111111111111";
const TASK = "33333333-3333-4333-8333-333333333333";

describe("validação de tarefas", () => {
  it("valida título, descrição e prazo opcional", () => {
    expect(taskTitleSchema.safeParse("").success).toBe(false);
    expect(taskTitleSchema.safeParse("a".repeat(151)).success).toBe(false);
    expect(taskTitleSchema.parse("  Revisar contrato  ")).toBe("Revisar contrato");

    expect(taskDescriptionSchema.parse("")).toBeNull();
    expect(taskDescriptionSchema.parse("   ")).toBeNull();
    expect(taskDescriptionSchema.parse("Descrição")).toBe("Descrição");
    expect(taskDescriptionSchema.safeParse("a".repeat(2001)).success).toBe(false);

    expect(taskDueDateSchema.parse("")).toBeNull();
    expect(taskDueDateSchema.parse("2026-12-31")).toBe("2026-12-31");
    expect(taskDueDateSchema.safeParse("31/12/2026").success).toBe(false);
  });

  it("valida criação, edição e status com prioridade explícita", () => {
    expect(
      createTaskSchema.parse({
        condominiumId: CONDO,
        title: "Revisar contrato",
        description: "",
        dueDate: "",
      }),
    ).toEqual({
      condominiumId: CONDO,
      title: "Revisar contrato",
      description: null,
      dueDate: null,
      priority: "medium",
    });

    expect(
      createTaskSchema.safeParse({
        condominiumId: CONDO,
        title: "Tarefa",
        priority: "urgent",
      }).success,
    ).toBe(false);

    expect(
      updateTaskSchema.safeParse({
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: "2",
        title: "Tarefa editada",
        description: "Descrição",
        dueDate: "2026-12-31",
        priority: "high",
      }).success,
    ).toBe(true);

    expect(
      updateTaskStatusSchema.safeParse({
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: 1,
        status: "done",
      }).success,
    ).toBe(true);
    expect(
      updateTaskStatusSchema.safeParse({
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: 1,
        status: "archived",
      }).success,
    ).toBe(false);
  });

  it("normaliza filtros de busca/visão/ordenação", () => {
    expect(
      taskSearchSchema.parse({
        view: "overdue",
        priority: "high",
        q: "  contrato ",
        sort: "priority",
        page: "2",
      }),
    ).toEqual({
      view: "overdue",
      priority: "high",
      q: "contrato",
      sort: "priority",
      page: 2,
    });
    expect(taskSearchSchema.safeParse({ view: "invalid" }).success).toBe(false);
    expect(taskSearchSchema.safeParse({ priority: "invalid" }).success).toBe(false);
    expect(taskSearchSchema.safeParse({ sort: "invalid" }).success).toBe(false);
  });

  it("fornece data de hoje em America/Sao_Paulo e valida datas", () => {
    expect(todayInSaoPaulo(new Date("2026-12-31T02:30:00Z"))).toBe("2026-12-30");
    expect(todayInSaoPaulo(new Date("2026-12-31T03:00:00Z"))).toBe("2026-12-31");
    expect(isValidDateOnly("2026-02-29")).toBe(false);
    expect(isValidDateOnly("2028-02-29")).toBe(true);
  });
});
