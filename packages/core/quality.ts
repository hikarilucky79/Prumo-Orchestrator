import { existsSync, statSync } from "node:fs";
import { z } from "zod";
import { commandEnv, executable, run } from "./process.js";
import { id, read, bytes, local, digest, unique, line } from "./safety.js";
import { kinds, type Check, type Job } from "./schema.js";
import {
  event,
  legacyDigest,
  stage,
  transaction,
  type State,
} from "./store.js";
import { newlyWatched, scan, watchVersion } from "./analysis.js";

export const checks = z
  .array(
    z.strictObject({
      id,
      kind: z.enum(kinds),
      required: z.boolean().default(true),
      // A program on the PATH instead of Node.js. A name, never a path.
      command: z
        .string()
        .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)
        .optional(),
      args: z.array(line).min(1),
      timeoutMs: z.int().min(100).max(600000).default(60000),
    }),
  )
  .min(1)
  .max(50);
export function config(root: string) {
  const path = "prumo.checks.json";
  if (!existsSync(local(root, path))) return [];
  const list = checks.parse(JSON.parse(read(root, path)));
  unique(
    list.map((c) => c.id),
    "check",
  );
  return list;
}
export function artifact(root: string, file: string) {
  const data = bytes(root, file);
  if (!data.length || !data.toString().trim()) throw Error("Evidência vazia");
  return digest(data);
}
export function release(j: Job) {
  delete j.lease;
  delete j.deadline;
}
export function invalidate(s: State, j: Job, reason: string) {
  const affected = new Set([j.id]);
  for (const id of s.order ?? []) {
    const item = s.jobs.find((t) => t.id === id)!;
    if (item.dependsOn.some((d) => affected.has(d))) affected.add(id);
    if (!affected.has(id)) continue;
    item.state = "PENDING";
    item.proofs = [];
    release(item);
    // Work that had succeeded must remain repairable, otherwise the plan
    // would be stuck without any valid command except cancel.
    item.attempts = Math.min(item.attempts, s.contract!.maxAttempts - 1);
  }
  delete s.review;
  event(s, "invalidate", j.id + " " + reason);
}
/** A folder where a file was expected counts as the file being gone. */
const current = (root: string, file: string) => {
  const path = local(root, file);
  return existsSync(path) && !statSync(path).isDirectory()
    ? digest(bytes(root, file))
    : null;
};
export function filesHash(root: string, files: string[]) {
  return digest(JSON.stringify(files.map((f) => current(root, f))));
}
const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const declares = (j: Job, file: string) =>
  !j.files.length || j.files.some((f) => samePath(f, file));

/** Files of a finished task that no longer match what was approved. */
function staleFiles(root: string, j: Job) {
  const recorded = new Map<string, string | null>(
    Object.entries(j.fileHashes ?? {}),
  );
  for (const p of j.proofs) if (p.file) recorded.set(p.file, p.hash);
  return [...recorded]
    .filter(([file, hash]) => current(root, file) !== hash)
    .map(([file]) => file);
}
/**
 * A later task may edit a file that an earlier task already delivered. While
 * it is open the difference belongs to it; once it reports, its evidence and
 * the final checks cover the new content.
 */
export function adopt(root: string, s: State, by: Job) {
  for (const j of s.jobs) {
    if (j === by || j.state !== "DONE") continue;
    for (const file of staleFiles(root, j)) {
      if (!declares(by, file)) continue;
      const hash = current(root, file);
      if (hash === null && j.proofs.some((p) => p.file === file)) continue;
      if (j.fileHashes && file in j.fileHashes) j.fileHashes[file] = hash;
      for (const p of j.proofs)
        if (p.file === file) Object.assign(p, { hash, updatedBy: by.id });
    }
  }
}
export function fileHashes(root: string, files: string[]) {
  return Object.fromEntries(files.map((f) => [f, current(root, f)]));
}

