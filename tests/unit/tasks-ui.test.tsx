import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, updateMock, statusMock, deleteMock, refreshMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  updateMock: vi.fn(),
  statusMock: vi.fn(),
  deleteMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: refreshMock }),
}));

vi.mock("@/app/(app)/condominios/[id]/tarefas/actions", () => ({
  createTaskAction: createMock,
  updateTaskAction: updateMock,
  updateTaskStatusAction: statusMock,
  deleteTaskAction: deleteMock,
}));

import { CreateTaskDialog } from "@/components/tasks/create-task-dialog";
import { EditTaskDialog } from "@/components/tasks/edit-task-dialog";
import { DeleteTaskDialog } from "@/components/tasks/delete-task-dialog";
import { TaskPriorityBadge } from "@/components/tasks/task-priority-badge";
import { TaskRowActions } from "@/components/tasks/task-row-actions";
import { TaskStatusBadge } from "@/components/tasks/task-status-badge";

const CONDO = "11111111-1111-4111-8111-111111111111";
const TASK = "33333333-3333-4333-8333-333333333333";

const task = {
  id: TASK,
  condominium_id: CONDO,
  title: "Revisar contrato",
  description: "Contrato de manutenção",
  due_date: "2026-12-29",
  priority: "high" as const,
  status: "pending" as const,
  completed_at: null,
  lock_version: 2,
  created_by_name: "Síndico",
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
};

beforeEach(() => {
  createMock.mockReset();
  updateMock.mockReset();
  statusMock.mockReset();
  deleteMock.mockReset();
  refreshMock.mockReset();
});

describe("componentes de tarefas", () => {
  it("cria tarefa com validação inline e chama a action", async () => {
    const user = userEvent.setup();
    createMock.mockResolvedValueOnce({ ok: true, taskId: "task-1", lockVersion: 1 });

    render(<CreateTaskDialog condominiumId={CONDO} />);
    await user.click(screen.getByRole("button", { name: "Nova tarefa" }));
    await user.click(screen.getByRole("button", { name: "Criar tarefa" }));
    expect(await screen.findByText("Informe o título da tarefa.")).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Título"), "Revisar contrato");
    await user.type(screen.getByLabelText("Descrição (opcional)"), "Contrato de manutenção");
    await user.selectOptions(screen.getByLabelText("Prioridade"), "high");
    await user.click(screen.getByRole("button", { name: "Criar tarefa" }));

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    const formData = createMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("title")).toBe("Revisar contrato");
    expect(formData.get("priority")).toBe("high");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("edita tarefa pré-preenchida com lock version", async () => {
    const user = userEvent.setup();
    updateMock.mockResolvedValueOnce({ ok: true, lockVersion: 3 });

    render(<EditTaskDialog condominiumId={CONDO} task={task} />);
    await user.click(screen.getByRole("button", { name: "Editar tarefa Revisar contrato" }));
    expect(screen.getByLabelText("Título")).toHaveValue("Revisar contrato");
    await user.clear(screen.getByLabelText("Título"));
    await user.type(screen.getByLabelText("Título"), "Revisar contrato anual");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    const formData = updateMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("taskId")).toBe(TASK);
    expect(formData.get("expectedLockVersion")).toBe("2");
    expect(formData.get("title")).toBe("Revisar contrato anual");
  });

  it("conclui/reabre rápido e trata conflito de lock", async () => {
    const user = userEvent.setup();
    statusMock.mockResolvedValueOnce({ ok: true, status: "done", lockVersion: 3 });

    render(<TaskRowActions condominiumId={CONDO} task={task} />);
    await user.click(screen.getByRole("button", { name: "Iniciar tarefa Revisar contrato" }));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(1));
    let formData = statusMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("status")).toBe("in_progress");
    expect(formData.get("expectedLockVersion")).toBe("2");

    await user.click(screen.getByRole("button", { name: "Concluir tarefa Revisar contrato" }));
    await waitFor(() => expect(statusMock).toHaveBeenCalledTimes(2));
    formData = statusMock.mock.calls[1]?.[0] as FormData;
    expect(formData.get("status")).toBe("done");
    expect(refreshMock).toHaveBeenCalled();

    statusMock.mockResolvedValueOnce({
      ok: false,
      conflict: true,
      formError: "Esta tarefa foi alterada após a sua abertura.",
    });
    await user.click(screen.getByRole("button", { name: "Concluir tarefa Revisar contrato" }));
    expect(await screen.findByRole("button", { name: "Recarregar tarefas" })).toBeInTheDocument();
  });

  it("exibe ação Reabrir para tarefa concluída", () => {
    render(
      <TaskRowActions
        condominiumId={CONDO}
        task={{ ...task, status: "done", completed_at: "2026-12-30T10:00:00Z" }}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Reabrir tarefa Revisar contrato" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Concluir tarefa/ })).not.toBeInTheDocument();
  });

  it("confirma exclusão da tarefa e atualiza a página", async () => {
    const user = userEvent.setup();
    deleteMock.mockResolvedValueOnce({ ok: true, message: "Tarefa excluída com sucesso." });

    render(<DeleteTaskDialog condominiumId={CONDO} task={task} />);
    await user.click(screen.getByRole("button", { name: "Excluir tarefa Revisar contrato" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));

    await waitFor(() => expect(deleteMock).toHaveBeenCalledTimes(1));
    expect(refreshMock).toHaveBeenCalled();
  });

  it("exibe labels de prioridade e status sem depender apenas de cor", () => {
    render(
      <>
        <TaskPriorityBadge priority="high" />
        <TaskStatusBadge status="in_progress" />
      </>,
    );

    expect(screen.getByText("Alta")).toBeInTheDocument();
    expect(screen.getByText("Em andamento")).toBeInTheDocument();
  });
});
