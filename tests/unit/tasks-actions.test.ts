import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  condominiumMock,
  createMock,
  updateMock,
  statusMock,
  deleteMock,
  auditMock,
  revalidateMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  condominiumMock: vi.fn(),
  createMock: vi.fn(),
  updateMock: vi.fn(),
  statusMock: vi.fn(),
  deleteMock: vi.fn(),
  auditMock: vi.fn(async () => true),
  revalidateMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidateMock }));
vi.mock("@/server/audit/audit-logger", () => ({ writeAuditLog: auditMock }));
vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: authMock,
}));
vi.mock("@/server/documents/service", () => ({
  getCondominiumForOrganization: condominiumMock,
}));
vi.mock("@/server/tasks/service", () => ({
  createTask: createMock,
  updateTask: updateMock,
  updateTaskStatus: statusMock,
  deleteTask: deleteMock,
}));

import {
  createTaskAction,
  deleteTaskAction,
  updateTaskAction,
  updateTaskStatusAction,
} from "@/app/(app)/condominios/[id]/tarefas/actions";

const CONDO = "11111111-1111-4111-8111-111111111111";
const TASK = "33333333-3333-4333-8333-333333333333";

const authContext = {
  ok: true as const,
  supabase: {},
  context: {
    organization: { id: "org-1", name: "Org" },
    user: { id: "user-1" },
    role: "member" as const,
  },
};

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    data.set(key, value);
  }
  return data;
}

beforeEach(() => {
  authMock.mockReset();
  condominiumMock.mockReset();
  createMock.mockReset();
  updateMock.mockReset();
  statusMock.mockReset();
  deleteMock.mockReset();
  auditMock.mockClear();
  revalidateMock.mockReset();
  authMock.mockResolvedValue(authContext);
  condominiumMock.mockResolvedValue({ id: CONDO, name: "Condomínio Alfa" });
});

describe("ações de tarefas", () => {
  it("valida título vazio sem chamar auth/serviço", async () => {
    const result = await createTaskAction(formData({ condominiumId: CONDO, title: "   " }));
    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.title?.[0]).toBeDefined();
    expect(authMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("cria tarefa com defaults e revalida tarefas e painel", async () => {
    createMock.mockResolvedValue({
      ok: true,
      message: "Tarefa criada com sucesso.",
      taskId: "task-1",
      status: "pending",
      lockVersion: 1,
    });

    const result = await createTaskAction(
      formData({
        condominiumId: CONDO,
        title: "Revisar contrato",
        description: "",
        dueDate: "2026-12-31",
        priority: "high",
      }),
    );

    expect(result).toMatchObject({ ok: true, taskId: "task-1", lockVersion: 1 });
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({}), {
      condominiumId: CONDO,
      title: "Revisar contrato",
      description: null,
      dueDate: "2026-12-31",
      priority: "high",
    });
    expect(revalidateMock).toHaveBeenCalledWith(`/condominios/${CONDO}/tarefas`);
    expect(revalidateMock).toHaveBeenCalledWith("/painel");
  });

  it("nega condomínio de outra organização com auditoria de acesso negado", async () => {
    condominiumMock.mockResolvedValue(null);

    const result = await createTaskAction(formData({ condominiumId: CONDO, title: "Tarefa" }));

    expect(result.ok).toBe(false);
    expect(createMock).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "condominium",
        resourceId: CONDO,
      }),
    );
  });

  it("edita tarefa retornando conflito de lock", async () => {
    updateMock.mockResolvedValue({
      ok: false,
      code: "CONFLICT",
      message: "Esta tarefa foi alterada após a sua abertura.",
      currentLockVersion: 5,
    });

    const result = await updateTaskAction(
      formData({
        condominiumId: CONDO,
        taskId: TASK,
        expectedLockVersion: "2",
        title: "Editada",
        description: "Descrição",
        dueDate: "2026-12-31",
        priority: "low",
      }),
    );

    expect(result).toMatchObject({ ok: false, conflict: true, currentLockVersion: 5 });
    expect(revalidateMock).not.toHaveBeenCalled();
  });

  it("atualiza status e exclui tarefa", async () => {
    statusMock.mockResolvedValue({
      ok: true,
      message: "Tarefa concluída com sucesso.",
      taskId: TASK,
      status: "done",
      lockVersion: 3,
    });
    deleteMock.mockResolvedValue({ ok: true, message: "Tarefa excluída com sucesso." });

    expect(
      await updateTaskStatusAction(
        formData({
          condominiumId: CONDO,
          taskId: TASK,
          expectedLockVersion: "2",
          status: "done",
        }),
      ),
    ).toMatchObject({ ok: true, status: "done", lockVersion: 3 });

    expect(await deleteTaskAction(formData({ condominiumId: CONDO, taskId: TASK }))).toMatchObject({
      ok: true,
    });
  });
});
