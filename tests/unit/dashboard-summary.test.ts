import { describe, expect, it, vi } from "vitest";

import {
  getOrganizationTasksOverview,
  summarizeAnnouncementStatuses,
  summarizeDocumentStatuses,
  summarizeTaskStatuses,
} from "@/server/dashboard/service";

describe("summarizeDocumentStatuses", () => {
  it("agrega documentos por estado de indexação", () => {
    expect(
      summarizeDocumentStatuses([
        { indexing_status: "indexed" },
        { indexing_status: "pending" },
        { indexing_status: "indexing" },
        { indexing_status: "failed" },
        { indexing_status: "not_indexed" },
        { indexing_status: null },
      ]),
    ).toEqual({
      total: 6,
      indexed: 1,
      inProgress: 2,
      failed: 1,
      notIndexed: 2,
    });
  });

  it("retorna zeros para lista vazia", () => {
    expect(summarizeDocumentStatuses([])).toEqual({
      total: 0,
      indexed: 0,
      inProgress: 0,
      failed: 0,
      notIndexed: 0,
    });
  });
});

describe("summarizeAnnouncementStatuses", () => {
  it("agrega comunicados por status (aprovados e rascunhos)", () => {
    expect(
      summarizeAnnouncementStatuses([
        { status: "approved" },
        { status: "draft" },
        { status: "draft" },
        { status: "unknown" },
      ]),
    ).toEqual({ total: 4, approved: 1, draft: 3 });
  });

  it("retorna zeros para lista vazia", () => {
    expect(summarizeAnnouncementStatuses([])).toEqual({ total: 0, approved: 0, draft: 0 });
  });
});

describe("summarizeTaskStatuses", () => {
  it("agrega tarefas por status e atraso considerando o dia informado", () => {
    expect(
      summarizeTaskStatuses(
        [
          { status: "pending", due_date: "2026-12-29" },
          { status: "in_progress", due_date: "2026-12-31" },
          { status: "done", due_date: "2026-12-20" },
          { status: "pending", due_date: null },
          { status: "pending", due_date: "2026-12-30" },
        ],
        "2026-12-30",
      ),
    ).toEqual({
      total: 5,
      pending: 3,
      inProgress: 1,
      overdue: 1,
      done: 1,
    });
  });

  it("retorna zeros para lista vazia", () => {
    expect(summarizeTaskStatuses([], "2026-12-30")).toEqual({
      total: 0,
      pending: 0,
      inProgress: 0,
      overdue: 0,
      done: 0,
    });
  });

  it("lê tarefas sob RLS via cliente do usuário e mapeia erro de forma segura", async () => {
    const select = vi.fn(async () => ({
      data: [{ id: "t1", status: "pending", due_date: "2026-12-29" }],
      error: null,
    }));
    const from = vi.fn(() => ({ select }));
    const result = await getOrganizationTasksOverview({ from } as never, "2026-12-30");
    expect(from).toHaveBeenCalledWith("tasks");
    expect(select).toHaveBeenCalledWith("id, status, due_date");
    expect(result).toMatchObject({ total: 1, pending: 1, overdue: 1 });

    const failing = {
      from: vi.fn(() => ({
        select: vi.fn(async () => ({ data: null, error: { message: "boom" } })),
      })),
    };
    await expect(
      getOrganizationTasksOverview(failing as never, "2026-12-30"),
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});
