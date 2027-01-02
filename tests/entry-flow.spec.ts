// Exercises the entry-flow rules of the frontend-design skill in the example
// app, with a real server, a real offline browser and a real restart.
import { expect, test as base, type Page } from "@playwright/test";
import { criarServidor } from "../benchmarks/design/entrada/server.mjs";
import {
  EMAIL,
  HOJE,
  SENHA,
  contaDeOutroAparelho,
  passos,
} from "../benchmarks/design/entrada/telas.mjs";

type Server = ReturnType<typeof criarServidor>;
const test = base.extend<{ server: Server; baseURL: string }>({
  server: async ({}, use) => {
    const server = criarServidor();
    await use(server);
    await server.fechar();
  },
  baseURL: async ({ server }, use) => use(await server.abrir()),
  viewport: { width: 390, height: 844 },
  page: async ({ page }, use) => {
    page.setDefaultTimeout(5_000);
    await page.clock.setFixedTime(HOJE);
    await use(page);
  },
});

const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
/** Everything the device keeps, as text. */
const kept = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]),
  );
const signOut = (page: Page) => page.context().clearCookies();
const PLAN = "Hoje, confira a samambaia";

test("e-mail já usado: oferece entrar e não perde as respostas", async ({
  page,
}) => {
  await contaDeOutroAparelho(page);
  await page.goto("/");
  await passos.conta(page);
  await passos.preencher(page, { email: " ANA@exemplo.com", aceite: true });
  await press(page, "Criar conta");

  const email = page.getByLabel("E-mail");
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(/Este e-mail já tem conta/);

  await press(page, "Entrar com este e-mail");
  await heading(page, "Entre na sua conta");
  await expect(email).toHaveValue("ANA@exemplo.com");
  await expect(page.locator("#senha")).toHaveValue("");
  await page.locator("#senha").fill(SENHA);
  await press(page, "Entrar");

  // The account had no plan, so it receives the answers just given.
  await heading(page, PLAN);
  await page.reload();
  await heading(page, PLAN);
  await expect(page.getByText(EMAIL)).toBeVisible();
});

test("conta que já tem plano: a pessoa escolhe entre os dois", async ({
  page,
}) => {
  const plan = { plantas: ["orquidea"], luz: "sol", dia: null };
  await contaDeOutroAparelho(page, plan);
  await page.goto("/");
  await passos.conta(page);
  await press(page, "Já tenho conta");
  await passos.preencher(page);
  await press(page, "Entrar");
  await heading(page, "Hoje, confira a orquídea");
  await press(page, "Trocar pelo deste aparelho");
  await heading(page, PLAN);
  await page.reload();
  await heading(page, PLAN);
  await expect(page.getByText("Neste aparelho há outro")).toHaveCount(0);
});

test("senha errada: mantém o e-mail, limpa a senha e deixa tentar", async ({
  page,
}) => {
  await contaDeOutroAparelho(page);
  await page.goto("/");
  await passos.entrar(page);
  await passos.preencher(page, { senha: "errada-123" });
  await press(page, "Entrar");

  const password = page.locator("#senha");
  const message = /E-mail ou senha não conferem/;
  await expect(password).toHaveAccessibleDescription(message);
  await expect(password).toBeFocused();
  await expect(password).toHaveValue("");
  await expect(page.getByLabel("E-mail")).toHaveValue(EMAIL);
  await expect(
    page.getByRole("button", { name: "Esqueci a senha" }),
  ).toBeVisible();

  // An unknown e-mail gets the same answer.
  await passos.preencher(page, { email: "outra@exemplo.com" });
  await press(page, "Entrar");
  await expect(password).toHaveAccessibleDescription(message);

  await passos.preencher(page);
  await press(page, "Entrar");
  await heading(page, "Você ainda não tem um plano");
});

