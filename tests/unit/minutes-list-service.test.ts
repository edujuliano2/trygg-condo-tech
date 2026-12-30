import { describe, expect, it, vi } from "vitest";

import { listMinutes } from "@/server/minutes/service";

const CONDO = "11111111-1111-4111-8111-111111111111";

function createQueryBuilder(result: { data: unknown; error: unknown; count?: number | null }) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    lte: vi.fn(() => builder),
    ilike: vi.fn(() => builder),
    order: vi.fn(() => builder),
    range: vi.fn(() => builder),
    then: (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

describe("listMinutes", () => {
  it("filtra por condomínio, título, tipo, status e período com paginação", async () => {
    const builder = createQueryBuilder({
      data: [
        {
          id: "minute-1",
          condominium_id: CONDO,
          title: "Ata da AGO",
          meeting_type: "ago",
          meeting_type_other: null,
          meeting_date: "2026-12-30",
          status: "draft",
          current_version: 1,
          lock_version: 1,
          created_by_name: "Síndico",
          approved_at: null,
          created_at: "2026-12-30T10:00:00Z",
          updated_at: "2026-12-30T10:00:00Z",
        },
      ],
      error: null,
      count: 1,
    });
    const supabase = { from: vi.fn(() => builder) };

    const result = await listMinutes(supabase as never, CONDO, {
      q: "50% ata",
      type: "ago",
      status: "draft",
      from: "2026-01-01",
      to: "2026-12-31",
      page: 2,
      pageSize: 10,
    });

    expect(supabase.from).toHaveBeenCalledWith("meeting_minutes");
    expect(builder.eq).toHaveBeenCalledWith("condominium_id", CONDO);
    expect(builder.eq).toHaveBeenCalledWith("status", "draft");
    expect(builder.eq).toHaveBeenCalledWith("meeting_type", "ago");
    expect(builder.gte).toHaveBeenCalledWith("meeting_date", "2026-01-01");
    expect(builder.lte).toHaveBeenCalledWith("meeting_date", "2026-12-31");
    expect(builder.ilike).toHaveBeenCalledWith("title", "%50\\% ata%");
    expect(builder.order).toHaveBeenCalledWith("updated_at", { ascending: false });
    expect(builder.range).toHaveBeenCalledWith(10, 19);
    expect(result.total).toBe(1);
    expect(result.page).toBe(2);
    expect(result.items[0]).toMatchObject({
      id: "minute-1",
      status: "draft",
      meeting_type: "ago",
    });
  });

  it("usa defaults de página e tamanho e propaga erro como AppError", async () => {
    const builder = createQueryBuilder({
      data: [],
      error: { message: "boom" },
      count: null,
    });
    const supabase = { from: vi.fn(() => builder) };

    await expect(listMinutes(supabase as never, CONDO)).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    expect(builder.range).toHaveBeenCalledWith(0, 19);
  });
});
