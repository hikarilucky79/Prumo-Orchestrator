import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { digest, sensitive } from "./safety.js";
import { loopTokens } from "./tokens.js";
import { catalog, type Imported } from "./planner.js";
import type { ProfileState } from "./profiles.js";
import {
  dimensions,
  type AuditItem,
  type Stage,
  type Job,
  type Contract,
  type Check,
  type LoopRecord,
} from "./schema.js";
import {
  goReader,
  type Entry,
  type FileCache,
  type FileMeta,
  type Index,
} from "./analysis.js";

const schemaVersion = 2;
const maxEvents = 500;

export type State = {
  stage: Stage;
  revision: number;
  contract?: Contract;
  previous?: {
    revision: number;
    goal: string;
    stage: Stage;
    proofs: string[];
    checks: string[];
  }[];
  jobs: Job[];
  complexity?: string;
  executionMode?: "main-only" | "native-subagents" | "sequential-roles";
  realDelegation?: boolean;
  parallelWaves?: string[][];
  order?: string[];
  profile?: ProfileState;
  /** What the host declared when the plan was submitted. */
  host?: { subagents: boolean; authorized: boolean };
  /** Kept in its own table and loaded only when read. */
  readonly index: Index;
  readonly files: FileCache;
  hash: string;
  /** Version of the rules that chose the watched files at the last scan. */
  watch?: number;
  /** Fingerprint of the scanned files alone. */
  indexHash?: string;
  /** Set by the v1 migration until the first scan. */
  legacyFiles?: string;
  skipped: string[];
  checks: Check[];
  imports: Imported[];
  notes: { category: string; note: string }[];
  events: { at: string; event: string; detail: string }[];
  review?: {
    actor: string;
    observation: string;
    issues: string[];
    audit?: AuditItem[];
    hash: string;
  };
  principal?: string;
  /** Correction loops of the current plan, by task. */
  loops?: Record<string, LoopRecord>;
  library: {
    name: string;
    license: string;
    source: string;
    description: string;
  }[];
};
/** The state as a whole looked like it held a credential; nothing was saved. */
export class SecretRefused extends Error {
  constructor() {
    super("Possível segredo. Remova o valor antes de gravar.");
  }
}
export function event(s: State, name: string, detail = "") {
  s.events.push({ at: new Date().toISOString(), event: name, detail });
  if (s.events.length > maxEvents)
    s.events.splice(0, s.events.length - maxEvents);
}
export function stage(s: State, to: Stage) {
  if (s.stage !== to) {
    s.stage = to;
    event(s, "stage", to);
  }
}
export function requirements(s: State) {
  return (
    s.contract?.requirements.map((r) => {
      const job = s.jobs.find((j) => j.criteria.includes(r.id));
      return {
        ...r,
        state:
          job?.state === "DONE" &&
          job.proofs.some(
            (p) =>
              p.criterion === r.id &&
              (p.file ||
                s.checks.some(
                  (c) => c.id === r.check && c.passed && c.hash === s.hash,
                )),
          )
            ? "VERIFIED"
            : job?.state === "FAILED"
              ? "FAILED"
              : "PENDING",
      };
    }) ?? []
  );
}
const coverage: Partial<Record<Check["kind"], AuditItem["dimension"]>> = {
  test: "functionality",
  typecheck: "correctness",
  regression: "correctness",
  lint: "organization",
  duplication: "reuse",
  complexity: "maintainability",
};
export function quality(s: State): AuditItem[] {
  const reqs = requirements(s);
  return dimensions.map((dimension) => {
    const manual = s.review?.audit?.find((a) => a.dimension === dimension);
    const checks = s.checks.filter(
      (c) => (coverage[c.kind] ?? c.kind) === dimension && c.hash === s.hash,
    );
    const failed = checks.find((c) => !c.passed);
    if (failed)
      return {
        dimension,
        status: failed.detail === "exit" ? "FAILED" : "BLOCKED",
        evidence: failed.id + " · " + failed.detail,
      };
    if (manual && manual.status !== "PASSED") return manual;
    if (dimension === "requirements") {
      const count = reqs.filter((r) => r.state === "VERIFIED").length;
      return {
        dimension,
        status:
          reqs.length > 0 && count === reqs.length
            ? "PASSED"
            : s.stage === "FAILED"
              ? "FAILED"
              : s.stage === "BLOCKED"
                ? "BLOCKED"
                : "NOT_VERIFIED",
        evidence: count + "/" + reqs.length,
      };
    }
    if (manual) return manual;
    return {
      dimension,
      status: checks.length ? "PASSED" : "NOT_VERIFIED",
      evidence: checks.map((c) => c.id).join(", ") || "Sem evidência atual",
    };
  });
}
export function summary(s: State, includeLiveTiming = true) {
  const measured = s.jobs.filter(
    (j) =>
      j.tokens &&
      (typeof j.tokens.input === "number" ||
        typeof j.tokens.output === "number"),
  );
  const measuredTokens = measured.length
    ? {
        input: measured.reduce((sum, j) => sum + (j.tokens?.input ?? 0), 0),
        output: measured.reduce((sum, j) => sum + (j.tokens?.output ?? 0), 0),
        measuredTasks: measured.length,
      }
    : null;
  const totalDurationMs = s.jobs.reduce(
    (sum, j) => sum + (j.durationMs ?? 0),
    0,
  );
  const now = includeLiveTiming ? Date.now() : 0;
  const activeMs = includeLiveTiming
    ? s.jobs.reduce((sum, j) => {
        if (j.state !== "RUNNING" || !j.startedAt) return sum;
        const ms = now - Date.parse(j.startedAt);
        return sum + (Number.isFinite(ms) && ms > 0 ? Math.round(ms) : 0);
      }, 0)
    : 0;
  return {
    revision: s.revision,
    stage: s.stage,
    profile: s.profile?.name ?? s.jobs[0]?.level ?? "STANDARD",
    goal: s.contract?.goal,
    complexity: s.complexity,
    flow: s.contract?.flow,
    quality: quality(s),
    executionMode: s.executionMode,
    realDelegation: s.realDelegation ?? false,
    parallelWaves: s.parallelWaves ?? [],
    order: s.order,
    tasks: s.jobs.map(
      ({
        id,
        state,
        owner,
        attempts,
        errors,
        deadline,
        startedAt,
        finishedAt,
        durationMs,
        tokens,
        undeclared,
      }) => ({
        id,
        state,
        owner,
        attempts,
        errors,
        deadline,
        startedAt,
        finishedAt,
        durationMs,
        tokens,
        ...(undeclared?.length ? { undeclared } : {}),
      }),
    ),
    requirements: requirements(s),
    checks: s.checks,
    review: s.review,
    skipped: s.skipped,
    telemetry: {
      measuredTokens,
      loopTokens: loopTokens(s.loops),
      totalDurationMs,
      activeMs,
      completedTasks: s.jobs.filter((j) => j.state === "DONE").length,
      totalTasks: s.jobs.length,
    },
  };
}
export function handoff(s: State) {
  return [
    "# Prumo",
    s.contract?.goal ?? "Sem objetivo",
    "Estado: " + s.stage,
    ...(s.previous ?? [])
      .slice(-3)
      .map((p) => "Anterior · " + p.goal + " · " + p.stage),
    ...requirements(s).map((r) => r.id + " " + r.state + " · " + r.acceptance),
    ...s.checks.map((c) => c.id + " " + (c.passed ? "PASSED" : "FAILED")),
    ...s.jobs.map(
      (t) =>
        "- " +
        t.id +
        " " +
        t.state +
        " · " +
        t.description +
        " · " +
        [t.level, ...(t.strategies ?? []), ...t.skills, t.worker, t.reason]
          .filter(Boolean)
          .join(", ") +
        (t.errors.length ? " · " + t.errors.join(", ") : ""),
    ),
    "Próximas tarefas: " +
      (s.jobs
        .filter(
          (t) =>
            t.state === "PENDING" &&
            t.dependsOn.every((d) =>
              s.jobs.some((j) => j.id === d && j.state === "DONE"),
            ),
        )
        .map((t) => t.id)
        .join(", ") || "nenhuma disponível"),
    ...s.notes.map((n) => n.category + " — " + n.note),
    ...(s.review?.issues ?? []),
    "Consulte QUALITY.json e PROGRESS.json antes de retomar.",
  ].join("\n\n");
}
type Projection = { key: string; render: () => string };
/** `key` changes whenever the content may change, so rendering can be skipped. */
function projections(s: State): Record<string, Projection> {
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  const always = String(s.revision);
  const notes = (category: string) =>
    s.notes.filter((n) => n.category === category).map((n) => n.note);
  return {
    "PROJECT.md": {
      key: always,
      render: () =>
        "# Projeto\n\n" +
        (s.contract?.goal ?? "Sem plano") +
        "\n\n" +
        notes("conventions").join("\n"),
    },
    "ARCHITECTURE.md": {
      key: digest(JSON.stringify([s.indexHash, notes("architecture")])),
      render: () =>
        [
          "# Arquitetura",
          ...notes("architecture"),
          ...new Set(
            Object.values(s.index)
              .flatMap((e) => e.dependencies)
              .filter((d) => !d.startsWith(".")),
          ),
        ].join("\n"),
    },
    "DECISIONS.md": {
      key: always,
      render: () =>
        [
          "# Decisões",
          ...notes("decision"),
          ...s.jobs
            .filter((j) => j.decision)
            .map((j) => j.id + " " + j.decision + " " + j.reason),
        ].join("\n"),
    },
    "HANDOFF.md": { key: always, render: () => handoff(s) },
    "TASKS.json": {
      key: always,
      render: () => json({ contract: s.contract, tasks: s.jobs }),
    },
    "PROGRESS.json": {
      key: always,
      render: () =>
        json({ ...summary(s, false), events: s.events.slice(-100) }),
    },
    "QUALITY.json": {
      key: always,
      render: () =>
        json({
          dimensions: quality(s),
          requirements: requirements(s),
          checks: s.checks,
          review: s.review,
          proofs: s.jobs.flatMap((j) => j.proofs),
        }),
    },
    "COMPONENTS.json": {
      key: digest(JSON.stringify([s.indexHash, s.library])),
      // One line per file: a readable inventory instead of a copy of the index.
      render: () =>
        '{"library":' +
        JSON.stringify(s.library) +
        ',"files":{\n' +
        Object.entries(s.index)
          .map(
            ([path, e]) =>
              JSON.stringify(path) +
              ":" +
              JSON.stringify(
                e.symbols
                  .filter((x) => x.exported)
                  .map((x) => `${x.kind} ${x.name}:${x.line}`),
              ),
          )
          .join(",\n") +
        "\n}}\n",
    },
    "SKILLS.json": {
      key: digest(JSON.stringify(s.imports.map((i) => i.meta))),
      render: () => json(catalog(s.imports)),
    },
    ".gitignore": { key: "1", render: () => "*\n" },
  };
}
function guard(path: string, dir = false) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (
    stat &&
    (stat.isSymbolicLink() ||
      (dir ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1))
  )
    throw Error("Destino inseguro: " + path);
  return stat;
}
type Export = { hash: string; key?: string; size?: number; mtime?: number };
type Exports = Record<string, Export>;

