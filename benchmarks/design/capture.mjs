#!/usr/bin/env node
// Captures and measures a sample screen in its four states and two widths.
// The page chooses the state from ?estado=.
// Usage: node benchmarks/design/capture.mjs PAGE.html OUTPUT_DIR
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { failures, measure } from "./measure.mjs";

export const STATES = ["carregando", "vazio", "erro", "preenchido"];
export const WIDTHS = { 1440: 900, 390: 844 };

const [file, out] = process.argv.slice(2);
if (!file || !out) throw Error("Uso: capture.mjs PAGINA.html PASTA");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  // Lets a machine without the pinned browser use another one.
  executablePath: process.env.PRUMO_CHROMIUM || undefined,
});
try {
  const jobs = STATES.flatMap((state) =>
    Object.entries(WIDTHS).map(([width, height]) => ({ state, width, height })),
  );
  const results = await Promise.all(
    jobs.map(async ({ state, width, height }) => {
      const context = await browser.newContext({
        viewport: { width: Number(width), height },
        offline: true,
      });
      const page = await context.newPage();
      const helper = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      const url = pathToFileURL(resolve(file));
      url.searchParams.set("estado", state);
      await page.goto(url.href);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(out, `${state}-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
      await page.bringToFront();
      const measured = await measure(page, helper);
      await context.close();
      return { state, width: Number(width), errors, ...measured };
    }),
  );
  const total = results.reduce((n, r) => n + failures(r), 0);
  writeFileSync(
    join(out, "medidas.json"),
    JSON.stringify({ failures: total, results }, null, 2) + "\n",
  );
  for (const r of results)
    console.log(
      `${r.state} ${r.width}: ${failures(r)} falhas` +
        ` (contraste ${r.contrast.failures.length}/${r.contrast.checked},` +
        ` alvo ${r.targets.failures.length}/${r.targets.checked},` +
        ` foco ${r.focus.failures.length + r.focus.unreached.length}/${r.targets.checked},` +
        ` sem medida ${r.contrast.unmeasured.length},` +
        ` rolagem lateral ${r.overflow ? "sim" : "não"}, erros ${r.errors.length})`,
    );
} finally {
  await browser.close();
}
