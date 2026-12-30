import { transaction } from "../packages/core/store.js";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  strategy,
  depth,
  selectStrategies,
} from "../packages/core/reasoning.js";
import { levels, resolveProfile } from "../packages/core/profiles.js";
import { selectSkillsContextual } from "../packages/core/catalogs.js";
import { builtins } from "../packages/core/planner.js";
import {
  claim,
  deliver,
  plan,
  project,
  run,
  status,
  write,
} from "./helpers.js";
import { runChecks } from "../packages/core/quality.js";

test("200 estratégias completas, relações válidas e sem conflitos selecionados", () => {
  const rows = Array.from({ length: 200 }, (_, i) =>
    strategy("S" + String(i + 1).padStart(3, "0")),
  );
  expect(new Set(rows.map((r) => r.name)).size).toBe(200);
  expect(new Set(rows.map((r) => r.category)).size).toBe(20);
  for (const row of rows) {
    expect(Object.keys(row)).toHaveLength(15);
    expect(Object.values(row).every(Boolean)).toBe(true);
    for (const id of row.conflicting)
      expect(strategy(id).conflicting).toContain(row.id);
    for (const id of row.complementary)
      expect(strategy(id).complementary).toContain(row.id);
  }
  const root = project();
  run(root, "plan", {
    flow: "debug",
    goal: "Falha em memória, integração, layout e concorrência",
  });
  const j = claim(root)[0]!;
  const c = run<{ contract: ReturnType<typeof plan> }>(root, "status").contract;
  const sizes = levels.map((name) => {
    const selection = selectStrategies(c, j, resolveProfile({ name }));
    expect(selection.level).toBe(name);
    for (const id of selection.strategies)
      for (const other of strategy(id).conflicting)
        expect(selection.strategies).not.toContain(other);
    return selection.strategies.length;
  });
  expect(sizes).toEqual([1, 3, 5, 7, 9]);
  expect(j.skills).toContain("debugging");
  expect(
    j.strategies?.some((id) => strategy(id).category === "depuração"),
  ).toBe(true);
});
test("a profundidade automática acompanha o risco, o fluxo e o tamanho", () => {
  const profile = resolveProfile();
  const jobs = Array.from({ length: 6 }, (_, i) => ({ id: "T" + i }));
  expect([
    depth(plan(jobs.slice(0, 1)), profile),
    depth(plan(jobs.slice(0, 2)), profile),
    depth(plan(jobs.slice(0, 3)), profile),
    depth(plan(jobs), profile),
    depth(plan(jobs, { risks: ["migração"] }), profile),
  ]).toEqual(levels);
});
test("diagnóstico e visões de status acompanham o perfil efetivo", () => {
  const root = project();
  const verify = (profile: string) => {
    expect(run(root, "doctor").profile).toBe(profile);
    expect(status(root).profile).toBe(profile);
    expect(run(root, "status", { view: "compact" }).profile).toBe(profile);
    expect(run(root, "profile").active).toMatchObject({ name: profile });
  };
  verify("STANDARD");
  run(root, "plan", { goal: "Revisar texto" });
  verify("FAST");
  run(root, "profile", { name: "MAXIMUM" });
  verify("MAXIMUM");
});

