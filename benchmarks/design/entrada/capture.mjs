#!/usr/bin/env node
// Captures and measures every screen of the example in 390 and 1440 px.
// Usage: node benchmarks/design/entrada/capture.mjs OUTPUT_DIR
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { failures, measure } from "../measure.mjs";
import { criarServidor } from "./server.mjs";
import { HOJE, TELAS } from "./telas.mjs";

const LARGURAS = { 390: 844, 1440: 900 };
// Answers the browser logs by itself when a case is refused on purpose.
const ESPERADO = /status of (401|409|410|500)|ERR_INTERNET_DISCONNECTED/;

const saida = process.argv[2];
if (!saida) throw Error("Uso: capture.mjs PASTA");
mkdirSync(saida, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PRUMO_CHROMIUM || undefined,
});

async function capturar({ tela, largura }) {
  const app = criarServidor();
  const context = await browser.newContext({
    viewport: { width: largura, height: LARGURAS[largura] },
    baseURL: await app.abrir(),
    locale: "pt-BR",
  });
  try {
    context.setDefaultTimeout(5_000);
    const page = await context.newPage();
    const helper = await context.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !ESPERADO.test(m.text()))
        erros.push(m.text());
    });
    await page.clock.setFixedTime(HOJE);
    await tela.antes?.(page);
    await page.goto("/", { waitUntil: "commit" });
    await tela.abrir(page, app);
    await page.evaluate(() => document.fonts.ready);
    // The window takes the height of the page, so that a fixed bar appears at
    // the end of the picture and not over the text. Measures use the real one.
    const altura = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({ width: largura, height: altura });
    await page.screenshot({
      path: join(saida, `${tela.nome}-${largura}.png`),
      animations: "disabled",
    });
    await page.setViewportSize({ width: largura, height: LARGURAS[largura] });
    await page.bringToFront();
    const medida = await measure(page, helper);
    // Behind an open dialog the page must be out of reach. It is listed apart.
    const dialogo = await page.evaluate(
      () => document.querySelector("dialog:modal")?.innerHTML,
    );
    if (dialogo !== undefined) {
      const limpo = (html) => html.replace(/ data-measure="\d+"/g, "");
      const fora = (html) => !limpo(dialogo).includes(limpo(html));
      medida.focus.atrasDoDialogo = medida.focus.unreached.filter(fora);
      medida.focus.unreached = medida.focus.unreached.filter((h) => !fora(h));
    }
    return { tela: tela.nome, largura, erros, ...medida };
  } finally {
    await context.close();
    await app.fechar();
  }
}

try {
  const fila = TELAS.flatMap((tela) =>
    Object.keys(LARGURAS).map((l) => ({ tela, largura: Number(l) })),
  );
  const resultados = [];
  const trabalhar = async () => {
    for (let item; (item = fila.shift());)
      resultados.push(await capturar(item));
  };
  await Promise.all([1, 2, 3, 4].map(trabalhar));
  resultados.sort(
    (a, b) => a.tela.localeCompare(b.tela) || a.largura - b.largura,
  );
  const falhas = resultados.reduce((n, r) => n + failures(r), 0);
  const erros = resultados.flatMap((r) => r.erros);
  writeFileSync(
    join(saida, "medidas.json"),
    JSON.stringify({ failures: falhas, results: resultados }, null, 2) + "\n",
  );
  for (const r of resultados) {
    const problemas = [
      ...r.contrast.failures.map((f) => "contraste " + f.element),
      ...r.targets.failures.map((f) => `alvo ${f.element} ${f.size}`),
      ...r.focus.failures.map((f) => "foco " + f),
      ...r.focus.unreached.map((f) => "sem Tab " + f),
      ...(r.contrast.unmeasured.length
        ? [`${r.contrast.unmeasured.length} textos sem medida`]
        : []),
      ...(r.overflow ? ["rolagem lateral"] : []),
      ...r.erros.map((e) => "console " + e),
    ];
    console.log(
      `${r.tela} ${r.largura}: ${problemas.length ? "\n  " + problemas.join("\n  ") : "ok"}`,
    );
  }
  console.log(`${resultados.length} capturas, ${falhas} falhas medidas`);
  if (falhas || erros.length) process.exitCode = 1;
} finally {
  await browser.close();
}