test("esqueci a senha: link cria outra senha e vale uma vez", async ({
  page,
  server,
}) => {
  await contaDeOutroAparelho(page);
  await page.goto("/");
  await passos.entrar(page);
  await page.getByLabel("E-mail").fill("outra@exemplo.com");
  await press(page, "Esqueci a senha");
  await expect(page.getByLabel("E-mail")).toHaveValue("outra@exemplo.com");
  await press(page, "Enviar link");
  // Same screen with or without an account; no message for who has none.
  await heading(page, "Confira o seu e-mail");
  expect(server.enviados).toEqual([]);

  await press(page, "Enviar de novo");
  await expect(page.getByRole("alert")).toContainText("Enviamos outro link");
  await press(page, "Usar outro e-mail");
  await page.getByLabel("E-mail").fill(EMAIL);
  await press(page, "Enviar link");
  await heading(page, "Confira o seu e-mail");
  expect(server.enviados).toHaveLength(1);

  const { link } = server.enviados[0]!;
  await page.goto(link);
  await heading(page, "Crie uma senha nova");
  expect(page.url()).not.toContain("redefinir");
  await page.locator("#senha").fill("curta");
  await press(page, "Salvar e entrar");
  await expect(page.locator("#senha")).toHaveAccessibleDescription(
    /precisa de 8 caracteres/,
  );
  await page.locator("#senha").fill("outra-senha-boa");
  await press(page, "Salvar e entrar");
  await expect(page.getByText(EMAIL)).toBeVisible();

  const login = (senha: string) =>
    page.context().request.post("/api/entrar", {
      data: { email: EMAIL, senha },
    });
  expect((await login(SENHA)).status()).toBe(401);
  expect((await login("outra-senha-boa")).status()).toBe(200);

  await signOut(page);
  await page.goto(link);
  await page.locator("#senha").fill("mais-uma-senha");
  await press(page, "Salvar e entrar");
  await heading(page, "Este link não vale mais");
  await press(page, "Pedir outro link");
  await heading(page, "Receba um link para criar outra senha");
});

test("sem internet: responde, avisa, mantém o formulário e tenta de novo", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await context.setOffline(true);
  await passos.conta(page);
  await passos.preencher(page, { aceite: true });
  await press(page, "Criar conta");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Sem internet. Suas respostas estão");
  await expect(page.getByLabel("E-mail")).toHaveValue(EMAIL);
  await expect(page.locator("#senha")).toHaveValue(SENHA);
  await expect(page.getByRole("checkbox")).toBeChecked();

  await press(page, "Tentar de novo");
  await expect(alert).toContainText("Sem internet.");
  await context.setOffline(false);
  await expect(alert).toContainText("A internet voltou");
  await press(page, "Tentar de novo");
  await heading(page, PLAN);
  await expect(page.getByText(EMAIL)).toBeVisible();
});

test("servidor com falha não é tratado como falta de internet", async ({
  page,
}) => {
  await page.route("**/api/entrar", (r) => r.fulfill({ status: 500 }));
  await page.goto("/");
  await passos.entrar(page);
  await passos.preencher(page);
  await press(page, "Entrar");
  await expect(page.getByRole("alert")).toContainText(
    "Não deu para falar com o servidor",
  );
});

test("app fechado no meio: volta à mesma tela e nunca grava a senha", async ({
  page,
  browser,
  baseURL,
}) => {
  // Every write counts, even one that is replaced or removed later.
  const writes: string[] = [];
  await page.exposeFunction("seen", (text: string) => writes.push(text));
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      void (window as unknown as { seen(t: string): void }).seen(key + value);
      setItem.call(this, key, value);
    };
  });
  await page.route("**/api/conta", (r) => r.fulfill({ status: 500 }));
  await page.goto("/");
  await passos.conta(page);
  await passos.preencher(page, { aceite: true });
  await press(page, "Criar conta");
  await expect(page.getByRole("alert")).toContainText("servidor");
  await press(page, "Voltar");
  await heading(page, PLAN);
  await press(page, "Criar conta e guardar");
  await heading(page, "Crie a conta para guardar o plano");
  const all = writes.join() + (await kept(page));
  expect(all).toContain("samambaia");
  expect(all).not.toContain(SENHA);
  expect(all).not.toContain(EMAIL);

  // Only what was written to disk survives: another context, no history.
  const reopen = async (from: Page) => {
    const storageState = await from.context().storageState();
    const next = await browser.newContext({ storageState, baseURL });
    const opened = await next.newPage();
    opened.setDefaultTimeout(5_000);
    await opened.clock.setFixedTime(HOJE);
    await opened.goto("/");
    return opened;
  };
  const again = await reopen(page);
  await heading(again, "Crie a conta para guardar o plano");
  await expect(again.getByText("Você voltou para onde parou.")).toBeVisible();
  await expect(again.locator("#senha")).toHaveValue("");
  await press(again, "Voltar");
  await heading(again, PLAN);
  await press(again, "Voltar");
  await expect(again.getByLabel("Quarta")).toBeChecked();

  // A choice counts even if the app closes before "Continuar".
  await again.getByLabel("Sexta").check();
  const third = await reopen(again);
  await expect(third.getByLabel("Sexta")).toBeChecked();
  await press(third, "Recomeçar");
  await heading(third, "Saiba o dia certo de regar cada planta");
  expect(await kept(third)).not.toContain("samambaia");
  await again.context().close();
  await third.context().close();
});

