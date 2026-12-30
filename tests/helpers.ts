import { afterEach } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { dispatch } from "../packages/core/engine.js";
import type { Contract, Job, Operation } from "../packages/core/schema.js";
import type { summary } from "../packages/core/store.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0))
    rmSync(d, { recursive: true, force: true, maxRetries: 5 });
});

export function write(root: string, files: Record<string, string | Buffer>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}
export function folder(files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), "prumo regressão "));
  dirs.push(root);
  write(root, files);
  return root;
}
export function project(files: Record<string, string> = {}) {
  const root = folder(files);
  dispatch(root, "init");
  return root;
}

type TaskInput = {
  id: string;
  description?: string;
  files?: string[];
  dependsOn?: string[];
  skills?: string[];
};
/** A valid contract with one artifact requirement per task. */
export function plan(
  tasks: TaskInput[],
  extra: Partial<Contract> = {},
): Contract {
  return {
    goal: "Entregar as partes combinadas",
    projectType: "biblioteca",
    expected: "Partes prontas",
    features: ["partes"],
    scope: ["src"],
    constraints: [],
    technologies: ["TypeScript"],
    behaviors: ["funciona"],
    edgeCases: [],
    risks: [],
    missing: [],
    strategy: "direta",
    testing: ["conferir"],
    done: "Partes conferidas",
    requirements: tasks.map((t) => ({
      id: "R-" + t.id,
      description: "Parte " + t.id,
      kind: "functional" as const,
      acceptance: "Existe",
      evidence: "artifact" as const,
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      description: t.description ?? "Parte " + t.id,
      inputs: [],
      outputs: ["parte"],
      files: t.files ?? [],
      dependsOn: t.dependsOn ?? [],
      priority: 50,
      skills: t.skills ?? [],
      criteria: ["R-" + t.id],
    })),
    checks: [],
    maxAgents: 1,
    maxAttempts: 3,
    timeoutMs: 1800000,
    independentReview: false,
    ...extra,
  };
}

export type Assignment = Job & { mode: string };
export type Status = ReturnType<typeof summary> & { jobs: Job[] };

export const run = <T = Record<string, unknown>>(
  root: string,
  op: Operation,
  args: object = {},
) => dispatch(root, op, args) as T;
export const status = (root: string) => run<Status>(root, "status");
export const claim = (root: string, args: object = {}) =>
  run<{ assignments: Assignment[] }>(root, "build", { actor: "autor", ...args })
    .assignments;
export const deliver = (root: string, job: Job, file: string) =>
  run(root, "report", {
    task: job.id,
    lease: job.lease,
    decision: "CREATE",
    reason: "Não havia equivalente",
    evidence: [
      { criterion: job.criteria[0], file, observation: "Conferido no arquivo" },
    ],
  });
export const approve = (root: string, actor = "revisor") =>
  run(root, "review", { actor, observation: "Resultado conferido" });
