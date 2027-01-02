// Exercises the web rules of the design skills in the two example pages, with
// a real server. Performance is measured apart, by lighthouse.mjs.
import { expect, test as base, type Page } from "@playwright/test";
import { measureWeb, webFailures } from "../benchmarks/design/measure.mjs";
import { criarServidor } from "../benchmarks/design/web/server.mjs";

const test = base.extend<{ baseURL: string }>({
  baseURL: async ({}, use) => {
    const server = criarServidor();
    await use(await server.abrir());
    await server.fechar();
  },
  page: async ({ page }, use) => {
    page.setDefaultTimeout(5_000);
    await use(page);
  },
});

const main = (page: Page, name: string | RegExp) =>
  expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLInputElement;
    return el.labels?.[0]?.textContent ?? el.textContent ?? "";
  });
/** Presses Tab until the control with this text has the focus. */
async function tabTo(page: Page, text: string) {
  for (let i = 0; i < 40; i++) {
    if ((await focused(page)).trim() === text) return;
    await page.keyboard.press("Tab");
  }
  throw Error(`O Tab não chegou a "${text}"`);
}

for (const width of [360, 768, 1440, 1920])
  for (const [path, text, isPublic] of [
    ["/landing/", "16h", true],
    ["/painel/", "Nara Lopes", false],
    ["/painel/?ver=quadro", "Nara Lopes", false],
    ["/painel/?ver=tabela", "Nara Lopes", false],
  ] as const)
    test(`${path} em ${width} px: sem rolagem lateral e regras web`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.getByText(text).first().waitFor();
      const extra = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(extra).toBeLessThanOrEqual(0);
      const m = await measureWeb(page, { isPublic });
      expect(webFailures(m), JSON.stringify(m)).toBe(0);
    });

test("landing page: a ação principal aparece sem rolar", async ({ page }) => {
  for (const [width, height] of [
    [360, 800],
    [768, 1024],
    [1440, 900],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/landing/");
    await expect(
      page.getByRole("link", { name: "Agendar conserto" }),
    ).toBeInViewport({ ratio: 1 });
  }
});

test("landing page: do defeito ao agendamento só com o teclado", async ({
  page,
}) => {
  await page.goto("/landing/");
  await page.getByRole("radio", { name: "14h" }).first().waitFor();
  await tabTo(page, "Corrente");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#bilhete")).toContainText(
    /Marcha pulando: R\$\s55/,
  );
  await tabTo(page, "Agendar conserto");
  await page.keyboard.press("Enter");
  await expect(page.locator("#agendar")).toBeFocused();
  await tabTo(page, "11h");
  await page.keyboard.press("Space");
  await expect(page.locator("#resumo")).toHaveText(
    /^Terça, 5 de janeiro, às 11h\. Marcha pulando: R\$\s55\.$/,
  );
  await tabTo(page, "Seu nome");
  await page.keyboard.type("Ana Souza");
  await page.keyboard.press("Tab");
  await page.keyboard.type("11 5550-0199");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: /^Agendado para terça, 5 de janeiro/ }),
  ).toBeVisible();
  await expect(page.locator("#bilhete")).toContainText("Agendado: terça, 11h");
});

test("landing page: o desenho e a lista escolhem o mesmo defeito", async ({
  page,
}) => {
  await page.goto("/landing/");
  await page.locator('.spots [for="p-freio"]').click();
  await expect(page.getByRole("radio", { name: "Freio" })).toBeChecked();
  await expect(page.getByLabel("Defeito", { exact: true })).toHaveValue(
    "freio",
  );
  await page.getByLabel("Defeito", { exact: true }).selectOption("revisao");
  await expect(page.getByRole("radio", { name: "Freio" })).not.toBeChecked();
  await expect(page.locator("#bilhete")).toContainText("Revisão completa");
});

const fill = async (page: Page) => {
  await page.getByText("14h", { exact: true }).first().click();
  await page.getByLabel("Seu nome").fill("Ana Souza");
  await page.getByLabel("Telefone com DDD").fill("(11) 5550-0199");
};