export function refresh(root: string, s: State, verify = false) {
  const scanned = scan(root, s.files, verify);
  const { hash, skipped, parsed } = scanned;
  let { changed } = scanned;
  // Right after an update, a file that is only now watched was not edited by
  // the running tasks unless it is newer than them.
  if (s.watch !== watchVersion) {
    const since = Math.min(
      ...s.jobs
        .filter((j) => j.state === "RUNNING")
        .map((j) => Date.parse(j.startedAt ?? "")),
    );
    changed = changed.filter((f) => {
      const mtime = s.files.meta.get(f)?.mtime;
      return !newlyWatched(f) || mtime === undefined || mtime >= since;
    });
    s.watch = watchVersion;
  }
  s.indexHash = hash;
  s.skipped = skipped;
  const files = [...new Set(s.jobs.flatMap((j) => j.files))].sort();
  const signature = digest(
    JSON.stringify([hash, config(root), filesHash(root, files)]),
  );
  // After a migration the signature differs even if no file was touched.
  const migrated =
    s.legacyFiles !== undefined &&
    s.legacyFiles ===
      legacyDigest([...s.files.meta].map(([file, m]) => [file, m.hash]));
  if (migrated) {
    for (const c of s.checks) if (c.hash === s.hash) c.hash = signature;
    if (s.review?.hash === s.hash) s.review.hash = signature;
    s.hash = signature;
  }
  delete s.legacyFiles;
  const stale = s.hash !== signature;
  s.hash = signature;
  if (stale) {
    s.checks = [];
    delete s.review;
  }
  const running = s.jobs.filter((j) => j.state === "RUNNING");
  if (running.length) {
    for (const j of running)
      j.changed = [
        ...new Set([
          ...(j.changed ?? []),
          ...changed.filter((f) => declares(j, f)),
        ]),
      ];
    const stray = changed.filter((f) => !running.some((j) => declares(j, f)));
    if (stray.length)
      for (const j of running)
        j.undeclared = [...new Set([...(j.undeclared ?? []), ...stray])].slice(
          0,
          20,
        );
  }
  const open = s.jobs.filter(
    (j) => j.state === "RUNNING" || (j.state === "PENDING" && j.actor),
  );
  for (const j of s.jobs) {
    if (j.state !== "DONE") continue;
    // Checkpoints written by v1 have only the combined hash.
    if (!j.fileHashes && j.filesHash === filesHash(root, j.files))
      j.fileHashes = fileHashes(root, j.files);
    const outdated =
      !j.fileHashes ||
      staleFiles(root, j).some((f) => !open.some((o) => declares(o, f)));
    if (outdated) {
      invalidate(s, j, "Evidência desatualizada");
      if (s.stage !== "PAUSED" && s.stage !== "FAILED") stage(s, "BLOCKED");
    }
  }
  if (stale && (s.stage === "REVIEWING" || s.stage === "COMPLETED"))
    stage(s, "VALIDATING");
  return { parsed, skipped, changed };
}
export function gate(root: string, s: State) {
  if (
    !s.contract ||
    !s.jobs.every(
      (j) =>
        j.state === "DONE" &&
        j.criteria.every((k) => j.proofs.some((p) => p.criterion === k)),
    )
  )
    throw Error(
      "Tarefas ou evidências pendentes: " +
        (s.jobs
          .filter((j) => j.state !== "DONE")
          .map((j) => j.id)
          .join(", ") || "sem plano"),
    );
  const required = new Set([
    ...s.contract.checks,
    ...config(root)
      .filter((c) => c.required)
      .map((c) => c.id),
  ]);
  for (const c of s.checks)
    if (
      !c.passed &&
      ["security", "correctness", "requirements"].includes(c.kind)
    )
      required.add(c.id);
  for (const id of required)
    if (!s.checks.some((c) => c.id === id && c.passed && c.hash === s.hash))
      throw Error("Verificação obrigatória ausente ou falhou: " + id);
}

async function execute(
  root: string,
  c: z.infer<typeof checks>[number],
  hash: string,
): Promise<Check> {
  const result = (code: number | null, detail: string, durationMs: number) => ({
    id: c.id,
    kind: c.kind,
    required: c.required,
    passed: code === 0 && detail === "exit",
    detail,
    code,
    hash,
    at: new Date().toISOString(),
    durationMs,
  });
  const program = c.command ? executable(c.command) : process.execPath;
  if (!program) return result(null, "command not found", 0);
  const done = await run(program, c.args, {
    cwd: root,
    ...(c.command ? { env: commandEnv() } : {}),
    timeoutMs: c.timeoutMs,
  });
  return result(done.code, done.detail, done.durationMs);
}
export async function runChecks(root: string) {
  const start = transaction(root, false, (s) => {
    if (!s.contract || s.stage === "PAUSED" || s.stage === "FAILED")
      throw Error("Plano inativo");
    refresh(root, s, true);
    const list = config(root);
    if (!list.length)
      throw Error("Nenhuma verificação configurada. Crie prumo.checks.json.");
    for (const id of s.contract.checks) {
      const check = list.find((c) => c.id === id);
      if (!check) throw Error("Verificação não configurada: " + id);
      check.required = true;
    }
    s.checks = [];
    delete s.review;
    if (s.stage === "COMPLETED" || s.stage === "REVIEWING")
      stage(s, "VALIDATING");
    event(s, "checks-start");

    return { hash: s.hash, list };
  });
  const results: Check[] = [];
  for (const c of start.list) {
    const result = await execute(root, c, start.hash);
    results.push(result);
    if (result.detail === "cancelled") break;
  }
  return transaction(root, false, (s) => {
    const { changed } = refresh(root, s, true);
    // Other commands may run meanwhile. Only different files void the result.
    if (s.hash !== start.hash)
      throw Error(
        "Arquivos alterados durante a verificação: " +
          (changed.slice(0, 5).join(", ") || "plano ou configuração") +
          ". Repita.",
      );
    s.checks = results;
    for (const c of results) event(s, "check", c.id + " " + c.passed);
    for (const j of s.jobs)
      if (
        j.state === "DONE" &&
        j.criteria.some((k) => {
          const rule = s.contract?.requirements.find((r) => r.id === k);
          return (
            rule?.check && !results.some((c) => c.id === rule.check && c.passed)
          );
        })
      ) {
        invalidate(s, j, "Verificação reprovada");
        stage(s, "BLOCKED");
      }
    for (const j of s.jobs)
      for (const proof of j.proofs) if (!proof.file) proof.hash = s.hash;
    return results;
  });
}
