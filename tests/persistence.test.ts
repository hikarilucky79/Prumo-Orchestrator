import { describe, expect, test } from "vitest";
import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { event, transaction } from "../packages/core/store.js";
import {
  approve,
  claim,
  deliver,
  folder,
  plan,
  project,
  run,
  status,
  write,
} from "./helpers.js";

const cli = resolve("dist/apps/cli/index.js");
type Old = {
  schema: string[];
  files: Record<string, string>;
  data: object;
  exports: Record<string, string>;
  projections: Record<string, string>;
};
const old = JSON.parse(
  readFileSync("tests/fixtures/state-v1.json", "utf8"),
) as Old;
/** Rebuilds a project exactly as version 0.1.0 left it, after its review. */
function legacyProject() {
  const root = folder(old.files);
  const dir = join(root, ".prumo");
  mkdirSync(dir);
  for (const [name, text] of Object.entries(old.projections))
    writeFileSync(join(dir, name), text);
  const db = new DatabaseSync(join(dir, "state.sqlite"));
  for (const sql of old.schema) db.exec(sql);
  db.prepare("INSERT INTO checkpoint VALUES(1,?,?)").run(
    JSON.stringify(old.data),
    JSON.stringify(old.exports),
  );
  db.exec("PRAGMA user_version=1");
  db.close();
  return root;
}
const version = (root: string, file = "state.sqlite") => {
  const db = new DatabaseSync(join(root, ".prumo", file), { readOnly: true });
  const value = db.prepare("PRAGMA user_version").get()!.user_version;
  db.close();
  return value;
};

describe("migração do estado da versão 0.1.0", () => {
  test("preserva plano, evidências, verificações e revisão", () => {
    const root = legacyProject();
    const s = status(root);
    expect(s).toMatchObject({
      stage: "REVIEWING",
      goal: "Somar valores",
      tasks: [{ id: "T1", state: "DONE" }],
      checks: [{ id: "ok", passed: true }],
    });
    expect(version(root)).toBe(2);
    expect(version(root, "state.v1.sqlite")).toBe(1);
    run(root, "finish");
    expect(status(root).stage).toBe("COMPLETED");
  });
  test("projeção que a 0.1.0 deixou fora de sincronia não bloqueia e é guardada", () => {
    const root = legacyProject();
    write(root, { ".prumo/PROGRESS.json": '{"interrompido":true}' });
    expect(status(root).stage).toBe("REVIEWING");
    const read = (name: string) =>
      readFileSync(join(root, ".prumo", name), "utf8");
    expect(read("PROGRESS.json.v1")).toBe('{"interrompido":true}');
    expect(JSON.parse(read("PROGRESS.json")).stage).toBe("REVIEWING");
    status(root);
  });
  test("mudança feita antes da migração continua anulando a aprovação", () => {
    const root = legacyProject();
    write(root, { "src/soma.ts": "export const soma = () => 0;" });
    expect(status(root).stage).toBe("BLOCKED");
    expect(() => run(root, "finish")).toThrow();
  });
});

test("esquema mais novo é recusado sem alterar o arquivo", () => {
  const root = project();
  const file = join(root, ".prumo", "state.sqlite");
  const db = new DatabaseSync(file);
  db.exec("PRAGMA user_version=99");
  db.close();
  const before = readFileSync(file);
  expect(() => status(root)).toThrow(/outra versão/);
  expect(readFileSync(file).equals(before)).toBe(true);
});

test("consultas repetidas não geram revisões nem eventos", () => {
  const root = project({ "a.ts": "export const a = 1;" });
  run(root, "plan", { contract: plan([{ id: "T1" }]) });
  const { revision } = status(root);
  for (let i = 0; i < 3; i++) run(root, "context");
  expect(status(root).revision).toBe(revision);
});

test("projeção apagada é refeita e o histórico tem limite", () => {
  const root = project();
  rmSync(join(root, ".prumo", "PROGRESS.json"));
  status(root);
  expect(existsSync(join(root, ".prumo", "PROGRESS.json"))).toBe(true);
  transaction(root, false, (state) => {
    for (let i = 0; i < 700; i++) event(state, "teste", String(i));
  });
  const { events } = run<{ events: { detail: string }[] }>(root, "status");
  expect(events).toHaveLength(500);
  expect(events.at(-1)!.detail).toBe("699");
});

test("oito processos simultâneos: ninguém falha por bloqueio nem perde dados", async () => {
  const root = project();
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      promisify(execFile)(process.execPath, [
        cli,
        "remember",
        "decision",
        "nota " + i,
        "--root",
        root,
      ]),
    ),
  );
  const { notes } = run<{ notes: { note: string }[] }>(root, "status");
  expect(notes.map((n) => n.note).sort()).toEqual(
    Array.from({ length: 8 }, (_, i) => "nota " + i),
  );
}, 60000);

test("fluxo completo sobrevive à troca de processo entre cada etapa", () => {
  const root = project();
  run(root, "plan", { contract: plan([{ id: "T1", files: ["a.ts"] }]) });
  const [job] = claim(root);
  run(root, "handoff");
  expect(readFileSync(join(root, ".prumo", "HANDOFF.md"), "utf8")).toContain(
    "T1 RUNNING",
  );
  write(root, { "a.ts": "export const a = 1;" });
  deliver(root, job!, "a.ts");
  approve(root);
  run(root, "finish");
  const progress = JSON.parse(
    readFileSync(join(root, ".prumo", "PROGRESS.json"), "utf8"),
  ) as { stage: string };
  expect(progress.stage).toBe("COMPLETED");
});

test("uma projeção editada impede a gravação de todas as outras", () => {
  const root = project();
  const file = (name: string) => join(root, ".prumo", name);
  writeFileSync(file("QUALITY.json"), "minha edição");
  rmSync(file("PROJECT.md"));
  expect(() => status(root)).toThrow("editada");
  expect(existsSync(file("PROJECT.md"))).toBe(false);
  expect(readFileSync(file("QUALITY.json"), "utf8")).toBe("minha edição");
  rmSync(file("QUALITY.json"));
  status(root);
  expect(existsSync(file("PROJECT.md"))).toBe(true);
});
