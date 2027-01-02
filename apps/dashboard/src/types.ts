export type PageId =
  | "overview"
  | "analysis"
  | "timeline"
  | "graph"
  | "agents"
  | "skills"
  | "workflows"
  | "code-intelligence"
  | "context"
  | "quality"
  | "performance"
  | "history"
  | "settings";

export type ExecutionMode =
  "main-only" | "sequential-roles" | "native-subagents";

export type Stage =
  | "INITIALIZING"
  | "ANALYZING"
  | "PLANNING"
  | "READY"
  | "EXECUTING"
  | "VALIDATING"
  | "REVIEWING"
  | "OPTIMIZING"
  | "COMPLETED"
  | "BLOCKED"
  | "FAILED"
  | "PAUSED";

export type TaskState = "PENDING" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED";

export type SupportLevel =
  "implemented" | "tested" | "experimental" | "unsupported";

export interface Criterion {
  id: string;
  description: string;
  kind: "functional" | "nonfunctional";
  acceptance: string;
  evidence: "artifact" | "check";
  check?: string;
}

export interface RequirementStatus extends Criterion {
  state: "VERIFIED" | "PENDING" | "FAILED";
}

export interface Proof {
  criterion: string;
  file?: string;
  hash: string;
  observation: string;
  /** Later task that changed the file and proved it again. */
  updatedBy?: string;
}

export interface TokenUsage {
  input?: number;
  output?: number;
  source?: string;
}

export interface Job {
  strategies?: string[];
  level?: string;
  worker?: string;
  id: string;
  description: string;
  inputs: string[];
  outputs: string[];
  files: string[];
  dependsOn: string[];
  priority: number;
  skills: string[];
  owner: string;
  criteria: string[];
  state: TaskState;
  attempts: number;
  errors: string[];
  proofs: Proof[];
  fileHashes?: Record<string, string | null>;
  undeclared?: string[];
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
  tokens?: TokenUsage | null;
}

export interface TaskSummary {
  id: string;
  state: TaskState;
  owner: string;
  attempts: number;
  errors: string[];
  deadline?: number;
}

export interface Contract {
  goal: string;
  projectType: string;
  expected: string;
  features: string[];
  scope: string[];
  constraints: string[];
  technologies: string[];
  behaviors: string[];
  edgeCases: string[];
  risks: string[];
  missing: string[];
  strategy: string;
  testing: string[];
  done: string;
  requirements: Criterion[];
  tasks: Array<Omit<Job, "state" | "attempts" | "errors" | "proofs">>;
  checks: string[];
  maxAgents: number;
  maxAttempts: number;
  timeoutMs: number;
  independentReview: boolean;
}

export interface CheckResult {
  id: string;
  kind: string;
  required: boolean;
  passed: boolean;
  code: number | null;
  detail: string;
  hash: string;
  at: string;
  durationMs?: number;
}

export interface ReviewInfo {
  actor: string;
  observation: string;
  issues: string[];
  hash: string;
}

/** A number, a call that reported none, or a program that was not called. */
export type RoleTokens = number | "não informado" | "não chamado";

/** Mirrors `LoopTokens` of packages/core/tokens.ts. */
export interface LoopTokens {
  total: number | null;
  partial: boolean;
  implementer: number | null;
  judge: number | null;
  averagePerTask: number | null;
  rejected: { rounds: number; informed: number; tokens: number | null };
  approval: { tasks: number; averageAttempts: number | null };
  coverage: {
    rounds: number;
    informed: number;
    incomplete: number;
    unseparated: number;
    informedTasks: number;
  };
  tasks: {
    id: string;
    approved: boolean;
    attempts: number;
    total: number | null;
    rounds: {
      n: number;
      verdict: string;
      implementer: RoleTokens;
      judge: RoleTokens;
      total: number | null;
      separated: boolean;
    }[];
  }[];
}

export interface TelemetrySummary {
  measuredTokens: {
    input: number;
    output: number;
    measuredTasks: number;
  } | null;
  /** Absent in the state of older versions. */
  loopTokens?: LoopTokens | null;
  totalDurationMs: number;
  activeMs: number;
  completedTasks: number;
  totalTasks: number;
}

export interface NoteEntry {
  category: string;
  note: string;
}

export interface EventEntry {
  at: string;
  event: string;
  detail: string;
}

export interface StatusPayload {
  strategies?: Record<string, string>;
  quality?: Array<{ dimension: string; status: string; evidence: string }>;
  revision: number;
  stage: Stage;
  profile?: string;
  /** Next useful action, in words. */
  next?: string;
  goal?: string;
  complexity?: string;
  executionMode?: ExecutionMode;
  realDelegation?: boolean;
  parallelWaves?: string[][];
  order?: string[];
  principal?: string;
  contract?: Contract;
  jobs: Job[];
  tasks: TaskSummary[];
  requirements: RequirementStatus[];
  checks: CheckResult[];
  review?: ReviewInfo;
  skipped: string[];
  notes?: NoteEntry[];
  events?: EventEntry[];
  telemetry?: TelemetrySummary;
}

