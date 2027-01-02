import { flows } from "./flows.js";
import { selectStrategies, strategy, depth } from "./reasoning.js";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import type { z } from "zod";
import { commands, type Job, type Operation, type Stage } from "./schema.js";
import { context, findings } from "./analysis.js";
import { agents, catalog, draft, prepare, loadSkill } from "./planner.js";
import {
  loadWorkflows,
  adaptWorkflow,
  selectAgentsForPlan,
  selectSkillsContextual,
  conflicting,
  highRisk,
} from "./catalogs.js";
import { inArea } from "./paths.js";
import { suggestChecks } from "./suggest.js";
import { profiles, resolveProfile, type ActiveProfile } from "./profiles.js";
import {
  acknowledge,
  compactAssignment,
  compactFindings,
  compactReuse,
  compactStatus,
  nextStep,
} from "./views.js";
import {
  compatibilityMatrix,
  detectEnvironment,
  getPromptTemplate,
} from "../../adapters/capabilities.js";
import {
  event,
  stage,
  transaction,
  summary,
  handoff,
  emptyState,
  initialized,
  type State,
} from "./store.js";
import {
  adopt,
  artifact,
  fileHashes,
  gate,
  refresh,
  release,
  invalidate,
  config,
} from "./quality.js";
import { local, unique } from "./safety.js";

function job(s: State, id: string) {
  const j = s.jobs.find((t) => t.id === id);
  if (!j) throw Error("Tarefa desconhecida: " + id);
  return j;
}
function metrics(s: State, j: Job) {
  const scope = j.files.length
    ? Object.fromEntries(
        Object.entries(s.index).filter(([f]) => j.files.includes(f)),
      )
    : s.index;
  return {
    complexity: Object.values(scope)
      .flatMap((e) => e.symbols)
      .reduce((sum, sym) => sum + sym.complexity, 0),
    duplicates: findings(scope).duplicateGroups,
  };
}
function active(s: State) {
  if (!s.contract || ["COMPLETED", "PAUSED", "FAILED"].includes(s.stage))
    throw Error("Plano inativo: " + s.stage);
  return s.contract;
}
function finishTiming(j: Job) {
  const now = new Date().toISOString();
  j.finishedAt = now;
  if (j.startedAt) {
    const ms = Date.parse(now) - Date.parse(j.startedAt);
    if (Number.isFinite(ms) && ms >= 0) j.durationMs = Math.round(ms);
  }
}
function fail(s: State, j: Job, error: string) {
  finishTiming(j);
  release(j);
  j.stalled =
    j.failureHash === s.hash &&
    j.errors.at(-1)?.trim().toLowerCase() === error.trim().toLowerCase();
  j.failureHash = s.hash;
  if (j.stalled) event(s, "stagnation", j.id);
  j.errors.push(error);
  const limit = j.attempts >= s.contract!.maxAttempts;
  j.state = limit ? "FAILED" : "PENDING";
  event(s, "failure", j.id + " " + error);
  if (limit) {
    for (const other of s.jobs)
      if (other.state === "RUNNING") {
        finishTiming(other);
        release(other);
        other.state = "PENDING";
      }
    stage(s, "FAILED");
  } else stage(s, "BLOCKED");
}
/**
 * A correction loop gave up on a reserved task. At the limit the plan fails, as
 * with any other exhausted task. Without change it asks for another hypothesis.
 */
