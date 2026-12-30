import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(), "prumo-"));
const cli = join(import.meta.dirname, "../dist/apps/cli/index.js");
for (const file of [
  "sum.js",
  "sum.test.js",
  "prumo.checks.json",
  "plan.json",
]) {
  copyFileSync(join(import.meta.dirname, "calculator", file), join(root, file));
}

function run(action, ...args) {
  const output = execFileSync(
    process.execPath,
    [cli, action, ...args, "--root", root],
    {
      encoding: "utf8",
    },
  );
  if (action === "check") return console.log(output);
  return JSON.parse(output);
}

console.log(root);
run("init");
run("analyze", "sum");
run("plan", "--file", "plan.json");
const [task] = run("build").assignments;
run("check", "--trust");
run(
  "report",
  JSON.stringify({
    task: task.id,
    lease: task.lease,
    decision: "REUSE",
    reason: "A função existente passou nos testes.",
  }),
);
const quality = JSON.parse(
  readFileSync(join(root, ".prumo/QUALITY.json"), "utf8"),
);
assert.equal(quality.checks[0].id, "addition");
assert.equal(quality.checks[0].passed, true);
assert.equal(quality.requirements[0].state, "VERIFIED");
run(
  "review",
  "Demonstração automática: conferidos o resultado de addition e a cobertura de R1.",
);
assert.equal(run("finish").stage, "COMPLETED");
console.log(run("handoff").markdown);
