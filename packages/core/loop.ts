import { existsSync, rmSync } from "node:fs";
import { z } from "zod";
import { abandon } from "./engine.js";
import { cleanReasons, judge, type TestResult } from "./judge.js";
import { checks, config as checkList, refresh } from "./quality.js";
import { describeError, digest, local, read, unsafeToStore } from "./safety.js";
import {
  blocked,
  changes,
  createWorkspace,
  docker,
  execute,
  fileHash,
  hasImage,
  patch,
  removeContainers,
  removeWorkspace,
  snapshot,
  testCopy,
  workspacePaths,
  writeChanges,
  type Isolation,
  type Workspace,
} from "./sandbox.js";
import type { LoopRecord, LoopStop, Round } from "./schema.js";
import { event, SecretRefused, transaction, type State } from "./store.js";

/**
 * Implement, check, judge; a rejection goes back with its reasons. Prumo calls
 * no model: both the implementer and the judge are configured commands.
 */
const program = z.strictObject({
  // A name, never a path, as in `prumo.checks.json`.
  command: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/),
  args: z.array(z.string().max(4000)).max(50).default([]),
  network: z.boolean().default(false),
  /** Names of variables to pass through. Values are never stored. */
  env: z
    .array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/))
    .max(20)
    .default([]),
  image: z.string().min(1).max(300).optional(),
});
export const loopConfig = z.strictObject({
  image: z
    .string()
    .regex(/^[a-z0-9][A-Za-z0-9._\/:@-]{0,299}$/)
    .default("node:24-alpine"),
  implementer: program,
  judge: program,
  limits: z
    .strictObject({
      memoryMb: z.int().min(32).max(65536).default(1024),
      cpus: z.number().min(0.1).max(64).default(1),
      pids: z.int().min(16).max(4096).default(256),
      timeoutMs: z.int().min(100).max(3_600_000).default(600_000),
    })
    .prefault({}),
  budget: z
    .strictObject({
      timeMs: z.int().min(100).max(86_400_000).default(3_600_000),
      /** Counts only what the commands report. */
      tokens: z.int().min(1).optional(),
    })
    .prefault({}),
  /** Run in the container instead of those of `prumo.checks.json`. */
  checks: checks.optional(),
});
const file = "prumo.loop.json";
export function readLoopConfig(root: string) {
  if (!existsSync(local(root, file)))
    throw Error("Crie " + file + " com o implementador e o juiz");
  return loopConfig.parse(JSON.parse(read(root, file)));
}

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}
/** The reservation must still be the one the loop started with. */
function reserved(s: State, task: string, lease: string) {
  const job = s.jobs.find((j) => j.id === task);
  if (!s.contract || job?.state !== "RUNNING" || job.lease !== lease)
    throw Error("A reserva de " + task + " mudou. Reserve de novo com build.");
  return { job, contract: s.contract };
}
/** A reported total such as `{"tokens": 1200}` on a line of its own. */
const tokenLine = /^\s*\{\s*"tokens"\s*:\s*(\d{1,12})\s*\}\s*$/;
/**
 * A stored message, cut to size. The cut can leave what looks like a secret,
 * which the state refuses to save, so the reasons are dropped instead.
 */
function clip(head: string, reasons = "") {
  const text = (head + reasons).slice(0, 1900);
  return unsafeToStore(text)
    ? head + " Motivos omitidos: pareciam conter um segredo."
    : text;
}

const withheld =
  "Texto omitido: junto com o estado, parecia conter um segredo.";
const unsaveable =
  "O juiz aprovou, mas os nomes dos arquivos parecem conter um segredo. Nada foi entregue: use outros nomes.";
/**
 * The state is checked as one JSON document, where two harmless texts can add
 * up to what looks like a secret. Verdicts and tokens must not be lost with
 * them, so a refused write is repeated without any of its free text.
 */
function withoutRefusedText<T>(write: (hide: boolean) => T): T {
  try {
    return write(false);
  } catch (e) {
    if (!(e instanceof SecretRefused)) throw e;
    return write(true);
  }
}

type Apply = NonNullable<LoopRecord["apply"]>;
/** Files that no longer are what the implementer started from. */
function conflicts(root: string, list: Apply) {
  const names = list
    .filter((f) => ![f.before, f.after].includes(fileHash(root, f.path)))
    .map((f) => f.path);
  return names.length
    ? "Mudaram no projeto durante o loop: " + names.join(", ")
    : undefined;
}
/**
 * Writes the approved files into the project. Repeating it after an
 * interruption finishes the job; a file edited meanwhile stops all of it.
 */
