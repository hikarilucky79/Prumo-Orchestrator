#!/usr/bin/env node
// Reproducible benchmarks. Usage:
//   node benchmarks/run.mjs [--dist DIR] [--out FILE] [--sizes small,medium,large]
// Sections run one after another so that they never compete for the CPU.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createFixture, SIZES } from "./fixture.mjs";

const { values } = parseArgs({
  options: {
    dist: { type: "string", default: "dist" },
    out: { type: "string" },
    sizes: { type: "string", default: "small,medium,large" },
  },
});
const dist = resolve(values.dist);
const cli = join(dist, "apps/cli/index.js");
const worker = fileURLToPath(new URL("./worker.mjs", import.meta.url));
const round = (n) => Math.round(n * 10) / 10;
const stats = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return {
    median: round(s[Math.floor(s.length / 2)]),
    min: round(s[0]),
    max: round(s.at(-1)),
    n: s.length,
  };
};
function timeCli(args, n = 9) {
  const times = [];
  for (let i = 0; i <= n; i++) {
    const t = performance.now();
    const r = spawnSync(process.execPath, [cli, ...args], { stdio: "ignore" });
    if (r.status !== 0) throw Error("CLI falhou: " + args.join(" "));
    if (i) times.push(performance.now() - t); // first run warms the file cache
  }
  return stats(times);
}
function timeMcp(root) {
  return new Promise((done, fail) => {
    const t = performance.now();
    const p = spawn(process.execPath, [cli, "mcp", "--root", root], {
      stdio: ["pipe", "pipe", "ignore"],
    });
    let buf = "";
    const send = (m) =>
      p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
    let ready = 0;
    p.on("error", fail);
    p.stdout.on("data", (d) => {
      buf += d;
      for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) {
        const msg = JSON.parse(buf.slice(0, i));
        if (msg.id === 1) {
          ready = performance.now() - t;
          send({ method: "notifications/initialized" });
          send({ id: 2, method: "tools/list" });
        } else if (msg.id === 2) {
          p.kill();
          done({ ready, toolsChars: JSON.stringify(msg.result).length });
        }
      }
    });
    send({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "bench", version: "1" },
      },
    });
  });
}
const temp = [];
const dir = () => {
  const d = mkdtempSync(join(tmpdir(), "prumo-bench-"));
  temp.push(d);
  return d;
};
const report = {
  at: new Date().toISOString(),
  node: process.version,
  cpu: cpus()[0].model.trim(),
  cores: cpus().length,
  memoryGb: Math.round(totalmem() / 2 ** 30),
  startup: {},
  sizes: {},
};
try {
  const small = dir();
  createFixture(small, SIZES.small);
  spawnSync(process.execPath, [cli, "init", "--root", small]);
  report.startup.nodeBare = (() => {
    const list = [];
    for (let i = 0; i < 9; i++) {
      const t = performance.now();
      spawnSync(process.execPath, ["-e", "0"]);
      list.push(performance.now() - t);
    }
    return stats(list);
  })();
  report.startup.cliHelp = timeCli(["help"]);
  report.startup.cliStatus = timeCli(["status", "--root", small]);
  const mcp = [];
  for (let i = 0; i < 8; i++) mcp.push(await timeMcp(small));
  report.startup.mcpInitialize = stats(mcp.slice(1).map((m) => m.ready));
  report.startup.mcpToolsListChars = mcp[0].toolsChars;
  for (const size of values.sizes.split(",")) {
    const root = dir();
    createFixture(root, SIZES[size]);
    const r = spawnSync(process.execPath, ["--expose-gc", worker, dist, root], {
      encoding: "utf8",
      maxBuffer: 1e8,
    });
    if (r.status !== 0) throw Error(r.stderr || r.stdout);
    report.sizes[size] = {
      files: SIZES[size],
      ...JSON.parse(r.stdout.trim().split("\n").at(-1)),
    };
  }
} finally {
  for (const d of temp) rmSync(d, { recursive: true, force: true });
}
const text = JSON.stringify(report, null, 2) + "\n";
if (values.out) writeFileSync(values.out, text);
console.log(text);