/** Antivirus and indexers may hold a file for a moment on Windows. */
function replaceFile(from: string, to: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? "";
      if (attempt >= 5 || !["EPERM", "EACCES", "EBUSY"].includes(code)) {
        rmSync(from, { force: true });
        throw e;
      }
      Atomics.wait(
        new Int32Array(new SharedArrayBuffer(4)),
        0,
        0,
        20 << attempt,
      );
    }
  }
}
function sync(dir: string, s: State, old: Exports) {
  const next: Exports = {};
  const writes: (() => void)[] = [];
  for (const [name, { key, render }] of Object.entries(projections(s))) {
    const path = join(dir, name);
    const stat = guard(path);
    const last = old[name];
    const untouched =
      !!stat && last?.size === stat.size && last.mtime === stat.mtimeMs;
    if (untouched && last.key === key) {
      next[name] = last;
      continue;
    }
    const data = render();
    const hash = digest(data);
    if (stat) {
      const current = untouched ? last.hash : digest(readFileSync(path));
      if (current === hash) {
        next[name] = { hash, key, size: stat.size, mtime: stat.mtimeMs };
        continue;
      }
      if (current !== last?.hash)
        throw Error(
          "Projeção editada: " +
            path +
            ". O arquivo é gerado; mova sua versão para outra pasta e repita o comando.",
        );
    }
    writes.push(() => {
      const tmp = join(dir, randomUUID() + ".tmp");
      writeFileSync(tmp, data, { flag: "wx", mode: 0o600, flush: true });
      replaceFile(tmp, path);
      const written = lstatSync(path);
      next[name] = { hash, key, size: written.size, mtime: written.mtimeMs };
    });
  }
  // Nothing is written while any file holds an edit.
  for (const write of writes) write();
  return next;
}

