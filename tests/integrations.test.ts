import { test, expect, afterEach } from "vitest";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  readdirSync,
  mkdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  compatibilityMatrix,
  detectEnvironment,
  adapterBundle,
  getPromptTemplate,
} from "../adapters/capabilities.js";

const dirs: string[] = [];
function temp() {
  const dir = mkdtempSync(join(tmpdir(), "prumo int "));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function runPs(scriptRel: string, args: string[]) {
  const scriptPath = resolve(scriptRel);
  return promisify(execFile)(
    "powershell",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath, ...args],
    { windowsHide: true },
  );
}

test("compatibilityMatrix exposes 5 honest entries with differentiated support levels", () => {
  const matrix = compatibilityMatrix();
  expect(matrix.map((r) => r.host)).toEqual([
    "codex",
    "claude-code",
    "antigravity",
    "chatgpt",
    "mcp",
  ]);
  const levels = new Set<string>();
  for (const row of matrix) {
    levels.add(row.overall);
    for (const cap of Object.values(row.capabilities)) {
      levels.add(cap.level);
      expect([
        "implemented",
        "tested",
        "experimental",
        "unsupported",
      ]).toContain(cap.level);
    }
  }
  expect(levels.has("implemented")).toBe(true);
  expect(levels.has("tested")).toBe(true);
  expect(levels.has("experimental")).toBe(true);
  expect(levels.has("unsupported")).toBe(true);

  const chatgpt = matrix.find((r) => r.host === "chatgpt");
  expect(chatgpt?.overall).toBe("experimental");
  const mcp = matrix.find((r) => r.host === "mcp");
  expect(mcp?.overall).toBe("tested");
});

test("detectEnvironment inspects local tooling non-destructively", () => {
  const env = detectEnvironment();
  expect(env.node.version).toMatch(/^v\d+/);
  expect(typeof env.node.supported).toBe("boolean");
  expect(env.os.platform).toBeTruthy();
  expect(typeof env.pnpm.available).toBe("boolean");
  expect(typeof env.git.available).toBe("boolean");
  expect(typeof env.clients.codex.available).toBe("boolean");
  expect(typeof env.clients.claude.available).toBe("boolean");
  expect(Date.parse(env.checkedAt)).not.toBeNaN();
});

test("adapterBundle produces host bundles and getPromptTemplate interpolates variables", () => {
  const hosts = ["codex", "claude-code", "antigravity", "chatgpt"] as const;
  for (const host of hosts) {
    const bundle = adapterBundle(host, "dist/apps/cli/index.js", "demo-root");
    expect(bundle.host).toBe(host);
    expect(bundle.files.length).toBeGreaterThan(0);
    expect(bundle.prompts.build.id).toBe("prumo_build");
    expect(bundle.prompts.finish.id).toBe("prumo_finish");
    expect(bundle.notes.length).toBeGreaterThan(0);
  }
  expect(() => adapterBundle("unknown", "cli.js", "root")).toThrow();

  const build = getPromptTemplate("build", {
    goal: "Criar módulo de pagamento",
    root: "C:\\proj",
  });
  expect(build.id).toBe("prumo_build");
  expect(build.steps.length).toBeGreaterThanOrEqual(10);
  expect(build.text).toContain("Criar módulo de pagamento");
  expect(build.text).toContain("C:\\proj");

  const finish = getPromptTemplate("finish", {
    goal: "Finalizar módulo de pagamento",
    root: "C:\\proj",
  });
  expect(finish.id).toBe("prumo_finish");
  expect(finish.steps.length).toBeGreaterThanOrEqual(8);
  expect(finish.text).toContain("Finalizar módulo de pagamento");
});

test("PowerShell scripts dry-run, merge safely with backup/ROLLBACK.md and uninstall cleanly", async () => {
  if (process.platform !== "win32") return;
  const root = temp();
  const agentsMd = join(root, "AGENTS.md");
  const mcpJson = join(root, ".mcp.json");
  const prumoDir = join(root, ".prumo");
  mkdirSync(prumoDir);
  writeFileSync(join(prumoDir, "keep.txt"), "user memory");
  writeFileSync(agentsMd, "# Regras do Usuário\n\nNão apagar este conteúdo.\n");
  writeFileSync(
    mcpJson,
    JSON.stringify(
      { mcpServers: { other: { command: "node", args: ["other.js"] } } },
      null,
      2,
    ),
  );

  // DryRun must not modify any file or create backups
  await runPs("scripts/configure-project.ps1", [
    "-ProjectRoot",
    root,
    "-Platform",
    "all",
    "-DryRun",
  ]);
  expect(readFileSync(agentsMd, "utf8")).not.toContain("prumo:start");
  expect(
    JSON.parse(readFileSync(mcpJson, "utf8")).mcpServers.prumo,
  ).toBeUndefined();
  expect(existsSync(join(root, ".prumo-backups"))).toBe(false);

  // Real configure-project merge
  await runPs("scripts/configure-project.ps1", [
    "-ProjectRoot",
    root,
    "-Platform",
    "all",
  ]);
  const mergedAgents = readFileSync(agentsMd, "utf8");
  expect(mergedAgents).toContain("Não apagar este conteúdo.");
  expect(mergedAgents).toContain("<!-- prumo:start -->");

  const mergedMcp = JSON.parse(readFileSync(mcpJson, "utf8")) as {
    mcpServers: Record<string, unknown>;
  };
  expect(mergedMcp.mcpServers.other).toBeTruthy();
  expect(mergedMcp.mcpServers.prumo).toBeTruthy();

  const backupDirs = readdirSync(join(root, ".prumo-backups"));
  expect(backupDirs.length).toBeGreaterThanOrEqual(1);
  const firstBackup = join(root, ".prumo-backups", backupDirs[0]!);
  expect(existsSync(join(firstBackup, "ROLLBACK.md"))).toBe(true);

  // Uninstall preserving user content, other MCP server and .prumo/
  await runPs("scripts/uninstall.ps1", [
    "-ProjectRoot",
    root,
    "-KeepLaunchers",
  ]);
  const afterAgents = readFileSync(agentsMd, "utf8");
  expect(afterAgents).toContain("Não apagar este conteúdo.");
  expect(afterAgents).not.toContain("<!-- prumo:start -->");

  const afterMcp = JSON.parse(readFileSync(mcpJson, "utf8")) as {
    mcpServers: Record<string, unknown>;
  };
  expect(afterMcp.mcpServers.other).toBeTruthy();
  expect(afterMcp.mcpServers.prumo).toBeUndefined();

  expect(readFileSync(join(prumoDir, "keep.txt"), "utf8")).toBe("user memory");
});
