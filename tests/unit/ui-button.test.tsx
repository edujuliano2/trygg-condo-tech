import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

describe("componentes base de UI", () => {
  it("renderiza Button e dispara clique", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();

    render(<Button onClick={onClick}>Entrar</Button>);

    const button = screen.getByRole("button", { name: "Entrar" });
    await user.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("associa Label ao Input acessível", () => {
    render(
      <div>
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" placeholder="voce@exemplo.com" />
      </div>,
    );

    expect(screen.getByLabelText("E-mail")).toHaveAttribute("type", "email");
  });

  it("marca Input inválido com aria-invalid", () => {
    render(<Input aria-invalid aria-describedby="erro" />);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  });
});