test("veto transitivo também impede a escolha automática", () => {
  const pick = selectSkillsContextual(builtins, {
    goal: "layout responsivo",
    constraints: ["skip:frontend-design"],
  });
  expect(pick.selected.map((s) => s.name)).not.toContain("responsive-design");
});
test("autorização não passa ao plano seguinte e profundidade zero impede delegação", () => {
  const root = project();
  const tasks = ["a", "b"].map((id) => ({
    id,
    files: [id + ".ts"],
    skills: ["backend-development"],
  }));
  const contract = plan(tasks, { maxAgents: 2 });
  const host = { authorized: true, subagents: true };
  run(root, "plan", { contract, host });
  expect(() => claim(root, { depth: 1 })).toThrow();
  const jobs = claim(root, { parallel: true });
  expect(jobs).toHaveLength(2);
  expect(jobs.every((j) => j.mode === "host-delegation-eligible")).toBe(true);
  expect(() =>
    run(root, "build", {
      actor: "autor",
      task: "a",
      lease: jobs[1]!.lease,
      worker: "w1",
    }),
  ).toThrow();
  run(root, "build", {
    actor: "autor",
    task: "a",
    lease: jobs[0]!.lease,
    worker: "w1",
  });
  expect(status(root).jobs[0]?.worker).toBe("w1");
  run(root, "cancel");
  run(root, "plan", { contract });
  expect(claim(root, { parallel: true })).toHaveLength(1);
  run(root, "cancel");
  run(root, "plan", { contract: { ...contract, maxDepth: 0 }, host });
  expect(claim(root, { parallel: true })).toHaveLength(1);
});
test("diagnóstico obrigatório, retomada e regeneração da projeção", () => {
  const root = project();
  run(root, "plan", { flow: "debug", goal: "Falha no total" });
  const j = claim(root)[0]!;
  write(root, { "a.ts": "export const total = 1" });
  expect(() => deliver(root, j, "a.ts")).toThrow(/diagnóstico/);
  const diagnosis = {
    symptom: "total negativo",
    hypothesis: "sinal invertido",
    cause: "subtração",
    regression: "1 positivo",
  };
  run(root, "report", {
    lease: j.lease,
    task: j.id,
    decision: "ADAPT",
    reason: "corrigir sinal",
    diagnosis,
    evidence: [
      { criterion: "R1", file: "a.ts", observation: "total positivo" },
    ],
  });
  const path = join(root, ".prumo", "TASKS.json");
  rmSync(path);
  expect(status(root).jobs[0]).toMatchObject({
    diagnosis,
    strategies: j.strategies,
    changed: ["a.ts"],
  });
  expect(JSON.parse(readFileSync(path, "utf8")).tasks[0].diagnosis).toEqual(
    diagnosis,
  );
});
test("auditoria mantém reprovação explícita mesmo com check verde e impede conclusão", async () => {
  const root = project({
    "prumo.checks.json": JSON.stringify([
      { id: "unit", kind: "test", args: ["-e", "process.exit(0)"] },
    ]),
  });
  run(root, "plan", { flow: "finish", goal: "Auditar biblioteca" });
  const [j] = claim(root);
  write(root, { "a.ts": "export const n=1" });
  await runChecks(root);
  deliver(root, j!, "a.ts");
  run(root, "review", {
    actor: "qa",
    observation: "Risco registrado",
    audit: [
      {
        dimension: "security",
        status: "FAILED",
        evidence: "Falta validar entrada",
      },
      {
        dimension: "responsive",
        status: "NOT_APPLICABLE",
        evidence: "Biblioteca sem tela",
      },
      {
        dimension: "performance",
        status: "BLOCKED",
        evidence: "Sem dados de carga",
      },
    ],
  });
  const q = status(root).quality;
  expect(q).toHaveLength(14);
  expect(new Set(q.map((d) => d.status))).toEqual(
    new Set(["PASSED", "FAILED", "BLOCKED", "NOT_VERIFIED", "NOT_APPLICABLE"]),
  );
  expect(() => run(root, "finish")).toThrow(/pendências/);
});

test("corpo de skill importada fica fora do checkpoint e sobrevive a nova conexão", () => {
  const root = project();
  const meta = { ...builtins[0]!, name: "test-local" };
  const body = "Validar prumo_total e consultar prumo_plan.md";
  transaction(root, false, (s) => s.imports.push({ meta, body }));
  const db = new DatabaseSync(join(root, ".prumo", "state.sqlite"), {
    readOnly: true,
  });
  try {
    expect(db.prepare("SELECT data FROM checkpoint").get()?.data).not.toContain(
      body,
    );
  } finally {
    db.close();
  }
  expect(run(root, "skills", { name: meta.name })).toEqual({ body });
});

test("um novo pedido pode seguir entrega verificada sem simular auditoria", () => {
  const root = project();
  run(root, "plan", { goal: "Primeiro" });
  const [j] = claim(root);
  write(root, { "a.ts": "export const a=1" });
  deliver(root, j!, "a.ts");
  const previousRevision = status(root).revision;
  expect(() =>
    run(root, "plan", {
      goal: "Segundo",
      previousRevision: previousRevision - 1,
    }),
  ).toThrow();
  write(root, { "a.ts": "export const a=2" });
  expect(() =>
    run(root, "plan", { goal: "Segundo", previousRevision }),
  ).toThrow(/pendentes/);
  write(root, { "a.ts": "export const a=1" });
  run(root, "plan", { goal: "Segundo", previousRevision });
  expect(run(root, "status")).toMatchObject({
    goal: "Segundo",
    previous: [{ goal: "Primeiro", stage: "VALIDATING" }],
  });
});
