import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateNameActionMock, changeEmailActionMock, changePasswordActionMock, refreshMock } =
  vi.hoisted(() => ({
    updateNameActionMock: vi.fn(),
    changeEmailActionMock: vi.fn(),
    changePasswordActionMock: vi.fn(),
    refreshMock: vi.fn(),
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

vi.mock("@/app/(app)/perfil/actions", () => ({
  updateNameAction: updateNameActionMock,
  changeEmailAction: changeEmailActionMock,
  changePasswordAction: changePasswordActionMock,
}));

import { EmailForm } from "@/components/profile/email-form";
import { NameForm } from "@/components/profile/name-form";
import { PasswordForm } from "@/components/profile/password-form";

describe("NameForm", () => {
  beforeEach(() => {
    updateNameActionMock.mockReset();
    refreshMock.mockReset();
  });

  it("associa label ao campo e valida inline nome vazio", async () => {
    const user = userEvent.setup();
    render(<NameForm initialName="" />);

    const input = screen.getByLabelText("Nome completo");
    await user.click(screen.getByRole("button", { name: "Salvar nome" }));

    expect(await screen.findByText("Informe seu nome completo.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(updateNameActionMock).not.toHaveBeenCalled();
  });

  it("envia nome válido e exibe feedback de sucesso", async () => {
    const user = userEvent.setup();
    updateNameActionMock.mockResolvedValue({ ok: true, message: "Nome atualizado com sucesso." });

    render(<NameForm initialName="Maria Silva" />);

    const input = screen.getByLabelText("Nome completo");
    await user.clear(input);
    await user.type(input, "  Maria Souza  ");
    await user.click(screen.getByRole("button", { name: "Salvar nome" }));

    await waitFor(() => expect(updateNameActionMock).toHaveBeenCalledTimes(1));

    const formData = updateNameActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("full_name")).toBe("Maria Souza");
    expect(await screen.findByText("Nome atualizado com sucesso.")).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});

describe("EmailForm", () => {
  beforeEach(() => {
    changeEmailActionMock.mockReset();
    refreshMock.mockReset();
  });

  it("exibe e-mail atual e pendente e bloqueia e-mail igual ao atual", async () => {
    const user = userEvent.setup();
    render(<EmailForm currentEmail="atual@example.com" pendingEmail="pendente@example.com" />);

    expect(screen.getByText("atual@example.com")).toBeInTheDocument();
    expect(screen.getByText("pendente@example.com")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Novo e-mail"), "ATUAL@example.com");
    await user.type(screen.getByLabelText("Senha atual"), "SenhaAtual1");
    await user.click(screen.getByRole("button", { name: "Solicitar alteração" }));

    expect(await screen.findByText("Informe um e-mail diferente do atual.")).toBeInTheDocument();
    expect(changeEmailActionMock).not.toHaveBeenCalled();
  });
});

describe("PasswordForm", () => {
  beforeEach(() => {
    changePasswordActionMock.mockReset();
  });

  it("exibe política de senha e valida confirmação inline", async () => {
    const user = userEvent.setup();
    render(<PasswordForm />);

    expect(
      screen.getByText("Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número."),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("Senha atual"), "SenhaAtual1");
    await user.type(screen.getByLabelText("Nova senha"), "NovaSenha1");
    await user.type(screen.getByLabelText("Confirmar nova senha"), "OutraSenha1");
    await user.click(screen.getByRole("button", { name: "Alterar senha" }));

    expect(await screen.findByText("As senhas não coincidem.")).toBeInTheDocument();
    expect(changePasswordActionMock).not.toHaveBeenCalled();
  });
});
