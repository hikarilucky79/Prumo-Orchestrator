/** The README block with the tokens of the loops of the current plan. */
import {
  chmodSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { z } from "zod";
import { bytes, local, sensitive } from "./safety.js";
import { transaction } from "./store.js";
import { loopTokens, type LoopTokens } from "./tokens.js";

export const startMarker = "<!-- prumo:metrics:start -->";
export const endMarker = "<!-- prumo:metrics:end -->";
/** Goes into Markdown as written, so nothing that could be markup. */
export const modelName = z
  .string()
  .trim()
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} ._:/()+-]{0,99}$/u,
    "Informe o modelo só com letras, números, espaços e . _ : / ( ) + -",
  )
  .refine((v) => !sensitive.test(v), "Remova credenciais ou segredos");

const unknown = "não informado";
const number = (value: number | null) =>
  value === null ? unknown : value.toLocaleString("pt-BR");
const plural = (n: number, one: string, many: string) =>
  n + " " + (n === 1 ? one : many);

export function metricsBlock(
  data: LoopTokens | null,
  options: { model: string; date: string },
) {
  const c = data?.coverage;
  const lines = [
    "Data: " + options.date,
    "Modelo (informado por quem gerou): " + modelName.parse(options.model),
    "Amostra: " +
      plural(c?.tasks ?? 0, "tarefa", "tarefas") +
      " e " +
      plural(c?.rounds ?? 0, "rodada", "rodadas") +
      " do loop, só do plano atual",
    "Rodadas que informaram tokens: " +
      (c ? `${c.informed} de ${c.rounds}` : "0 de 0") +
      (c?.incomplete
        ? ` (${c.incomplete} sem o número de um dos papéis)`
        : "") +
      (c?.unseparated ? ` (${c.unseparated} sem separação por papel)` : ""),
    "Total: " +
      number(data?.total ?? null) +
      (data?.partial ? " (parcial: só o que foi informado)" : ""),
    "Implementador: " + number(data?.implementer ?? null),
    "Juiz: " + number(data?.judge ?? null),
    ...(data?.unseparated == null
      ? []
      : ["Sem separação por papel: " + number(data.unseparated)]),
    "Média por tarefa: " +
      number(data?.averagePerTask ?? null) +
      (data?.averagePerTask == null
        ? ""
        : ` (${plural(c!.informedTasks, "tarefa com número", "tarefas com número")})`),
    "Gasto em rodadas reprovadas: " +
      (data && !data.rejected.rounds
        ? "nenhuma rodada reprovada"
        : number(data?.rejected.tokens ?? null) +
          (data
            ? ` (${data.rejected.informed} de ${data.rejected.rounds} informaram)`
            : "")),
    "Tentativas até aprovar: " +
      (data?.approval.tasks
        ? `${data.approval.averageAttempts!.toLocaleString("pt-BR")} em média (${plural(data.approval.tasks, "tarefa aprovada", "tarefas aprovadas")})`
        : "nenhuma tarefa aprovada"),
  ];
  return [
    startMarker,
    "",
    ...lines.map((l) => "- " + l),
    "",
    "Não há cálculo de economia de tokens: não houve comparação com e sem o Prumo.",
    "",
    endMarker,
  ].join("\n");
}

/** Replaces only what is between the markers, keeping the line endings. */
export function replaceBlock(text: string, block: string) {
  const parts = [text.split(startMarker), text.split(endMarker)];
  const start = text.indexOf(startMarker),
    end = text.indexOf(endMarker);
  if (parts.some((p) => p.length !== 2) || end < start)
    throw Error(
      `O README precisa ter um ${startMarker} seguido de um ${endMarker}, uma vez cada`,
    );
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return (
    text.slice(0, start) +
    block.replaceAll("\n", eol) +
    text.slice(end + endMarker.length)
  );
}

const today = () => {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

export function writeMetrics(
  root: string,
  model: string,
  date: string = today(),
) {
  const data = transaction(root, false, (s) => loopTokens(s.loops));
  const path = local(root, "README.md");
  const original = bytes(root, "README.md", 2_000_000);
  const before = original.toString("utf8");
  // Rewriting another encoding would damage the text outside the markers.
  if (!Buffer.from(before, "utf8").equals(original))
    throw Error("O README.md precisa estar em UTF-8");
  const after = replaceBlock(before, metricsBlock(data, { model, date }));
  if (after !== before) {
    const temporary = path + ".prumo-tmp";
    // Left behind by an interrupted run. `wx` still never follows a link.
    rmSync(temporary, { force: true });
    writeFileSync(temporary, after, { flag: "wx" });
    chmodSync(temporary, statSync(path).mode);
    renameSync(temporary, path);
  }
  return {
    file: "README.md",
    changed: after !== before,
    sample: {
      tasks: data?.coverage.tasks ?? 0,
      rounds: data?.coverage.rounds ?? 0,
      informed: data?.coverage.informed ?? 0,
    },
  };
}
