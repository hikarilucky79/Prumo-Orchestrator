import type { findings } from "./analysis.js";
import type { ActiveProfile } from "./profiles.js";
import type { Job } from "./schema.js";
import { requirements, type State } from "./store.js";

/**
 * Responses for a model. They carry what the next decision needs and leave out
 * what the host has just sent or can ask for with `view: "full"`.
 */

export function nextStep(s: State) {
  if (!s.contract) return "Envie um plano com plan.";
  const stalled = s.jobs.find((j) => j.stalled && j.state === "PENDING");
  if (stalled && s.stage === "BLOCKED")
    return (
      "Estagnação em " +
      stalled.id +
      ". Reavalie a hipótese e use replan antes de reservar."
    );
  const running = s.jobs.filter((j) => j.state === "RUNNING").map((j) => j.id);
  const missingChecks = s.contract.checks.filter(
    (id) => !s.checks.some((c) => c.id === id && c.passed),
  );
  switch (s.stage) {
    case "BLOCKED":
    case "READY":
    case "OPTIMIZING":
      if (s.contract.missing.length)
        return "Resolva as informações ausentes e envie o plano de novo.";
      if (!running.length) return "Reserve a próxima tarefa com build.";
      break;
    case "PAUSED":
      return "Plano pausado. Use resume.";
    case "FAILED":
      return s.jobs.some((j) => j.state === "CANCELLED")
        ? "Plano cancelado. Crie um novo plano."
        : "Tentativas esgotadas. Retome somente com autorização.";
    case "VALIDATING":
      return missingChecks.length
        ? "Execute na CLI: prumo check --trust. Depois registre review."
        : "Confira as evidências. Use /prumo-finish para a auditoria final.";
    case "REVIEWING":
      return s.review?.issues.length
        ? "Reabra a tarefa afetada com optimize."
        : "Conclua com /prumo-finish.";
    case "COMPLETED":
      return "Concluído.";
  }
  if (running.length)
    return "Conclua e relate: " + running.join(", ") + " (report).";
  return "Reserve a próxima tarefa com build.";
}

export function compactStatus(s: State, profile: ActiveProfile) {
  const failed = s.checks.filter((c) => !c.passed);
  const notes = s.notes.slice(-profile.notes);
  return {
    revision: s.revision,
    stage: s.stage,
    profile: profile.name,
    goal: s.contract?.goal,
    flow: s.contract?.flow,
    executionMode: s.executionMode,
    tasks: s.jobs.map((j) => ({
      id: j.id,
      state: j.state,
      owner: j.owner,
      attempts: j.attempts,
      level: j.level,
      strategies: j.strategies,
      worker: j.worker,
      ...(j.errors.length ? { lastError: j.errors.at(-1) } : {}),
      ...(j.undeclared?.length ? { undeclared: j.undeclared } : {}),
    })),
    requirements: requirements(s).map(({ id, state, evidence, check }) => ({
      id,
      state,
      evidence: check ?? evidence,
    })),
    checks: s.checks.map((c) => ({ id: c.id, passed: c.passed })),
    ...(failed.length ? { failedChecks: failed.map((c) => c.id) } : {}),
    ...(s.review?.issues.length ? { issues: s.review.issues } : {}),
    notes,
    ...(notes.length < s.notes.length
      ? { olderNotes: s.notes.length - notes.length }
      : {}),
    next: nextStep(s),
  };
}

/** Acknowledges a change of state without repeating the plan. */
export function acknowledge(s: State, extra: object = {}) {
  return {
    revision: s.revision,
    stage: s.stage,
    tasks: Object.fromEntries(s.jobs.map((j) => [j.id, j.state])),
    ...extra,
    next: nextStep(s),
  };
}

type Findings = ReturnType<typeof findings>;
export function compactReuse(f: Findings, limit: number) {
  return {
    recommendation: f.recommendation,
    reason: f.reason,
    ...(f.unanalyzed ? { unanalyzed: f.unanalyzed } : {}),
    ...(f.candidates.length
      ? {
          candidates: f.candidates
            .slice(0, limit)
            .map((c) => `${c.file}:${c.line}-${c.end} ${c.kind} ${c.name}`),
        }
      : {}),
    ...(f.libraries.length
      ? { libraries: f.libraries.map((l) => `${l.name} (${l.for})`) }
      : {}),
  };
}
export function compactFindings(f: Findings, limit: number) {
  return {
    files: f.files,
    dependencies: f.dependencies.slice(0, 40),
    ...compactReuse(f, limit),
    duplicates: f.duplicates.map((d) => ({
      ...d,
      locations: d.locations.slice(0, 4),
    })),
    duplicateGroups: f.duplicateGroups,
    possiblyUnused: f.possiblyUnused,
    mostComplex: f.mostComplex.map(
      (c) => `${c.file}:${c.line} ${c.name} (${c.complexity})`,
    ),
  };
}

export function compactAssignment(j: Job) {
  return {
    id: j.id,
    lease: j.lease,
    deadline: j.deadline && new Date(j.deadline).toISOString(),
    description: j.description,
    files: j.files,
    outputs: j.outputs,
    inputs: j.inputs,
    dependsOn: j.dependsOn,
    skills: j.skills,
    owner: j.owner,
    attempts: j.attempts,
    ...(j.errors.length ? { lastError: j.errors.at(-1) } : {}),
  };
}
