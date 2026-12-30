import { describe, expect, it, vi } from "vitest";

import {
  createTask,
  deleteTask,
  getTaskViewCounts,
  isTaskOverdue,
  listTasks,
  updateTask,
  updateTaskStatus,
} from "@/server/tasks/service";

const CONDO = "11111111-1111-4111-8111-111111111111";
const TASK = "33333333-3333-4333-8333-333333333333";

type QueryResult = { data: unknown; error: unknown; count?: number | null };

function createQueryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    neq: vi.fn(() => builder),
    lt: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    lte: vi.fn(() => builder),
    ilike: vi.fn(() => builder),
    order: vi.fn(() => builder),
    range: vi.fn(() => builder),
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

function createSupabase(
  handlers: {
    from?: (table: string) => ReturnType<typeof createQueryBuilder>;
    rpc?: (name: string, params: Record<string, unknown>) => Promise<QueryResult>;
  } = {},
) {
  const rpcCalls: Array<{ name: string; params: Record<string, unknown> }> = [];
  return {
    from: vi.fn((table: string) => {
      if (handlers.from) return handlers.from(table);
      return createQueryBuilder({ data: [], error: null, count: 0 });
    }),
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      rpcCalls.push({ name, params });
      if (handlers.rpc) return handlers.rpc(name, params);
      return { data: null, error: null };
    }),
    rpcCalls,
  };
}

describe("listTasks", () => {
  it("filtra a visão Atrasadas pelo prazo anterior a hoje (America/Sao_Paulo) e status não concluído", async () => {
    const builder = createQueryBuilder({
      data: [
        {
          id: TASK,
          condominium_id: CONDO,
          title: "Tarefa atrasada",
          description: null,
          due_date: "2026-12-29",
          priority: "high",
          status: "pending",
          completed_at: null,
          lock_version: 1,
          created_by_name: "Síndico",
          created_at: "2026-12-20T10:00:00Z",
          updated_at: "2026-12-20T10:00:00Z",
        },
      ],
      error: null,
      count: 1,
    });
    const supabase = createSupabase({ from: () => builder });

    const result = await listTasks(
      supabase as never,
      CONDO,
      { view: "overdue", sort: "due_date", page: 1 },
      "2026-12-30",
    );

    expect(builder.neq).toHaveBeenCalledWith("status", "done");
    expect(builder.lt).toHaveBeenCalledWith("due_date", "2026-12-30");
    expect(builder.order).toHaveBeenCalledWith("due_date", {
      ascending: true,
      nullsFirst: false,
    });
    expect(builder.range).toHaveBeenCalledWith(0, 19);
    expect(result.items[0]).toMatchObject({
      id: TASK,
      priority: "high",
      status: "pending",
    });
    expect(isTaskOverdue(result.items[0]!, "2026-12-30")).toBe(true);
  });

  it("aplica visão Pendentes, filtro de prioridade, busca escapada e ordenação por prioridade", async () => {
    const builder = createQueryBuilder({ data: [], error: null, count: 0 });
    const supabase = createSupabase({ from: () => builder });

    await listTasks(
      supabase as never,
      CONDO,
      { view: "pending", priority: "high", q: "50%_off", sort: "priority", page: 2 },
      "2026-12-30",
    );

    expect(builder.eq).toHaveBeenCalledWith("condominium_id", CONDO);
    expect(builder.eq).toHaveBeenCalledWith("priority", "high");
    expect(builder.ilike).toHaveBeenCalledWith("title", "%50\\%\\_off%");
    expect(builder.in).toHaveBeenCalledWith("status", ["pending", "in_progress"]);
    expect(builder.order).toHaveBeenCalledWith("priority", { ascending: false });
    expect(builder.range).toHaveBeenCalledWith(20, 39);
  });

  it("aplica visão Concluídas e ordenação por atualização", async () => {
    const builder = createQueryBuilder({ data: [], error: null, count: 0 });
    const supabase = createSupabase({ from: () => builder });

    await listTasks(supabase as never, CONDO, { view: "done", sort: "updated_at" }, "2026-12-30");

    expect(builder.eq).toHaveBeenCalledWith("status", "done");
    expect(builder.order).toHaveBeenCalledWith("updated_at", { ascending: false });
  });
});

