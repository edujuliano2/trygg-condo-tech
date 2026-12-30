import { expect, test } from "@playwright/test";

import {
  E2E_AUTH,
  expectNoHorizontalOverflow,
  hasAuthCredentials,
  loginWithTestUser,
} from "./support";

const PUBLIC_ROUTES = ["/", "/login", "/cadastro", "/recuperar-senha"];

test.describe("Acessibilidade e layout", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`landmark principal e h1 único em ${route}`, async ({ page }) => {
      await page.goto(route);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("navegação por teclado segue a ordem visual dos controles", async ({ page }) => {
    await page.goto("/login");
    const email = page.getByLabel("E-mail");
    await email.focus();
    await expect(email).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Esqueceu sua senha?" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Senha")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeFocused();
  });

  test("alvos de toque dos campos de autenticação têm altura mínima de 44px", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chromium",
      "Alvos de toque avaliados no projeto mobile.",
    );

    await page.goto("/login");
    const heights = await page
      .locator("input")
      .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)));
    expect(heights.length).toBeGreaterThanOrEqual(2);
    for (const height of heights) {
      expect(height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("Acessibilidade na área autenticada", () => {
  test.skip(
    !hasAuthCredentials,
    "Defina E2E_TEST_EMAIL e E2E_TEST_PASSWORD para os testes autenticados.",
  );

  test.beforeEach(async ({ page }) => {
    await loginWithTestUser(page);
  });

  test("skip link aparece ao focar e leva ao conteúdo principal", async ({ page }) => {
    await page.goto("/painel");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(skipLink).toBeFocused();
    await skipLink.press("Enter");
    await expect(page).toHaveURL(/#conteudo-principal$/);
  });

  test("páginas internas têm landmark, h1 único e landmark de navegação", async ({
    page,
  }, testInfo) => {
    const routes = ["/painel", "/condominios", "/perfil", "/design-system"];
    if (E2E_AUTH.condoId) {
      routes.push(
        `/condominios/${E2E_AUTH.condoId}`,
        `/condominios/${E2E_AUTH.condoId}/documentos`,
        `/condominios/${E2E_AUTH.condoId}/documentos/novo`,
        `/condominios/${E2E_AUTH.condoId}/assistente`,
      );
    }

    for (const route of routes) {
      await page.goto(route);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expectNoHorizontalOverflow(page);

      if (testInfo.project.name === "chromium") {
        await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
      } else {
        await expect(page.getByRole("navigation", { name: "Navegação inferior" })).toBeVisible();
      }
    }
  });

  test("alvos de toque do topo no mobile têm pelo menos 44px", async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chromium",
      "Alvos de toque avaliados no projeto mobile.",
    );

    await page.goto("/painel");
    const targets = [
      page.getByRole("button", { name: "Abrir navegação" }),
      page.getByRole("button", { name: "Selecionar condomínio" }),
      page.getByRole("button", { name: "Menu do usuário" }),
    ];

    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });

  test("detalhe do documento mantém hierarquia de headings", async ({ page }) => {
    test.skip(!E2E_AUTH.condoId || !E2E_AUTH.docId, "Defina E2E_CONDO_ID e E2E_DOC_ID.");

    await page.goto(`/condominios/${E2E_AUTH.condoId}/documentos/${E2E_AUTH.docId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