export interface SymbolFinding {
  name: string;
  kind: string;
  line: number;
  end: number;
  complexity: number;
  file: string;
  /** Share of the request that the name covers. */
  coverage?: number;
}

export interface DuplicateFinding {
  match: string;
  similarity?: number;
  locations: string[];
}

export interface LibraryEntry {
  name: string;
  license: string;
  source: string;
  description: string;
}

export interface AnalysisPayload {
  files: number;
  parsed: number;
  skipped: string[];
  dependencies: string[];
  patterns: string[];
  duplicates: DuplicateFinding[];
  duplicateGroups: number;
  libraries: { name: string; for: string }[];
  possiblyUnused: string[];
  mostComplex: SymbolFinding[];
  candidates: SymbolFinding[];
  recommendation:
    "REUSE" | "ADAPT" | "EXTRACT" | "EXTEND" | "REFACTOR" | "CREATE" | "SEARCH";
  reason: string;
  /** Languages without symbol reading, sent with SEARCH. */
  unanalyzed?: { language: string; files: number }[];
  library: LibraryEntry[];
}

export interface AgentDefinition {
  id: string;
  name: string;
  specialty: string;
  responsibilities: string[];
  activationConditions: string[];
  allowedTools: string[];
  fileScope: string[];
  requiredContext: string[];
  expectedResult: string;
  completionCriteria: string[];
  executionLimits: string;
  skills: string[];
}

export interface SkillMetadata {
  name: string;
  category: string;
  description: string;
  version?: string;
  when?: string[];
  exclude?: string[];
  dependencies?: string[];
  conflicts?: string[];
  priority?: number;
  tools?: string[];
  inputs?: string[];
  outputs?: string[];
  validation?: string[];
  examples?: string[];
  source?: string;
}

export interface WorkflowStage {
  id: string;
  name: string;
  agent: string;
  skills: string[];
  expectedOutput: string;
  checks: string[];
  parallelizable: boolean;
  optionalWhen?: string;
  skipped?: boolean;
  adaptationReason?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  projectTypes: string[];
  adaptationHints: string[];
  stages: WorkflowStage[];
}

export interface AdaptedWorkflowResponse {
  workflow: WorkflowDefinition;
  adaptedStages?: WorkflowStage[];
  notes?: string[];
}

export interface DoctorInfo {
  node: string;
  platform: string;
  schema: number;
  skills: number;
  agents: number;
  workflows?: number;
  checks: string[];
}

export interface CompatibilityRow {
  host: string;
  overall: SupportLevel;
  capabilities?: Record<
    string,
    SupportLevel | { level: SupportLevel; note?: string }
  >;
  mcpStdio?: SupportLevel;
  skills?: SupportLevel;
  instructions?: SupportLevel;
  rules?: SupportLevel;
  hooks?: SupportLevel;
  subagents?: SupportLevel;
  fourPromptCommands?: SupportLevel;
  manifest?: SupportLevel;
  configPaths?: string[];
  evidence?: string[] | string;
  limitations?: string[] | string;
}

export interface EnvironmentInfo {
  node?:
    | string
    | {
        version: string;
        major: number;
        minor: number;
        supported: boolean;
        execPath: string;
      };
  platform?: string;
  arch?: string;
  os?: { platform: string; release: string; arch: string };
  pnpm?: string | { available: boolean; version: string | null } | null;
  git?: string | { available: boolean; version: string | null } | null;
  clients?: {
    codex: { available: boolean; path: string | null };
    claude: { available: boolean; path: string | null };
  };
  codex?: string | boolean | null;
  claude?: string | boolean | null;
  checkedAt?: string;
  [key: string]: unknown;
}

export interface ProfilePayload {
  active: {
    name: string;
    contextBudget: number;
    maxSkills: number;
    findings: number;
    notes: number;
    minParallelTasks: number;
    maxParallel: number;
    strictReview: boolean;
    description: string;
  };
  available: Record<string, string>;
}

export interface HandoffPayload {
  markdown: string;
  events: EventEntry[];
}

export interface DashboardSnapshot {
  mode: "production" | "demo";
  version: string;
  initialized: boolean;
  root: string;
  serverStartedAt: string;
  capturedAt: string;
  error?: string;
  status: StatusPayload | null;
  analysis: AnalysisPayload | null;
  agents: AgentDefinition[];
  skills: SkillMetadata[];
  workflows: WorkflowDefinition[];
  doctor: DoctorInfo | null;
  capabilities: CompatibilityRow[];
  environment: EnvironmentInfo;
  handoff: HandoffPayload | null;
  profile?: ProfilePayload | null;
}

export interface ContextResponse {
  text: string;
  estimatedTokens: number;
  actualTokens: number | null;
  omittedFiles?: number;
  next: number | null;
}

export type ConnectionState = "live" | "reconnecting" | "offline" | "demo";