/** Tables behind `State.files` and `State.index`. Writes join the current transaction. */
function openFiles(db: DatabaseSync) {
  const meta = new Map<string, FileMeta>();
  for (const row of db
    .prepare("SELECT path,hash,size,mtime,seen FROM file ORDER BY path")
    .iterate()) {
    const { path, ...rest } = row as { path: string } & FileMeta;
    meta.set(path, { ...rest });
  }
  let loaded: Index | undefined;
  let putMeta: ReturnType<DatabaseSync["prepare"]> | undefined;
  let putEntry: ReturnType<DatabaseSync["prepare"]> | undefined;
  // Entries of another Go reader, or from before Go symbols existed. Only a
  // scan needs them, so other commands never search for them.
  let outdated: Set<string> | undefined;
  const findOutdated = () => {
    const found = new Set<string>();
    if (![...meta.keys()].some((path) => /\.go$/i.test(path))) return found;
    const current = `{"go":${goReader},`;
    for (const row of db
      .prepare(
        "SELECT path FROM entry WHERE path LIKE '%.go' AND substr(data,1,?)<>?",
      )
      .all(current.length, current))
      found.add(row.path as string);
    return found;
  };
  const files: FileCache = {
    meta,
    get outdated() {
      return (outdated ??= findOutdated());
    },
    put(path, m, entry) {
      meta.set(path, m);
      putMeta ??= db.prepare("INSERT OR REPLACE INTO file VALUES(?,?,?,?,?)");
      putMeta.run(path, m.hash, m.size, m.mtime, m.seen);
      if (!entry) return;
      outdated?.delete(path);
      loaded = undefined;
      putEntry ??= db.prepare("INSERT OR REPLACE INTO entry VALUES(?,?)");
      putEntry.run(path, JSON.stringify(entry));
    },
    remove(path) {
      meta.delete(path);
      loaded = undefined;
      db.prepare("DELETE FROM file WHERE path=?").run(path);
      db.prepare("DELETE FROM entry WHERE path=?").run(path);
    },
  };
  return {
    files,
    index(): Index {
      if (!loaded) {
        loaded = {};
        for (const row of db
          .prepare("SELECT path,data FROM entry ORDER BY path")
          .iterate())
          loaded[row.path as string] = JSON.parse(row.data as string) as Entry;
      }
      return loaded;
    },
  };
}
const createFiles =
  "CREATE TABLE file(path TEXT PRIMARY KEY, hash TEXT NOT NULL, size INTEGER NOT NULL, mtime REAL NOT NULL, seen REAL NOT NULL);" +
  "CREATE TABLE entry(path TEXT PRIMARY KEY, data TEXT NOT NULL);";

