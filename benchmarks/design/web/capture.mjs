#!/usr/bin/env node
// Captures and measures the two examples in every state and width.
// Usage: node benchmarks/design/web/capture.mjs OUTPUT_DIR
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { failures, measure, measureWeb, webFailures } from "../measure.mjs";
import { criarServidor } from "./server.mjs";

export const WIDTHS = { 360: 800, 768: 1024, 1440: 900, 1920: 1080 };

const answer = (url, reply) => (page) => page.route("**" + url, reply);
const never = () => new Promise(() => {});
const body = (json) => (route) => route.fulfill({ json });
const broken = (route) => route.fulfill({ status: 500, json: {} });
const filled = async (page) => {
  await page.getByText("Nara Lopes").first().waitFor();
};
const click = (page, role, name) => page.getByRole(role, { name }).click();

/** `prepare` runs before the page opens and `act` after. */
export const SCREENS = [
  { name: "landing-preenchido", path: "/landing/", isPublic: true },
  {
    name: "landing-carregando",
    path: "/landing/",
    isPublic: true,
    prepare: answer("/api/horarios", never),
  },
  {
    name: "landing-vazio",
    path: "/landing/",
    isPublic: true,
    prepare: answer("/api/horarios", body([])),
  },
  {
    name: "landing-erro",
    path: "/landing/",
    isPublic: true,
    prepare: answer("/api/horarios", broken),
    fails: true,
  },
  {
    name: "landing-campos-com-erro",
    path: "/landing/",
    isPublic: true,
    act: (page) => click(page, "button", "Agendar conserto"),
  },
  {
    name: "landing-agendado",
    path: "/landing/",
    isPublic: true,
    act: async (page) => {
      await page.getByText("14h", { exact: true }).first().click();
      await page.getByLabel("Seu nome").fill("Ana Souza");
      await page.getByLabel("Telefone com DDD").fill("(11) 5550-0199");
      await click(page, "button", "Agendar conserto");
      await page.getByText(/^Agendado para/).waitFor();
    },
  },
  { name: "painel-preenchido", path: "/painel/", act: filled },
  {
    name: "painel-carregando",
    path: "/painel/",
    prepare: answer("/api/ordens", never),
  },
  {
    name: "painel-vazio",
    path: "/painel/",
    prepare: answer(
      "/api/ordens",
      body({ atualizado: "2027-01-05T09:12", ordens: [] }),
    ),
  },
  {
    name: "painel-erro",
    path: "/painel/",
    prepare: answer("/api/ordens", broken),
    fails: true,
  },
  { name: "painel-quadro", path: "/painel/?ver=quadro", act: filled },
  { name: "painel-tabela", path: "/painel/?ver=tabela", act: filled },
];

const out = process.argv[2];
if (!out) throw Error("Uso: capture.mjs PASTA");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  // Native controls, such as the date field, follow the browser language.
  args: ["--lang=pt-BR"],
  // Lets a machine without the pinned browser use another one.
  executablePath: process.env.PRUMO_CHROMIUM || undefined,
});

async function run(screen, width) {
  const { name, path, isPublic = false, prepare, act, fails } = screen;
  // Booking changes the data, so each capture has its own server.
  const server = criarServidor();
  const context = await browser.newContext({
    viewport: { width, height: WIDTHS[width] },
    reducedMotion: "reduce",
    locale: "pt-BR",
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(5_000);
    const helper = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await prepare?.(page);
    await page.goto((await server.abrir()) + path);
    await page.evaluate(() => document.fonts.ready);
    if (!prepare && !act)
      await page.getByRole("radio", { name: "14h" }).first().waitFor();
    await act?.(page);
    if (fails) await page.getByText(/Não foi possível carregar/).waitFor();
    await page.screenshot({
      path: join(out, `${name}-${width}.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page.bringToFront();
    const web = await measureWeb(page, { isPublic });
    const visual = await measure(page, helper);
    // The browser itself logs the failed answer of the error state.
    const expected = fails ? /500/ : /^$/;
    return {
      name,
      width,
      errors: errors.filter((e) => !expected.test(e)),
      ...visual,
      web,
    };
  } finally {
    await context.close();
    await server.fechar();
  }
}

const count = (r) => failures(r) + webFailures(r.web) + r.errors.length;
try {
  const jobs = SCREENS.flatMap((screen) =>
    Object.keys(WIDTHS).map((width) => [screen, Number(width)]),
  );
  const results = Array(jobs.length);
  let next = 0;
  // A few at a time: screenshots compete for the same processor.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < jobs.length) {
        const i = next++;
        results[i] = await run(...jobs[i]);
      }
    }),
  );
  writeFileSync(
    join(out, "medidas.json"),
    JSON.stringify(
      { failures: results.reduce((n, r) => n + count(r), 0), results },
      null,
      2,
    ) + "\n",
  );
  for (const r of results)
    console.log(
      `${r.name} ${r.width}: ${count(r)} falhas` +
        ` (contraste ${r.contrast.failures.length}/${r.contrast.checked},` +
        ` alvo ${r.targets.failures.length}/${r.targets.checked},` +
        ` foco ${r.focus.failures.length + r.focus.unreached.length}/${r.focus.checked},` +
        ` linha ${r.web.lines.failures.length}/${r.web.lines.checked},` +
        ` página ${r.web.page.length}, só mouse ${r.web.mouseOnly.length},` +
        ` rolagem lateral ${r.overflow ? "sim" : "não"}, erros ${r.errors.length})`,
    );
} finally {
  await browser.close();
}
