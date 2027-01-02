import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import {
  endMarker,
  metricsBlock,
  replaceBlock,
  startMarker,
  writeMetrics,
} from "../packages/core/metrics.js";
import { transaction } from "../packages/core/store.js";
import { project, write } from "./helpers.js";

const readme = `# Meu projeto\n\nAntes.\n\n${startMarker}\nvelho\n${endMarker}\n\nDepois.\n`;
function setup(text = readme) {
  const root = project({ "README.md": text });
  transaction(root, false, (s) => {
    s.loops = {
      T1: {
        status: "APPLIED",
        isolation: "none",
        lease: "l",
        rounds: [
          {
            n: 1,
            lease: "l",
            verdict: "APROVADO",
            reasons: [],
            diff: "",
            durationMs: 1,
            tokens: 1500,
            roles: { implementer: 1500, judge: null },
            at: "2027-01-01T00:00:00.000Z",
          },
        ],
      },
    };
  });
  return root;
}
const text = (root: string) => readFileSync(join(root, "README.md"), "utf8");

describe("bloco de métricas", () => {
  test("troca só o trecho entre os marcadores, sem duplicar", () => {
    const root = setup();
    expect(writeMetrics(root, "modelo-x 1", "2027-01-01")).toMatchObject({
      changed: true,
      sample: { tasks: 1, rounds: 1, informed: 1 },
    });
    const first = text(root);
    expect(first.startsWith("# Meu projeto\n\nAntes.\n\n")).toBe(true);
    expect(first.endsWith(endMarker + "\n\nDepois.\n")).toBe(true);
    expect(first).not.toContain("velho");
    expect(first).toContain("- Modelo (informado por quem gerou): modelo-x 1");
    expect(first).toContain("- Data: 2027-01-01");
    expect(first).toContain("- Total: 1.500 (parcial");
    expect(first).toContain("- Juiz: não informado");
    expect(writeMetrics(root, "modelo-x 1", "2027-01-01").changed).toBe(false);
    expect(text(root)).toBe(first);
    writeMetrics(root, "outro", "2027-01-02");
    expect(text(root).split(startMarker)).toHaveLength(2);
    expect(text(root).match(/- Data:/g)).toHaveLength(1);
  });

  test("uma escrita interrompida não bloqueia a próxima", () => {
    const root = setup();
    write(root, { "README.md.prumo-tmp": "pela metade" });
    expect(writeMetrics(root, "m").changed).toBe(true);
    expect(existsSync(join(root, "README.md.prumo-tmp"))).toBe(false);
  });

  test("recusa um README fora de UTF-8 sem tocar nele", () => {
    const root = setup();
    const latin = Buffer.from(readme.replace("Antes.", "Ação."), "latin1");
    write(root, { "README.md": latin });
    expect(() => writeMetrics(root, "m")).toThrow("UTF-8");
    expect(readFileSync(join(root, "README.md"))).toEqual(latin);
  });

  test.skipIf(process.platform === "win32")("mantém a permissão", () => {
    const root = setup();
    chmodSync(join(root, "README.md"), 0o600);
    writeMetrics(root, "m");
    expect(statSync(join(root, "README.md")).mode & 0o777).toBe(0o600);
  });

  test("sem rodadas, nada vira zero", () => {
    const block = metricsBlock(null, { model: "m", date: "2027-01-01" });
    for (const name of ["Total", "Implementador", "Juiz", "Média por tarefa"])
      expect(block).toContain(`- ${name}: não informado`);
  });

  test("mantém CRLF", () => {
    const crlf = replaceBlock(
      readme.replaceAll("\n", "\r\n"),
      metricsBlock(null, { model: "m", date: "2027-01-01" }),
    );
    expect(crlf.replaceAll("\r\n", "")).not.toContain("\n");
  });

  test.each([
    "# sem marcadores\n",
    `${startMarker}\n`,
    `${endMarker}\n${startMarker}\n`,
    readme + readme,
  ])("recusa marcadores errados sem escrever: %j", (wrong) => {
    const root = setup(wrong);
    expect(() => writeMetrics(root, "m")).toThrow("uma vez cada");
    expect(text(root)).toBe(wrong);
  });

  test("recusa um modelo com marcação", () => {
    const root = setup();
    for (const model of [endMarker, "a\nb", "[x](http://y)"])
      expect(() => writeMetrics(root, model)).toThrow();
    expect(text(root)).toBe(readme);
  });

  test("a CLI gera o bloco e exige o modelo", () => {
    const root = setup();
    const cli = resolve("dist/apps/cli/index.js");
    const call = (...args: string[]) =>
      execFileSync(process.execPath, [cli, "metrics", ...args], {
        cwd: root,
        encoding: "utf8",
        stdio: "pipe",
      });
    expect(() => call()).toThrow("Informe o modelo");
    expect(JSON.parse(call("--model", "m"))).toMatchObject({ changed: true });
  });
});
