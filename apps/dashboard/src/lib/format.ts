import type { SupportLevel, Stage, TaskState } from "../types";

export function formatDuration(ms: number | undefined | null): string {
  if (ms === undefined || ms === null || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const remSec = Math.round(seconds % 60);
  if (minutes < 60) return `${minutes}m ${remSec}s`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return `${hours}h ${remMin}m`;
}

export function formatTokens(
  value: number | undefined | null,
  fallback = "Não medido",
): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return fallback;
  }
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function shortHash(hash: string | undefined | null): string {
  if (!hash) return "—";
  return hash.length > 12 ? `${hash.slice(0, 7)}…${hash.slice(-4)}` : hash;
}

export function formatTimestamp(iso: string | undefined | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDateTime(iso: string | undefined | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export type Tone = "neutral" | "violet" | "blue" | "ok" | "warn" | "err";

export function stageTone(stage: Stage | undefined): Tone {
  switch (stage) {
    case "COMPLETED":
      return "ok";
    case "EXECUTING":
    case "VALIDATING":
    case "REVIEWING":
    case "OPTIMIZING":
      return "blue";
    case "READY":
    case "PLANNING":
    case "ANALYZING":
      return "violet";
    case "PAUSED":
    case "BLOCKED":
    case "INITIALIZING":
      return "warn";
    case "FAILED":
      return "err";
    default:
      return "neutral";
  }
}

export function taskTone(state: TaskState): Tone {
  switch (state) {
    case "DONE":
      return "ok";
    case "RUNNING":
      return "blue";
    case "FAILED":
    case "CANCELLED":
      return "err";
    case "PENDING":
    default:
      return "neutral";
  }
}

export function supportTone(level: SupportLevel): Tone {
  switch (level) {
    case "tested":
      return "ok";
    case "implemented":
      return "blue";
    case "experimental":
      return "warn";
    case "unsupported":
    default:
      return "neutral";
  }
}

export function supportLabel(level: SupportLevel): string {
  switch (level) {
    case "tested":
      return "Testado";
    case "implemented":
      return "Implementado";
    case "experimental":
      return "Experimental";
    case "unsupported":
    default:
      return "Não suportado";
  }
}

export function executionModeLabel(mode: string | undefined): string {
  switch (mode) {
    case "native-subagents":
      return "Subagentes nativos";
    case "sequential-roles":
      return "Papéis sequenciais";
    case "main-only":
      return "Agente principal";
    default:
      return "Agente principal";
  }
}

export function recommendationTone(
  rec:
    | "REUSE"
    | "EXTRACT"
    | "ADAPT"
    | "EXTEND"
    | "REFACTOR"
    | "CREATE"
    | "SEARCH"
    | undefined,
): Tone {
  switch (rec) {
    case "REUSE":
      return "ok";
    case "ADAPT":
    case "EXTEND":
      return "blue";
    case "EXTRACT":
    case "REFACTOR":
    case "SEARCH":
      return "warn";
    case "CREATE":
      return "violet";
    default:
      return "neutral";
  }
}

export function normalizeArray(val: string[] | string | undefined): string[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

const stages: Record<Stage, string> = {
  INITIALIZING: "Sem plano",
  ANALYZING: "Analisando",
  PLANNING: "Planejando",
  READY: "Pronto para executar",
  EXECUTING: "Em execução",
  VALIDATING: "Aguardando validação",
  REVIEWING: "Em revisão",
  OPTIMIZING: "Em correção",
  COMPLETED: "Concluído",
  BLOCKED: "Bloqueado",
  FAILED: "Encerrado com falha",
  PAUSED: "Pausado",
};
export const stageLabel = (stage: string) => stages[stage as Stage] ?? stage;

const taskStates: Record<TaskState, string> = {
  PENDING: "Pendente",
  RUNNING: "Em execução",
  DONE: "Concluída",
  FAILED: "Falhou",
  CANCELLED: "Cancelada",
};
export const taskLabel = (state: TaskState) => taskStates[state] ?? state;

const requirementStates = {
  VERIFIED: "Comprovado",
  PENDING: "Pendente",
  FAILED: "Falhou",
};
export const requirementLabel = (state: keyof typeof requirementStates) =>
  requirementStates[state];

const decisions: Record<string, string> = {
  REUSE: "Reutilizar",
  EXTEND: "Estender",
  ADAPT: "Adaptar",
  EXTRACT: "Extrair",
  REFACTOR: "Refatorar",
  CREATE: "Criar",
  SEARCH: "Buscar manualmente",
};
export const decisionLabel = (decision: string | undefined) =>
  decision ? (decisions[decision] ?? decision) : "—";

const events: Record<string, string> = {
  stage: "Etapa",
  plan: "Plano",
  claim: "Reserva",
  report: "Entrega",
  failure: "Falha",
  review: "Revisão",
  check: "Verificação",
  "checks-start": "Verificações iniciadas",
  invalidate: "Evidência anulada",
  memory: "Memória",
  cancel: "Cancelamento",
  replan: "Replanejamento",
  profile: "Perfil",
  import: "Skill importada",
  library: "Biblioteca",
  worktree: "Cópia isolada",
  "extra-attempts": "Tentativas autorizadas",
};
export const eventLabel = (event: string) => events[event] ?? event;
export function eventDetail(event: string, detail: string) {
  if (event === "stage") return stageLabel(detail);
  if (event === "check")
    return detail.replace(/ true$/, " aprovada").replace(/ false$/, " falhou");
  if (event === "report")
    return detail.replace(
      /\b(REUSE|ADAPT|EXTRACT|EXTEND|REFACTOR|CREATE)\b/,
      (d) => decisionLabel(d) + ":",
    );
  if (event === "claim") return detail.replace(" ", " por ");
  if (event === "memory") return noteCategories[detail] ?? detail;
  return detail || "—";
}

export const noteCategories: Record<string, string> = {
  decision: "Decisão",
  architecture: "Arquitetura",
  conventions: "Convenção",
};

const skillCategories: Record<string, string> = {
  code: "Código",
  data: "Dados",
  docs: "Documentação",
  planning: "Planejamento",
  quality: "Qualidade",
  server: "Servidor",
  test: "Testes",
  ui: "Interface",
};
export const categoryLabel = (category: string) =>
  skillCategories[category] ?? category;

const complexities: Record<string, string> = {
  simple: "Simples",
  medium: "Média",
  complex: "Complexa",
};
export const complexityLabel = (value: string) => complexities[value] ?? value;

const matches: Record<string, string> = {
  exact: "Cópia exata",
  shape: "Mesma estrutura",
  similar: "Parecido",
};
export const matchLabel = (match: string) => matches[match] ?? match;