test("landing page: campos com erro levam ao primeiro problema", async ({
  page,
}) => {
  await page.goto("/landing/");
  await page.getByRole("radio", { name: "14h" }).first().waitFor();
  await page.getByRole("button", { name: "Agendar conserto" }).click();
  await expect(page.getByText("Escolha um horário.")).toBeVisible();
  await expect(page.locator("#resumo")).toHaveText(
    "Confira: horário, nome e telefone.",
  );
  expect(await focused(page)).toBe("11h");
  await page.getByText("14h", { exact: true }).first().click();
  await page.getByLabel("Seu nome").fill("Ana");
  await page.getByLabel("Telefone com DDD").fill("123");
  await page.getByRole("button", { name: "Agendar conserto" }).click();
  const phone = page.getByLabel("Telefone com DDD");
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAccessibleDescription(/10 ou 11 números/);
});

test("landing page: falha ao agendar mantém os dados e permite tentar", async ({
  page,
}) => {
  await page.goto("/landing/");
  await fill(page);
  await page.route("**/api/agendamentos", (r) => r.abort());
  await page.getByRole("button", { name: "Agendar conserto" }).click();
  await expect(page.getByRole("alert")).toContainText("continuam aqui");
  await expect(page.getByLabel("Seu nome")).toHaveValue("Ana Souza");
  await page.unroute("**/api/agendamentos");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText(/^Agendado para/)).toBeVisible();
});

test("landing page: horário ocupado no meio do caminho pede outro", async ({
  page,
  request,
}) => {
  await page.goto("/landing/");
  await fill(page);
  const other = await request.post("/api/agendamentos", {
    data: {
      defeito: "pneu",
      dia: "2027-01-05",
      hora: "14h",
      nome: "Bia",
      telefone: "1155500100",
    },
  });
  expect(other.status()).toBe(201);
  await page.getByRole("button", { name: "Agendar conserto" }).click();
  await expect(page.getByRole("alert")).toContainText("14h acabou de ser");
  await expect(page.getByRole("radio", { name: "14h" }).first()).toBeDisabled();
  await expect(page.getByLabel("Seu nome")).toHaveValue("Ana Souza");
  await expect(page.locator("#resumo")).toHaveText("Escolha um horário acima.");
});

test("landing page: erro e falta de horários têm saída", async ({ page }) => {
  await page.route("**/api/horarios", (r) => r.abort());
  await page.goto("/landing/");
  await expect(page.getByText(/carregar os horários/)).toBeVisible();
  // Without times the form would ask for something impossible.
  await expect(page.getByLabel("Seu nome")).toBeHidden();
  await page.unroute("**/api/horarios");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByRole("radio", { name: "11h" }).first()).toBeFocused();
  await page.route("**/api/horarios", (r) => r.fulfill({ json: [] }));
  await page.reload();
  await expect(page.getByText(/Não há horário livre/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^Ligar para \(11\)/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ligar para agendar" }),
  ).toHaveAttribute("href", /^tel:/);
  await expect(page.locator("#envio")).toBeHidden();
});

test("painel: resolver, desfazer e mudar prazo só com o teclado", async ({
  page,
}) => {
  await page.goto("/painel/");
  await main(page, "3 bicicletas fora do prazo");
  await tabTo(page, "Marcar avisado");
  await page.keyboard.press("Enter");
  await main(page, "2 bicicletas fora do prazo");
  await expect(page.getByText("Dobrável azul: com cliente")).toBeVisible();
  expect(await focused(page)).toContain("Dobrável azul");
  await page.getByRole("button", { name: "Desfazer" }).focus();
  await page.keyboard.press("Enter");
  await main(page, "3 bicicletas fora do prazo");

  await page.getByRole("button", { name: /^Aro 29 preta/ }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("complementary", { name: "Ordem escolhida" }),
  ).toContainText("Marina Prado");
  await page.getByLabel("Novo prazo").fill("2027-01-06");
  await page.keyboard.press("Enter");
  await main(page, "2 bicicletas fora do prazo");
});

