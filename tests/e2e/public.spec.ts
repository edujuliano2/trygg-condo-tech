import { expect, test } from "@playwright/test";

import { capture, expectNoHorizontalOverflow, projectLabel } from "./support";

test.describe("Páginas públicas", () => {
  test("landing exibe marca, recursos e CTAs sem overflow", async ({ page }, testInfo) => {
    const who = projectLabel(testInfo.project.name);

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Síndico Assistente IA");
    await expect(page.getByText("Condomínios organizados")).toBeVisible();
    await expect(page.getByText("Documentos pesquisáveis")).toBeVisible();
    await expect(page.getByText("Assistente de IA com fontes")).toBeVisible();
    await expect(page.getByRole("link", { name: "Criar conta" }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-landing`);
  });

  test("login, cadastro, recuperação de senha e 404 renderizam corretamente", async ({
    page,
  }, testInfo) => {
    const who = projectLabel(testInfo.project.name);

    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
    await expect(page.getByLabel("E-mail")).toHaveAttribute("autocomplete", "email");
    await expect(page.getByLabel("Senha")).toHaveAttribute("autocomplete", "current-password");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-login`);

    await page.goto("/cadastro");
    await expect(page.getByRole("heading", { level: 1, name: "Criar conta" })).toBeVisible();
    await expect(page.getByLabel("Confirmar senha")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-cadastro`);

    await page.goto("/recuperar-senha");
    await expect(page.getByRole("heading", { level: 1, name: "Recuperar senha" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enviar instruções" })).toBeEnabled();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-recuperar-senha`);

    const notFoundResponse = await page.goto("/rota-inexistente-qa");
    expect(notFoundResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Página não encontrada" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Voltar ao início" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-not-found`);
  });
});
