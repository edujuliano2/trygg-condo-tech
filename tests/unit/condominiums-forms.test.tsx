import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createActionMock, updateActionMock, refreshMock } = vi.hoisted(() => ({
  createActionMock: vi.fn(),
  updateActionMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

vi.mock("@/app/(app)/condominios/actions", () => ({
  createCondominiumAction: createActionMock,
  updateCondominiumAction: updateActionMock,
}));

import { CondominiumForm } from "@/components/condominiums/condominium-form";

const CONDO_ID = "11111111-1111-4111-8111-111111111111";

describe("CondominiumForm (modo criação)", () => {
  beforeEach(() => {
    createActionMock.mockReset();
    updateActionMock.mockReset();
    refreshMock.mockReset();
  });

  it("associa labels e valida nome vazio inline", async () => {
    const user = userEvent.setup();
    render(<CondominiumForm mode="create" />);

    const nameInput = screen.getByLabelText("Nome do condomínio");
    expect(screen.getByLabelText("Endereço (opcional)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cadastrar condomínio" }));

    expect(await screen.findByText("Informe o nome do condomínio.")).toBeInTheDocument();
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(createActionMock).not.toHaveBeenCalled();
  });

  it("envia FormData válido para criação", async () => {
    const user = userEvent.setup();
    createActionMock.mockResolvedValue({ ok: true, message: "Condomínio cadastrado com sucesso." });

    render(<CondominiumForm mode="create" />);

    await user.type(screen.getByLabelText("Nome do condomínio"), "  Bloco A  ");
    await user.type(screen.getByLabelText("Endereço (opcional)"), "Rua A, 1");
    await user.click(screen.getByRole("button", { name: "Cadastrar condomínio" }));

    await waitFor(() => expect(createActionMock).toHaveBeenCalledTimes(1));

    const formData = createActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("name")).toBe("Bloco A");
    expect(formData.get("address")).toBe("Rua A, 1");
    expect(formData.get("id")).toBeNull();
  });

  it("exibe erro de campo de duplicidade retornado pelo servidor e foca o campo", async () => {
    const user = userEvent.setup();
    createActionMock.mockResolvedValue({
      ok: false,
      fieldErrors: { name: ["Já existe um condomínio com este nome nesta organização."] },
    });

    render(<CondominiumForm mode="create" />);

    await user.type(screen.getByLabelText("Nome do condomínio"), "Bloco A");
    await user.click(screen.getByRole("button", { name: "Cadastrar condomínio" }));

    expect(
      await screen.findByText("Já existe um condomínio com este nome nesta organização."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do condomínio")).toHaveFocus();
  });
});

describe("CondominiumForm (modo edição)", () => {
  beforeEach(() => {
    createActionMock.mockReset();
    updateActionMock.mockReset();
    refreshMock.mockReset();
  });

  it("preenche valores, envia id e exibe feedback de sucesso", async () => {
    const user = userEvent.setup();
    updateActionMock.mockResolvedValue({ ok: true, message: "Condomínio atualizado com sucesso." });

    render(
      <CondominiumForm
        mode="edit"
        condominium={{ id: CONDO_ID, name: "Bloco A", address: null }}
      />,
    );

    const nameInput = screen.getByLabelText("Nome do condomínio");
    expect(nameInput).toHaveValue("Bloco A");
    expect(screen.getByLabelText("Endereço (opcional)")).toHaveValue("");

    await user.clear(nameInput);
    await user.type(nameInput, "Bloco A Editado");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(updateActionMock).toHaveBeenCalledTimes(1));

    const formData = updateActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("id")).toBe(CONDO_ID);
    expect(formData.get("name")).toBe("Bloco A Editado");

    expect(await screen.findByText("Condomínio atualizado com sucesso.")).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Erro interno")).not.toBeInTheDocument();
  });
});