/**
 * v1 kept the whole index inside the checkpoint. The original database is
 * copied first and the index is rebuilt by the next scan. v1 also wrote the
 * projections before committing, so an interruption left files that no longer
 * match the database and blocked the project. Those are kept as `NAME.v1`.
 */
function migrate(db: DatabaseSync, dir: string, path: string) {
  const backup = join(dir, "state.v1.sqlite");
  if (!existsSync(backup)) copyFileSync(path, backup);
  db.exec(createFiles);
  for (const row of db
    .prepare("SELECT id,data,exports FROM checkpoint")
    .all()) {
    const { index, ...state } = JSON.parse(row.data as string) as {
      index: Record<string, { hash: string }>;
    };
    const hashes = Object.entries(index).map(([file, e]) => [file, e.hash]);
    const exports = Object.fromEntries(
      Object.entries(
        JSON.parse(row.exports as string) as Record<string, string>,
      ).map(([name, last]) => {
        const file = join(dir, name);
        if (!guard(file)) return [name, { hash: last }];
        const hash = digest(readFileSync(file));
        if (hash !== last && !existsSync(file + ".v1"))
          copyFileSync(file, file + ".v1");
        return [name, { hash }];
      }),
    );
    db.prepare("UPDATE checkpoint SET data=?,exports=? WHERE id=?").run(
      JSON.stringify({ ...state, legacyFiles: legacyDigest(hashes) }),
      JSON.stringify(exports),
      row.id as number,
    );
  }
  db.exec("PRAGMA user_version=" + schemaVersion);
}
/** Only the file types indexed by v1 take part in the comparison. */
export function legacyDigest(hashes: string[][]) {
  return digest(
    JSON.stringify(
      hashes
        .filter(([file]) =>
          /(?:\.[cm]?[jt]sx?|\.css|(?:^|\/)package\.json)$/i.test(file!),
        )
        .sort(([a], [b]) => (a! < b! ? -1 : 1)),
    ),
  );
}

const initial = () => ({
  revision: 0,
  stage: "INITIALIZING",
  jobs: [],
  hash: "",
  skipped: [],
  checks: [],
  imports: [],
  events: [],
  notes: [],
  library: [],
});
/** Memory of a project where Prumo was never started. Nothing is saved. */
export const emptyState = () =>
  ({
    ...initial(),
    index: {},
    files: { meta: new Map(), outdated: new Set(), put() {}, remove() {} },
  }) as State;
