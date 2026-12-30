#!/usr/bin/env node
// Text a model receives during one complete change, on real source code.
// Usage: node benchmarks/flow.mjs [--dist DIR]
import { appendFileSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { dist: { type: "string", default: "dist" } },
});
const { dispatch } = await import(
  pathToFileURL(resolve(values.dist, "packages/core/engine.js")).href
);
const repo = resolve(import.meta.dirname, "..");
const root = mkdtempSync(join(tmpdir(), "prumo-flow-"));
const chars = {};
const call = (op, args = {}) => {
  const result = dispatch(root, op, args, { forModel: true });
  chars[op] = (chars[op] ?? 0) + JSON.stringify(result).length;
  return result;
};
try {
  for (const path of ["packages", "adapters", "apps/dashboard/src"])
    cpSync(join(repo, path), join(root, path), { recursive: true });
  cpSync(join(repo, "package.json"), join(root, "package.json"));
  const goal = "Mostrar no status a duração da última verificação";
  const file = "packages/core/views.ts";
  call("init");
  call("analyze", { query: goal });
  call("plan", {
    contract: {
      goal,
      projectType: "library",
      expected: goal,
      features: [goal],
      scope: [file],
      constraints: [],
      technologies: ["TypeScript"],
      behaviors: [goal],
      edgeCases: [],
      risks: [],
      missing: [],
      strategy: "Menor mudança",
      testing: ["Teste existente"],
      done: "Duração visível",
      requirements: [
        {
          id: "R1",
          description: goal,
          kind: "functional",
          acceptance: goal,
          evidence: "artifact",
        },
      ],
      tasks: [
        {
          id: "T1",
          description: goal,
          inputs: [],
          outputs: [file],
          files: [file],
          dependsOn: [],
          skills: [],
          criteria: ["R1"],
        },
      ],
    },
  });
  const [task] = call("build", { actor: "main" }).assignments;
  call("context", { task: "T1" });
  appendFileSync(join(root, file), "\nexport const measured = true;\n");
  call("report", {
    task: "T1",
    lease: task.lease,
    decision: "EXTEND",
    reason: "Campo novo na resposta existente",
    evidence: [{ criterion: "R1", file, observation: "Campo incluído" }],
  });
  call("status");
  call("review", { actor: "main", observation: "Mudança conferida" });
  call("finish");
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
const total = Object.values(chars).reduce((a, b) => a + b, 0);
console.log(JSON.stringify({ unit: "characters", total, ...chars }, null, 2));
