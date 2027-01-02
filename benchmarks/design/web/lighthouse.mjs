#!/usr/bin/env node
// Laboratory test of the two examples: 5 runs for each page and device, one at
// a time, and the median of each measure. Lighthouse is not a dependency of the
// project: npx downloads the version below (about 95 MB) on the first run.
// Usage: node benchmarks/design/web/lighthouse.mjs OUTPUT.json
import { exec } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { criarServidor } from "./server.mjs";

const VERSION = "13.9.1";
const RUNS = 5;
const GOALS = { lcpMs: 2500, cls: 0.1 };
const AUDITS = {
  lcpMs: "largest-contentful-paint",
  cls: "cumulative-layout-shift",
  tbtMs: "total-blocking-time",
};

const out = process.argv[2];
if (!out) throw Error("Uso: lighthouse.mjs SAIDA.json");
const median = (values) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
const folder = mkdtempSync(join(tmpdir(), "prumo-lighthouse-"));
const server = criarServidor();

async function once(url, device, categories) {
  const file = join(folder, "report.json");
  const sandbox = process.getuid?.() === 0 ? " --no-sandbox" : "";
  await promisify(exec)(
    [
      "npx",
      "--yes",
      `lighthouse@${VERSION}`,
      url,
      "--quiet",
      "--output=json",
      `"--output-path=${file}"`,
      `--only-categories=${categories.join(",")}`,
      `--chrome-flags="--headless${sandbox}"`,
      ...(device === "desktop" ? ["--preset=desktop"] : []),
    ].join(" "),
    {
      timeout: 120_000,
      env: {
        ...process.env,
        CHROME_PATH: process.env.PRUMO_CHROMIUM || chromium.executablePath(),
      },
    },
  );
  const report = JSON.parse(readFileSync(file, "utf8"));
  if (report.runtimeError) throw Error(report.runtimeError.message);
  return report;
}

try {
  const origin = await server.abrir();
  const results = [];
  for (const [page, categories] of [
    ["landing", ["performance", "accessibility", "best-practices", "seo"]],
    // An internal page asks not to be indexed, so SEO does not apply.
    ["painel", ["performance", "accessibility", "best-practices"]],
  ])
    for (const device of ["celular", "desktop"]) {
      const reports = [];
      for (let i = 0; i < RUNS; i++)
        reports.push(await once(`${origin}/${page}/`, device, categories));
      const runs = reports.map((r) =>
        Object.fromEntries(
          Object.entries(AUDITS).map(([key, id]) => [
            key,
            Math.round(r.audits[id].numericValue * 1000) / 1000,
          ]),
        ),
      );
      const medians = Object.fromEntries(
        Object.keys(AUDITS).map((key) => [
          key,
          median(runs.map((r) => r[key])),
        ]),
      );
      const scores = Object.fromEntries(
        categories.map((c) => [
          c,
          median(reports.map((r) => Math.round(r.categories[c].score * 100))),
        ]),
      );
      const failed = new Set(
        reports.flatMap((r) =>
          Object.values(r.categories)
            .flatMap((c) => c.auditRefs)
            .filter((a) => a.weight > 0 && r.audits[a.id].score === 0)
            .map((a) => a.id),
        ),
      );
      const passed = Object.keys(GOALS).every((k) => medians[k] <= GOALS[k]);
      results.push({
        page,
        device,
        passed,
        medians,
        scores,
        failed: [...failed],
        runs,
        throttling: reports[0].configSettings.throttling,
      });
      console.log(
        `${page} ${device}: ${passed ? "passou" : "falhou"}, LCP ${medians.lcpMs} ms,` +
          ` CLS ${medians.cls}, TBT ${medians.tbtMs} ms, notas ${JSON.stringify(scores)}` +
          (failed.size ? `, reprovados: ${[...failed].join(", ")}` : ""),
      );
    }
  writeFileSync(
    out,
    JSON.stringify(
      {
        kind: "laboratório",
        lighthouse: VERSION,
        runs: RUNS,
        goals: GOALS,
        inp: "não medido: exige dados de usuários reais",
        results,
      },
      null,
      2,
    ) + "\n",
  );
  if (results.some((r) => !r.passed)) process.exitCode = 1;
} finally {
  await server.fechar();
  rmSync(folder, { recursive: true, force: true });
}