export function abandon(
  s: State,
  task: string,
  reason: "limite" | "sem mudança" | "orçamento",
  message: string,
) {
  const j = job(s, task);
  if (reason === "limite") j.attempts = s.contract!.maxAttempts;
  fail(s, j, message);
  if (reason === "sem mudança") j.stalled = true;
}
/** MAXIMUM asks for a second reviewer when a mistake would be expensive. */
function needsIndependentReview(s: State, profile: ActiveProfile) {
  const c = s.contract!;
  return (
    c.independentReview ||
    (profile.strictReview &&
      (s.jobs.length >= 3 ||
        highRisk([...c.risks, c.goal]) ||
        s.jobs.some((j) => j.files.some((f) => inArea(f, "security")))))
  );
}
function warnings(s: State, profile: ActiveProfile, root: string) {
  const list: string[] = [];
  if (!config(root).length)
    list.push(
      "Nenhuma verificação executável em prumo.checks.json; a conclusão dependerá só de evidência em arquivo.",
    );
  if (needsIndependentReview(s, profile))
    list.push("A revisão deverá ser feita por quem não implementou.");
  return list;
}
function whyUnavailable(s: State, capacity: number) {
  const running = s.jobs.filter((j) => j.state === "RUNNING").map((j) => j.id);
  const pending = s.jobs.filter((j) => j.state === "PENDING").map((j) => j.id);
  if (!pending.length && !running.length) return "Todas as tarefas terminaram.";
  if (!pending.length || capacity <= 0)
    return "Tarefas em andamento: " + running.join(", ") + ". Relate-as antes.";
  return (
    "Pendentes: " +
    pending.join(", ") +
    ". Aguardam dependências ou arquivos em uso" +
    (running.length ? " por " + running.join(", ") : "") +
    "."
  );
}
type Context = { profile: ActiveProfile; compact: boolean };
type Handlers = {
  [K in Operation]: (
    s: State,
    a: z.output<(typeof commands)[K]>,
    root: string,
    ctx: Context,
  ) => unknown;
};
const handlers: Handlers = {
  init: (s) => summary(s),
  doctor: (s, _, root, { profile }) => {
    const checks = config(root).map((c) => c.id);
    const suggestion = checks.length ? undefined : suggestChecks(root);
    return {
      node: process.version,
      platform: process.platform,
      schema: 2,
      profile: profile.name,
      skills: catalog(s.imports).length,
      agents: agents.length,
      workflows: loadWorkflows().length,
      checks,
      ...(suggestion ? { suggestion } : {}),
    };
  },
  status: (s, _, __, { profile, compact }) =>
    compact
      ? compactStatus(s, profile)
      : {
          ...summary(s),
          contract: s.contract,
          previous: s.previous,
          jobs: s.jobs,
          strategies: Object.fromEntries(
            [...new Set(s.jobs.flatMap((j) => j.strategies ?? []))].map(
              (id) => [id, strategy(id).name],
            ),
          ),
          selectionReasons: Object.assign(
            {},
            ...s.jobs.map((j) => j.selectionReasons ?? {}),
          ) as Record<string, string>,
          notes: s.notes,
          events: s.events,
          principal: s.principal,
          next: nextStep(s),
        },
  handoff: (s) => ({ markdown: handoff(s), events: s.events.slice(-20) }),
  agents: (_, __, ___, { compact }) =>
    compact
      ? agents.map(({ id, name, specialty, skills }) => ({
          id,
          name,
          specialty,
          skills,
        }))
      : agents,
  profile: (s, a, _, { profile }) => {
    if (a.name || a.limits) {
      const name = a.name ?? s.profile?.name ?? "BALANCED";
      // Choosing a profile by name discards limits set for the previous one.
      const limits = { ...(a.name ? {} : s.profile?.limits), ...a.limits };
      s.profile = {
        name,
        ...(Object.keys(limits).length ? { limits } : {}),
      };
      event(s, "profile", name);
    }
    return {
      active: s.profile ? resolveProfile(s.profile) : profile,
      available: Object.fromEntries(
        Object.entries(profiles).map(([name, p]) => [name, p.description]),
      ),
    };
  },
  workflows: (s, a, root, { compact }) => {
    const all = loadWorkflows();
    if (!a.id)
      return compact
        ? all.map(({ id, name, description }) => ({ id, name, description }))
        : all;
    if (!a.adapt) {
      const wf = all.find((w) => w.id === a.id);
      if (!wf) throw Error("Workflow desconhecido: " + a.id);
      return wf;
    }
    return adaptWorkflow(a.id, {
      index: s.index,
      checks: config(root).map((c) => c.id),
      goal: a.goal ?? s.contract?.goal,
    });
  },
  route: (s, a, _, { profile }) => {
    const goal = a.goal ?? s.contract?.goal;
    if (!goal) throw Error("Informe goal, ou envie um plano antes");
    const tasks =
      a.tasks ??
      (a.goal
        ? undefined
        : s.jobs
            .filter((j) => ["PENDING", "RUNNING"].includes(j.state))
            .map(({ id, description, files, dependsOn }) => ({
              id,
              description,
              files,
              dependsOn,
            })));
    const list = catalog(s.imports);
    const pick = (text: string, files: string[]) =>
      selectSkillsContextual(list, {
        goal: text,
        files,
        maxSkills: profile.maxSkills,
      });
    const routing = selectAgentsForPlan({
      tasks: (
        tasks ?? [
          { id: "T1", description: goal, files: a.files, dependsOn: [] },
        ]
      ).map((t) => ({
        ...t,
        skills: pick(t.description, t.files).selected.map((k) => k.name),
      })),
      risks: a.risks,
      maxAgents: Math.min(a.maxAgents, profile.maxParallel),
      minParallelTasks: profile.minParallelTasks,
      platformSupportsSubagents:
        a.platformSupportsSubagents || !!s.host?.subagents,
      subagentsAuthorized: a.subagentsAuthorized || !!s.host?.authorized,
    });
    return {
      profile: profile.name,
      ...routing,
      skills: pick(goal, a.files),
    };
  },
  capabilities: () => ({
    matrix: compatibilityMatrix(),
    environment: detectEnvironment(),
  }),
  prompts: (s, a, root) => {
    const vars = { goal: a.goal ?? s.contract?.goal, root };
    if (a.flow) return getPromptTemplate(a.flow, vars);
    return Object.fromEntries(
      flows.map((f) => [f, getPromptTemplate(f, vars)]),
    );
  },
  skills: (s, a, _, { compact }) => {
    if (a.name) return { body: loadSkill(a.name, s.imports) };
    const list = catalog(s.imports);
    return compact
      ? list.map(({ name, description }) => ({ name, description }))
      : list;
  },
  remember: (s, a, _, { compact }) => {
    if (!s.notes.some((n) => n.category === a.category && n.note === a.note)) {
      s.notes.push(a);
      event(s, "memory", a.category);
    }
    return compact ? { saved: a.category, notes: s.notes.length } : s.notes;
  },
  analyze: (s, a, root, { profile, compact }) => {
    const { parsed, skipped } = refresh(root, s);
    const found = findings(s.index, a.query, compact ? profile.findings : 50);
    return {
      parsed,
      skipped,
      ...(compact ? compactFindings(found, profile.findings) : found),
      ...(s.library.length || !compact ? { library: s.library } : {}),
    };
  },
  plan: (s, a, root, { profile, compact }) => {
    const following =
      s.stage === "VALIDATING" && a.previousRevision === s.revision;
    if (following) {
      refresh(root, s, true);
      gate(root, s);
    }
    if (
      s.contract &&
      !following &&
      !["COMPLETED", "FAILED"].includes(s.stage) &&
      !(
        s.jobs.every((j) => !j.attempts) &&
        (s.contract.missing.length || s.stage === "READY")
      )
    )
      throw Error("Plano em andamento. Use replan ou cancele explicitamente.");
    if (!!a.goal === !!a.contract) throw Error("Forneça goal ou contract");
    if (
      s.contract &&
      (following || s.stage === "COMPLETED" || s.stage === "FAILED")
    ) {
      s.previous = [
        ...(s.previous ?? []),
        {
          revision: s.revision,
          goal: s.contract.goal,
          stage: s.stage,
          proofs: s.jobs.flatMap((j) =>
            j.proofs.map((p) =>
              [p.criterion, p.file ?? p.observation, p.hash].join(" "),
            ),
          ),
          checks: s.checks.map(
            (c) => c.id + (c.passed ? " PASSED" : " FAILED"),
          ),
        },
      ].slice(-5);
    }
    stage(s, "ANALYZING");
    refresh(root, s);
    stage(s, "PLANNING");
    const list = catalog(s.imports);
    const c = a.contract ?? draft(a.goal!, s.index, list, profile, a.flow);
    if (a.flow) c.flow = a.flow;
    if (a.goal)
      c.checks = config(root)
        .filter((check) => check.required)
        .map((check) => check.id);
    s.host = a.host;
    if (!s.profile) profile = resolveProfile({ name: depth(c, profile) });
    if (a.goal)
      for (const t of c.tasks) t.skills = t.skills?.slice(0, profile.maxSkills);
    c.maxAgents = Math.min(c.maxAgents, profile.maxParallel);
    const plan = prepare(c, list, {
      platformSupportsSubagents: s.host?.subagents,
      subagentsAuthorized: s.host?.authorized,
      minParallelTasks: profile.minParallelTasks,
      maxSkills: profile.maxSkills,
    });
    for (const j of plan.jobs)
      Object.assign(j, selectStrategies(c, j, profile));
    for (const t of plan.jobs) for (const f of t.files) local(root, f);
    event(s, "plan", c.goal);
    delete s.principal;
    Object.assign(s, {
      complexity: plan.complexity,
      executionMode: plan.executionMode,
      realDelegation: plan.realDelegation,
      parallelWaves: plan.parallelWaves,
      jobs: plan.jobs,
      order: plan.order,
      contract: c,
      checks: [],
    });
    delete s.review;
    delete s.loops;
    refresh(root, s);
    stage(s, c.missing.length ? "BLOCKED" : "READY");
    const reuse = findings(s.index, c.goal, compact ? profile.findings : 20);
    const notes = warnings(s, profile, root);
    if (!compact) return { ...summary(s), contract: c, reuse, warnings: notes };
    return acknowledge(s, {
      profile: profile.name,
      complexity: s.complexity,
      executionMode: s.executionMode,
      realDelegation: s.realDelegation,
      agentReason: plan.agentReason,
      ...(s.jobs.length > 1 ? { parallelWaves: s.parallelWaves } : {}),
      assignments: s.jobs.map((j) => ({
        level: j.level,
        strategies: j.strategies,
        id: j.id,
        owner: j.owner,
        skills: j.skills,
      })),
      // A contract drafted here is new to the host; its own is not.
      ...(a.goal ? { requirements: c.requirements, checks: c.checks } : {}),
      ...(c.missing.length ? { missing: c.missing } : {}),
      reuse: compactReuse(reuse, profile.findings),
      warnings: notes,
    });
  },
  build: (s, a, _, { profile, compact }) => {
    const c = active(s);
    if (c.missing.length)
      throw Error("Resolva informações ausentes no contrato");
    if (s.principal && s.principal !== a.actor)
      throw Error(
        "Somente o responsável principal pode reservar tarefas. Use pause e resume para trocar.",
      );
    if (a.worker || a.lease) {
      const j = job(s, a.task ?? "");
      if (
        !a.worker ||
        !j.delegable ||
        j.lease !== a.lease ||
        j.state !== "RUNNING" ||
        j.worker ||
        a.actor === a.worker
      )
        throw Error("Confirmação de delegado inválida");
      j.worker = a.worker;
      event(s, "worker", j.id + " " + j.worker);
      return { task: j.id, worker: j.worker };
    }
    s.principal = a.actor;
    const running = s.jobs.filter((j) => j.state === "RUNNING");
    const limit =
      a.parallel &&
      s.realDelegation &&
      s.host?.authorized &&
      s.host.subagents &&
      c.maxDepth !== 0
        ? Math.min(c.maxAgents, profile.maxParallel)
        : 1;
    const capacity = limit - running.length;
    const available = s.jobs
      .filter(
        (t) =>
          t.state === "PENDING" &&
          !t.stalled &&
          t.dependsOn.every((d) => job(s, d).state === "DONE"),
      )
      .sort((a, b) => b.priority - a.priority);
    const picked: Job[] = [];
    for (const j of available) {
      if (
        picked.length >= capacity ||
        (a.task && a.task !== j.id) ||
        [...running, ...picked].some((other) => conflicting(j, other))
      )
        continue;
      if (j.attempts >= c.maxAttempts) throw Error("Tentativas esgotadas");
      if (!j.strategies || j.errors.length || j.level !== depth(c, profile))
        Object.assign(j, selectStrategies(c, j, profile));
      delete j.worker;
      j.changed = [];
      j.lease = randomUUID();
      j.deadline = Date.now() + c.timeoutMs;
      j.startedAt = new Date().toISOString();
      delete j.finishedAt;
      delete j.durationMs;
      delete j.undeclared;
      j.state = "RUNNING";
      j.actor = a.actor;
      j.attempts++;
      picked.push(j);
      event(s, "claim", j.id + " " + a.actor);
    }
    if (
      !picked.length &&
      s.jobs.some((j) => j.state === "PENDING" && j.stalled)
    )
      throw Error("Estagnação: reavalie a hipótese com replan");
    if (!picked.length)
      throw Error("Sem tarefa disponível. " + whyUnavailable(s, capacity));
    stage(s, "EXECUTING");
    const together = running.length + picked.length > 1;
    return {
      assignments: picked.map((j) => {
        const reuse = findings(
          s.index,
          j.description,
          compact ? Math.min(5, profile.findings) : 20,
        );
        j.delegable =
          limit > 1 && together && j.owner !== "main" && j.files.length <= 20;
        if (c.flow === "refator" && !j.baseline) j.baseline = metrics(s, j);
        const procedures = j.strategies?.map((id) => {
          const { name, procedure, validation, prerequisites, avoid } =
            strategy(id);
          return compact
            ? { name, procedure, validation }
            : { name, procedure, validation, prerequisites, avoid };
        });
        return {
          ...(compact ? compactAssignment(j) : j),
          level: j.level,
          procedures,
          ...(j.delegable
            ? {
                brief: {
                  role: j.owner,
                  objective: j.description,
                  scope: j.files,
                  inputs: j.inputs,
                  skills: j.skills,
                  returnFormat:
                    "Arquivos, decisão, testes e evidências por critério, sem redelegar.",
                },
              }
            : {}),
          mode: j.delegable ? "host-delegation-eligible" : "sequential",
          requirements: c.requirements.filter((r) => j.criteria.includes(r.id)),
          reuse: compact ? compactReuse(reuse, 5) : reuse,
        };
      }),
    };
  },
  report: (s, a, root, { compact }) => {
    const c = active(s),
      j = job(s, a.task);
    if (j.state !== "RUNNING" || j.lease !== a.lease)
      throw Error(
        `Reserva inválida ou expirada: ${j.id} está ${j.state}. Reserve de novo com build.`,
      );
    const answer = (extra?: object) =>
      compact ? acknowledge(s, extra) : { ...summary(s), ...extra };
    if (a.worker) {
      if (
        !j.delegable ||
        a.worker === j.actor ||
        (j.worker && j.worker !== a.worker)
      )
        throw Error("Delegação não autorizada");
      j.worker = a.worker;
    }
    if (a.error) {
      fail(s, j, a.error);
      return answer();
    }
    if (!a.decision || !a.reason)
      throw Error("Registre a decisão de reutilização e seu motivo");
    unique(
      a.evidence.map((e) => e.criterion),
      "evidência",
    );
    if (a.evidence.some((e) => !j.criteria.includes(e.criterion)))
      throw Error("Evidência fora do escopo");
    j.proofs = j.criteria.map((k) => {
      const rule = c.requirements.find((r) => r.id === k)!;
      const proof = a.evidence.find((e) => e.criterion === k);
      if (rule.evidence === "check") {
        const check = s.checks.find(
          (x) => x.id === rule.check && x.hash === s.hash && x.passed,
        );
        if (!check || proof) throw Error("Verificação exigida: " + rule.check);
        return { criterion: k, hash: s.hash, observation: check.id };
      }
      if (!proof || (j.files.length && !j.files.includes(proof.file)))
        throw Error("Evidência de arquivo ausente ou incompatível: " + k);
      return { ...proof, hash: artifact(root, proof.file) };
    });
    if (c.flow === "debug" && !a.diagnosis)
      throw Error("Informe diagnóstico, hipótese, causa e regressão");
    if (c.flow === "refator") {
      if (!a.comparison) throw Error("Compare o comportamento antes e depois");
      j.result = metrics(s, j);
    }
    j.diagnosis = a.diagnosis;
    j.comparison = a.comparison;
    j.decision = a.decision;
    j.reason = a.reason;
    j.state = "DONE";
    j.fileHashes = fileHashes(root, j.files);
    adopt(root, s, j);
    if (a.tokens) j.tokens = a.tokens;
    finishTiming(j);
    release(j);
    event(s, "report", j.id + " " + j.decision + " " + j.reason);
    if (s.jobs.every((t) => t.state === "DONE")) stage(s, "VALIDATING");
    return answer(
      j.undeclared?.length
        ? {
            warnings: [
              "Alterados fora do escopo declarado durante a reserva: " +
                j.undeclared.join(", ") +
                ". Confira na revisão.",
            ],
          }
        : {},
    );
  },
  pause: (s) => {
    active(s);
    delete s.principal;
    for (const j of s.jobs)
      if (j.state === "RUNNING") {
        release(j);
        delete j.startedAt;
        j.state = "PENDING";
        j.attempts--;
      }
    stage(s, "PAUSED");
    return summary(s);
  },
  resume: (s, a) => {
    if (a.extraAttempts) {
      const c = active({ ...s, stage: "READY" } as State);
      if (
        s.stage === "COMPLETED" ||
        s.jobs.some((j) => j.state === "CANCELLED")
      )
        throw Error("Plano concluído ou cancelado. Crie outro plano.");
      if (c.maxAttempts >= 10)
        throw Error("Limite absoluto de 10 tentativas atingido");
      c.maxAttempts = Math.min(10, c.maxAttempts + a.extraAttempts);
      event(s, "extra-attempts", String(c.maxAttempts));
      for (const j of s.jobs) if (j.state === "FAILED") j.state = "PENDING";
      if (s.stage === "FAILED") stage(s, "BLOCKED");
    }
    if (s.stage === "FAILED")
      throw Error(
        "O plano esgotou as tentativas. Autorize mais com extraAttempts.",
      );
    if (
      !a.extraAttempts &&
      !["PAUSED", "BLOCKED", "EXECUTING"].includes(s.stage)
    )
      throw Error("Nada a retomar: o plano está " + s.stage);
    if (s.contract?.missing.length) throw Error("Resolva informações ausentes");
    if (s.stage === "EXECUTING")
      for (const j of s.jobs)
        if (j.state === "RUNNING") fail(s, j, "interrupted");
    if ((s.stage as Stage) === "FAILED") return summary(s);
    if (!s.jobs.some((j) => j.state === "RUNNING")) delete s.principal;
    stage(
      s,
      s.jobs.every((j) => j.state === "DONE")
        ? s.review
          ? "REVIEWING"
          : "VALIDATING"
        : s.jobs.some((j) => j.state === "RUNNING")
          ? "EXECUTING"
          : "READY",
    );
    return summary(s);
  },
  cancel: (s) => {
    if (!s.contract || ["COMPLETED", "FAILED"].includes(s.stage))
      throw Error("Sem plano cancelável");
    for (const j of s.jobs)
      if (j.state !== "DONE") {
        if (j.state === "RUNNING") finishTiming(j);
        release(j);
        j.state = "CANCELLED";
      }
    event(s, "cancel");
    stage(s, "FAILED");
    return summary(s);
  },
  replan: (s, a, _, { profile }) => {
    active(s);
    const j = job(s, a.task);
    if (j.state !== "PENDING")
      throw Error("Replaneje apenas tarefas pendentes");
    if (j.stalled && j.description === a.description)
      throw Error("Registre uma hipótese diferente");
    delete j.stalled;
    delete j.failureHash;
    // An approval of the previous description must not reach the project.
    const loop = s.loops?.[j.id];
    if (loop?.status === "APPROVED") {
      loop.status = "STOPPED";
      delete loop.apply;
    }
    j.description = a.description;
    s.contract!.tasks.find((t) => t.id === j.id)!.description = a.description;
    const replanned = prepare(s.contract!, catalog(s.imports), {
      maxSkills: profile.maxSkills,
    }).jobs.find((t) => t.id === j.id)!;
    j.owner = replanned.owner;
    j.agentReason = replanned.agentReason;
    j.skills = replanned.skills;
    j.selectionReasons = replanned.selectionReasons;
    Object.assign(j, selectStrategies(s.contract!, j, profile));
    event(s, "replan", j.id + " " + a.reason);
    return j;
  },
  review: (s, a, root, { profile }) => {
    active(s);
    gate(root, s);
    if (s.review?.issues.length) throw Error("Resolva pendências com optimize");
    if (
      needsIndependentReview(s, profile) &&
      s.jobs.some((j) =>
        [j.actor, j.worker].some(
          (id) => id?.toLowerCase() === a.actor.toLowerCase(),
        ),
      )
    )
      throw Error(
        "Revisão independente exigida: quem implementou não pode aprovar.",
      );
    unique(a.audit?.map((x) => x.dimension) ?? [], "dimensão");
    for (const item of a.audit ?? [])
      if (["FAILED", "BLOCKED"].includes(item.status))
        a.issues.push(item.dimension + " · " + item.evidence);
    s.review = { ...a, hash: s.hash };
    stage(s, "REVIEWING");
    event(s, "review", a.actor + " " + a.observation);
    return summary(s);
  },
  optimize: (s, a) => {
    active(s);
    const j = job(s, a.task);
    if (j.state !== "DONE" || s.jobs.some((t) => t.state === "RUNNING"))
      throw Error("Finalize as reservas antes de reabrir");
    if (j.attempts >= s.contract!.maxAttempts)
      throw Error(
        "Tentativas esgotadas. Autorize mais com resume e extraAttempts.",
      );
    invalidate(s, j, a.reason);
    s.checks = [];
    stage(s, "OPTIMIZING");
    return summary(s);
  },
  finish: (s, _, root) => {
    if (s.stage === "COMPLETED") throw Error("O plano já está concluído");
    gate(root, s);
    if (
      s.stage !== "REVIEWING" ||
      !s.review ||
      s.review.hash !== s.hash ||
      s.review.issues.length
    )
      throw Error("Revisão ausente, obsoleta ou com pendências");
    stage(s, "COMPLETED");
    return {
      ...summary(s),
      ...(s.checks.length
        ? {}
        : {
            warnings: [
              "Concluído sem nenhuma verificação executada: há apenas evidência em arquivo.",
            ],
          }),
    };
  },
  context: (s, a, _, { profile }) => {
    const j = a.task ? job(s, a.task) : undefined;
    const goal = s.contract?.goal ?? "";
    const dependencies = j?.dependsOn.map((d) => job(s, d)) ?? s.jobs;
    // Reasons of reopened tasks no longer describe the code.
    const decisions = dependencies
      .filter((t) => t.state === "DONE" && t.reason)
      .map((t) => `${t.id} ${t.decision}: ${t.reason}`);
    return context(s.index, {
      query: j ? j.description : goal,
      paths: j?.files ?? [],
      notes: [
        goal,
        j?.description ?? "",
        ...s.notes.slice(-profile.notes).map((n) => n.note),
        ...decisions,
      ],
      budget: a.budget ?? profile.contextBudget,
      offset: a.offset,
    });
  },
};