describe("getTaskViewCounts", () => {
  it("retorna contagens reais das três visões", async () => {
    let call = 0;
    const supabase = createSupabase({
      from: () => {
        call += 1;
        return createQueryBuilder({
          data: null,
          error: null,
          count: call === 1 ? 4 : call === 2 ? 2 : 3,
        });
      },
    });

    const counts = await getTaskViewCounts(supabase as never, CONDO, "2026-12-30");

    expect(counts).toEqual({ pending: 4, overdue: 2, done: 3 });
    expect(supabase.from).toHaveBeenCalledTimes(3);
  });
});

describe("mutações de tarefas (sem IA)", () => {
  it("cria tarefa via create_task e retorna id/lock/status", async () => {
    const supabase = createSupabase({
      rpc: async () => ({
        data: { ok: true, task_id: "task-1", status: "pending", lock_version: 1 },
        error: null,
      }),
    });

    const result = await createTask(supabase as never, {
      condominiumId: CONDO,
      title: "Revisar contrato",
      description: null,
      dueDate: "2026-12-31",
      priority: "medium",
    });

    expect(result).toMatchObject({
      ok: true,
      taskId: "task-1",
      status: "pending",
      lockVersion: 1,
    });
    expect(supabase.rpcCalls).toEqual([
      {
        name: "create_task",
        params: {
          p_condominium_id: CONDO,
          p_title: "Revisar contrato",
          p_description: null,
          p_due_date: "2026-12-31",
          p_priority: "medium",
        },
      },
    ]);
    expect(supabase.rpcCalls.some((call) => call.name.includes("ai_usage"))).toBe(false);
  });

  it("edita tarefa e status tratando conflito de lock", async () => {
    const ok = createSupabase({
      rpc: async (name) =>
        name === "update_task"
          ? { data: { ok: true, task_id: TASK, lock_version: 2, status: "pending" }, error: null }
          : { data: { ok: true, task_id: TASK, lock_version: 3, status: "done" }, error: null },
    });

    expect(
      await updateTask(ok as never, {
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: 1,
        title: "Editada",
        description: "Descrição",
        dueDate: null,
        priority: "high",
      }),
    ).toMatchObject({ ok: true, lockVersion: 2, status: "pending" });

    expect(
      await updateTaskStatus(ok as never, {
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: 2,
        status: "done",
      }),
    ).toMatchObject({
      ok: true,
      lockVersion: 3,
      status: "done",
      message: "Tarefa concluída com sucesso.",
    });

    const conflict = createSupabase({
      rpc: async () => ({
        data: { ok: false, reason: "conflict", current_lock_version: 5 },
        error: null,
      }),
    });
    expect(
      await updateTaskStatus(conflict as never, {
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: 2,
        status: "in_progress",
      }),
    ).toMatchObject({ ok: false, code: "CONFLICT", currentLockVersion: 5 });
  });

  it("exclui tarefa e mapeia acesso negado de forma genérica", async () => {
    const ok = createSupabase({
      rpc: async () => ({ data: true, error: null }),
    });
    expect(await deleteTask(ok as never, { taskId: TASK, condominiumId: CONDO })).toMatchObject({
      ok: true,
    });

    const forbidden = createSupabase({
      rpc: async () => ({ data: null, error: { code: "42501", message: "forbidden" } }),
    });
    expect(
      await deleteTask(forbidden as never, { taskId: TASK, condominiumId: CONDO }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });

    const notFound = createSupabase({
      rpc: async () => ({ data: null, error: { code: "P0002", message: "task_not_found" } }),
    });
    expect(
      await updateTask(notFound as never, {
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: 1,
        title: "Editada",
        description: null,
        dueDate: null,
        priority: "low",
      }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});
