import { z } from "zod";

export const levels = [
  "FAST",
  "STANDARD",
  "ADVANCED",
  "DEEP",
  "MAXIMUM",
] as const;
export type Level = (typeof levels)[number];
export const profileNames = ["ECONOMY", "BALANCED", ...levels] as const;
export type ProfileName = (typeof profileNames)[number];

/**
 * Limits only shape how much context is sent and how work is divided.
 * Evidence, required checks and review gates are the same in every profile.
 */
export const limitsSchema = z.strictObject({
  /** Default token budget of one context page. */
  contextBudget: z.int().min(64).max(50000),
  /** Skills chosen from the goal, before dependencies. */
  maxSkills: z.int().min(1).max(12),
  /** Items in each list of an analysis. */
  findings: z.int().min(1).max(100),
  /** Decisions carried into context and status. */
  notes: z.int().min(1).max(100),
  /** Tasks that must be able to run together before agents are suggested. */
  minParallelTasks: z.int().min(2).max(12),
  /** Reservations that may be open at the same time. */
  maxParallel: z.int().min(1).max(12),
});
export type Limits = z.infer<typeof limitsSchema>;

const presets: Record<
  "ECONOMY" | "BALANCED" | "MAXIMUM",
  Limits & { compact: boolean; strictReview: boolean; description: string }
> = {
  ECONOMY: {
    description: "Menor contexto suficiente e execução sequencial.",
    contextBudget: 700,
    maxSkills: 2,
    findings: 5,
    notes: 5,
    minParallelTasks: 4,
    maxParallel: 1,
    compact: true,
    strictReview: false,
  },
  BALANCED: {
    description: "Contexto moderado e delegação seletiva.",
    contextBudget: 1500,
    maxSkills: 4,
    findings: 10,
    notes: 12,
    minParallelTasks: 2,
    maxParallel: 4,
    compact: true,
    strictReview: false,
  },
  MAXIMUM: {
    description:
      "Mais contexto, casos extremos ampliados e revisão independente quando há risco.",
    contextBudget: 4000,
    maxSkills: 6,
    findings: 25,
    notes: 40,
    minParallelTasks: 2,
    maxParallel: 12,
    compact: false,
    strictReview: true,
  },
};

export const profiles = {
  ...presets,
  FAST: presets.ECONOMY,
  STANDARD: presets.BALANCED,
  ADVANCED: {
    ...presets.BALANCED,
    description: "Integração de camadas e critérios.",
    contextBudget: 2200,
    maxSkills: 5,
    findings: 15,
    notes: 20,
    maxParallel: 6,
  },
  DEEP: {
    ...presets.BALANCED,
    description: "Fluxos extensos e análise de risco.",
    contextBudget: 3000,
    maxSkills: 6,
    findings: 20,
    notes: 30,
    maxParallel: 8,
  },
};
export type ProfileState = { name: ProfileName; limits?: Partial<Limits> };
export function resolveProfile(state?: ProfileState) {
  const name = state?.name ?? "BALANCED";
  return { ...profiles[name], ...state?.limits, name };
}
export type ActiveProfile = ReturnType<typeof resolveProfile>;
