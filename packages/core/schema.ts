import { z } from "zod";
import { id, line, safePath } from "./safety.js";
import { flows } from "./flows.js";
import { limitsSchema, profileNames, type Level } from "./profiles.js";

export const stages = [
  "INITIALIZING",
  "ANALYZING",
  "PLANNING",
  "READY",
  "EXECUTING",
  "VALIDATING",
  "REVIEWING",
  "OPTIMIZING",
  "COMPLETED",
  "BLOCKED",
  "FAILED",
  "PAUSED",
] as const;
export type Stage = (typeof stages)[number];
export const kinds = [
  "typecheck",
  "lint",
  "build",
  "test",
  "security",
  "performance",
  "accessibility",
  "responsive",
  "regression",
  "duplication",
  "complexity",
  "requirements",
  "functionality",
  "correctness",
  "architecture",
  "organization",
  "reuse",
  "maintainability",
  "visual",
  "testability",
  "documentation",
] as const;
const lines = z.array(line).max(100);
const ids = z.array(id).max(100);
export const criterion = z.strictObject({
  id,
  description: line,
  kind: z.enum(["functional", "nonfunctional"]),
  acceptance: line,
  evidence: z.enum(["artifact", "check"]),
  check: id.optional(),
});
export const task = z.strictObject({
  id,
  description: line,
  inputs: lines,
  outputs: lines.min(1),
  files: z.array(safePath).max(100),
  dependsOn: ids,
  priority: z.int().min(0).max(100).default(50),
  // Omitted: chosen from the description and files. []: none.
  skills: ids.optional(),
  owner: id.optional(),
  criteria: ids.min(1),
});
export const contract = z.strictObject({
  goal: line,
  flow: z.enum(flows).optional(),
  maxDepth: z.int().min(0).max(1).optional(),
  projectType: line,
  expected: line,
  features: lines.min(1),
  scope: lines.min(1),
  constraints: lines,
  technologies: lines,
  behaviors: lines.min(1),
  edgeCases: lines,
  risks: lines,
  missing: lines,
  strategy: line,
  testing: lines.min(1),
  done: line,
  requirements: z.array(criterion).min(1).max(100),
  tasks: z.array(task).min(1).max(100),
  checks: ids.default([]),
  maxAgents: z.int().min(1).max(12).default(1),
  maxAttempts: z.int().min(1).max(10).default(3),
  timeoutMs: z.int().min(1000).max(86400000).default(1800000),
  independentReview: z.boolean().default(false),
});
export type Contract = z.infer<typeof contract>;
export const evidence = z.strictObject({
  criterion: id,
  file: safePath,
  observation: line,
});
export const reuse = z.enum([
  "REUSE",
  "ADAPT",
  "EXTEND",
  "EXTRACT",
  "REFACTOR",
  "CREATE",
]);
const view = z.enum(["compact", "full"]).optional();
const skillId = z
  .string()
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)
  .max(64);
const workflowId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)
  .refine(
    (v) => !Object.hasOwn(Object.prototype, v),
    "Identificador reservado",
  );
