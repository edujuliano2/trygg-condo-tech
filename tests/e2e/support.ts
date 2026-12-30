import fs from "node:fs";
import path from "node:path";

import { expect, type Page } from "@playwright/test";

export const EVIDENCE_DIR = path.resolve(process.cwd(), "workspace/reports/evidence/etapa-e");

export const E2E_AUTH = {
  email: process.env.E2E_TEST_EMAIL ?? "",
  password: process.env.E2E_TEST_PASSWORD ?? "",
  condoId: process.env.E2E_CONDO_ID ?? "",
  docId: process.env.E2E_DOC_ID ?? "",
  convId: process.env.E2E_CONV_ID ?? "",
};

export const hasAuthCredentials = Boolean(E2E_AUTH.email && E2E_AUTH.password);

export function projectLabel(projectName: string): "desktop" | "mobile" {
  return projectName === "mobile-chromium" ? "mobile" : "desktop";
}

export async function capture(page: Page, name: string, fullPage = false): Promise<void> {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(EVIDENCE_DIR, `${name}.png`),
    fullPage,
    animations: "disabled",
  });
}

export async function loginWithTestUser(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(E2E_AUTH.email);
  await page.getByLabel("Senha", { exact: true }).fill(E2E_AUTH.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));

  expect(
    metrics.scrollWidth - metrics.innerWidth,
    `overflow horizontal de ${metrics.scrollWidth - metrics.innerWidth}px em ${page.url()}`,
  ).toBeLessThanOrEqual(1);
}
