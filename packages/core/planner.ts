import { base } from "./version.js";
import { contract, type Contract, type Job } from "./schema.js";
import { unique, read, sensitive } from "./safety.js";
import type { Index } from "./analysis.js";
import { terms } from "./text.js";
import type { ActiveProfile } from "./profiles.js";
import {
  skillMetadataSchema,
  excludedBy,
  loadAgents,
  loadBuiltinSkills,
  loadWorkflows,
  detectSkillConflicts,
  selectSkillsContextual,
  selectAgentsForPlan,
  type AgentDefinition,
  type SkillMetadata,
  type WorkflowDefinition,
} from "./catalogs.js";

export type Skill = SkillMetadata;
export type Imported = { meta: Skill; body: string };
export const builtins: SkillMetadata[] = loadBuiltinSkills();
export const agents: AgentDefinition[] = loadAgents();
export const workflows: WorkflowDefinition[] = loadWorkflows();
export const catalog = (imports: Imported[]): SkillMetadata[] => [
  ...builtins,
  ...imports.map((s) => s.meta),
];
export function loadSkill(name: string, imports: Imported[]) {
  const external = imports.find((s) => s.meta.name === name);
  if (external) return external.body;
  if (!builtins.some((s) => s.name === name))
    throw Error("Skill ausente: " + name);
  return read(base, "skills/" + name + "/SKILL.md").replace(
    /\bprumo_([a-z]+)\b/g,
    "$1",
  );
}
export function importSkill(dir: string, imports: Imported[]) {
  const meta = skillMetadataSchema.parse(
    JSON.parse(read(dir, "metadata.json")),
  );
  const body = read(dir, "SKILL.md").replaceAll("\r\n", "\n");
  const header = `---\nname: ${meta.name}\ndescription: ${meta.description}\n---\n`;
  if (!body.startsWith(header))
    throw Error(
      "SKILL.md inválido: name e description do cabeçalho devem ser iguais aos de metadata.json",
    );
  if (body.slice(header.length).trim().length < 40)
    throw Error("SKILL.md inválido: o procedimento está vazio ou curto demais");
  if (sensitive.test(body))
    throw Error("SKILL.md inválido: remova credenciais ou segredos do texto");
  const list = catalog(imports);
  if (
    list.some((s) => s.name === meta.name || s.description === meta.description)
  )
    throw Error("Skill redundante");
  resolveSkills([...list, meta], [meta.name], "");
  return { meta, body };
}
function resolveSkills(list: SkillMetadata[], names: string[], goal: string) {
  unique(names, "skill");
  const ordered = new Set<string>(),
    stack = new Set<string>();
  function add(name: string) {
    if (ordered.has(name)) return;
    const s = list.find((x) => x.name === name);
    if (!s) throw Error("Skill ausente: " + name);
    if (stack.has(name)) throw Error("Skill com dependência cíclica: " + name);
    if (excludedBy(s, goal))
      throw Error("Skill excluída pelo objetivo: " + name);
    stack.add(name);
    s.dependencies.forEach(add);
    ordered.add(name);
    stack.delete(name);
  }
  names.forEach(add);
  const resolved = [...ordered];
  const conflicts = detectSkillConflicts(list, resolved);
  if (conflicts.length)
    throw Error(
      "Conflito de skills: " +
        conflicts.map((c) => `${c.a} x ${c.b} (${c.reason})`).join("; "),
    );
  return resolved;
}
const projectTypes: [string, string, string, string][] = [
  [
    "bug fix erro falha",
    "bug",
    "Reproduzir a falha e confirmar a correção",
    "debugging",
  ],
  [
    "refatorar",
    "refatoração",
    "Preservar a API e os resultados observáveis",
    "refactoring",
  ],
  [
    "3d three threejs webgl",
    "aplicação 3D",
    "Validar framerate, descarte de memória e fallback",
    "threejs-optimization",
  ],
  [
    "landing",
    "landing page",
    "Conferir CTA, teclado e larguras extremas",
    "responsive-design",
  ],
  [
    "mobile android ios",
    "mobile",
    "Testar gesto, rotação e perda de rede",
    "responsive-design",
  ],
  [
    "saas",
    "SaaS",
    "Isolar dados entre contas e validar permissões",
    "security-review",
  ],
  [
    "api rest endpoint",
    "API REST",
    "Conferir status, esquema e entrada inválida",
    "backend-development",
  ],
  [
    "banco sql sqlite migration",
    "banco de dados",
    "Validar índices, migrações e integridade dos dados",
    "database-optimization",
  ],
  [
    "dashboard",
    "dashboard",
    "Validar filtros, totais e estado vazio",
    "frontend-design",
  ],
  [
    "e2e playwright",
    "testes E2E",
    "Validar fluxo crítico completo no navegador",
    "e2e-testing",
  ],
  [
    "ui redesign layout interface page",
    "interface",
    "Conferir contraste, espaçamento e responsividade",
    "frontend-design",
  ],
  [
    "documentation readme guia changelog",
    "documentação",
    "Conferir comandos, caminhos e links citados",
    "documentation",
  ],
  [
    "plano planejar roadmap",
    "planejamento",
    "Definir etapas, dependências e critérios verificáveis",
    "implementation-planning",
  ],
  [
    "review auditoria auditar",
    "revisão",
    "Confirmar requisitos, regressões e critérios de entrega",
    "final-review",
  ],
  [
    "loja commerce ecommerce cart checkout",
    "e-commerce",
    "Testar carrinho, totais e submissão repetida",
    "integration-testing",
  ],
  [
    "jogo game",
    "jogo",
    "Conferir controles, vitória e reinício",
    "integration-testing",
  ],
  [
    "extensao extension",
    "extensão",
    "Conferir instalação e permissões mínimas",
    "security-review",
  ],
  [
    "plugin",
    "plugin",
    "Testar ativação e contrato com o host",
    "integration-testing",
  ],
  [
    "automacao automatizar automation",
    "automação",
    "Testar reexecução e recuperação de falha",
    "integration-testing",
  ],
];
/** Baseline contract for a goal in prose. The host is expected to refine it. */
export function draft(
  goal: string,
  index: Index,
  list: SkillMetadata[],
  profile?: ActiveProfile,
  flow: Contract["flow"] = "build",
) {
  const intent = {
    build: "",
    debug: "bug",
    refator: "refatorar",
    finish: "auditoria",
  }[flow];
  const words = terms(intent || goal);
  const [, projectType, acceptance, skill] = projectTypes.find(([w]) =>
    [...terms(w)].some((t) => words.has(t)),
  ) ?? [
    "",
    "software",
    "Demonstrar o resultado solicitado e um caso de erro",
    "code-reuse",
  ];
  const maxSkills = profile?.maxSkills ?? 4;
  const manifest = Object.entries(index)
    .filter(([path]) => path.endsWith("package.json"))
    .flatMap(([, e]) => e.dependencies);
  const selectedSkills = selectSkillsContextual(list, {
    goal,
    preferred: skill,
    projectType,
    technologies: manifest,
    stage: intent,
    maxSkills,
  }).selected.map((item) => item.name);
  return contract.parse({
    goal,
    flow,
    projectType,
    expected: goal,
    features: [goal],
    scope: [goal],
    constraints: ["Preservar alterações locais"],
    technologies: [...new Set(manifest)].slice(0, 100),
    behaviors: [acceptance],
    edgeCases: [
      "Entrada ausente ou inválida",
      ...(profile?.strictReview
        ? [
            "Valores no limite",
            "Execução repetida ou concorrente",
            "Falha parcial e recuperação",
          ]
        : []),
    ],
    risks: ["Regressão em consumidores"],
    missing: [],
    strategy:
      "Inspecionar candidatos e implementar a menor alteração verificável",
    testing: [acceptance],
    done: "Critérios comprovados e revisão aceita",
    requirements: [
      {
        id: "R1",
        description: goal,
        kind: "functional",
        acceptance,
        evidence: "artifact",
      },
    ],
    tasks: [
      {
        id: "T1",
        description: goal,
        inputs: [goal],
        outputs: [acceptance],
        files: [],
        dependsOn: [],
        skills: selectedSkills,
        criteria: ["R1"],
      },
    ],
  });
}
export function prepare(
  c: Contract,
  list: SkillMetadata[],
  opts?: {
    platformSupportsSubagents?: boolean;
    subagentsAuthorized?: boolean;
    minParallelTasks?: number;
    maxSkills?: number;
  },
) {
  unique(
    c.tasks.map((t) => t.id),
    "tarefa",
  );
  unique(
    c.requirements.map((t) => t.id),
    "requisito",
  );
  unique(c.checks, "check");
  const assigned = c.tasks.flatMap((t) => t.criteria);
  unique(assigned, "critério atribuído");
  for (const r of c.requirements) {
    if (
      !assigned.includes(r.id) ||
      (r.evidence === "check"
        ? !r.check || !c.checks.includes(r.check)
        : !!r.check)
    )
      throw Error("Requisito sem cobertura compatível: " + r.id);
  }
  const sorted = new Set<string>();
  while (sorted.size < c.tasks.length) {
    const next = c.tasks.find(
      (t) => !sorted.has(t.id) && t.dependsOn.every((d) => sorted.has(d)),
    );
    if (!next) throw Error("Ciclo ou dependência inexistente");
    sorted.add(next.id);
  }
  const preparedTasks = c.tasks.map((t) => {
    unique(t.dependsOn, "dependência");
    unique(
      t.files.map((f) => f.toLowerCase()),
      "arquivo",
    );
    if (t.criteria.some((k) => !c.requirements.some((r) => r.id === k)))
      throw Error("Critério desconhecido");
    if (t.owner && t.owner !== "main" && !agents.some((a) => a.id === t.owner))
      throw Error("Agente desconhecido");
    const taskGoal = [c.goal, t.description, ...c.constraints].join(" ");
    const contextual = selectSkillsContextual(list, {
      goal: [c.tasks.length > 1 ? t.description : taskGoal, ...t.outputs].join(
        " ",
      ),
      files: t.files,
      projectType: c.projectType,
      technologies: c.technologies,
      stage:
        c.flow === "debug"
          ? "bug"
          : c.flow === "refator"
            ? "refatorar"
            : c.flow === "finish"
              ? "revisão final"
              : "",
      constraints: [c.goal, ...c.constraints],
      maxSkills: opts?.maxSkills ?? 4,
      fallback: false,
    });
    const chosen = t.skills ?? contextual.selected.map((s) => s.name);
    const skills = resolveSkills(list, chosen, taskGoal);
    const reasonBySkill = new Map(
      contextual.selected.map((item) => [item.name, item.reason]),
    );
    const selectionReasons: Record<string, string> = {};
    for (const s of skills) {
      selectionReasons[s] =
        reasonBySkill.get(s) ??
        (t.skills?.includes(s)
          ? "Solicitada explicitamente na tarefa"
          : "Dependência necessária das skills selecionadas");
    }
    return { task: t, skills, selectionReasons };
  });
  const routing = selectAgentsForPlan({
    tasks: preparedTasks.map(({ task: t, skills }) => ({
      id: t.id,
      description: t.description,
      files: t.files,
      dependsOn: t.dependsOn,
      skills,
      owner: t.owner,
    })),
    risks: c.risks,
    maxAgents: c.maxDepth === 0 ? 1 : c.maxAgents,
    platformSupportsSubagents: opts?.platformSupportsSubagents ?? false,
    subagentsAuthorized: opts?.subagentsAuthorized ?? false,
    minParallelTasks: opts?.minParallelTasks,
  });
  const assignmentByTask = new Map(
    routing.assignments.map((a) => [a.taskId, a]),
  );
  const jobs: Job[] = preparedTasks.map(
    ({ task: t, skills, selectionReasons }) => {
      const assignment = assignmentByTask.get(t.id);
      const owner =
        routing.complexity === "simple"
          ? "main"
          : (t.owner ?? assignment?.agentId ?? "main");
      return {
        ...t,
        skills,
        owner,
        selectionReasons,
        agentReason: assignment?.reason ?? routing.reason,
        state: "PENDING",
        attempts: 0,
        errors: [],
        proofs: [],
      };
    },
  );
  return {
    complexity: routing.complexity,
    executionMode: routing.executionMode,
    realDelegation: routing.realDelegation,
    agentReason: routing.reason,
    parallelWaves: routing.parallelWaves,
    jobs,
    order: [...sorted],
  };
}