export const initialized = (root: string) =>
  existsSync(join(root, ".prumo", "state.sqlite"));

export function transaction<T>(
  root: string,
  init: boolean,
  run: (s: State) => T,
): T {
  const dir = join(root, ".prumo"),
    path = join(dir, "state.sqlite");
  guard(dir, true);
  if (!existsSync(path) && !init)
    throw Error("Projeto não inicializado. Execute prumo init.");
  if (!existsSync(dir)) mkdirSync(dir, { mode: 0o700 });
  if (!existsSync(path) && readdirSync(dir).length)
    throw Error("Diretório .prumo já ocupado por outros arquivos");
  for (const suffix of ["", "-journal", "-wal", "-shm"]) guard(path + suffix);
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout=15000; BEGIN IMMEDIATE");
    const version = db.prepare("PRAGMA user_version").get()?.user_version;
    if (version === 0 && init)
      db.exec(
        "CREATE TABLE checkpoint(id INTEGER PRIMARY KEY, data TEXT NOT NULL, exports TEXT NOT NULL);" +
          createFiles +
          "PRAGMA user_version=" +
          schemaVersion,
      );
    else if (version === 1) migrate(db, dir, path);
    else if (version !== schemaVersion)
      throw Error(
        "O estado foi criado por outra versão do Prumo (esquema " +
          version +
          "). Atualize a instalação.",
      );
    const get = () =>
      db.prepare("SELECT data,exports FROM checkpoint WHERE id=1").get() as
        { data: string; exports: string } | undefined;
    const row = get();
    const table = openFiles(db);
    // Not enumerable, so that the checkpoint never contains the index.
    const attach = (value: object, source: ReturnType<typeof openFiles>) =>
      Object.defineProperties(value, {
        index: { get: source.index },
        files: { value: source.files },
      }) as State;
    const s = attach(row ? (JSON.parse(row.data) as object) : initial(), table);
    // Existing v2 checkpoints can still carry inline instructions.
    for (const imported of s.imports)
      if (!Object.hasOwn(imported, "body")) {
        Object.defineProperty(imported, "body", {
          get() {
            const text = db
              .prepare("SELECT body FROM skill_body WHERE name=?")
              .get(imported.meta.name)?.body;
            if (typeof text !== "string" || sensitive.test(text))
              throw Error("Corpo de skill indisponível");
            return text;
          },
        });
      }
    if (!row) event(s, "stage", s.stage);
    // Repair a prior interrupted export before applying a new command.
    const exported: Exports = row ? sync(dir, s, JSON.parse(row.exports)) : {};
    const save = (exports: Exports) =>
      db
        .prepare("UPDATE checkpoint SET exports=? WHERE id=1")
        .run(JSON.stringify(exports));
    const result = run(s);
    for (const skill of s.imports)
      if (Object.prototype.propertyIsEnumerable.call(skill, "body")) {
        if (sensitive.test(skill.body)) throw Error("Remova segredos da skill");
        db.exec(
          "CREATE TABLE IF NOT EXISTS skill_body(name TEXT PRIMARY KEY,body TEXT NOT NULL)",
        );
        db.prepare("INSERT INTO skill_body VALUES(?,?)").run(
          skill.meta.name,
          skill.body,
        );
        Object.defineProperty(skill, "body", { enumerable: false });
      }
    if (row && row.data === JSON.stringify(s)) {
      if (row.exports !== JSON.stringify(exported)) save(exported);
      db.exec("COMMIT");
      return result;
    }
    s.revision++;
    if (result && typeof result === "object" && "revision" in result)
      result.revision = s.revision;
    const data = JSON.stringify(s);
    if (sensitive.test(data)) throw new SecretRefused();
    db.prepare("INSERT OR REPLACE INTO checkpoint VALUES(1,?,?)").run(
      data,
      JSON.stringify(exported),
    );
    db.exec("COMMIT");
    // From here on the command has succeeded. A projection that cannot be
    // written now is repaired, or reported, by the next command.
    try {
      db.exec("BEGIN IMMEDIATE");
      const latest = get()!;
      const source = latest.data === data ? table : openFiles(db);
      save(
        sync(
          dir,
          attach(JSON.parse(latest.data) as object, source),
          JSON.parse(latest.exports) as Exports,
        ),
      );
      db.exec("COMMIT");
    } catch {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
    return result;
  } finally {
    db.close();
  }
}
