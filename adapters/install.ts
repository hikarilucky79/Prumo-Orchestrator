import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  adapterBundle,
  hostIds,
  type AdapterBundleFile,
  type HostId,
} from "./capabilities.js";

export type FileAction =
  | "created"
  | "updated"
  | "unchanged"
  /** Exists with other content and is only replaced with `force`. */
  | "kept"
  /** Cannot be changed safely. The user has to look at it. */
  | "review"
  | "removed"
  | "missing";
export interface InstallResult {
  root: string;
  dryRun: boolean;
  files: { path: string; action: FileAction; detail?: string }[];
  backup: string | null;
  notes: string[];
}
type Options = { dryRun?: boolean; force?: boolean };

const markers = {
  toml: ["# prumo:start", "# prumo:end"],
  markdown: ["<!-- prumo:start -->", "<!-- prumo:end -->"],
} as const;

/** Joins a path one level at a time and refuses links on the way. */
function target(root: string, rel: string) {
  let path = root;
  for (const part of rel.split("/")) {
    path = join(path, part);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error("Link recusado: " + rel);
  }
  return path;
}

type Text = { text: string; bom: boolean; crlf: boolean };
function readText(path: string): Text | null {
  try {
    const raw = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(readFileSync(path));
    const bom = raw.startsWith("\uFEFF");
    return {
      text: (bom ? raw.slice(1) : raw).replaceAll("\r\n", "\n"),
      bom,
      crlf: raw.includes("\r\n"),
    };
  } catch {
    return null;
  }
}
const encode = (text: string, like?: Text) =>
  (like?.bom ? "\uFEFF" : "") +
  (like?.crlf ? text.replaceAll("\n", "\r\n") : text);

type Change = { action: FileAction; text?: string; detail?: string };
const review = (detail: string): Change => ({ action: "review", detail });

