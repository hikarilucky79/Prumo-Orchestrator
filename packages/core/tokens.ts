/**
 * Tokens of the correction loops. Only what the implementer and the judge
 * reported is added up: nothing is estimated, and a missing number is never
 * zero.
 */
import type { LoopRecord, Round } from "./schema.js";

/** A number, a call that reported none, or a program that was not called. */
export type RoleTokens = number | "não informado" | "não chamado";
export type RoundTokens = {
  n: number;
  verdict: Round["verdict"];
  implementer: RoleTokens;
  judge: RoleTokens;
  total: number | null;
  /** False for rounds recorded before the roles were kept apart. */
  separated: boolean;
};
export type TaskTokens = {
  id: string;
  approved: boolean;
  /** Rounds that spent an attempt; `ERRO` does not. */
  attempts: number;
  total: number | null;
  rounds: RoundTokens[];
};
export type LoopTokens = {
  total: number | null;
  /** Some round lacks a number, so the total is only what is known. */
  partial: boolean;
  implementer: number | null;
  judge: number | null;
  /** Reported by rounds that do not say which role spent it. */
  unseparated: number | null;
  averagePerTask: number | null;
  rejected: { rounds: number; informed: number; tokens: number | null };
  approval: { tasks: number; averageAttempts: number | null };
  coverage: {
    rounds: number;
    informed: number;
    /** Informed, but one of the programs called reported nothing. */
    incomplete: number;
    unseparated: number;
    tasks: number;
    informedTasks: number;
  };
  tasks: TaskTokens[];
};

const sum = (values: (number | null | RoleTokens)[]) => {
  const numbers = values.filter((v): v is number => typeof v === "number");
  return numbers.length ? numbers.reduce((a, b) => a + b, 0) : null;
};
const role = (value: number | null | undefined): RoleTokens =>
  value === undefined ? "não chamado" : (value ?? "não informado");

function roundTokens(r: Round): RoundTokens {
  return {
    n: r.n,
    verdict: r.verdict,
    implementer: r.roles ? role(r.roles.implementer) : "não informado",
    judge: r.roles ? role(r.roles.judge) : "não informado",
    total: r.tokens ?? null,
    separated: !!r.roles,
  };
}
/** Null when no round ran. */
export function loopTokens(
  loops: Record<string, LoopRecord> | undefined,
): LoopTokens | null {
  const tasks: TaskTokens[] = Object.entries(loops ?? {})
    .filter(([, record]) => record.rounds.length)
    .map(([id, record]) => {
      const rounds = record.rounds.map(roundTokens);
      return {
        id,
        approved: ["APPROVED", "APPLIED"].includes(record.status),
        attempts: rounds.filter((r) => r.verdict !== "ERRO").length,
        total: sum(rounds.map((r) => r.total)),
        rounds,
      };
    });
  if (!tasks.length) return null;
  const rounds = tasks.flatMap((t) => t.rounds);
  const informed = rounds.filter((r) => r.total !== null);
  const incomplete = informed.filter((r) =>
    [r.implementer, r.judge].includes("não informado"),
  );
  const rejected = rounds.filter((r) => r.verdict === "REPROVADO");
  const total = sum(informed.map((r) => r.total));
  const informedTasks = tasks.filter((t) => t.total !== null).length;
  const approved = tasks.filter((t) => t.approved);
  return {
    total,
    partial:
      total !== null &&
      (informed.length < rounds.length || incomplete.length > 0),
    implementer: sum(rounds.map((r) => r.implementer)),
    judge: sum(rounds.map((r) => r.judge)),
    unseparated: sum(rounds.filter((r) => !r.separated).map((r) => r.total)),
    averagePerTask: total === null ? null : Math.round(total / informedTasks),
    rejected: {
      rounds: rejected.length,
      informed: rejected.filter((r) => r.total !== null).length,
      tokens: sum(rejected.map((r) => r.total)),
    },
    approval: {
      tasks: approved.length,
      averageAttempts: approved.length
        ? Math.round(
            (sum(approved.map((t) => t.attempts))! / approved.length) * 10,
          ) / 10
        : null,
    },
    coverage: {
      rounds: rounds.length,
      informed: informed.length,
      incomplete: incomplete.length,
      unseparated: informed.filter((r) => !r.separated).length,
      tasks: tasks.length,
      informedTasks,
    },
    tasks,
  };
}
