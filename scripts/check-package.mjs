#!/usr/bin/env node
// Installs the archive in an empty folder and uses it as a person would.
// The PATH change goes to a throwaway registry key, never to the real one.
// Usage: node scripts/check-package.mjs [--out FILE]
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs, promisify } from "node:util";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const { values } = parseArgs({ options: { out: { type: "string" } } });
const run = promisify(execFile);
const repo = resolve(import.meta.dirname, "..");
const { name, version } = JSON.parse(
  readFileSync(join(repo, "package.json"), "utf8"),
);
const archive = join(repo, "release", `${name}-${version}.zip`);
const work = mkdtempSync(join(tmpdir(), "prumo-instalação "));
const home = join(work, `${name}-${version}`);
const project = join(work, "meu projeto");
const key = "Software\\PrumoPackageCheck" + process.pid;
const env = { ...process.env, PRUMO_PATH_KEY: key };
const reg = join(process.env.SystemRoot, "System32", "reg.exe");
const steps = [];
const step = async (title, action) => {
  const started = performance.now();
  const detail = await action();
  steps.push({
    step: title,
    ms: Math.round(performance.now() - started),
    ...(detail ? { detail } : {}),
  });
  console.log("ok  " + title + (detail ? " — " + detail : ""));
};
const script = async (file, ...args) =>
  (
    await run(
      "powershell.exe",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        join(home, "scripts", file),
        ...args,
      ],
      { env, cwd: home },
    )
  ).stdout;
const prumo = async (...args) =>
  JSON.parse(
    (
      await run(
        process.env.ComSpec,
        [
          "/d",
          "/s",
          "/c",
          `"${[join(home, "bin", "prumo.cmd"), ...args].map((a) => `"${a}"`).join(" ")}"`,
        ],
        { cwd: project, windowsVerbatimArguments: true },
      )
    ).stdout,
  );

try {
  mkdirSync(project);
  await run(reg, [
    "add",
    "HKCU\\" + key,
    "/v",
    "Path",
    "/t",
    "REG_EXPAND_SZ",
    "/d",
    "%USERPROFILE%\\outro",
    "/f",
  ]);
  const path = async () =>
    (await run(reg, ["query", "HKCU\\" + key, "/v", "Path"])).stdout;

  await step("arquivo confere com o sha256", () => {
    const hash = createHash("sha256")
      .update(readFileSync(archive))
      .digest("hex");
    assert.ok(readFileSync(archive + ".sha256", "utf8").startsWith(hash));
  });
  await step("extração", () =>
    run(join(process.env.SystemRoot, "System32", "tar.exe"), [
      "-xf",
      archive,
      "-C",
      work,
    ]).then(() => ""),
  );
  await step("install.ps1 -AddToUserPath", async () => {
    await script("install.ps1", "-AddToUserPath");
    const value = await path();
    assert.match(value, /%USERPROFILE%\\outro/);
    assert.match(value, /prumo-orchestrator/);
  });
  await step("doctor.ps1", async () => {
    await script("doctor.ps1");
  });
  await step("prumo init e configure all", async () => {
    await prumo("init");
    await prumo("configure", "all");
    for (const file of [".mcp.json", ".codex/config.toml", "CLAUDE.md"])
      assert.ok(existsSync(join(project, file)), file);
  });
  await step("servidor MCP pela configuração gerada", async () => {
    const { command, args } = JSON.parse(
      readFileSync(join(project, ".mcp.json"), "utf8"),
    ).mcpServers.prumo;
    const client = new Client({ name: "package-check", version: "1.0.0" });
    await client.connect(new StdioClientTransport({ command, args }));
    const { tools } = await client.listTools();
    const call = async (op, input = {}) => {
      const r = await client.callTool({
        name: op === "finish" ? "prumo-finish" : "prumo-build",
        arguments: { action: op, input },
      });
      assert.ok(!r.isError, r.content[0].text);
      return r.structuredContent.result;
    };
    await call("plan", { goal: "Criar página de contato" });
    const { assignments } = await call("build", { actor: "main" });
    writeFileSync(join(project, "contato.html"), "<h1>Contato</h1>");
    await call("report", {
      task: "T1",
      lease: assignments[0].lease,
      decision: "CREATE",
      reason: "Projeto vazio",
      evidence: [
        { criterion: "R1", file: "contato.html", observation: "Página criada" },
      ],
    });
    await call("review", { actor: "main", observation: "Página conferida" });
    assert.equal((await call("finish")).stage, "COMPLETED");
    await client.close();
    return `${tools.length} ferramentas, plano COMPLETED`;
  });
  await step("painel", async () => {
    const child = spawn(
      process.execPath,
      [
        join(home, "dist/apps/cli/index.js"),
        "dashboard",
        "--port",
        "0",
        "--root",
        project,
      ],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
    try {
      const url = await new Promise((ok, fail) => {
        let text = "";
        child.stdout.on("data", (d) => {
          text += d;
          const found = /http:\/\/127\.0\.0\.1:\d+/.exec(text);
          if (found) ok(found[0]);
        });
        child.once("exit", () => fail(Error("o painel encerrou: " + text)));
      });
      const page = await (await fetch(url)).text();
      assert.match(page, /<div id="root">/);
      const asset = /src="(.+?\.js)"/.exec(page)[1];
      assert.equal((await fetch(new URL(asset, url))).status, 200);
      const snapshot = await (await fetch(url + "/api/snapshot")).text();
      assert.match(snapshot, /COMPLETED/);
    } finally {
      child.kill();
    }
  });
  await step("persistência em novo processo", async () => {
    assert.equal((await prumo("status")).stage, "COMPLETED");
  });
  await step("uninstall do projeto preserva a memória", async () => {
    await script("uninstall.ps1", "-ProjectRoot", project, "-KeepLaunchers");
    assert.ok(!existsSync(join(project, ".mcp.json")));
    assert.ok(!existsSync(join(project, "CLAUDE.md")));
    assert.ok(existsSync(join(project, ".prumo/state.sqlite")));
    assert.ok(existsSync(join(project, "contato.html")));
  });
  await step("uninstall.ps1", async () => {
    await script("uninstall.ps1");
    assert.ok(!existsSync(join(home, "bin/prumo.cmd")));
    const value = await path();
    assert.match(value, /%USERPROFILE%\\outro/);
    assert.doesNotMatch(value, /prumo-orchestrator/);
  });
  if (values.out)
    writeFileSync(
      resolve(values.out),
      JSON.stringify({ version, node: process.version, steps }, null, 2) + "\n",
    );
} finally {
  await run(reg, ["delete", "HKCU\\" + key, "/f"]).catch(() => {});
  rmSync(work, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200,
  });
}
