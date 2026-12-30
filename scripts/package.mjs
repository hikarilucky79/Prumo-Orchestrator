#!/usr/bin/env node
// Builds the local distribution: release/prumo-orchestrator-<version>.zip
// with production dependencies included, so installing needs only Node.js.
// Usage: pnpm build && node scripts/package.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";

const repo = resolve(import.meta.dirname, "..");
const from = (...p) => join(repo, ...p);
const manifest = JSON.parse(readFileSync(from("package.json"), "utf8"));
const name = `${manifest.name}-${manifest.version}`;
const work = mkdtempSync(join(tmpdir(), "prumo-package-"));
const stage = join(work, name);
const copy = (path, filter) => {
  if (!existsSync(from(path)))
    throw Error(`Falta ${path}. Execute pnpm build primeiro.`);
  mkdirSync(dirname(join(stage, path)), { recursive: true });
  cpSync(from(path), join(stage, path), { recursive: true, filter });
};
const windows = process.platform === "win32";

try {
  for (const path of [
    "dist",
    "apps/dashboard/dist",
    "agents",
    "strategies",
    "skills",
    "workflows",
    "prompts",
    "docs",
    "examples",
    "scripts",
    ".claude-plugin",
    "plugin.json",
    "README.md",
    "CHANGELOG.md",
    "LICENSE",
  ])
    copy(
      path,
      (file) =>
        !/[\\/]\.prumo$|docs[\\/]history$|\.map$|scripts[\\/][^\\/]*\.mjs$/.test(
          file,
        ),
    );
  copy("adapters", (file) => !file.endsWith(".ts"));

  // Exact production versions from the lockfile, in a flat node_modules.
  const deps = join(work, "deps");
  for (const file of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "apps/dashboard/package.json",
  ]) {
    mkdirSync(dirname(join(deps, file)), { recursive: true });
    cpSync(from(file), join(deps, file));
  }
  execFileSync(
    "pnpm",
    [
      "install",
      "--prod",
      "--frozen-lockfile",
      "--ignore-scripts",
      "--prefer-offline",
      "--filter",
      manifest.name,
      "--config.node-linker=hoisted",
    ],
    { cwd: deps, stdio: "inherit", shell: windows },
  );
  cpSync(join(deps, "node_modules"), join(stage, "node_modules"), {
    recursive: true,
    dereference: true,
    filter: (file) =>
      !/[\\/](?:\.bin|\.pnpm|\.modules\.yaml|\.pnpm-workspace-state[^\\/]*)$/.test(
        file,
      ),
  });
  const { devDependencies, scripts, packageManager, ...published } = manifest;
  void [devDependencies, scripts, packageManager];
  writeFileSync(
    join(stage, "package.json"),
    JSON.stringify(published, null, 2) + "\n",
  );

  // The archive must not reveal who built it.
  const personal = [homedir(), homedir().replaceAll("\\", "/")];
  if (userInfo().username.toLowerCase() !== "administrator")
    personal.push(userInfo().username);
  const scan = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") scan(path);
        continue;
      }
      const text = readFileSync(path, "utf8").replaceAll("\\\\", "\\");
      const found = personal.find((p) => text.includes(p));
      if (found) throw Error(`Caminho pessoal em ${path}`);
    }
  };
  scan(stage);

  const release = from("release");
  mkdirSync(release, { recursive: true });
  const archive = join(release, name + (windows ? ".zip" : ".tar.gz"));
  rmSync(archive, { force: true });
  // Windows ships bsdtar, which writes zip files.
  execFileSync(
    windows ? join(process.env.SystemRoot, "System32", "tar.exe") : "tar",
    [windows ? "-acf" : "-czf", archive, name],
    { cwd: work },
  );
  const hash = createHash("sha256").update(readFileSync(archive)).digest("hex");
  writeFileSync(
    archive + ".sha256",
    `${hash}  ${name + (windows ? ".zip" : ".tar.gz")}\n`,
  );
  console.log(
    `${archive}\n${(statSync(archive).size / 2 ** 20).toFixed(1)} MB\nsha256 ${hash}`,
  );
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