export const dimensions = [
  "functionality",
  "correctness",
  "performance",
  "architecture",
  "organization",
  "reuse",
  "maintainability",
  "security",
  "accessibility",
  "responsive",
  "visual",
  "testability",
  "documentation",
  "requirements",
] as const;
export const auditItem = z.strictObject({
  dimension: z.enum(dimensions),
  status: z.enum([
    "PASSED",
    "FAILED",
    "BLOCKED",
    "NOT_VERIFIED",
    "NOT_APPLICABLE",
  ]),
  evidence: line,
});
export type AuditItem = z.infer<typeof auditItem>;
export const commands = {
  init: z.strictObject({}),
  doctor: z.strictObject({}),
  status: z.strictObject({ view }),
  analyze: z.strictObject({ query: line.optional(), view }),
  plan: z.strictObject({
    previousRevision: z.int().nonnegative().optional(),
    flow: z.enum(flows).optional(),
    goal: line.optional(),
    contract: contract.optional(),
    host: z
      .strictObject({
        subagents: z.boolean().default(false),
        authorized: z.boolean().default(false),
      })
      .optional(),
    view,
  }),
  profile: z.strictObject({
    name: z.enum(profileNames).optional(),
    limits: limitsSchema.partial().optional(),
  }),
  build: z.strictObject({
    worker: id.optional(),
    lease: z.uuid().optional(),
    depth: z.literal(0).default(0),
    actor: id,
    parallel: z.boolean().default(false),
    task: id.optional(),
    view,
  }),
  report: z.strictObject({
    task: id,
    lease: z.uuid(),
    evidence: z.array(evidence).default([]),
    error: line.optional(),
    worker: id.optional(),
    diagnosis: z
      .strictObject({
        symptom: line,
        hypothesis: line,
        cause: line,
        regression: line,
      })
      .optional(),
    comparison: z
      .strictObject({ before: line, after: line, behavior: line })
      .optional(),
    decision: reuse.optional(),
    reason: line.optional(),
    tokens: z
      .strictObject({
        input: z.int().min(0).optional(),
        output: z.int().min(0).optional(),
        source: line.optional(),
      })
      .optional(),
    view,
  }),
  pause: z.strictObject({}),
  resume: z.strictObject({
    // Explicit approval to go past maxAttempts. Also reopens a FAILED plan.
    extraAttempts: z.int().min(1).max(3).optional(),
  }),
  cancel: z.strictObject({}),
  review: z.strictObject({
    actor: id,
    observation: line,
    issues: lines.default([]),
    audit: z.array(auditItem).max(dimensions.length).optional(),
  }),
  optimize: z.strictObject({ task: id, reason: line }),
  finish: z.strictObject({}),
  handoff: z.strictObject({}),
  context: z.strictObject({
    task: id.optional(),
    budget: z.int().min(64).max(50000).optional(),
    offset: z.int().min(0).default(0),
  }),
  remember: z.strictObject({
    category: z.enum(["architecture", "conventions", "decision"]),
    note: line,
    view,
  }),
  skills: z.strictObject({ name: skillId.optional(), view }),
  agents: z.strictObject({ view }),
  workflows: z.strictObject({
    id: workflowId.optional(),
    adapt: z.boolean().default(false),
    goal: line.optional(),
    view,
  }),
  route: z.strictObject({
    goal: line.optional(),
    files: z.array(safePath).max(100).default([]),
    tasks: z
      .array(
        z.strictObject({
          id,
          description: line,
          files: z.array(safePath).max(100).default([]),
          dependsOn: ids.default([]),
        }),
      )
      .min(1)
      .max(100)
      .optional(),
    risks: z.array(line).max(20).default([]),
    maxAgents: z.int().min(1).max(12).default(1),
    platformSupportsSubagents: z.boolean().default(false),
    subagentsAuthorized: z.boolean().default(false),
  }),
  capabilities: z.strictObject({}),
  prompts: z.strictObject({
    flow: z.enum(flows).optional(),
    goal: line.optional(),
  }),
  replan: z.strictObject({ task: id, description: line, reason: line }),
};
export type Operation = keyof typeof commands;
export type Proof = {
  criterion: string;
  file?: string;
  hash: string;
  observation: string;
  /** Later task that legitimately changed the file after this proof. */
  updatedBy?: string;
};
export type Job = Contract["tasks"][number] & {
  level?: Level;
  strategies?: string[];
  worker?: string;
  delegable?: boolean;
  baseline?: { complexity: number; duplicates: number };
  result?: { complexity: number; duplicates: number };
  stalled?: boolean;
  failureHash?: string;
  changed?: string[];
  diagnosis?: z.infer<typeof commands.report>["diagnosis"];
  comparison?: z.infer<typeof commands.report>["comparison"];
  skills: string[];
  state: "PENDING" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED";
  attempts: number;
  errors: string[];
  proofs: Proof[];
  owner: string;
  /** Written by v1 checkpoints. */
  filesHash?: string;
  fileHashes?: Record<string, string | null>;
  lease?: string;
  deadline?: number;
  actor?: string;
  decision?: string;
  reason?: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
  selectionReasons?: Record<string, string>;
  agentReason?: string;
  tokens?: { input?: number; output?: number; source?: string } | null;
  /** Files that changed during the reservation outside the declared scope. */
  undeclared?: string[];
};
export type Check = {
  id: string;
  kind: (typeof kinds)[number];
  required: boolean;
  passed: boolean;
  code: number | null;
  detail: string;
  hash: string;
  at: string;
  durationMs?: number;
};
/** One pass of `loop`: the implementer, the checks and the judge. */
export type Round = {
  n: number;
  /** Reservation in which it ran. */
  lease: string;
  /** `ERRO` spends budget, but is not an attempt at the task. */
  verdict: "APROVADO" | "REPROVADO" | "ERRO";
  reasons: string[];
  /** Fingerprint of the changes. The diff itself is not stored. */
  diff: string;
  durationMs: number;
  /** Sum of what was reported; the budget uses it. */
  tokens?: number;
  /**
   * What each program reported: null when it reported nothing, absent when it
   * was not called. Rounds of older versions have no `roles`.
   */
  roles?: { implementer?: number | null; judge?: number | null };
  at: string;
};
export type LoopStop = "limite" | "sem mudança" | "orçamento" | "erro";
export type LoopRecord = {
  status: "RUNNING" | "APPROVED" | "APPLIED" | "STOPPED";
  isolation: "docker" | "none";
  rounds: Round[];
  lease: string;
  /** Process that is running it, to refuse a second one. */
  pid?: number;
  stopped?: LoopStop;
  message?: string;
  /** Approved changes, recorded before they reach the project. */
  apply?: { path: string; before: string | null; after: string | null }[];
};
