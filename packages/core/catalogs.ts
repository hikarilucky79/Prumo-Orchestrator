import { readFileSync } from "node:fs";
import { join } from "node:path";
import { base } from "./version.js";
import { z } from "zod";
import type { Index } from "./analysis.js";
import { inArea, type Area } from "./paths.js";
import { id, line } from "./safety.js";
import { mentions, plain, terms } from "./text.js";

const slug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)
  .refine(
    (v) => !Object.hasOwn(Object.prototype, v),
    "Identificador reservado",
  );

const skillName = z
  .string()
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)
  .max(64);

const strings = z.array(line).min(1);

export const agentToolSchema = z.enum([
  "context",
  "skills",
  "analyze",
  "report",
  "review",
]);

export const agentSchema = z.strictObject({
  id,
  name: line,
  specialty: skillName,
  responsibilities: strings,
  activationConditions: strings,
  allowedTools: z.array(agentToolSchema).min(1),
  fileScope: strings,
  requiredContext: strings,
  expectedResult: line,
  completionCriteria: strings,
  executionLimits: line,
  skills: z.array(skillName).min(1),
});
export type AgentDefinition = z.infer<typeof agentSchema>;

export const skillMetadataSchema = z.strictObject({
  name: skillName,
  category: id,
  description: line,
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  when: strings,
  exclude: z.array(line),
  dependencies: z.array(skillName),
  conflicts: z.array(skillName).default([]),
  priority: z.int().min(0).max(100),
  tools: z.array(z.enum(["analyze", "context", "skills", "report"])).min(1),
  inputs: strings,
  outputs: strings,
  validation: strings,
  examples: strings,
});
export type SkillMetadata = z.infer<typeof skillMetadataSchema>;

export const workflowStageSchema = z.strictObject({
  id: slug,
  name: line,
  agent: id,
  skills: z.array(skillName).min(1),
  expectedOutput: line,
  checks: z.array(id),
  parallelizable: z.boolean(),
  optionalWhen: line.optional(),
});
export type WorkflowStage = z.infer<typeof workflowStageSchema>;

export const workflowSchema = z.strictObject({
  id: slug,
  name: line,
  description: line,
  projectTypes: strings,
  adaptationHints: strings,
  stages: z.array(workflowStageSchema).min(1),
});
export type WorkflowDefinition = z.infer<typeof workflowSchema>;

let cachedAgents: AgentDefinition[] | null = null;
let cachedSkills: SkillMetadata[] | null = null;
let cachedWorkflows: WorkflowDefinition[] | null = null;

export function loadAgents(): AgentDefinition[] {
  if (!cachedAgents) {
    const raw = JSON.parse(
      readFileSync(join(base, "agents/catalog.json"), "utf8"),
    );
    cachedAgents = z.array(agentSchema).parse(raw);
  }
  return structuredClone(cachedAgents);
}

export function loadBuiltinSkills(): SkillMetadata[] {
  if (!cachedSkills) {
    const raw = JSON.parse(
      readFileSync(join(base, "skills/catalog.json"), "utf8"),
    );
    cachedSkills = z.array(skillMetadataSchema).parse(raw);
  }
  return structuredClone(cachedSkills);
}

export function loadWorkflows(): WorkflowDefinition[] {
  if (!cachedWorkflows) {
    const raw = JSON.parse(
      readFileSync(join(base, "workflows/catalog.json"), "utf8"),
    );
    cachedWorkflows = z.array(workflowSchema).parse(raw);
  }
  return structuredClone(cachedWorkflows);
}

