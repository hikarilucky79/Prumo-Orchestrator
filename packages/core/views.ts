import type { findings } from "./analysis.js";
import type { ActiveProfile } from "./profiles.js";
import type { Job } from "./schema.js";
import { requirements, type State } from "./store.js";

/**
 * Responses for a model. They carry what the next decision needs and leave out
 * what the host has just sent or can ask for with `view: "full"`.
 */

export function nextStep(s: State) {
  if (!s.contract) return "Envie um plano com prumo_plan.";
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
      if (!running.length) return "Reserve a próxima tarefa com prumo_build.";
      break;
    case "PAUSED":
      return "Plano pausado. Use prumo_resume.";
    case "FAILED":
      return "Plano encerrado. Autorize novas tentativas com prumo_resume e extraAttempts ou crie outro plano.";
    case "VALIDATING":
      return missingChecks.length
        ? "Execute na CLI: prumo check --trust. Depois registre prumo_review."
        : "Registre a revisão com prumo_review.";
    case "REVIEWING":
      return s.review?.issues.length
        ? "Reabra a tarefa afetada com prumo_optimize."
        : "Conclua com prumo_finish.";
    case "COMPLETED":
      return "Concluído.";
  }
  if (running.length)
    return "Conclua e relate: " + running.join(", ") + " (prumo_report).";
  return "Reserve a próxima tarefa com prumo_build.";
}

export function compactStatus(s: State, profile: ActiveProfile) {
  const failed = s.checks.filter((c) => !c.passed);
  const notes = s.notes.slice(-profile.notes);
  return {
    revision: s.revision,
    stage: s.stage,
    profile: profile.name,
    goal: s.contract?.goal,
    executionMode: s.executionMode,
    tasks: s.jobs.map((j) => ({
      id: j.id,
      state: j.state,
      owner: j.owner,
      attempts: j.attempts,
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
    skills: j.skills,
    owner: j.owner,
    attempts: j.attempts,
    ...(j.errors.length ? { lastError: j.errors.at(-1) } : {}),
  };
}
