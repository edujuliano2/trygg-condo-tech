import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(auth)/login/actions", () => ({ signInAction: vi.fn() }));
vi.mock("@/app/(auth)/cadastro/actions", () => ({ signUpAction: vi.fn() }));
vi.mock("@/app/(auth)/recuperar-senha/actions", () => ({ requestPasswordResetAction: vi.fn() }));
vi.mock("@/app/(auth)/redefinir-senha/actions", () => ({ resetPasswordAction: vi.fn() }));

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LoginForm } from "@/components/auth/login-form";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { SignUpForm } from "@/components/auth/signup-form";

describe("formulários de autenticação", () => {
  it("renderiza o login com campos, recuperação de senha e link de cadastro", () => {
    render(<LoginForm nextPath="/painel" />);

    expect(
      screen.getByText("Acesse sua conta para administrar seus condomínios."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("link", { name: "Esqueceu sua senha?" })).toHaveAttribute(
      "href",
      "/recuperar-senha",
    );
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Criar conta" })).toHaveAttribute("href", "/cadastro");
  });

  it("renderiza o cadastro com todos os campos", () => {
    render(<SignUpForm />);

    expect(screen.getByLabelText("Nome completo")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirmar senha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar conta" })).toBeEnabled();
  });

  it("renderiza recuperação e redefinição de senha", () => {
    const { unmount } = render(<ForgotPasswordForm />);
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar instruções" })).toBeEnabled();
    unmount();

    render(<ResetPasswordForm />);
    expect(screen.getByLabelText("Nova senha")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirmar nova senha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Redefinir senha" })).toBeEnabled();
  });
});