/** These neither depend on the current files nor change with them. */
const withoutScan = new Set<Operation>([
  "init",
  "analyze", // scans by itself
  "plan", // scans by itself
  "cancel",
  "pause",
  "profile",
  "skills",
  "agents",
  "workflows",
  "route",
  "capabilities",
  "prompts",
  "remember",
  "doctor",
]);
/** Reference content of the installation, readable before `init`. */
const builtin = new Set<Operation>([
  "skills",
  "agents",
  "workflows",
  "capabilities",
  "prompts",
  "doctor",
]);
/** Approvals read the content of every file instead of trusting timestamps. */
const verified = new Set<Operation>(["review", "finish"]);
const summaries = new Set<Operation>([
  "init",
  "pause",
  "resume",
  "cancel",
  "review",
  "optimize",
  "finish",
]);

export type DispatchOptions = {
  /** The answer goes to a model: use the detail level of the profile. */
  forModel?: boolean;
};
function run(
  s: State,
  root: string,
  op: Operation,
  input: object,
  options: DispatchOptions,
) {
  const profile =
    s.profile || op === "plan"
      ? resolveProfile(s.profile)
      : resolveProfile({
          name: s.contract ? depth(s.contract, resolveProfile()) : "STANDARD",
        });
  const { view } = input as { view?: "compact" | "full" };
  const compact = view
    ? view === "compact"
    : !!options.forModel && profile.compact;
  const handle = handlers[op] as (
    s: State,
    a: typeof input,
    root: string,
    ctx: Context,
  ) => unknown;
  const result = handle(s, input, root, { profile, compact });
  if (!compact || !summaries.has(op)) return result;
  const { warnings } = result as { warnings?: string[] };
  return acknowledge(s, warnings ? { warnings } : {});
}
function expire(s: State) {
  if (!s.contract || s.stage === "PAUSED") return;
  for (const j of s.jobs)
    if (j.state === "RUNNING" && (j.deadline ?? 0) <= Date.now())
      fail(s, j, "timeout");
}

export function dispatch(
  root: string,
  op: Operation,
  args: unknown = {},
  options: DispatchOptions = {},
) {
  const input = commands[op].parse(args);
  root = realpathSync.native(root);
  if (builtin.has(op) && !initialized(root))
    return run(emptyState(), root, op, input, options);
  return transaction(root, op === "init", (s) => {
    expire(s);
    if (!withoutScan.has(op)) refresh(root, s, verified.has(op));
    return run(s, root, op, input, options);
  });
}

/** Several read operations over one scan, used by the dashboard. */
export function inspect<K extends Operation>(root: string, operations: K[]) {
  root = realpathSync.native(root);
  return transaction(root, false, (s) => {
    expire(s);
    refresh(root, s);
    return Object.fromEntries(
      operations.map((op) => [
        op,
        run(s, root, op, commands[op].parse({}), {}),
      ]),
    ) as Record<K, unknown>;
  });
}