test("painel: em tela estreita o detalhe abre e fecha na própria linha", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/painel/");
  const row = page.getByRole("button", { name: /^Infantil aro 16/ });
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(row).toBeFocused();
  await expect(page.getByLabel("Novo prazo")).toBeVisible();
  await row.click();
  await expect(page.getByLabel("Novo prazo")).toBeHidden();
});

test("painel: falha ao salvar não muda a tela e permite tentar", async ({
  page,
}) => {
  await page.goto("/painel/");
  await main(page, "3 bicicletas fora do prazo");
  await page.route("**/api/ordens", (r) => r.abort());
  await page.getByRole("button", { name: /^Marcar avisado/ }).click();
  await expect(page.getByText(/Nada mudou/)).toBeVisible();
  await main(page, "3 bicicletas fora do prazo");
  await page.unroute("**/api/ordens");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await main(page, "2 bicicletas fora do prazo");
});

test("painel: as três visões começam pela mesma ordem", async ({ page }) => {
  for (const view of ["fila", "quadro", "tabela"]) {
    await page.goto(`/painel/?ver=${view}`);
    const first = page.locator("#ordens .button.main");
    await expect(first).toHaveCount(1);
    await expect(first).toHaveAccessibleName(/Dobrável azul, Davi Rocha$/);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  for (const view of ["fila", "quadro"]) {
    await page.goto(`/painel/?ver=${view}`);
    await expect(
      page.getByRole("link", { name: /^Ligar para Davi/ }),
    ).toBeVisible();
  }
  // In a phone the whole step fits beside the name of the bicycle.
  await page.goto("/painel/?ver=tabela");
  const step = page.getByRole("button", { name: /^Marcar avisado/ });
  await expect(step).toBeInViewport({ ratio: 1 });
  const [button, area] = [
    await step.boundingBox(),
    await page.getByRole("region", { name: /^Tabela/ }).boundingBox(),
  ];
  expect(button!.x + button!.width).toBeLessThanOrEqual(area!.x + area!.width);
});

test("painel: a coluna fixa da tabela não cobre o botão com foco", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/painel/?ver=tabela");
  const table = page.getByRole("region", { name: /^Tabela de ordens/ });
  await table.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await table.focus();
  await page.keyboard.press("Tab");
  const [button, column] = await Promise.all([
    table.getByRole("button").first().boundingBox(),
    table.getByRole("rowheader").first().boundingBox(),
  ]);
  await expect(table.getByRole("button").first()).toBeFocused();
  expect(button!.x).toBeGreaterThanOrEqual(column!.x + column!.width);
});

test("painel: filtro e visão ficam no endereço", async ({ page }) => {
  await page.goto("/painel/");
  await page.getByRole("button", { name: /saem hoje/ }).click();
  await page.getByText("Tabela", { exact: true }).click();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Tabela" })).toBeChecked();
  await expect(page.getByRole("row")).toHaveCount(3);
});

test("painel: carregando, vazio e erro com nova tentativa", async ({
  page,
}) => {
  await page.route("**/api/ordens", (r) => r.fulfill({ status: 500 }));
  await page.goto("/painel/");
  await expect(page.getByRole("alert")).toContainText("Não foi possível");
  let release = () => {};
  const held = new Promise<void>((ok) => (release = ok));
  await page.unroute("**/api/ordens");
  await page.route("**/api/ordens", async (r) => {
    await held;
    await r.fulfill({ json: { atualizado: "2027-01-05T09:12", ordens: [] } });
  });
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText("Carregando as ordens…")).toBeVisible();
  release();
  await expect(page.getByText(/Nenhuma bicicleta na oficina/)).toBeVisible();
  await expect(page.locator("#conteudo")).toBeFocused();
});