function apply(root: string, space: Workspace, list: Apply) {
  const conflict = conflicts(root, list);
  if (conflict) return conflict;
  // Everything is written again, even what already matches: on a filesystem
  // that treats two spellings as one name, a removal could take it along.
  const delivery = list.map((f) => ({ path: f.path, hash: f.after }));
  const stuck = blocked(root, delivery);
  if (stuck.length)
    return "Há outros arquivos no caminho de: " + stuck.join(", ");
  writeChanges(root, space.work, delivery);
}

export async function runLoop(
  root: string,
  task: string,
  options: { noSandbox?: boolean } = {},
) {
  const config = readLoopConfig(root);
  const isolation: Isolation = options.noSandbox ? "none" : "docker";
  const label = digest(root).slice(0, 12) + "-" + task;
  let client = "";
  if (isolation === "docker") {
    const status = docker();
    if (!status.available)
      throw Error(
        "Sem sandbox: " +
          status.reason +
          " Use --no-sandbox para rodar sem isolamento.",
      );
    client = status.program;
    for (const image of new Set([
      config.image,
      config.implementer.image ?? config.image,
      config.judge.image ?? config.image,
    ]))
      if (!hasImage(client, image))
        throw Error("Imagem ausente. Execute: docker pull " + image);
  }
  const warnings: string[] = [];
  const list = config.checks ?? checkList(root);
  if (!list.length)
    warnings.push("Nenhuma verificação: o juiz decide sem testes.");

  const start = transaction(root, false, (s) => {
    const job = s.jobs.find((j) => j.id === task);
    if (!job?.lease || job.state !== "RUNNING")
      throw Error("Reserve a tarefa com build antes do loop");
    const { contract } = reserved(s, task, job.lease);
    let record = (s.loops ??= {})[task];
    if (record?.pid && record.pid !== process.pid && alive(record.pid))
      throw Error("Já há um loop em andamento para " + task);
    // A task reopened after its approval starts over.
    if (!record || (record.status === "APPLIED" && record.lease !== job.lease))
      record = s.loops[task] = {
        status: "RUNNING",
        isolation,
        rounds: [],
        lease: job.lease,
      };
    if (record.status === "STOPPED") record.status = "RUNNING";
    delete record.stopped;
    delete record.message;
    record.lease = job.lease;
    // One round outside a container is enough to not call it a sandbox.
    if (record.status === "RUNNING")
      record.isolation =
        record.rounds.length && record.isolation === "none"
          ? "none"
          : isolation;
    record.pid = process.pid;
    event(s, "loop", task + " " + isolation);
    return {
      record,
      lease: job.lease,
      job: {
        id: job.id,
        description: job.description,
        files: job.files,
        inputs: job.inputs,
        outputs: job.outputs,
      },
      requirements: contract.requirements.filter((r) =>
        job.criteria.includes(r.id),
      ),
      maxAttempts: contract.maxAttempts,
      timeoutMs: contract.timeoutMs,
    };
  });
  const { record, lease, job } = start;

  /** Applies `change` to the stored record, if the reservation still holds. */
  const save = (change: (r: LoopRecord, s: State) => void) => {
    // Copied only once saved: a refused write must leave `record` as it was.
    const saved = transaction(root, false, (s) => {
      reserved(s, task, lease);
      change(s.loops![task]!, s);
      return s.loops![task]!;
    });
    Object.assign(record, saved);
  };
  const answer = () => ({
    task,
    approved: record.status === "APPLIED",
    ...(record.stopped
      ? { stopped: record.stopped, message: record.message }
      : {}),
    isolation: record.isolation,
    warnings: [
      ...(record.isolation === "none"
        ? [
            "Sem isolamento: os comandos rodaram neste computador, com acesso aos seus arquivos e à rede, e o juiz não ficou preso a somente leitura. Isto não é um sandbox.",
          ]
        : []),
      ...warnings,
    ],
    rounds: record.rounds.map(({ n, verdict, reasons }) => ({
      n,
      verdict,
      reasons,
    })),
    files: record.apply?.map((f) => f.path) ?? [],
  });
  function stop(reason: LoopStop, message: string) {
    const saved = withoutRefusedText((hide) =>
      transaction(root, false, (s) => {
        reserved(s, task, lease);
        const stored = s.loops![task]!;
        const text = hide ? withheld : message;
        Object.assign(stored, {
          status: "STOPPED",
          stopped: reason,
          message: text,
        });
        delete stored.pid;
        delete stored.apply;
        event(s, "loop-stop", task + " " + reason);
        // A broken command says nothing about the task, which stays reserved.
        if (reason !== "erro") abandon(s, task, reason, text);
        return stored;
      }),
    );
    Object.assign(record, saved);
    return answer();
  }
  function release() {
    transaction(root, false, (s) => {
      delete s.loops?.[task]?.pid;
    });
  }

  try {
    if (record.status === "APPLIED") {
      release();
      return answer();
    }
    if (client) removeContainers(client, label);
    let space = workspacePaths(root, task);
    // An approved copy is only read again, never replaced.
    if (
      record.status !== "APPROVED" &&
      (!record.rounds.length || !existsSync(space.base))
    )
      space = createWorkspace(root, task);
    const finish = () => {
      // Holding the transaction keeps two loops from writing at once.
      const conflict = transaction(root, false, (s) => {
        reserved(s, task, lease);
        const problem = apply(root, space, s.loops![task]!.apply!);
        if (problem) return problem;
        const stored = s.loops![task]!;
        stored.status = "APPLIED";
        delete stored.pid;
        event(s, "loop-approved", task);
        refresh(root, s, true);
        Object.assign(record, stored);
      });
      if (conflict) {
        // The next run starts from the project as it is now.
        removeWorkspace(root, task);
        return stop("erro", conflict);
      }
      removeWorkspace(root, task);
      return answer();
    };
    // Approved, then interrupted before or while writing the files.
    if (record.status === "APPROVED") return finish();

    // Docker answers 125 to 127 when it can not start the command.
    const notStarted = (r: { detail: string; code: number | null }) =>
      r.detail === "spawn error" ||
      (isolation === "docker" &&
        r.detail === "exit" &&
        [125, 126, 127].includes(r.code!));
    /** Output of the failed checks, for the implementer. Never stored. */
    let failures: { id: string; output: string }[] = [];
    for (;;) {
      const attempts = record.rounds.filter((r) => r.verdict !== "ERRO");
      const last = attempts.at(-1);
      const spentMs = record.rounds.reduce((sum, r) => sum + r.durationMs, 0);
      const spentTokens = record.rounds.reduce(
        (sum, r) => sum + (r.tokens ?? 0),
        0,
      );
      const why = last ? " Últimos motivos: " + last.reasons.join("; ") : "";
      const exhausted = (ms: number, tokens: number) =>
        ms >= config.budget.timeMs ||
        (!!config.budget.tokens && tokens >= config.budget.tokens);
      if (attempts.length >= start.maxAttempts)
        return stop(
          "limite",
          clip("Limite de " + start.maxAttempts + " tentativas.", why),
        );
      if (exhausted(spentMs, spentTokens))
        return stop("orçamento", clip("Fim do orçamento.", why));
      const remaining = config.budget.timeMs - spentMs;
      // The reservation must outlive the round that is about to start.
      save((_, s) => {
        const j = s.jobs.find((x) => x.id === task)!;
        j.deadline = Date.now() + Math.max(start.timeoutMs, remaining + 60_000);
      });

      const started = performance.now();
      const left = () =>
        Math.max(1, Math.round(remaining - (performance.now() - started)));
      const limit = (timeoutMs: number) => Math.min(timeoutMs, left());
      const common = { isolation, limits: config.limits, label };
      const n = record.rounds.length + 1;
      let tokens: number | undefined;
      const roles: NonNullable<Round["roles"]> = {};
      let diff = "";
      let delivery: Apply = [];
      const elapsed = () =>
        Math.max(1, Math.round(performance.now() - started));
      /** Stores the round, and the approval with it, in one transaction. */
      const write = (verdict: Round["verdict"], reasons: string[]) =>
        withoutRefusedText((hide) =>
          save((r) => {
            r.rounds.push({
              n,
              lease,
              verdict,
              reasons: hide ? [withheld] : cleanReasons(reasons),
              diff,
              durationMs: elapsed(),
              ...(tokens === undefined ? {} : { tokens }),
              roles,
              at: new Date().toISOString(),
            });
            if (verdict === "APROVADO") {
              r.status = "APPROVED";
              r.apply = delivery;
            }
          }),
        );
      /** Returns the verdict that was stored. */
      const count = (
        verdict: Round["verdict"],
        reasons: string[],
      ): Round["verdict"] => {
        try {
          write(verdict, reasons);
          return verdict;
        } catch (e) {
          // Only an approval stores more than text: the names of its files.
          if (!(e instanceof SecretRefused) || verdict !== "APROVADO") throw e;
          write("REPROVADO", [unsaveable]);
          return "REPROVADO";
        }
      };
      /** Something outside the task failed: it costs budget, not an attempt. */
      const broken = (message: string) => {
        count("ERRO", [message]);
        const total = spentMs + elapsed();
        return exhausted(total, spentTokens + (tokens ?? 0))
          ? stop("orçamento", clip("Fim do orçamento. ", message))
          : stop("erro", clip("", message));
      };

      const done = await execute({
        ...common,
        image: config.implementer.image ?? config.image,
        dir: space.work,
        // `.git` of the worktree points into the project.
        mounts: [{ source: space.mask, target: "/work/.git", readonly: true }],
        command: config.implementer.command,
        args: config.implementer.args,
        network: config.implementer.network,
        env: config.implementer.env,
        input:
          JSON.stringify({
            task: job,
            requirements: start.requirements,
            attempt: n,
            feedback: last?.reasons ?? [],
            failures,
          }) + "\n",
        timeoutMs: limit(config.limits.timeoutMs),
        capture: "tail",
        keep: tokenLine,
      });
      if (done.detail === "cancelled") break;
      const reported = tokenLine.exec(done.kept ?? "")?.[1];
      tokens = reported === undefined ? undefined : Number(reported);
      // A number proves it ran, even with a code that says it did not.
      if (tokens !== undefined) roles.implementer = tokens;
      if (notStarted(done))
        return broken(
          "Não foi possível iniciar o implementador: " +
            config.implementer.command,
        );
      roles.implementer = tokens ?? null;

      const reasons: string[] = [];
      let verdict: "APROVADO" | "REPROVADO" = "REPROVADO";
      try {
        const found = changes(root, space);
        diff = digest(JSON.stringify(found));
        // Same changes as the rejected round: the error is the same.
        if (
          last?.verdict === "REPROVADO" &&
          last.lease === lease &&
          last.diff === diff
        ) {
          count("REPROVADO", last.reasons);
          return stop(
            "sem mudança",
            clip(
              "A tentativa não mudou o que foi reprovado: ",
              last.reasons.join("; "),
            ),
          );
        }
        if (done.detail !== "exit" || done.code !== 0)
          reasons.push(
            "O implementador terminou com " +
              done.detail +
              ", código " +
              done.code,
          );
        reasons.push(...found.problems);
        const outside = job.files.length
          ? found.changed.filter((c) => !job.files.includes(c.path))
          : [];
        if (outside.length)
          reasons.push(
            "Fora do escopo declarado: " +
              outside.map((c) => c.path).join(", "),
          );
        if (!found.changed.length) reasons.push("Nenhum arquivo foi alterado");

        const before = snapshot(space.base).files;
        delivery = found.changed.map((c) => ({
          path: c.path,
          before: before.get(c.path) ?? null,
          after: c.hash,
        }));
        const tests: TestResult[] = [];
        failures = [];
        if (!reasons.length) {
          const conflict = conflicts(root, delivery);
          if (conflict) {
            // The next run starts from the project as it is now.
            removeWorkspace(root, task);
            return broken(conflict);
          }
        }
        if (!reasons.length && list.length) {
          // A copy, so that what the tests write never becomes part of it.
          const copy = testCopy(root, space, found.changed);
          for (const check of list) {
            const result = await execute({
              ...common,
              image: config.image,
              dir: copy,
              command: check.command ?? "node",
              args: check.args,
              timeoutMs: limit(check.timeoutMs),
              capture: "tail",
            });
            const passed = result.code === 0 && result.detail === "exit";
            tests.push({
              id: check.id,
              kind: check.kind,
              passed,
              code: result.code,
              detail: result.detail,
              durationMs: result.durationMs,
            });
            if (result.detail === "cancelled") break;
            if (notStarted(result))
              return broken(
                "Não foi possível iniciar a verificação " + check.id,
              );
            if (!passed) {
              failures.push({ id: check.id, output: result.output });
              if (check.required)
                reasons.push(
                  `Verificação ${check.id} falhou (${result.detail}, código ${result.code})`,
                );
            }
          }
          rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
          if (tests.some((t) => t.detail === "cancelled")) break;
        }

        if (!reasons.length) {
          roles.judge = null;
          const answered = await judge(
            {
              requirements: start.requirements,
              diff: patch(space, found.changed),
              tests,
            },
            {
              ...config.judge,
              ...common,
              image: config.judge.image ?? config.image,
              timeoutMs: limit(config.limits.timeoutMs),
            },
          );
          if (answered.verdict === "ERRO" && answered.cancelled) break;
          roles.judge = answered.tokens ?? null;
          if (answered.tokens !== undefined)
            tokens = (tokens ?? 0) + answered.tokens;
          if (answered.verdict === "ERRO")
            return broken(answered.reasons.join("; "));
          verdict = answered.verdict;
          reasons.push(...answered.reasons);
        }
      } catch (e) {
        // Already counted: counting it again would double its tokens.
        if (record.rounds.length >= n) throw e;
        // What the implementer left behind must not escape the count.
        verdict = "REPROVADO";
        reasons.push("Falha ao processar a alteração: " + describeError(e));
      }
      if (count(verdict, reasons) === "APROVADO") return finish();
    }
    // Interrupted with Ctrl+C: nothing is counted and the task stays reserved.
    release();
    return { ...answer(), message: "Loop interrompido" };
  } catch (e) {
    release();
    throw e;
  }
}
