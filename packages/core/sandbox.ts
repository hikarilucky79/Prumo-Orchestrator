import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { commandEnv, executable, run, type RunOptions } from "./process.js";
import { bytes, digest, local, safePath } from "./safety.js";

/**
 * One copy of the project per task, and one container per program. Only a
 * container isolates: without Docker the programs run on the host and nothing
 * here calls that a sandbox.
 */
export type Isolation = "docker" | "none";
export type ContainerLimits = {
  memoryMb: number;
  cpus: number;
  pids: number;
};
export type Mount = { source: string; target: string; readonly?: boolean };

export type Docker =
  { available: true; program: string } | { available: false; reason: string };
export function docker(): Docker {
  const program = executable("docker");
  if (!program)
    return { available: false, reason: "Docker não encontrado no PATH." };
  try {
    const os = execFileSync(program, ["info", "--format", "{{.OSType}}"], {
      env: commandEnv(),
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 20000,
      windowsHide: true,
    })
      .toString()
      .trim();
    if (os !== "linux")
      return {
        available: false,
        reason: "O Docker precisa estar no modo de containers Linux.",
      };
  } catch {
    return {
      available: false,
      reason: "O serviço do Docker não respondeu. Inicie o Docker.",
    };
  }
  return { available: true, program };
}
export function hasImage(program: string, image: string) {
  try {
    execFileSync(program, ["image", "inspect", image], {
      env: commandEnv(),
      stdio: "ignore",
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

export type Container = {
  name: string;
  image: string;
  mounts: Mount[];
  workdir: string;
  command: string;
  args: string[];
  /** Off by default: no interface besides loopback. */
  network?: boolean;
  /** Names only. Docker reads the values from its own environment. */
  env?: string[];
  limits: ContainerLimits;
  /** `uid:gid`, so that files keep the owner of the project. */
  user?: string;
  /** Finds the containers of an interrupted run. */
  label?: string;
};
export function containerArgs(c: Container) {
  const memory = c.limits.memoryMb + "m";
  return [
    "run",
    "--rm",
    "--interactive",
    "--pull=never",
    "--name=" + c.name,
    ...(c.label ? ["--label=prumo.run=" + c.label] : []),
    "--network=" + (c.network ? "bridge" : "none"),
    "--memory=" + memory,
    // The same value: no swap beyond the memory limit.
    "--memory-swap=" + memory,
    "--cpus=" + c.limits.cpus,
    "--pids-limit=" + c.limits.pids,
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--read-only",
    "--tmpfs=/tmp:rw,exec,size=256m",
    "--env=HOME=/tmp",
    ...(c.user ? ["--user=" + c.user] : []),
    ...(c.env ?? []).map((name) => "--env=" + name),
    ...c.mounts.flatMap((m) => {
      // `--mount` separates its fields with commas.
      if (m.source.includes(","))
        throw Error("Caminho com vírgula não pode ser montado: " + m.source);
      return [
        "--mount",
        `type=bind,source=${m.source},target=${m.target}` +
          (m.readonly ? ",readonly" : ""),
      ];
    }),
    "--workdir=" + c.workdir,
    // The image may define an entrypoint that ignores the command.
    "--entrypoint=" + c.command,
    c.image,
    ...c.args,
  ];
}

/** Enough to find and start programs, without the variables of the session. */
const hostVariables = [
  "PATH",
  "PATHEXT",
  "SYSTEMROOT",
  "WINDIR",
  "COMSPEC",
  "TEMP",
  "TMP",
  "TMPDIR",
];
function hostEnv(names: string[]) {
  const wanted = new Set(
    [...hostVariables, ...names].map((n) => n.toUpperCase()),
  );
  return Object.fromEntries(
    Object.entries(commandEnv()).filter(([key]) =>
      wanted.has(key.toUpperCase()),
    ),
  );
}

export type Program = {
  isolation: Isolation;
  image: string;
  /** Mounted at /work, or the working directory without isolation. */
  dir: string;
  /** Only a container can enforce it. */
  readonly?: boolean;
  /** Extra read-only or writable mounts, ignored without isolation. */
  mounts?: Mount[];
  command: string;
  args: string[];
  network?: boolean;
  env?: string[];
  limits: ContainerLimits;
  label?: string;
} & Pick<RunOptions, "input" | "timeoutMs" | "capture" | "keep">;

export async function execute(p: Program) {
  const options = {
    input: p.input,
    timeoutMs: p.timeoutMs,
    capture: p.capture,
    keep: p.keep,
  };
  if (p.isolation === "none") {
    const program =
      p.command === "node" ? process.execPath : executable(p.command);
    if (!program)
      return {
        code: null,
        detail: "spawn error" as const,
        output: "",
        durationMs: 0,
      };
    return run(program, p.args, {
      ...options,
      cwd: p.dir,
      env: hostEnv(p.env ?? []),
    });
  }
  const status = docker();
  if (!status.available) throw Error(status.reason);
  const name = "prumo-" + randomUUID();
  const remove = () => {
    try {
      execFileSync(status.program, ["rm", "--force", name], {
        env: commandEnv(),
        stdio: "ignore",
        windowsHide: true,
      });
    } catch {
      // Already gone.
    }
  };
  const result = await run(
    status.program,
    containerArgs({
      name,
      image: p.image,
      mounts: [
        { source: p.dir, target: "/work", readonly: p.readonly },
        ...(p.mounts ?? []),
      ],
      workdir: "/work",
      command: p.command,
      args: p.args,
      network: p.network,
      env: p.env,
      limits: p.limits,
      label: p.label,
      ...(process.getuid
        ? { user: process.getuid() + ":" + process.getgid!() }
        : {}),
    }),
    // Killing the client does not stop the container.
    { ...options, cwd: p.dir, env: commandEnv(), onStop: remove },
  );
  if (result.detail !== "exit") remove();
  return result;
}

/** Removes what an interrupted process may have left running. */
export function removeContainers(program: string, label: string) {
  const call = (args: string[]) =>
    execFileSync(program, args, {
      env: commandEnv(),
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).toString();
  const ids = call(["ps", "-aq", "--filter", "label=prumo.run=" + label])
    .split(/\s+/)
    .filter(Boolean);
  if (ids.length) call(["rm", "--force", ...ids]);
}

function git(cwd: string, args: string[], input?: string) {
  const program = executable("git");
  if (!program) throw Error("Git não encontrado no PATH");
  return execFileSync(program, args, {
    cwd,
    input,
    env: commandEnv(),
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 64_000_000,
    windowsHide: true,
  }).toString("utf8");
}
const list = (text: string) => text.split("\0").filter(Boolean);
const allowed = (path: string) => safePath.safeParse(path).success;

export type Snapshot = {
  files: Map<string, string>;
  /** Entries that can not be delivered, such as links. */
  problems: string[];
};
const maxFiles = 20000;
const maxBytes = 16_000_000;
/** Every file under `dir`, by content. Links are reported, never followed. */
export function snapshot(dir: string): Snapshot {
  const files = new Map<string, string>();
  const problems: string[] = [];
  const walk = (folder: string, prefix: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = prefix + entry.name;
      if (entry.name === "node_modules" || path === ".git") continue;
      // A name that is not valid UTF-8 can not be opened again.
      if (entry.name.includes("\uFFFD"))
        problems.push("Nome inválido: " + path);
      else if (entry.name.toLowerCase() === ".git")
        problems.push("Link ou pasta Git: " + path);
      else if (entry.isDirectory()) walk(join(folder, entry.name), path + "/");
      else if (!entry.isFile()) problems.push("Link ou pasta Git: " + path);
      else {
        if (files.size >= maxFiles)
          throw Error("Mais de " + maxFiles + " arquivos na cópia");
        files.set(path, digest(readFileSync(join(folder, entry.name))));
      }
    }
  };
  walk(dir, "");
  return { files, problems };
}
export function copyFiles(from: string, to: string, files: Iterable<string>) {
  mkdirSync(to, { recursive: true });
  for (const file of files) {
    const target = join(to, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(from, file), target);
  }
}
/** Absent also when a parent of the path is a file. */
function stat(path: string) {
  try {
    return lstatSync(path);
  } catch (e) {
    const { code } = e as NodeJS.ErrnoException;
    if (code !== "ENOENT" && code !== "ENOTDIR") throw e;
  }
}
/** Content of the regular file at `path`, if there is one. */
export function fileHash(root: string, path: string) {
  return stat(join(root, path))?.isFile() ? digest(bytes(root, path)) : null;
}

export type Change = { path: string; hash: string | null };
/**
 * Writes that `writeChanges` could not finish: a folder that would keep other
 * files, or a file where a folder is needed, that the changes do not remove.
 */
export function blocked(target: string, list: Change[]) {
  const removed = new Set(list.filter((c) => !c.hash).map((c) => c.path));
  const emptied = (dir: string): boolean =>
    readdirSync(join(target, dir), { withFileTypes: true }).every((entry) =>
      entry.isDirectory()
        ? emptied(dir + "/" + entry.name)
        : removed.has(dir + "/" + entry.name),
    );
  return list
    .filter((c) => c.hash)
    .map((c) => c.path)
    .filter((path) => {
      for (let dir = dirname(path); dir !== "."; dir = dirname(dir))
        if (stat(join(target, dir))?.isFile() && !removed.has(dir)) return true;
      return stat(join(target, path))?.isDirectory() && !emptied(path);
    });
}
/**
 * Makes `target` hold the changed files of `source`, keeping permissions.
 * Removals come first: a file may take the place of a folder, or the reverse.
 */
export function writeChanges(target: string, source: string, list: Change[]) {
  const writes = list.flatMap((change) => {
    if (change.hash === null) return [];
    const data = bytes(source, change.path);
    if (digest(data) !== change.hash)
      throw Error("A cópia mudou: " + change.path);
    return [{ path: change.path, data }];
  });
  const stuck = blocked(target, list);
  if (stuck.length)
    throw Error("Há outros arquivos no caminho de: " + stuck.join(", "));
  for (const { path, hash } of list) {
    if (hash !== null || !stat(join(target, path))?.isFile()) continue;
    rmSync(local(target, path));
    // Folders left empty go too. A folder with other files stays.
    for (let dir = dirname(path); dir !== "."; dir = dirname(dir))
      try {
        rmdirSync(join(target, dir));
      } catch {
        break;
      }
  }
  for (const { path, data } of writes) {
    const file = local(target, path);
    const previous = stat(file);
    const mode = (previous?.isFile() ? previous : lstatSync(join(source, path)))
      .mode;
    // Only empty folders are left, by the check above.
    if (previous?.isDirectory()) rmSync(file, { recursive: true });
    mkdirSync(dirname(file), { recursive: true });
    const temporary = file + ".prumo-tmp";
    rmSync(temporary, { force: true });
    writeFileSync(temporary, data, { flag: "wx" });
    chmodSync(temporary, mode & 0o777);
    renameSync(temporary, file);
  }
}

export type Workspace = {
  /** The project as it was when the task started. Never mounted writable. */
  base: string;
  /** The only copy the implementer sees: a worktree of its own. */
  work: string;
  /** Empty file mounted over `work/.git`, which points into the project. */
  mask: string;
  dir: string;
};
export function workspacePaths(root: string, task: string): Workspace {
  const dir = join(root, ".prumo", "loop", task);
  return {
    dir,
    base: join(dir, "base"),
    work: join(dir, "work"),
    mask: join(dir, "mask"),
  };
}
/** Project files that may be shared: tracked or new, never ignored or secret. */
export function projectFiles(root: string) {
  return list(
    git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]),
  ).filter((path) => {
    if (!allowed(path)) return false;
    // `local` also refuses links, which could point outside the project.
    try {
      return !!stat(local(root, path))?.isFile();
    } catch {
      return false;
    }
  });
}
export function createWorkspace(root: string, task: string) {
  const space = workspacePaths(root, task);
  removeWorkspace(root, task);
  mkdirSync(space.dir, { recursive: true });
  try {
    git(root, [
      "worktree",
      "add",
      "--detach",
      "--no-checkout",
      space.work,
      "HEAD",
    ]);
  } catch {
    throw Error("A cópia por tarefa exige um repositório Git com um commit");
  }
  const files = projectFiles(root);
  // Copied instead of checked out: uncommitted work of the project, including
  // approved earlier tasks, is part of what this task starts from.
  copyFiles(root, space.work, files);
  copyFiles(root, space.base, files);
  writeFileSync(space.mask, "");
  return space;
}
/**
 * What the checks run on: the project as it is now plus the changes, which is
 * what an approval delivers. Ignored files of the implementer stay out.
 */
export function testCopy(root: string, space: Workspace, changed: Change[]) {
  const copy = join(space.dir, "test");
  rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
  copyFiles(root, copy, projectFiles(root));
  writeChanges(copy, space.work, changed);
  return copy;
}
export function removeWorkspace(root: string, task: string) {
  const { dir } = workspacePaths(root, task);
  // A link in the way would let the removal reach another folder.
  for (const path of [dirname(dirname(dir)), dirname(dir), dir]) {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return;
    if (!stat.isDirectory()) throw Error("Destino inseguro: " + path);
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  git(root, ["worktree", "prune"]);
}

/** A reviewer can only judge what it can read. */
function readable(file: string) {
  const info = stat(file);
  if (!info?.isFile()) return true;
  if (info.size > maxBytes) return false;
  const data = readFileSync(file);
  if (data.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(data);
    return true;
  } catch {
    return false;
  }
}
/** These decide what runs and who judges, so no task may change them. */
const protectedFiles = ["prumo.checks.json", "prumo.loop.json"];

/** What the copy differs from its starting point, without ignored new files. */
export function changes(root: string, space: Workspace) {
  const before = snapshot(space.base).files;
  const { files: after, problems } = snapshot(space.work);
  const added = [...after.keys()].filter((path) => !before.has(path));
  let ignored = new Set<string>();
  if (added.length)
    try {
      // The rules as they were at the start, which the implementer can not
      // edit, over a folder that has no links to confuse Git.
      const repository = git(root, ["rev-parse", "--absolute-git-dir"]).trim();
      ignored = new Set(
        list(
          git(
            space.base,
            [
              "--git-dir=" + repository,
              "--work-tree=.",
              "check-ignore",
              "--no-index",
              "-z",
              "--stdin",
            ],
            added.join("\0") + "\0",
          ),
        ),
      );
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e;
    }
  // Windows and macOS see `A.js` and `a.js` as the same file.
  const names = new Map<string, number>();
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const key = path.toLowerCase();
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  const changed: Change[] = [];
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const hash = after.get(path) ?? null;
    if (hash === (before.get(path) ?? null) || ignored.has(path)) continue;
    if (!allowed(path)) {
      problems.push("Caminho não permitido: " + path);
      continue;
    }
    if (protectedFiles.includes(path.toLowerCase()))
      problems.push("Configuração do Prumo não pode ser alterada: " + path);
    else if (names.get(path.toLowerCase())! > 1)
      problems.push("Nome que difere só em maiúsculas: " + path);
    else if (
      !readable(join(space.work, path)) ||
      !readable(join(space.base, path))
    )
      problems.push("Não é texto UTF-8 de até 16 MB: " + path);
    try {
      local(root, path);
    } catch {
      problems.push("Passa por um link no projeto: " + path);
    }
    changed.push({ path, hash });
  }
  changed.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { changed, problems: problems.sort() };
}

/** A unified diff of the changed files, independent of any Git configuration. */
export function patch(space: Workspace, changed: Change[]) {
  const temp = mkdtempSync(join(tmpdir(), "prumo-diff-"));
  try {
    mkdirSync(join(temp, "a"));
    mkdirSync(join(temp, "b"));
    for (const { path } of changed)
      for (const [side, from] of [
        ["a", space.base],
        ["b", space.work],
      ] as const)
        if (stat(join(from, path))?.isFile())
          copyFiles(from, join(temp, side), [path]);
    const program = executable("git");
    if (!program) throw Error("Git não encontrado no PATH");
    const nothing = process.platform === "win32" ? "NUL" : "/dev/null";
    let text = "";
    try {
      text = execFileSync(
        program,
        [
          "-c",
          "core.quotepath=false",
          "-c",
          "core.autocrlf=false",
          "diff",
          "--no-index",
          "--no-prefix",
          "--no-ext-diff",
          "--no-textconv",
          // Attributes written by the implementer can not hide a file.
          "--text",
          "--no-renames",
          "a",
          "b",
        ],
        {
          cwd: temp,
          env: {
            ...commandEnv(),
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_CONFIG_GLOBAL: nothing,
            GIT_CEILING_DIRECTORIES: dirname(temp),
          },
          stdio: ["ignore", "pipe", "pipe"],
          maxBuffer: 64_000_000,
          windowsHide: true,
        },
      ).toString("utf8");
    } catch (e) {
      // Status 1 means that there are differences.
      const failure = e as { status?: number; stdout?: Buffer };
      if (failure.status !== 1 || !failure.stdout) throw e;
      text = failure.stdout.toString("utf8");
    }
    return text;
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
  }
}
