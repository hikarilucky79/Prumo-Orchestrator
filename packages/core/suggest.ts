/**
 * Proposes a `prumo.checks.json` from the manifests at the project root. It
 * only reads: saving and running the file stay with the user.
 */
import { existsSync } from "node:fs";
import { local, read } from "./safety.js";

type Suggested = {
  id: string;
  kind: "typecheck" | "lint" | "test" | "build";
  command?: string;
  args: string[];
  timeoutMs: number;
};
const timeoutMs = 300_000;
const scripts = ["typecheck", "lint", "test", "build"] as const;

export function suggestChecks(root: string) {
  const detected: string[] = [];
  const content: Suggested[] = [];
  const has = (path: string) => existsSync(local(root, path));
  const manifest = (path: string, add: (text: string) => void) => {
    try {
      if (!has(path)) return;
      add(read(root, path));
      detected.push(path);
    } catch {
      // A link, an oversized file or broken JSON yields no suggestion.
    }
  };

  manifest("go.mod", () => {
    content.push({
      id: "go-test",
      kind: "test",
      command: "go",
      args: ["test", "./..."],
      timeoutMs,
    });
  });
  manifest("package.json", (text) => {
    const found = (JSON.parse(text) as { scripts?: Record<string, unknown> })
      .scripts;
    for (const name of scripts) {
      const script = found?.[name];
      // `npm init` writes a test script that always fails.
      if (typeof script !== "string" || script.includes("no test specified"))
        continue;
      // `node --run` works on every system, without npm's batch file.
      content.push({ id: name, kind: name, args: ["--run", name], timeoutMs });
    }
  });
  manifest("pubspec.yaml", (source) => {
    const text = source.replace(/(^|\s)#.*$/gm, "$1");
    const tool = /\bsdk:\s*["']?flutter\b/.test(text) ? "flutter" : "dart";
    const step = (verb: "analyze" | "test", kind: "lint" | "test") => {
      // On Windows these tools are batch files, which only `cmd` can start.
      const windows = process.platform === "win32";
      content.push({
        id: tool + "-" + verb,
        kind,
        command: windows ? "cmd" : tool,
        args: windows ? ["/d", "/c", tool, verb] : [verb],
        timeoutMs,
      });
    };
    step("analyze", "lint");
    if (has("test")) step("test", "test");
  });

  if (!content.length) return undefined;
  return {
    file: "prumo.checks.json",
    detected,
    content,
    note: "Proposta: nada foi gravado nem executado. Revise, salve o conteúdo no arquivo com autorização do usuário e rode prumo check --trust.",
  };
}
