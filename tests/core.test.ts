import { test, expect, afterEach, vi } from "vitest";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  mkdirSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { dispatch } from "../packages/core/engine.js";
import { contract, type Contract, type Job } from "../packages/core/schema.js";
import {
  prepare,
  draft,
  builtins,
  agents,
  workflows,
  loadSkill,
  importSkill,
} from "../packages/core/planner.js";
import {
  detectSkillConflicts,
  selectSkillsContextual,
  selectAgentsForPlan,
  loadWorkflows,
  adaptWorkflow,
} from "../packages/core/catalogs.js";
import { safePath } from "../packages/core/safety.js";
import { runChecks } from "../packages/core/quality.js";
import { transaction, summary } from "../packages/core/store.js";
import { adapter } from "../adapters/index.js";
import { folder, run } from "./helpers.js";

const EXPECTED_AGENTS = [
  "architect",
  "planner",
  "frontend-developer",
  "backend-developer",
  "ui-ux-designer",
  "database-engineer",
  "security-reviewer",
  "performance-engineer",
  "qa-engineer",
  "researcher",
  "documentation-writer",
  "code-reviewer",
  "accessibility-reviewer",
  "refactoring-specialist",
  "ux-designer",
  "debugging-specialist",
];

const dirs: string[] = [];
function project() {
  const r = mkdtempSync(join(tmpdir(), "prumo test "));
  dirs.push(r);
  dispatch(r, "init");
  return r;
}
afterEach(() => {
  vi.useRealTimers();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const make = () => draft("Corrigir bug", {}, builtins);
function dag() {
  const c = make();
  const first = c.tasks[0]!,
    req = c.requirements[0]!;
  for (const i of [2, 3, 4]) {
    c.tasks.push({
      ...first,
      id: "T" + i,
      criteria: ["R" + i],
      files: ["f" + i + ".ts"],
      priority: 50 + i,
    });
    c.requirements.push({ ...req, id: "R" + i });
  }
  first.files = ["F2.ts"];
  c.tasks[3]!.dependsOn = ["T3", "T2"];
  c.maxAgents = 3;
  return c;
}
function start(r: string, c: Contract = make()) {
  dispatch(r, "plan", { contract: c });
  return claim(r)[0]!;
}
function claim(r: string, parallel = false) {
  return (
    dispatch(r, "build", { actor: "author", parallel }) as {
      assignments: Job[];
    }
  ).assignments;
}
function report(
  r: string,
  j: Job,
  file = "result.md",
  tokens?: { input?: number; output?: number; source?: string },
) {
  return dispatch(r, "report", {
    task: j.id,
    lease: j.lease,
    decision: "REUSE",
    reason: "Função compatível",
    evidence: [
      { criterion: j.criteria[0], file, observation: "Resultado conferido" },
    ],
    ...(tokens ? { tokens } : {}),
  });
}
const status = (r: string) =>
  dispatch(r, "status") as ReturnType<typeof summary> & {
    jobs: Job[];
    selectionReasons: Record<string, string>;
  };
const review = (r: string, issues: string[] = []) =>
  dispatch(r, "review", {
    actor: "reviewer",
    observation: "Conferi o resultado",
    issues,
  });

test("catalog is complete, lazy, with valid metadata and compatible roles", () => {
  expect(agents).toHaveLength(16);
  expect(agents.map((a) => a.id)).toEqual(EXPECTED_AGENTS);
  expect(builtins).toHaveLength(25);
  expect(workflows).toHaveLength(12);
  for (const s of builtins)
    expect(loadSkill(s.name, [])).toContain("name: " + s.name);
  for (const role of agents)
    for (const skill of role.skills)
      expect(builtins.some((s) => s.name === skill)).toBe(true);
  expect(draft("Landing page", {}, builtins).projectType).toBe("landing page");
  expect(prepare(make(), builtins).jobs[0]?.owner).toBe("main");
});
test("detects skill conflicts and blocks conflicting plans in prepare", () => {
  const conflicts = detectSkillConflicts(builtins, [
    "backend-development",
    "threejs-optimization",
  ]);
  expect(conflicts).toHaveLength(1);
  expect(conflicts[0]).toMatchObject({
    a: "backend-development",
    b: "threejs-optimization",
  });
  expect(
    detectSkillConflicts(builtins, [
      "frontend-design",
      "responsive-design",
      "accessibility",
    ]),
  ).toEqual([]);
  const c = make();
  c.tasks[0]!.skills = ["backend-development", "threejs-optimization"];
  expect(() => prepare(c, builtins)).toThrow(/Conflito/);
});
test("selectSkillsContextual loads a bounded subset with dependencies and reasons", () => {
  const result = selectSkillsContextual(builtins, {
    goal: "Redesign responsive landing page com acessibilidade e revisão visual",
    files: ["src/pages/Landing.tsx", "src/styles/theme.css"],
    projectType: "landing page",
  });
  expect(result.selected.length).toBeGreaterThan(0);
  expect(result.selected.length).toBeLessThanOrEqual(6);
  expect(result.skippedCount).toBeGreaterThan(10);
  expect(result.conflicts).toEqual([]);
  for (const item of result.selected) {
    expect(item.reason.length).toBeGreaterThan(3);
  }
  const depsOnly = selectSkillsContextual(builtins, {
    goal: "Otimizar layout responsivo",
    files: ["src/App.css"],
    maxSkills: 1,
  });
  expect(depsOnly.selected.length).toBe(1);
  expect(depsOnly.dependencies).toContain("frontend-design");
});
test("loads 12 workflows and adapts 3d-application honestly to project index", () => {
  const list = loadWorkflows();
  expect(list).toHaveLength(12);
  expect(list.some((w) => w.id === "3d-application")).toBe(true);
  const adapted = adaptWorkflow("3d-application", {
    index: {
      "src/scene.ts": {
        hash: "abc",
        symbols: [],
        dependencies: ["three"],
        references: [],
      },
    },
    checks: ["typecheck"],
    goal: "Criar cena WebGL com Three.js",
  });
  expect(adapted.workflow.id).toBe("3d-application");
  expect(adapted.adaptedStages.length).toBeGreaterThan(0);
  expect(adapted.notes.length).toBeGreaterThan(0);
  expect(adapted.adaptedStages.every((st) => !st.parallelizable)).toBe(true);
  expect(() =>
    adaptWorkflow("unknown-workflow", { index: {}, checks: [] }),
  ).toThrow(/desconhecido/);
});
test("selectAgentsForPlan distinguishes main-only, sequential-roles and native-subagents", () => {
  const single = selectAgentsForPlan({
    tasks: [
      {
        id: "T1",
        description: "Ajustar CSS",
        files: ["src/app.css"],
        dependsOn: [],
        skills: ["frontend-design"],
      },
    ],
    risks: [],
    maxAgents: 3,
    platformSupportsSubagents: true,
    subagentsAuthorized: true,
  });
  expect(single.complexity).toBe("simple");
  expect(single.executionMode).toBe("main-only");
  expect(single.realDelegation).toBe(false);
  expect(single.assignments[0]?.agentId).toBe("main");

  const multiTasks = [
    {
      id: "T1",
      description: "Criar componente React",
      files: ["src/View.tsx"],
      dependsOn: [],
      skills: ["frontend-design"],
    },
    {
      id: "T2",
      description: "Criar rota de API",
      files: ["src/server/api.ts"],
      dependsOn: [],
      skills: ["backend-development"],
    },
  ];
  const fallback = selectAgentsForPlan({
    tasks: multiTasks,
    risks: [],
    maxAgents: 3,
    platformSupportsSubagents: false,
    subagentsAuthorized: false,
  });
  expect(fallback.executionMode).toBe("sequential-roles");
  expect(fallback.realDelegation).toBe(false);
  expect(fallback.parallelWaves).toEqual([["T1", "T2"]]);

  const unauth = selectAgentsForPlan({
    tasks: multiTasks,
    risks: [],
    maxAgents: 3,
    platformSupportsSubagents: true,
    subagentsAuthorized: false,
  });
  expect(unauth.executionMode).toBe("sequential-roles");
  expect(unauth.realDelegation).toBe(false);

  const delegated = selectAgentsForPlan({
    tasks: multiTasks,
    risks: [],
    maxAgents: 2,
    platformSupportsSubagents: true,
    subagentsAuthorized: true,
  });
  expect(delegated.executionMode).toBe("native-subagents");
  expect(delegated.realDelegation).toBe(true);
});
test("records real timing telemetry and never fabricates token counts", async () => {
  const r = project();
  const c = make();
  const j = start(r, c);
  writeFileSync(join(r, "result.md"), "ok");
  report(r, j);
  const stWithoutTokens = status(r);
  const job1 = stWithoutTokens.jobs[0]!;
  expect(job1.startedAt).toBeTruthy();
  expect(job1.finishedAt).toBeTruthy();
  expect(typeof job1.durationMs).toBe("number");
  expect(job1.durationMs!).toBeGreaterThanOrEqual(0);
  expect(stWithoutTokens.telemetry.measuredTokens).toBeNull();

  const r2 = project();
  const j2 = start(r2, make());
  writeFileSync(join(r2, "result.md"), "ok");
  report(r2, j2, "result.md", {
    input: 120,
    output: 45,
    source: "host-meter",
  });
  const stWithTokens = status(r2);
  expect(stWithTokens.telemetry.measuredTokens).toEqual({
    input: 120,
    output: 45,
    measuredTasks: 1,
  });
  expect(stWithTokens.jobs[0]?.tokens).toEqual({
    input: 120,
    output: 45,
    source: "host-meter",
  });
  expect(Object.keys(stWithTokens.selectionReasons).length).toBeGreaterThan(0);

  writeFileSync(
    join(r2, "prumo.checks.json"),
    JSON.stringify([
      { id: "quick", kind: "test", args: ["-e", "process.exit(0)"] },
    ]),
  );
  const checks = await runChecks(r2);
  expect(typeof checks[0]?.durationMs).toBe("number");
  expect(checks[0]!.durationMs!).toBeGreaterThanOrEqual(0);
});
test("rejects malformed graphs and incompatible skills", () => {
  const c = dag();
  c.tasks[2]!.dependsOn = ["T4"];
  expect(() => prepare(c, builtins)).toThrow(/Ciclo/);
  c.tasks[2]!.dependsOn = ["UNKNOWN"];
  expect(() => prepare(c, builtins)).toThrow(/dependência/);
  c.tasks[2]!.dependsOn = [];
  c.tasks[1]!.skills = ["unknown"];
  expect(() => prepare(c, builtins)).toThrow(/Skill/);
  c.tasks[1]!.skills = ["debugging", "debugging"];
  expect(() => prepare(c, builtins)).toThrow(/Duplicado/);
  c.tasks[1]!.skills = [];
  c.requirements[0]!.evidence = "check";
  expect(() => prepare(c, builtins)).toThrow(/cobertura/);
  expect(contract.safeParse({ ...make(), maxAgents: 200 }).success).toBe(false);
});
test("DAG, priority, overlap, sequential fallback and re-opening transitive work", () => {
  const r = project(),
    c = dag();
  dispatch(r, "plan", {
    contract: c,
    host: { subagents: true, authorized: true },
  });
  const batch = claim(r, true);
  expect(() =>
    dispatch(r, "build", { actor: "worker", parallel: true }),
  ).toThrow(/principal/);
  expect(batch.map((t) => t.id)).toEqual(["T3", "T2"]);
  expect(() => claim(r, true)).toThrow();
  for (const t of batch) {
    writeFileSync(join(r, t.files[0]!), "export const n=1");
    report(r, t, t.files[0]);
  }
  const last = claim(r);
  expect(last.map((t) => t.id)).toEqual(["T4"]);
  writeFileSync(join(r, "f4.ts"), "export const n=2");
  report(r, last[0]!, "f4.ts");
  dispatch(r, "optimize", { task: "T2", reason: "corrigir regra" });
  expect(status(r).jobs.map((j) => j.state)).toEqual([
    "PENDING",
    "PENDING",
    "DONE",
    "PENDING",
  ]);
});
test("blocked missing information cannot be bypassed", () => {
  const r = project();
  dispatch(r, "plan", { contract: { ...make(), missing: ["Versão alvo"] } });
  expect(() => claim(r)).toThrow();
  expect(() => dispatch(r, "resume")).toThrow();
  expect(start(r).state).toBe("RUNNING");
});
test("pause/resume preserves state and rejects stale leases, cancel revokes work", () => {
  const r = project(),
    j = start(r);
  dispatch(r, "pause");
  expect(() => claim(r)).toThrow();
  dispatch(r, "resume");
  const next = claim(r)[0]!;
  expect(next.attempts).toBe(1);
  expect(() => report(r, j)).toThrow(/Reserva/);
  dispatch(r, "cancel");
  expect(status(r).jobs[0]?.state).toBe("CANCELLED");
  expect(() => report(r, next)).toThrow();
});
test("timeout, retry, replan and loop limit", () => {
  const r = project();
  vi.useFakeTimers({ toFake: ["Date"] });
  start(r, { ...make(), timeoutMs: 1000, maxAttempts: 2 });
  vi.setSystemTime(Date.now() + 1100);
  expect(status(r).stage).toBe("BLOCKED");
  dispatch(r, "replan", {
    task: "T1",
    description: "Tentar abordagem local",
    reason: "timeout",
  });
  const j = claim(r)[0]!;
  expect(j.description).toMatch(/local/);
  dispatch(r, "report", { task: j.id, lease: j.lease, error: "falhou" });
  expect(status(r).stage).toBe("FAILED");
  expect(() => claim(r)).toThrow();
});
test("artifact, independent review, rejection, optimization, finish and stale hash", () => {
  const r = project(),
    j = start(r, { ...make(), independentReview: true });
  expect(() => report(r, j)).toThrow();
  writeFileSync(join(r, "result.md"), "ok");
  report(r, j);
  expect(() => dispatch(r, "finish")).toThrow();
  expect(() =>
    dispatch(r, "review", { actor: "author", observation: "ok" }),
  ).toThrow(/independente/);
  review(r, ["melhorar"]);
  expect(() => dispatch(r, "finish")).toThrow();
  dispatch(r, "optimize", { task: j.id, reason: "melhorar" });
  report(r, claim(r)[0]!);
  review(r);
  dispatch(r, "finish");
  expect(status(r).stage).toBe("COMPLETED");
  writeFileSync(join(r, "result.md"), "alterado");
  expect(status(r).stage).toBe("BLOCKED");
  expect(status(r).requirements[0]?.state).toBe("PENDING");
});
test("contract makes an optional check mandatory and refuses missing definitions", async () => {
  const r = project();
  start(r, { ...make(), checks: ["lint"] });
  const file = join(r, "prumo.checks.json");
  const cmd = {
    id: "other",
    kind: "lint",
    required: false,
    args: ["-e", "process.exit(1)"],
  };
  writeFileSync(file, JSON.stringify([cmd]));
  await expect(runChecks(r)).rejects.toThrow(/configurada/);
  writeFileSync(file, "\uFEFF" + JSON.stringify([{ ...cmd, id: "lint" }]));
  expect(await runChecks(r)).toMatchObject([{ required: true, passed: false }]);
});
test("configurable checks fail closed and time out", async () => {
  const r = project(),
    j = start(r);
  writeFileSync(join(r, "result.md"), "ok");
  writeFileSync(
    join(r, "prumo.checks.json"),
    JSON.stringify([
      { id: "must", kind: "security", args: ["-e", "process.exit(2)"] },
      {
        id: "slow",
        kind: "performance",
        timeoutMs: 200,
        args: ["-e", "setInterval(()=>{},1000)"],
      },
    ]),
  );
  report(r, j);
  expect(() => review(r)).toThrow(/obrigatória/);
  const checks = await runChecks(r);
  expect(checks[0]?.code).toBe(2);
  expect(checks[1]?.detail).toBe("timeout");
  expect(() => review(r)).toThrow(/obrigatória/);
});
test("progressive summaries, exact and structural matches and incremental changes", () => {
  const r = project();
  writeFileSync(
    join(r, "a.tsx"),
    [
      "export function Card(x:number){if(x>10){return x*2}for(let i=0;i<x;i++){x+=i}return x}",
      "function Next(x:number){if(x>10){return x*2}for(let i=0;i<x;i++){x+=i}return x}",
      "function Other(z:number){if(z>7){return z*5}for(let k=0;k<z;k++){z+=k}return z}",
      "function Tiny(x:number){return x+1}",
      "function Trivial(x:number){return x+1}",
      "export const useSomething=()=>1",
    ].join("\n"),
  );
  writeFileSync(join(r, "tokens.css"), ":root { --primary: blue; }");
  const analyze = () =>
    dispatch(r, "analyze", { query: "Card" }) as {
      parsed: number;
      patterns: string[];
      duplicates: { match: string }[];
    };
  const a = analyze();
  expect(a.parsed).toBe(2);
  expect(a.patterns).toEqual(
    expect.arrayContaining(["component", "hook", "token"]),
  );
  expect(a.duplicates.map((d) => d.match)).toEqual(["exact", "shape"]);
  expect(analyze().parsed).toBe(0);
  dispatch(r, "remember", {
    category: "architecture",
    note: "Camadas ".repeat(40),
  });
  expect(dispatch(r, "context", { budget: 64 })).toMatchObject({
    estimatedTokens: 64,
    actualTokens: null,
    next: 192,
  });
  writeFileSync(join(r, "a.tsx"), "function Fresh(){}");
  expect(analyze().parsed).toBe(1);
  const text = JSON.stringify(dispatch(r, "context"));
  expect(text).toContain("Fresh");
  expect(text).not.toContain("Card");
  unlinkSync(join(r, "tokens.css"));
  expect(analyze().patterns).not.toContain("token");
});
test("escapes, credentials and linked folders are rejected", () => {
  for (const path of [
    "../x",
    "a/../../x",
    "/etc/passwd",
    "C:\\file",
    "file:stream",
    ".env.local",
    "x/.git/HEAD",
    "x/.prumo/state.sqlite",
    "COM1.txt",
  ])
    expect(safePath.safeParse(path).success).toBe(false);
  const r = project(),
    other = project();
  expect(() =>
    dispatch(r, "remember", {
      category: "decision",
      note: "password=example123",
    }),
  ).toThrow();
  symlinkSync(other, join(r, "escape"), "junction");
  const j = start(r);
  expect(() => report(r, j, "escape/secret.txt")).toThrow(/Link/);
});
test("safe projection recovery, rollback and no overwrite of user edits", () => {
  const r = project(),
    file = join(r, ".prumo", "HANDOFF.md");
  unlinkSync(file);
  status(r);
  expect(readFileSync(file, "utf8")).toContain("Prumo");
  expect(() =>
    transaction(r, false, (s) => {
      s.stage = "COMPLETED";
      throw Error("crash");
    }),
  ).toThrow();
  expect(status(r).stage).toBe("INITIALIZING");
  writeFileSync(file, "custom");
  expect(() => status(r)).toThrow(/editada/);
  expect(readFileSync(file, "utf8")).toBe("custom");
});
test("imports declared text only, validates structure and conflicts", () => {
  const r = project(),
    dir = join(r, "external");
  mkdirSync(dir);
  const meta = {
    ...builtins[0],
    name: "local-task",
    description: "Tarefa de exemplo",
  };
  writeFileSync(join(dir, "metadata.json"), JSON.stringify(meta));
  writeFileSync(
    join(dir, "SKILL.md"),
    "---\nname: local-task\ndescription: Tarefa de exemplo\n---\nValide o formato e registre o resultado sanitizado.",
  );
  const imported = importSkill(dir, []);
  expect(loadSkill("local-task", [imported])).toContain("Valide");
  expect(() => importSkill(dir, [imported])).toThrow(/redundante/);
});
test("adapters pin the server to the selected project", () => {
  for (const host of ["codex", "antigravity", "claude-code", "chatgpt", "mcp"])
    expect(JSON.stringify(adapter(host, "cli.js", "my project"))).toContain(
      "my project",
    );
  expect(() => adapter("invalid", "cli", "dir")).toThrow();
});

test("catálogos podem ser lidos antes de iniciar o projeto, sem gravar nada", () => {
  const root = folder();
  for (const op of ["skills", "agents", "workflows"] as const)
    expect(run<unknown[]>(root, op)).not.toHaveLength(0);
  expect(run(root, "skills", { name: "code-reuse" })).toBeTruthy();
  expect(run(root, "prompts", { flow: "build", goal: "x" })).toBeTruthy();
  expect(run(root, "doctor")).toBeTruthy();
  expect(run(root, "capabilities")).toBeTruthy();
  expect(() => run(root, "status")).toThrow(/prumo init/);
  expect(readdirSync(root)).toEqual([]);
});
