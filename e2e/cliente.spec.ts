import { expect, test, type Page } from "@playwright/test";

const MOCK_OPENAPI_SPEC = {
  openapi: "3.0.3",
  info: {
    title: "API Guías",
    version: "2.4.0",
    description: "Servicios de creación y consulta de guías.",
  },
  servers: [{ url: "https://api.coordinadora.com/guias/v2" }],
  security: [{ bearerAuth: [] }],
  paths: {
    "/guias": {
      post: {
        tags: ["Guías"],
        summary: "Crear guía",
        requestBody: {
          content: {
            "application/json": {
              example: { peso_kg: 2.5 },
            },
          },
        },
        responses: {
          "201": {
            description: "Guía creada",
            content: {
              "application/json": {
                example: { guia: "7400123456", estado: "CREADA" },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
};

const setupDocsApiMocks = async (page: Page) => {
  let profile = {
    id: "900123456",
    name: "Logística Andina",
    email: "integraciones@cliente.com",
    status: "active",
    createdAt: "2026-10-10T00:00:00.000Z",
    updatedAt: "2026-10-10T00:00:00.000Z",
  };

  await page.route("**/docs-api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    if (path.endsWith("/me") && req.method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: profile }),
      });
      return;
    }

    if (path.endsWith("/me") && req.method() === "PATCH") {
      const body = JSON.parse(req.postData() ?? "{}") as {
        name?: string;
        email?: string;
      };
      profile = {
        ...profile,
        name: body.name ?? profile.name,
        email: body.email ?? profile.email,
        updatedAt: new Date().toISOString(),
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: profile }),
      });
      return;
    }

    if (path.endsWith("/apis") && req.method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: "api-guias",
              name: "API Guías",
              description: "Servicios de creación y consulta de guías.",
              version: "2.4.0",
              updatedAt: "2026-10-10T00:00:00.000Z",
              audiences: ["client:900123456"],
            },
          ],
        }),
      });
      return;
    }

    if (path.endsWith("/apis/api-guias/versions")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            { version: "2.4.0", updatedAt: "2026-10-20T00:00:00.000Z" },
          ],
        }),
      });
      return;
    }

    if (path.endsWith("/apis/api-guias/openapi")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_OPENAPI_SPEC),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: {} }),
    });
  });
};

test.describe("Puerta de clientes (/cliente)", () => {
  test("flujo completo: login → docs → visor → snippets → perfil → logout", async ({
    page,
  }) => {
    await setupDocsApiMocks(page);

    await page.goto("/cliente/login");
    await page.getByLabel("NIT o identificador de cliente").fill("900123456");
    await page.getByRole("button", { name: /Entrar \(dev\)/i }).click();

    await expect(page).toHaveURL(/\/cliente\/docs$/);
    await expect(page.getByText("API Guías")).toBeVisible();

    await page.getByRole("link", { name: /API Guías/i }).click();
    await expect(page).toHaveURL(/\/cliente\/docs\/api-guias/);
    await expect(
      page.getByRole("heading", { name: "API Guías" }),
    ).toBeVisible();

    await page.getByRole("tab", { name: "Python" }).click();
    await expect(
      page.getByRole("region", { name: "Código python" }),
    ).toContainText("import requests");

    await page
      .getByRole("link", { name: /Perfil de Logística Andina/i })
      .click();
    await expect(page).toHaveURL(/\/cliente\/perfil/);
    await expect(page.getByText("Activo")).toBeVisible();

    const nameInput = page.getByLabel(/^Nombre$/i);
    await nameInput.fill("Logística Andina Editada");
    await page.getByRole("button", { name: /Guardar cambios/i }).click();
    await expect(page.getByText("Perfil actualizado.")).toBeVisible();

    await page.getByRole("button", { name: /Cerrar sesión/i }).click();
    await expect(page).toHaveURL(/\/cliente\/login/);
  });

  test("preserva deep link returnTo al entrar sin sesión", async ({ page }) => {
    await setupDocsApiMocks(page);

    await page.goto("/cliente/docs/api-guias");
    await expect(page).toHaveURL(
      /\/cliente\/login\?returnTo=%2Fcliente%2Fdocs%2Fapi-guias/,
    );

    await page.getByLabel("NIT o identificador de cliente").fill("900123456");
    await page.getByRole("button", { name: /Entrar \(dev\)/i }).click();

    await expect(page).toHaveURL(/\/cliente\/docs\/api-guias$/);
    await expect(
      page.getByRole("heading", { name: "API Guías" }),
    ).toBeVisible();
  });

  test("muestra pantalla de reintento ante fallo del IdP y recupera al reintentar", async ({
    page,
  }) => {
    await setupDocsApiMocks(page);
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("e2e-idp-cleared")) {
        sessionStorage.setItem("cm-toolbox:e2e-idp-error", "1");
      }
    });

    await page.goto("/cliente/docs");
    await expect(
      page.getByRole("heading", { name: /No pudimos verificar tu acceso/i }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/cliente\/docs$/);

    await page.evaluate(() => {
      sessionStorage.setItem("e2e-idp-cleared", "1");
      sessionStorage.removeItem("cm-toolbox:e2e-idp-error");
      sessionStorage.setItem(
        "token_docs_cliente_dev",
        "dev-cliente-token:900123456",
      );
    });

    await page.getByRole("button", { name: /Reintentar/i }).click();
    await expect(page.getByText("API Guías")).toBeVisible();
  });
});