export function detectSkillConflicts(
  list: SkillMetadata[],
  names: string[],
): Array<{ a: string; b: string; reason: string }> {
  const byName = new Map(list.map((s) => [s.name, s]));
  const uniqueNames = [...new Set(names)];
  const seenPairs = new Set<string>();
  const conflicts: Array<{ a: string; b: string; reason: string }> = [];

  for (let i = 0; i < uniqueNames.length; i++) {
    const aName = uniqueNames[i];
    if (!aName) continue;
    const skillA = byName.get(aName);
    if (!skillA) continue;
    for (let j = i + 1; j < uniqueNames.length; j++) {
      const bName = uniqueNames[j];
      if (!bName) continue;
      const skillB = byName.get(bName);
      if (!skillB) continue;
      const aBlocksB = skillA.conflicts.includes(bName);
      const bBlocksA = skillB.conflicts.includes(aName);
      if (!aBlocksB && !bBlocksA) continue;
      const [first, second] = aName < bName ? [aName, bName] : [bName, aName];
      const key = `${first}::${second}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      conflicts.push({
        a: first,
        b: second,
        reason: `Escopos declarados como conflitantes entre "${first}" e "${second}"; separe em tarefas distintas quando ambos forem necessários.`,
      });
    }
  }
  return conflicts;
}

const areaSkills: { area: Area; skills: string[]; label: string }[] = [
  {
    area: "interface",
    skills: ["frontend-design"],
    label: "arquivos de interface",
  },
  { area: "graphics", skills: ["threejs-optimization"], label: "recursos 3D" },
  { area: "server", skills: ["backend-development"], label: "servidor ou API" },
  {
    area: "database",
    skills: ["database-optimization"],
    label: "esquema ou consultas",
  },
  { area: "test", skills: ["unit-testing"], label: "arquivos de teste" },
  { area: "e2e", skills: ["e2e-testing"], label: "fluxos de navegador" },
  {
    area: "security",
    skills: ["security-review"],
    label: "autenticação ou segurança",
  },
  { area: "docs", skills: ["documentation"], label: "documentação" },
];

/** The author can veto a skill with "skip:name" or an excluded phrase. */
export function excludedBy(skill: SkillMetadata, goal: string) {
  const text = " " + plain(goal).toLowerCase() + " ";
  return (
    text.includes("skip:" + skill.name) ||
    skill.exclude.some((phrase) =>
      text.includes(" " + plain(phrase).toLowerCase()),
    )
  );
}

export function selectSkillsContextual(
  list: SkillMetadata[],
  opts: {
    goal: string;
    files?: string[];
    preferred?: string;
    projectType?: string;
    technologies?: string[];
    stage?: string;
    constraints?: string[];
    maxSkills?: number;
    /** Offers code-reuse when nothing matches. */
    fallback?: boolean;
  },
): {
  selected: Array<{
    name: string;
    reason: string;
    priority: number;
    category: string;
  }>;
  dependencies: string[];
  conflicts: Array<{ a: string; b: string; reason: string }>;
  skippedCount: number;
} {
  const maxSkills = Math.max(
    1,
    Math.min(opts.maxSkills ?? 6, list.length || 1),
  );
  const files = opts.files ?? [];
  const text = [opts.goal, opts.stage].join(" ");
  const veto = [text, ...(opts.constraints ?? [])].join(" ");
  const stack = terms(
    [
      opts.projectType,
      ...(opts.technologies ?? []),
      ...files.map((f) => f.split(".").at(-1)),
    ].join(" "),
  );
  const words = terms(text);

  type Scored = {
    skill: SkillMetadata;
    score: number;
    reasons: string[];
  };

  const candidates: Scored[] = [];
  for (const skill of list) {
    if (excludedBy(skill, veto)) continue;
    let score = 0;
    const reasons: string[] = [];
    if (opts.preferred === skill.name) {
      score += 200;
      reasons.push("especialidade do fluxo");
    }
    const matched = skill.when.filter((phrase) => mentions(words, phrase));
    // "bug" and "defeito" are one concept and count once.
    const distinct = new Set(matched.map((m) => [...terms(m)].join(" ")));
    if (distinct.size) {
      score += distinct.size * 30;
      reasons.push("termos do pedido: " + matched.slice(0, 3).join(", "));
    }
    for (const hint of areaSkills) {
      const file = hint.skills.includes(skill.name)
        ? files.find((f) => inArea(f, hint.area))
        : undefined;
      if (file) {
        score += 22;
        reasons.push(`${hint.label} (${file})`);
      }
    }
    const hints = score ? skill.when.filter((w) => mentions(stack, w)) : [];
    if (hints.length) {
      score += 10;
      reasons.push("stack: " + hints.slice(0, 2).join(", "));
    }
    if (score > 0) {
      score += Math.round(skill.priority / 10);
      candidates.push({ skill, score, reasons });
    }
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      b.skill.priority - a.skill.priority ||
      a.skill.name.localeCompare(b.skill.name),
  );

  const selected: Array<{
    name: string;
    reason: string;
    priority: number;
    category: string;
  }> = [];
  const selectedNames: string[] = [];
  const byName = new Map(list.map((s) => [s.name, s]));

  function canAddWithoutConflict(name: string) {
    const all = new Set<string>(),
      path = new Set<string>();
    function compatible(n: string): boolean {
      if (all.has(n)) return true;
      const skill = byName.get(n);
      if (!skill || path.has(n) || excludedBy(skill, veto)) return false;
      path.add(n);
      if (!skill.dependencies.every(compatible)) return false;
      path.delete(n);
      all.add(n);
      return true;
    }
    return (
      [...selectedNames, name].every(compatible) &&
      !detectSkillConflicts(list, [...all]).length
    );
  }

  for (const cand of candidates) {
    if (selected.length >= maxSkills) break;
    if (!canAddWithoutConflict(cand.skill.name)) continue;
    selected.push({
      name: cand.skill.name,
      reason: cand.reasons.join("; "),
      priority: cand.skill.priority,
      category: cand.skill.category,
    });
    selectedNames.push(cand.skill.name);
  }

  if (selected.length === 0 && opts.fallback !== false) {
    const baseline = ["code-reuse"];
    for (const name of baseline) {
      if (selected.length >= maxSkills) break;
      const skill = byName.get(name);
      if (!skill) continue;
      if (excludedBy(skill, text)) continue;
      if (!canAddWithoutConflict(name)) continue;
      selected.push({
        name: skill.name,
        reason:
          "nenhum termo específico; base para qualquer alteração de código",
        priority: skill.priority,
        category: skill.category,
      });
      selectedNames.push(skill.name);
    }
  }

  const dependencySet = new Set<string>();
  const visiting = new Set<string>();

  function collectDeps(name: string) {
    const skill = byName.get(name);
    if (!skill || visiting.has(name)) return;
    visiting.add(name);
    for (const dep of skill.dependencies) {
      collectDeps(dep);
      if (!selectedNames.includes(dep)) {
        dependencySet.add(dep);
      }
    }
    visiting.delete(name);
  }

  for (const item of selected) {
    collectDeps(item.name);
  }

  const dependencies = [...dependencySet];
  const conflicts = detectSkillConflicts(list, [
    ...selectedNames,
    ...dependencies,
  ]);
  const skippedCount = Math.max(
    0,
    list.length - selected.length - dependencies.length,
  );

  return {
    selected,
    dependencies,
    conflicts,
    skippedCount,
  };
}

type RoutedTask = {
  id: string;
  description: string;
  files: string[];
  dependsOn: string[];
  skills: string[];
  owner?: string;
};

/** Tasks without declared files may touch anything, so they run alone. */
export function conflicting(a: { files: string[] }, b: { files: string[] }) {
  if (!a.files.length || !b.files.length) return true;
  const names = new Set(a.files.map((f) => f.toLowerCase()));
  return b.files.some((f) => names.has(f.toLowerCase()));
}

/** Groups of tasks that can really be open together. */
function buildParallelWaves(tasks: RoutedTask[]): string[][] {
  const ids = new Set(tasks.map((t) => t.id));
  const placed = new Set<string>();
  const waves: string[][] = [];
  while (placed.size < tasks.length) {
    const wave: RoutedTask[] = [];
    for (const t of tasks)
      if (
        !placed.has(t.id) &&
        t.dependsOn.every((d) => !ids.has(d) || placed.has(d)) &&
        !wave.some((other) => conflicting(t, other))
      )
        wave.push(t);
    if (!wave.length) throw Error("Ciclo entre tarefas");
    waves.push(wave.map((t) => t.id));
    for (const t of wave) placed.add(t.id);
  }
  return waves;
}

const agentAreas: Record<string, Area[]> = {
  "frontend-developer": ["interface"],
  "ui-ux-designer": ["visual"],
  "backend-developer": ["server"],
  "database-engineer": ["database"],
  "qa-engineer": ["test", "e2e"],
  "documentation-writer": ["docs"],
  "security-reviewer": ["security"],
  "performance-engineer": ["performance", "graphics"],
  "accessibility-reviewer": ["accessibility"],
};

export function highRisk(risks: string[]) {
  return risks.some((r) =>
    /seguran|security|autentic|auth|permiss|migra|produ[cç]|dados|pagament|payment/i.test(
      r,
    ),
  );
}

function chooseAgent(task: RoutedTask, agents: AgentDefinition[]) {
  if (
    task.owner &&
    (task.owner === "main" || agents.some((a) => a.id === task.owner))
  )
    return {
      agentId: task.owner,
      reason: `Responsável "${task.owner}" definido explicitamente na tarefa.`,
    };
  let best = {
    agentId: "main",
    score: 0,
    reason: "Nenhum especialista corresponde à tarefa.",
  };
  for (const agent of agents) {
    let score = 0;
    const reasons: string[] = [];
    if (task.skills.includes(agent.specialty)) {
      score += 50;
      reasons.push(`especialidade direta (${agent.specialty})`);
    }
    const overlap = agent.skills.filter((s) => task.skills.includes(s));
    if (overlap.length) {
      score += overlap.length * 18;
      reasons.push(`skills compatíveis (${overlap.slice(0, 3).join(", ")})`);
    }
    if (
      agentAreas[agent.id]?.some((area) =>
        task.files.some((f) => inArea(f, area)),
      )
    ) {
      score += 14;
      reasons.push("escopo de arquivos compatível");
    }
    if (score > best.score)
      best = { agentId: agent.id, score, reason: reasons.join("; ") };
  }
  return { agentId: best.agentId, reason: best.reason };
}

/**
 * Agents are worthwhile only when tasks can run at the same time. A chain of
 * tasks, however long, stays with the main agent.
 */
export function selectAgentsForPlan(opts: {
  tasks: RoutedTask[];
  risks: string[];
  maxAgents: number;
  minParallelTasks?: number;
  platformSupportsSubagents?: boolean;
  subagentsAuthorized?: boolean;
}): {
  complexity: "simple" | "medium" | "complex";
  executionMode: "main-only" | "native-subagents" | "sequential-roles";
  realDelegation: boolean;
  reason: string;
  parallelWaves: string[][];
  assignments: Array<{ taskId: string; agentId: string; reason: string }>;
} {
  const count = opts.tasks.length;
  const complexity = count <= 1 ? "simple" : count <= 4 ? "medium" : "complex";
  const parallelWaves = buildParallelWaves(opts.tasks);
  if (count <= 1)
    return {
      complexity,
      executionMode: "main-only",
      realDelegation: false,
      reason: "Uma tarefa: o agente principal executa diretamente.",
      parallelWaves,
      assignments: opts.tasks.map((t) => ({
        taskId: t.id,
        agentId: "main",
        reason: "Tarefa única.",
      })),
    };
  const widest = Math.max(...parallelWaves.map((w) => w.length));
  const needed = opts.minParallelTasks ?? 2;
  const agents = loadAgents();
  const assignments = opts.tasks.map((t) => ({
    taskId: t.id,
    ...chooseAgent(t, agents),
  }));
  const profitable = parallelWaves.some(
    (w) =>
      w.length >= needed &&
      w.some((id) => {
        const t = opts.tasks.find((t) => t.id === id)!;
        return (
          t.files.length <= 20 &&
          assignments.some((a) => a.taskId === id && a.agentId !== "main")
        );
      }),
  );
  const obstacles = [
    profitable ? "" : "custo de contexto sem especialização independente",
    opts.platformSupportsSubagents ? "" : "o host não declarou subagentes",
    opts.subagentsAuthorized ? "" : "a delegação não foi autorizada",
    opts.maxAgents > 1 ? "" : "maxAgents é 1",
    widest >= needed
      ? ""
      : `no máximo ${widest} tarefa(s) podem ocorrer juntas (mínimo ${needed})`,
  ].filter(Boolean);
  const delegate = !obstacles.length;
  const risk = highRisk(opts.risks)
    ? " Há risco elevado: prefira revisão por outro agente ou pessoa."
    : "";
  return {
    complexity,
    executionMode: delegate ? "native-subagents" : "sequential-roles",
    realDelegation: delegate,
    reason:
      (delegate
        ? `Até ${Math.min(widest, opts.maxAgents)} tarefas independentes podem ocorrer juntas.`
        : `Execução sequencial: ${obstacles.join("; ")}.`) + risk,
    parallelWaves,
    assignments,
  };
}

export function adaptWorkflow(
  workflowId: string,
  opts: {
    index: Index;
    checks: string[];
    goal?: string;
    platformSupportsSubagents?: boolean;
    subagentsAuthorized?: boolean;
  },
): {
  workflow: WorkflowDefinition;
  adaptedStages: Array<{
    id: string;
    name: string;
    agent: string;
    skills: string[];
    expectedOutput: string;
    checks: string[];
    parallelizable: boolean;
    skipped?: boolean;
    adaptationReason?: string;
  }>;
  notes: string[];
} {
  const workflows = loadWorkflows();
  const workflow = workflows.find((w) => w.id === workflowId);
  if (!workflow) throw Error("Workflow desconhecido: " + workflowId);

  const filePaths = Object.keys(opts.index);
  const deps = new Set(
    Object.values(opts.index).flatMap((entry) => entry.dependencies),
  );
  const checkSet = new Set(opts.checks);

  const goalWords = terms(opts.goal ?? "");
  const touches = (area: Area) => filePaths.some((f) => inArea(f, area));
  const uses = (pattern: RegExp) => [...deps].some((d) => pattern.test(d));
  const present = {
    database:
      touches("database") ||
      uses(/prisma|drizzle|^pg$|mysql|sqlite|mongoose|typeorm|knex/i),
    graphics:
      touches("graphics") ||
      uses(/^three$|@react-three|babylon/i) ||
      ["3d", "three", "threejs", "webgl"].some((w) => goalWords.has(w)),
    e2e: touches("e2e") || uses(/playwright|cypress/i),
    interface:
      touches("interface") ||
      uses(/react|^vue$|svelte|^next$|nuxt|vite$|tailwind|astro/i),
    server:
      touches("server") ||
      uses(/express|fastify|hono|^koa$|nest|@modelcontextprotocol\/sdk/i),
  };
  // The first rule that matches the condition of the stage decides.
  const conditions: [RegExp, keyof typeof present, string][] = [
    [/database|banco|sql|migration/, "database", "sem banco de dados"],
    [/three|3d|webgl/, "graphics", "sem Three.js ou WebGL"],
    [/e2e|playwright|cypress/, "e2e", "sem suíte de navegador"],
    [/frontend|\bui\b|interface/, "interface", "sem interface"],
    [/backend|\bapi\b|servidor|server/, "server", "sem servidor ou API"],
  ];

  const notes: string[] = [];
  const missingChecks = new Set<string>();
  const canParallelize =
    Boolean(opts.platformSupportsSubagents) &&
    Boolean(opts.subagentsAuthorized);

  if (!canParallelize) {
    notes.push(
      "Etapas marcadas como paralelizáveis serão executadas sequencialmente (subagentes nativos não disponíveis ou não autorizados).",
    );
  }

  const adaptedStages = workflow.stages.map((st) => {
    const matchedChecks = st.checks.filter((c) => checkSet.has(c));
    for (const c of st.checks) {
      if (!checkSet.has(c)) missingChecks.add(c);
    }

    let skipped = false;
    const reasons: string[] = [];
    const opt = st.optionalWhen?.toLowerCase() ?? "";

    const rule = conditions.find(([pattern]) => pattern.test(opt));
    if (rule && !present[rule[1]]) {
      skipped = true;
      reasons.push(rule[2] + " no projeto ou no pedido");
    }

    if (
      !skipped &&
      st.checks.length > 0 &&
      matchedChecks.length < st.checks.length
    ) {
      const absent = st.checks.filter((c) => !checkSet.has(c));
      reasons.push(`checks ausentes no projeto: ${absent.join(", ")}`);
    }

    const parallelizable = !skipped && st.parallelizable && canParallelize;
    if (!skipped && st.parallelizable && !canParallelize) {
      reasons.push(
        "executada sequencialmente por ausência de delegação nativa autorizada",
      );
    }

    const result: {
      id: string;
      name: string;
      agent: string;
      skills: string[];
      expectedOutput: string;
      checks: string[];
      parallelizable: boolean;
      skipped?: boolean;
      adaptationReason?: string;
    } = {
      id: st.id,
      name: st.name,
      agent: st.agent,
      skills: [...st.skills],
      expectedOutput: st.expectedOutput,
      checks: matchedChecks,
      parallelizable,
    };

    if (skipped) result.skipped = true;
    if (reasons.length > 0) result.adaptationReason = reasons.join("; ");
    return result;
  });

  if (missingChecks.size > 0) {
    notes.push(
      `Checks sugeridos ainda não configurados em prumo.checks.json: ${[...missingChecks].join(", ")}.`,
    );
  }
  if (filePaths.length === 0) {
    notes.push(
      "Índice do projeto está vazio; execute analyze antes de adaptar etapas condicionais com precisão.",
    );
  }

  return { workflow, adaptedStages, notes };
}
