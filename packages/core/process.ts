import { spawn } from "node:child_process";
import { statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";

/** Relative PATH entries, such as ".", would reach into the project folder. */
const searchPath = () =>
  (process.env.PATH ?? "").split(delimiter).filter((dir) => isAbsolute(dir));

/**
 * The environment of a program found on the PATH. The program it starts may
 * search again, so it gets the same restricted PATH.
 */
export function commandEnv() {
  const env = { ...process.env };
  // Windows spells it `Path`, and a copy of `process.env` is case-sensitive.
  for (const key of Object.keys(env))
    if (key.toUpperCase() === "PATH") delete env[key];
  env.PATH = searchPath().join(delimiter);
  // `cmd` would otherwise look for the tool in the project folder first.
  env.NoDefaultCurrentDirectoryInExePath = "1";
  return env;
}

/**
 * Looks only in absolute PATH entries. Starting a bare name would also search
 * the project folder on Windows, where a planted program could answer.
 */
export function executable(name: string) {
  const windows = process.platform === "win32";
  const names =
    windows && !/\.(?:exe|com)$/i.test(name)
      ? [name + ".exe", name + ".com"]
      : [name];
  for (const dir of searchPath()) {
    for (const file of names) {
      const path = join(dir, file);
      if (statSync(path, { throwIfNoEntry: false })?.isFile()) return path;
    }
  }
}

export type Run = {
  code: number | null;
  detail: "exit" | "timeout" | "cancelled" | "spawn error" | "output limit";
  /** Empty unless `capture` was asked for. */
  output: string;
  /** Last line that matched `keep`, even if it left the tail. */
  kept?: string;
  durationMs: number;
};
export type RunOptions = {
  cwd: string;
  env?: NodeJS.ProcessEnv;
  /** Sent to stdin, which is otherwise closed. */
  input?: string;
  timeoutMs: number;
  /**
   * `stdout` keeps the answer of the program, `tail` the end of everything it
   * printed. By default both streams go to the stderr of this process.
   */
  capture?: "stdout" | "tail";
  /** With `capture`, remembers the last complete line that matches. */
  keep?: RegExp;
  /** Stops whatever the process tree does not cover, such as a container. */
  onStop?: () => void;
};
const maxOutput = 1_000_000;
const tail = 4000;

/** Ctrl+C, a closed terminal or a request to end. A forced kill gives no chance. */
const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
/** Runs one program without a shell and kills its tree on timeout or a signal. */
export function run(
  program: string,
  args: string[],
  options: RunOptions,
): Promise<Run> {
  const { capture, input } = options;
  const started = performance.now();
  return new Promise((resolve) => {
    let detail: Run["detail"] = "exit",
      output = "",
      done = false,
      kept: string | undefined;
    // Each stream has its own unfinished line.
    const partial = new Map<object, string>();
    const remember = (line: string) => {
      if (options.keep?.test(line)) kept = line;
    };
    const child = spawn(program, args, {
      cwd: options.cwd,
      ...(options.env ? { env: options.env } : {}),
      shell: false,
      // stdout carries only the JSON result of the CLI.
      stdio: [
        input === undefined ? "ignore" : "pipe",
        capture ? "pipe" : 2,
        capture === "tail" ? "pipe" : 2,
      ],
      windowsHide: true,
      detached: process.platform !== "win32",
    });
    function stop(reason: Run["detail"]) {
      detail = reason;
      options.onStop?.();
      if (child.pid && process.platform === "win32") {
        const exe = process.env.SystemRoot + "\\System32\\taskkill.exe";
        const killer = spawn(exe, ["/PID", String(child.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
        });
        killer.on("error", () => child.kill("SIGKILL"));
      } else if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }
    }
    const collect = (chunk: Buffer, stream: object) => {
      if (detail !== "exit") return;
      if (options.keep) {
        const lines = ((partial.get(stream) ?? "") + chunk.toString()).split(
          "\n",
        );
        partial.set(stream, lines.pop()!.slice(-tail));
        lines.forEach(remember);
      }
      output += chunk.toString("utf8");
      if (capture === "tail") output = output.slice(-tail);
      else if (output.length > maxOutput) stop("output limit");
    };
    for (const stream of [child.stdout, child.stderr])
      stream?.on("data", (chunk: Buffer) => collect(chunk, stream));
    // A program may exit without reading what it was sent.
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
    const abort = () => stop("cancelled");
    for (const signal of signals) process.once(signal, abort);
    const timer = setTimeout(() => stop("timeout"), options.timeoutMs);
    function end(code: number | null) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      for (const signal of signals) process.off(signal, abort);
      [...partial.values()].forEach(remember);
      resolve({
        code,
        detail,
        output,
        ...(kept === undefined ? {} : { kept }),
        durationMs: Math.max(0, Math.round(performance.now() - started)),
      });
    }
    child.once("error", () => {
      detail = "spawn error";
      end(null);
    });
    child.once("close", end);
  });
}