test("memória do aparelho corrompida não impede de começar", async ({
  page,
}) => {
  await page.goto("/");
  for (const value of ["{", '{"tela":"plano","respostas":{"plantas":3}}']) {
    await page.evaluate((v) => localStorage.setItem("rega:entrada", v), value);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /Saiba o dia certo|Quais plantas/,
    );
  }
});

test("perguntas: uma por tela, progresso, voltar, mudar e pular", async ({
  page,
}) => {
  await page.goto("/");
  await passos.comecar(page);
  await expect(page.getByRole("group")).toHaveCount(1);
  await expect(page.getByText("1 de 3")).toBeVisible();
  await press(page, "Continuar");
  await expect(page.getByRole("alert")).toHaveText(
    "Marque ao menos uma planta.",
  );
  await page.getByLabel("Jiboia").check();
  await press(page, "Continuar");
  await expect(page.getByText("2 de 3")).toBeVisible();
  await page.getByLabel("Claridade").check();
  await press(page, "Continuar");
  await expect(page.getByText("3 de 3")).toBeVisible();

  // The button and the phone's own back gesture keep the answers.
  await press(page, "Voltar");
  await expect(page.getByLabel("Claridade")).toBeChecked();
  await page.goBack();
  await expect(page.getByLabel("Jiboia")).toBeChecked();
  await press(page, "Continuar");
  await press(page, "Continuar");
  await press(page, "Pular");
  await heading(page, "Hoje, confira a jiboia");
  await expect(page.getByText("Qualquer dia")).toBeVisible();
  // Nobody was asked about the last watering, so the plan is not an order.
  await expect(page.getByText(/Regue se a terra estiver seca/)).toBeVisible();

  await page.getByRole("button", { name: "Mudar luz" }).click();
  await page.getByLabel("Pouca luz").check();
  await press(page, "Continuar");
  await heading(page, "Hoje, confira a jiboia");
  await expect(page.getByText("a cada 10 dias")).toBeVisible();
});

test("pergunta que não muda o plano não aparece", async ({ page }) => {
  await page.goto("/");
  await passos.comecar(page);
  await page.getByLabel("Manjericão").check();
  await expect(page.getByText("1 de 2")).toBeVisible();
  await press(page, "Continuar");
  await page.getByLabel("Claridade").check();
  await press(page, "Continuar");
  await heading(page, "Hoje, confira o manjericão");
  await expect(page.getByText("Melhor dia")).toHaveCount(0);
});

test("conta: depois do plano, com o mínimo de dados e aceite obrigatório", async ({
  page,
}) => {
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/conta")) calls++;
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Já tenho conta" }),
  ).toBeVisible();
  await passos.plano(page);
  await heading(page, PLAN);
  await press(page, "Criar conta e guardar");
  await expect(page.locator("form input")).toHaveCount(3);
  const consent = page.getByRole("checkbox");
  await expect(consent).not.toBeChecked();
  await passos.preencher(page);
  await press(page, "Criar conta");
  await expect(consent).toBeFocused();
  await expect(consent).toHaveAccessibleDescription(
    /aceite a política de privacidade/,
  );
  expect(calls).toBe(0);

  await press(page, "Ler a política");
  await expect(page.getByRole("dialog")).toContainText("O que guardamos");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Ler a política" }),
  ).toBeFocused();
  await expect(page.locator("#senha")).toHaveValue(SENHA);

  const refused = await page.context().request.post("/api/conta", {
    data: { email: EMAIL, senha: SENHA },
  });
  expect(refused.status()).toBe(400);
});

test("sem conta o plano continua no aparelho", async ({ page }) => {
  await page.goto("/");
  await passos.plano(page);
  await press(page, "Continuar sem conta");
  await expect(
    page.getByText("Seu plano está só neste aparelho."),
  ).toBeVisible();
  await page.goto("/");
  await heading(page, PLAN);
});

test("quem tem conta muda uma resposta e o plano é salvo", async ({ page }) => {
  await page.goto("/");
  await passos.criar(page);
  await page.getByRole("button", { name: "Mudar luz" }).click();
  await page.getByRole("radio", { name: /^Sol direto/ }).check();
  await press(page, "Continuar");
  await expect(page.getByText("a cada 2 dias")).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText("a cada 2 dias")).toBeVisible();
  await expect(page.getByText(EMAIL)).toBeVisible();
});

