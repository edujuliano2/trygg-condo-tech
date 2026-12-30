import { expect, test } from "@playwright/test";

import {
  E2E_AUTH,
  capture,
  expectNoHorizontalOverflow,
  hasAuthCredentials,
  loginWithTestUser,
  projectLabel,
} from "./support";

test.describe("Área autenticada", () => {
  test.skip(
    !hasAuthCredentials,
    "Defina E2E_TEST_EMAIL e E2E_TEST_PASSWORD para os testes autenticados.",
  );

  test.beforeEach(async ({ page }) => {
    await loginWithTestUser(page);
  });

  test("painel exibe dados reais e shell responsivo", async ({ page }, testInfo) => {
    const who = projectLabel(testInfo.project.name);

    await page.goto("/painel");
    await expect(page.getByRole("heading", { level: 1, name: "Painel" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Novo condomínio" })).toBeVisible();
    await expect(page.getByText("Documentos recentes")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-painel`);
  });

  test("lista de condomínios e contexto do condomínio com abas acessíveis", async ({
    page,
  }, testInfo) => {
    test.skip(!E2E_AUTH.condoId, "Defina E2E_CONDO_ID para validar o contexto do condomínio.");
    const who = projectLabel(testInfo.project.name);

    await page.goto("/condominios");
    await expect(page.getByRole("heading", { level: 1, name: "Condomínios" })).toBeVisible();
    await expect(page.getByLabel("Buscar condomínios")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-condominios`);

    await page.goto(`/condominios/${E2E_AUTH.condoId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Condomínio QA Etapa E");
    await expect(page.getByRole("link", { name: "Visão geral" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      page.getByRole("navigation", { name: "Navegação do condomínio" }).getByRole("link", {
        name: "Documentos",
      }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-condominio-contexto`);
  });

  test("documentos: tabela no desktop, busca client-side e filtros em Sheet no mobile", async ({
    page,
  }, testInfo) => {
    test.skip(!E2E_AUTH.condoId, "Defina E2E_CONDO_ID para validar documentos.");
    const who = projectLabel(testInfo.project.name);

    await page.goto(`/condominios/${E2E_AUTH.condoId}/documentos`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Condomínio QA Etapa E" }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-documentos-lista`);

    if (testInfo.project.name === "chromium") {
      await expect(page.getByRole("table")).toBeVisible();
      await page.getByLabel("Buscar documentos").fill("Regimento");
      await expect(page.getByText("1 de 4 documento(s) nesta página")).toBeVisible();
      await page.getByLabel("Buscar documentos").fill("");
      await page.getByLabel("Estado").selectOption("failed");
      await expect(page.getByText("1 de 4 documento(s) nesta página")).toBeVisible();
    } else {
      await expect(
        page.getByRole("link", { name: /Convenção do condomínio QA/ }).first(),
      ).toBeVisible();
      await page.getByRole("button", { name: /Filtros/ }).click();
      const sheet = page.getByRole("dialog", { name: "Filtrar documentos" });
      await expect(sheet).toBeVisible();
      await capture(page, `${who}-documentos-filtros`);
      await sheet.getByRole("button", { name: "Falha na indexação" }).click();
      await expect(page.getByRole("dialog", { name: "Filtrar documentos" })).toBeHidden();
      await expect(page.getByText("1 de 4 documento(s) nesta página")).toBeVisible();
    }
  });

  test("envio, detalhe e substituição de documento preservam formulários e estados", async ({
    page,
  }, testInfo) => {
    test.skip(!E2E_AUTH.condoId, "Defina E2E_CONDO_ID para validar envio de documento.");
    const who = projectLabel(testInfo.project.name);

    await page.goto(`/condominios/${E2E_AUTH.condoId}/documentos/novo`);
    await expect(page.getByRole("heading", { level: 1, name: "Enviar documento" })).toBeVisible();
    await expect(page.getByLabel("Arquivo")).toBeVisible();
    await expect(page.getByLabel("Título")).toBeVisible();
    await expect(page.getByLabel("Descrição (opcional)")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-documento-novo`);

    test.skip(!E2E_AUTH.docId, "Defina E2E_DOC_ID para validar o detalhe do documento.");

    await page.goto(`/condominios/${E2E_AUTH.condoId}/documentos/${E2E_AUTH.docId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Convenção do condomínio QA",
    );
    await expect(
      page.getByRole("heading", { level: 2, name: "Informações do documento" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Zona de risco" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir para o Assistente" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-documento-detalhe`);

    await page.goto(`/condominios/${E2E_AUTH.condoId}/documentos/${E2E_AUTH.docId}/substituir`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Substituir documento" }),
    ).toBeVisible();
    await expect(page.getByLabel("Novo arquivo")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-documento-substituir`);
  });

  test("assistente exibe conversa com citações e histórico em Sheet no mobile", async ({
    page,
  }, testInfo) => {
    test.skip(
      !E2E_AUTH.condoId || !E2E_AUTH.convId,
      "Defina E2E_CONDO_ID e E2E_CONV_ID para validar o assistente.",
    );
    const who = projectLabel(testInfo.project.name);

    await page.goto(`/condominios/${E2E_AUTH.condoId}/assistente?conversa=${E2E_AUTH.convId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Condomínio QA Etapa E");
    await expect(page.getByText("[1] Convenção do condomínio QA").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Abrir documento" }).first()).toBeVisible();
    await expect(page.getByLabel("Pergunta")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-assistente-chat`);

    if (testInfo.project.name === "mobile-chromium") {
      await page.getByRole("button", { name: "Histórico de conversas" }).click();
      const sheet = page.getByRole("dialog", { name: "Histórico de conversas" });
      await expect(sheet).toBeVisible();
      await capture(page, `${who}-assistente-historico`);
      await sheet.getByRole("link", { name: /Horário da portaria e mudanças/ }).click();
      await expect(page.getByRole("dialog", { name: "Histórico de conversas" })).toBeHidden();
    }
  });

  test("perfil e página interna do design system", async ({ page }, testInfo) => {
    const who = projectLabel(testInfo.project.name);

    await page.goto("/perfil");
    await expect(page.getByRole("heading", { level: 1, name: "Perfil" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Dados da conta" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-perfil`);

    await page.goto("/design-system");
    await expect(page.getByRole("heading", { level: 1, name: "Design System" })).toBeVisible();
    await expect(page.getByText("Cores e tokens semânticos")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, `${who}-design-system`);
  });

  test("drawer de navegação no mobile prende foco, fecha com Esc e devolve o foco", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chromium",
      "Interação de drawer validada no projeto mobile.",
    );

    await page.goto("/painel");
    const trigger = page.getByRole("button", { name: "Abrir navegação" });
    await trigger.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await capture(page, "mobile-drawer-navegacao");

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("entrada por voz: consentimento, gravação/cancelar, transcrição, limite e campos não elegíveis (mídia/endpoint simulados)", async ({
    page,
  }, testInfo) => {
    test.skip(!E2E_AUTH.condoId, "Defina E2E_CONDO_ID para validar a entrada por voz.");
    const who = projectLabel(testInfo.project.name);
    let transcriptionCalls = 0;

    await page.addInitScript(() => {
      class MockMediaRecorder {
        static isTypeSupported() {
          return true;
        }
        state: string = "inactive";
        mimeType: string;
        ondataavailable: ((event: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(_stream: unknown, options?: { mimeType?: string }) {
          this.mimeType = options?.mimeType ?? "audio/webm";
        }
        start() {
          this.state = "recording";
        }
        stop() {
          if (this.state === "inactive") {
            return;
          }
          this.state = "inactive";
          const bytes = new Uint8Array(2048);
          const data = new Blob([bytes], { type: this.mimeType });
          this.ondataavailable?.({ data });
          this.onstop?.();
        }
      }
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          getUserMedia: async () => ({ getTracks: () => [{ stop: () => undefined }] }),
        },
        configurable: true,
      });
      Object.defineProperty(window, "MediaRecorder", {
        value: MockMediaRecorder,
        configurable: true,
      });
    });

    await page.route("**/api/transcriptions", async (route) => {
      transcriptionCalls += 1;
      if (transcriptionCalls === 2) {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({
            ok: false,
            code: "AI_USAGE_LIMIT_EXCEEDED",
            message: "Limite de transcrições atingido nesta hora (20/20).",
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ text: "Tarefa descrita por voz" }),
      });
    });

    await page.goto(`/condominios/${E2E_AUTH.condoId}/tarefas`);
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const taskDialog = page.getByRole("dialog", { name: "Nova tarefa" });

    await taskDialog.getByRole("button", { name: "Ditar por voz em descrição da tarefa" }).click();
    const consentDialog = page.getByRole("dialog", { name: "Usar microfone para ditado?" });
    await expect(consentDialog).toBeVisible();
    await expect(consentDialog).toContainText("não é armazenado");
    await consentDialog.getByRole("button", { name: "Aceitar e gravar" }).click();
    await taskDialog.getByRole("button", { name: "Parar gravação" }).waitFor();
    await page.waitForTimeout(700);
    await taskDialog.getByRole("button", { name: "Parar gravação" }).click();
    await expect(taskDialog.getByLabel("Descrição (opcional)")).toHaveValue(
      "Tarefa descrita por voz",
    );
    await expect(taskDialog).toBeVisible();
    expect(
      await taskDialog
        .getByLabel("Título")
        .evaluate((el) => Boolean(el.closest('[data-slot="voice-input"]'))),
    ).toBe(false);
    await capture(page, `${who}-tarefas-voz`);

    await taskDialog.getByRole("button", { name: "Ditar por voz em descrição da tarefa" }).click();
    await taskDialog.getByRole("button", { name: "Cancelar gravação" }).click();
    await expect(taskDialog.getByLabel("Descrição (opcional)")).toHaveValue(
      "Tarefa descrita por voz",
    );

    await taskDialog.getByRole("button", { name: "Ditar por voz em descrição da tarefa" }).click();
    await taskDialog.getByRole("button", { name: "Parar gravação" }).waitFor();
    await page.waitForTimeout(700);
    await taskDialog.getByRole("button", { name: "Parar gravação" }).click();
    await expect(taskDialog.getByRole("alert")).toContainText(
      "Limite de transcrições atingido nesta hora (20/20).",
    );
    await taskDialog
      .getByRole("button", { name: "Tentar ditar novamente em descrição da tarefa" })
      .click();
    await taskDialog.getByRole("button", { name: "Parar gravação" }).waitFor();
    await page.waitForTimeout(700);
    await taskDialog.getByRole("button", { name: "Parar gravação" }).click();
    await expect(taskDialog.getByLabel("Descrição (opcional)")).toHaveValue(
      "Tarefa descrita por voz Tarefa descrita por voz",
    );

    await page.goto(`/condominios/${E2E_AUTH.condoId}/atas/nova`);
    await expect(page.getByRole("button", { name: /Ditar por voz em/ })).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
  });

  test("itens sem funcionalidade permanecem Em breve desabilitados e itens ativos usam aria-current", async ({
    page,
  }, testInfo) => {
    await page.goto("/painel");
    const nav = page.getByRole("navigation", { name: "Navegação principal" });

    if (testInfo.project.name === "chromium") {
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("link", { name: "Painel" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      const soonItem = nav.getByText("Central de atividades").locator("..");
      await expect(soonItem).toHaveAttribute("aria-disabled", "true");
      await expect(soonItem).toHaveAttribute("title", "Em breve");
      await expect(nav.getByRole("link", { name: /Central de atividades/ })).toHaveCount(0);
    } else {
      const bottom = page.getByRole("navigation", { name: "Navegação inferior" });
      await expect(bottom).toBeVisible();
      await expect(bottom.getByRole("link", { name: "Painel" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      const heights = await bottom
        .locator("a, [aria-disabled='true']")
        .evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().height)),
        );
      expect(heights.length).toBeGreaterThan(0);
      for (const height of heights) {
        expect(height).toBeGreaterThanOrEqual(44);
      }
    }
  });
});