function mergeBlock(old: string, block: string, kind: "toml" | "markdown") {
  const [start, end] = markers[kind];
  const from = old.indexOf(start);
  const to = old.indexOf(end, from + 1);
  if (from >= 0 !== to >= 0) return review("Marcadores prumo incompletos");
  if (from >= 0) {
    const text = old.slice(0, from) + block + old.slice(to + end.length);
    return text === old
      ? { action: "unchanged" as const }
      : { action: "updated" as const, text };
  }
  if (kind === "toml" && /^\s*\[mcp_servers\.["']?prumo\b/m.test(old))
    return review("Já existe um servidor prumo sem marcadores");
  const gap = !old ? "" : old.endsWith("\n") ? "\n" : "\n\n";
  return { action: "updated" as const, text: old + gap + block + "\n" };
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function parseServers(old: string) {
  try {
    const config: unknown = old.trim() ? JSON.parse(old) : {};
    if (!isObject(config)) return null;
    const servers = config.mcpServers ?? {};
    return isObject(servers) ? { config, servers } : null;
  } catch {
    return null;
  }
}
function printJson(value: unknown, old: string) {
  const indent = /\n([ \t]+)"/.exec(old)?.[1] ?? "  ";
  return JSON.stringify(value, null, indent) + "\n";
}

function plan(file: AdapterBundleFile, old: Text, force: boolean): Change {
  if (file.mergeStrategy === "merge") {
    if (file.format !== "json")
      return mergeBlock(old.text, file.content.trim(), file.format);
    const parsed = parseServers(old.text);
    if (!parsed) return review("JSON inválido; mescle manualmente");
    const { prumo } = (JSON.parse(file.content) as { mcpServers: Json })
      .mcpServers;
    if (JSON.stringify(parsed.servers.prumo) === JSON.stringify(prumo))
      return { action: "unchanged" };
    parsed.config.mcpServers = { ...parsed.servers, prumo };
    return { action: "updated", text: printJson(parsed.config, old.text) };
  }
  if (old.text === file.content) return { action: "unchanged" };
  if (file.mergeStrategy === "create-only" && !force)
    return {
      action: "kept",
      detail: "Conteúdo diferente do atual; use --force para substituir",
    };
  return { action: "updated", text: file.content };
}

/** Keeps a copy of everything that is about to change, outside of Git. */
class Backup {
  dir: string | null = null;
  readonly saved: string[] = [];
  readonly created: string[] = [];
  constructor(
    private readonly root: string,
    private readonly operation: string,
  ) {}
  open() {
    if (this.dir) return this.dir;
    const parent = target(this.root, ".prumo-backups");
    mkdirSync(parent, { recursive: true });
    const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 17);
    for (let n = 0; !this.dir; n++) {
      const dir = join(parent, n ? `${stamp}-${n}` : stamp);
      if (existsSync(dir)) continue;
      mkdirSync(dir);
      // Copies may hold the credentials of other servers in .mcp.json.
      writeFileSync(join(dir, ".gitignore"), "*\n");
      this.dir = dir;
    }
    return this.dir;
  }
  save(rel: string) {
    const to = join(this.open(), rel);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(this.root, rel), to);
    this.saved.push(rel);
  }
  close() {
    if (!this.saved.length && !this.created.length) return null;
    const dir = this.open();
    const list = (title: string, items: string[]) =>
      items.length
        ? `\n## ${title}\n\n${items.map((i) => "- `" + i + "`").join("\n")}\n`
        : "";
    writeFileSync(
      join(dir, "ROLLBACK.md"),
      `# Desfazer: ${this.operation}\n\nCopie os arquivos salvos nesta pasta de volta para o projeto e apague os criados.\n` +
        list("Salvos aqui", this.saved) +
        list("Criados no projeto", this.created),
    );
    return dir;
  }
}

function hostsOf(host: string): HostId[] {
  if (host === "all") return hostIds.filter((h) => h !== "mcp");
  const found = hostIds.find((h) => h === host);
  if (!found) throw Error("Host: " + hostIds.join(" | ") + " | all");
  return [found];
}

// Codex and Antigravity share the same project skills.
function firstPath(
  file: AdapterBundleFile,
  index: number,
  files: AdapterBundleFile[],
) {
  return files.findIndex((f) => f.relativePath === file.relativePath) === index;
}

export function configure(
  root: string,
  host: string,
  entry: string,
  { dryRun = false, force = false }: Options = {},
): InstallResult {
  const bundles = hostsOf(host).map((h) => adapterBundle(h, entry, root));
  const backup = new Backup(root, "configure " + host);
  const files = bundles
    .flatMap((b) => b.files)
    .filter(firstPath)
    .map((file) => {
      const path = target(root, file.relativePath);
      const exists = existsSync(path);
      const old = exists ? readText(path) : undefined;
      const change: Change =
        old === null
          ? review("O arquivo não está em UTF-8; mescle manualmente")
          : old
            ? plan(file, old, force)
            : { action: "created", text: file.content };
      if (change.text !== undefined && !dryRun) {
        if (exists) backup.save(file.relativePath);
        else backup.created.push(file.relativePath);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, encode(change.text, old ?? undefined));
      }
      return {
        path: file.relativePath,
        action: change.action,
        ...(change.detail && { detail: change.detail }),
      };
    });
  return {
    root,
    dryRun,
    files,
    backup: backup.close(),
    notes: bundles.flatMap((b) => b.notes),
  };
}

function withoutPrumo(file: AdapterBundleFile, old: Text): Change {
  if (file.mergeStrategy === "create-only" && old.text !== file.content)
    return { action: "kept", detail: "Conteúdo personalizado preservado" };
  if (file.mergeStrategy !== "merge") return { action: "removed" };
  if (file.format === "json") {
    const parsed = parseServers(old.text);
    if (!parsed) return review("JSON inválido; remova manualmente");
    if (!("prumo" in parsed.servers)) return { action: "unchanged" };
    delete parsed.servers.prumo;
    const empty =
      !Object.keys(parsed.servers).length &&
      Object.keys(parsed.config).length === 1;
    return {
      action: "removed",
      text: empty ? "" : printJson(parsed.config, old.text),
    };
  }
  const [start, end] = markers[file.format];
  const from = old.text.indexOf(start);
  const to = old.text.indexOf(end, from + 1);
  if (from < 0) return { action: "unchanged" };
  if (to < 0) return review("Marcadores prumo incompletos");
  const rest =
    old.text.slice(0, from).trimEnd() +
    "\n\n" +
    old.text.slice(to + end.length).trimStart();
  return { action: "removed", text: rest.trim() ? rest.trim() + "\n" : "" };
}

/** Removes only what `configure` wrote. Project memory stays by default. */
export function unconfigure(
  root: string,
  entry: string,
  { dryRun = false, memory = false }: Options & { memory?: boolean } = {},
): InstallResult {
  const backup = new Backup(root, "unconfigure");
  const folders = new Set<string>();
  const files: InstallResult["files"] = [
    ...hostIds.flatMap((h) => adapterBundle(h, entry, root).files),
    // Written by 0.1.x.
    {
      relativePath: ".agents/hooks.example.json",
      format: "json" as const,
      content: "",
      mergeStrategy: "review" as const,
    },
  ]
    .filter(firstPath)
    .map((file) => {
      const path = target(root, file.relativePath);
      if (!existsSync(path))
        return { path: file.relativePath, action: "missing" };
      const old = readText(path);
      const change = old
        ? withoutPrumo(file, old)
        : review("O arquivo não está em UTF-8; remova manualmente");
      if (change.action === "removed" && !dryRun) {
        backup.save(file.relativePath);
        if (change.text) writeFileSync(path, encode(change.text, old!));
        else {
          rmSync(path);
          for (
            let dir = dirname(file.relativePath);
            dir !== ".";
            dir = dirname(dir)
          )
            folders.add(dir);
        }
      }
      return {
        path: file.relativePath,
        action: change.action,
        ...(change.detail && { detail: change.detail }),
      };
    });
  for (const dir of [...folders].sort((a, b) => b.length - a.length))
    if (!readdirSync(join(root, dir)).length) rmdirSync(join(root, dir));

  const notes: string[] = [];
  const memoryDir = target(root, ".prumo");
  if (existsSync(memoryDir)) {
    if (!memory)
      notes.push(
        "A memória em .prumo/ foi preservada (--remove-memory apaga).",
      );
    else {
      files.push({ path: ".prumo", action: "removed" });
      if (!dryRun) {
        cpSync(memoryDir, join(backup.open(), ".prumo"), { recursive: true });
        backup.saved.push(".prumo");
        rmSync(memoryDir, { recursive: true });
      }
    }
  }
  return { root, dryRun, files, backup: backup.close(), notes };
}