test("depois de entrar, voltar não reabre as perguntas", async ({ page }) => {
  await page.goto("/");
  await passos.criar(page);
  for (let i = 0; i < 3; i++) {
    await page.goBack();
    await heading(page, PLAN);
  }
  await press(page, "Sair");
  await heading(page, "Saiba o dia certo de regar cada planta");
});

test("sair da tela durante o envio não quebra a tela seguinte", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await contaDeOutroAparelho(page);
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/api/conta", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await passos.conta(page);
  await passos.preencher(page, { aceite: true });
  await press(page, "Criar conta");
  await press(page, "Voltar");
  await expect(
    page.getByRole("button", { name: "Continuar sem conta" }),
  ).toBeVisible();
  const refused = page.waitForResponse("**/api/conta");
  release();
  await (await refused).finished();
  await press(page, "Criar conta e guardar");
  await heading(page, "Crie a conta para guardar o plano");
  expect(errors).toEqual([]);
});

test("sair da conta não deixa o plano dela no aparelho", async ({ page }) => {
  await page.goto("/");
  await passos.criar(page);
  await page.getByRole("button", { name: "Mudar luz" }).click();
  await press(page, "Voltar");
  await press(page, "Sair");
  await heading(page, "Saiba o dia certo de regar cada planta");
  expect(await kept(page)).not.toContain("samambaia");
});

test("sessão vencida pede para entrar e não perde a mudança", async ({
  page,
}) => {
  await page.goto("/");
  await passos.criar(page);
  await signOut(page);
  await page.getByRole("button", { name: "Mudar luz" }).click();
  await page.getByRole("radio", { name: /^Sol direto/ }).check();
  await press(page, "Continuar");
  await heading(page, "Entre na sua conta");
  await expect(page.getByRole("alert")).toContainText("Sua sessão terminou");
  await passos.preencher(page);
  await press(page, "Entrar");
  await press(page, "Trocar pelo deste aparelho");
  await expect(page.getByText("a cada 2 dias")).toBeVisible();
});

test("link de senha: outro pedido não sobrevive à troca nem aceita Host alheio", async ({
  page,
  server,
  baseURL,
}) => {
  await contaDeOutroAparelho(page);
  const api = page.context().request;
  const headers = { host: "mal.exemplo" };
  const data = { email: EMAIL };
  await api.post("/api/senha", { data, headers });
  await api.post("/api/senha", { data });
  const links = server.enviados.map((m) => new URL(m.link));
  expect(links.map((l) => l.origin)).toEqual([baseURL, baseURL]);
  const reset = async (link: URL) => {
    const chave = link.searchParams.get("redefinir");
    const senha = "outra-senha-boa";
    const r = await api.post("/api/redefinir", { data: { chave, senha } });
    return r.status();
  };
  expect(await reset(links[1]!)).toBe(200);
  expect(await reset(links[0]!)).toBe(410);
});

test("servidor fora do ar na abertura: avisa e deixa começar", async ({
  page,
}) => {
  await page.route("**/api/eu", (r) => r.fulfill({ status: 500 }));
  await page.goto("/");
  await expect(
    page.getByText("Não deu para falar com o servidor."),
  ).toBeVisible();
  await passos.plano(page);
  await heading(page, PLAN);
});

test("o caminho principal funciona só com o teclado", async ({ page }) => {
  const tabTo = async (name: string) => {
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press("Tab");
      const focused = page.locator(":focus");
      const label = await focused.evaluate((e) =>
        (
          (e as HTMLInputElement).labels?.[0]?.innerText ??
          (e as HTMLElement).innerText
        ).trim(),
      );
      if (label.startsWith(name)) return;
    }
    throw Error("Tab não alcança " + name);
  };
  const title = page.getByRole("heading", { level: 1 });
  await page.goto("/");
  await expect(title).toBeVisible();
  await tabTo("Montar meu plano");
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
  await tabTo("Samambaia");
  await page.keyboard.press("Space");
  await tabTo("Continuar");
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Quanta luz elas recebem?");
  await expect(title).toBeFocused();
  await tabTo("Sol direto");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByLabel("Claridade")).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(title).toHaveText(PLAN);
  await tabTo("Criar conta e guardar");
  await page.keyboard.press("Enter");
  await tabTo("E-mail");
  await page.keyboard.type(EMAIL);
  await tabTo("Crie uma senha");
  await page.keyboard.type(SENHA);
  await tabTo("Li e aceito");
  await page.keyboard.press("Space");
  await tabTo("Criar conta");
  await page.keyboard.press("Enter");
  await expect(page.getByText(EMAIL)).toBeVisible();
  await expect(title).toBeFocused();
});
