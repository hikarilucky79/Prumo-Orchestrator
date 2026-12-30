import { expect, test } from "vitest";
import {
  existsSync,
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
} from "node:fs";
import { execFile, execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { configure, unconfigure } from "../adapters/index.js";
import { folder, write } from "./helpers.js";

const entry = "C:/prumo/dist/apps/cli/index.js";
const text = (root: string, file: string) =>
  readFileSync(join(root, file), "utf8");
const actions = (result: ReturnType<typeof configure>) =>
  Object.fromEntries(result.files.map((f) => [f.path, f.action]));

test("shared skills are processed once and custom content survives removal", () => {
  const root = folder();
  const path = ".agents/skills/prumo-build/SKILL.md";
  write(root, { [path]: "# Minha skill\n" });
  for (const result of [
    configure(root, "all", entry),
    unconfigure(root, entry),
  ]) {
    expect(result.files.filter((file) => file.path === path)).toMatchObject([
      { action: "kept" },
    ]);
  }
  expect(text(root, path)).toBe("# Minha skill\n");
});

test("configure is idempotent and unconfigure restores the project", () => {
  const root = folder();
  const before = {
    "AGENTS.md": "# Regras do usuário\n\nNão apagar.\n",
    ".mcp.json": '{\n    "mcpServers": { "outro": { "command": "x" } }\n}\n',
    ".codex/config.toml": 'model = "x"\n',
  };
  write(root, before);

  const first = configure(root, "all", entry);
  expect(actions(first)).toMatchObject({
    "AGENTS.md": "updated",
    ".mcp.json": "updated",
    "CLAUDE.md": "created",
  });
  expect(JSON.parse(text(root, ".mcp.json")).mcpServers.outro).toEqual({
    command: "x",
  });
  const again = configure(root, "all", entry);
  expect(new Set(Object.values(actions(again)))).toEqual(
    new Set(["unchanged"]),
  );
  expect(again.backup).toBeNull();

  const removed = unconfigure(root, entry);
  expect(text(root, "AGENTS.md")).toBe(before["AGENTS.md"]);
  expect(text(root, ".codex/config.toml")).toBe(before[".codex/config.toml"]);
  expect(JSON.parse(text(root, ".mcp.json"))).toEqual(
    JSON.parse(before[".mcp.json"]),
  );
  expect(readdirSync(root).sort()).toEqual([
    ".codex",
    ".mcp.json",
    ".prumo-backups",
    "AGENTS.md",
  ]);
  expect(existsSync(join(removed.backup!, "ROLLBACK.md"))).toBe(true);
  // The copies may hold credentials of other servers.
  expect(readFileSync(join(removed.backup!, ".gitignore"), "utf8")).toBe("*\n");
});

test("a moved installation updates stale paths and keeps edited templates", () => {
  const root = folder();
  configure(root, "all", "C:/antigo/index.js");
  write(root, { ".claude/commands/prumo-build.md": "meu comando" });
  const result = configure(root, "all", entry);
  for (const file of [
    ".mcp.json",
    ".codex/config.toml",
    ".prumo-integration/antigravity/mcp_config.snippet.json",
    ".prumo-integration/chatgpt/mcp.json",
  ]) {
    expect(actions(result)[file], file).toBe("updated");
    expect(text(root, file)).toContain(entry);
    expect(text(root, file)).not.toContain("antigo");
  }
  expect(actions(result)[".claude/commands/prumo-build.md"]).toBe("kept");
  expect(text(root, ".claude/commands/prumo-build.md")).toBe("meu comando");

  const forced = configure(root, "claude-code", entry, { force: true });
  expect(actions(forced)[".claude/commands/prumo-build.md"]).toBe("updated");
  expect(
    readFileSync(
      join(forced.backup!, ".claude/commands/prumo-build.md"),
      "utf8",
    ),
  ).toBe("meu comando");
});

test("line endings, BOM and unreadable files are respected", () => {
  const root = folder();
  write(root, { "AGENTS.md": "\uFEFFum\r\ndois\r\n" });
  write(root, { ".mcp.json": "{ // comentário\n}" });
  write(root, { "CLAUDE.md": Buffer.from([0x63, 0xe9, 0x0a]) });
  write(root, {
    ".codex/config.toml": "[mcp_servers.prumo]\ncommand = 'x'\n",
  });
  const result = configure(root, "all", entry);
  const agents = text(root, "AGENTS.md");
  expect(agents.startsWith("\uFEFFum\r\ndois\r\n")).toBe(true);
  expect(agents.replaceAll("\r\n", "")).not.toContain("\n");
  expect(actions(result)).toMatchObject({
    ".mcp.json": "review",
    "CLAUDE.md": "review",
    ".codex/config.toml": "review",
  });
  expect(readFileSync(join(root, "CLAUDE.md"))).toEqual(
    Buffer.from([0x63, 0xe9, 0x0a]),
  );
  expect(text(root, ".mcp.json")).toBe("{ // comentário\n}");
});

test("dry run writes nothing and links are refused", () => {
  const root = folder();
  configure(root, "all", entry, { dryRun: true });
  expect(readdirSync(root)).toEqual([]);

  const outside = folder();
  symlinkSync(outside, join(root, ".codex"), "junction");
  expect(() => configure(root, "codex", entry)).toThrow("Link recusado");
  expect(readdirSync(outside)).toEqual([]);
  expect(() => configure(root, "outro", entry)).toThrow("codex");
});

test("memory is removed only on request, and saved first", () => {
  const root = folder();
  write(root, { ".prumo/state.sqlite": "dados" });
  configure(root, "mcp", entry);
  unconfigure(root, entry);
  expect(existsSync(join(root, ".prumo/state.sqlite"))).toBe(true);
  const result = unconfigure(root, entry, { memory: true });
  expect(existsSync(join(root, ".prumo"))).toBe(false);
  expect(
    readFileSync(join(result.backup!, ".prumo/state.sqlite"), "utf8"),
  ).toBe("dados");
});

test.runIf(process.platform === "win32")(
  "Windows scripts keep accents in paths and unexpanded PATH entries",
  async () => {
    const root = join(folder(), "josé projeto");
    mkdirSync(root);
    // A separate copy: this checkout may be the one the user has installed.
    const home = folder();
    cpSync("scripts", join(home, "scripts"), { recursive: true });
    symlinkSync(resolve("dist"), join(home, "dist"), "junction");
    const key = "Software\\PrumoTest-" + randomUUID();
    const reg = (...args: string[]) =>
      execFileSync("reg", args, { encoding: "utf8", windowsHide: true });
    const ps = (script: string, ...args: string[]) =>
      promisify(execFile)(
        "powershell",
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-File",
          join(home, "scripts", script),
          ...args,
        ],
        { windowsHide: true, env: { ...process.env, PRUMO_PATH_KEY: key } },
      );
    const original = "%USERPROFILE%\\bin;C:\\Ferramentas";
    reg(
      "add",
      "HKCU\\" + key,
      "/v",
      "Path",
      "/t",
      "REG_EXPAND_SZ",
      "/d",
      original,
      "/f",
    );
    const path = () => reg("query", "HKCU\\" + key, "/v", "Path");
    const bin = join(home, "bin");
    try {
      await Promise.all([
        ps("configure-project.ps1", "-ProjectRoot", root, "-Platform", "codex"),
        ps("install.ps1", "-SkipInstall", "-SkipBuild", "-AddToUserPath"),
      ]);
      expect(text(root, ".codex/config.toml")).toContain("josé projeto");
      // reg.exe prints in the console code page, so only ASCII is compared.
      expect(path()).toMatch(
        /%USERPROFILE%\\bin;C:\\Ferramentas;C:\\.+\\bin\s/,
      );
      expect(path()).toContain("REG_EXPAND_SZ");
      const { stdout } = await promisify(execFile)(
        "cmd.exe",
        ["/d", "/c", join(bin, "prumo.cmd"), "--version"],
        { windowsHide: true },
      );
      expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);

      await ps("uninstall.ps1");
      expect(path()).toMatch(/%USERPROFILE%\\bin;C:\\Ferramentas\s/);
      expect(existsSync(join(bin, "prumo.cmd"))).toBe(false);
    } finally {
      reg("delete", "HKCU\\" + key, "/f");
    }
  },
  60_000,
);
