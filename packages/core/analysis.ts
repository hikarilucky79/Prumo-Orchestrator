import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, posix } from "node:path";
import type TS from "typescript";
import { parseGo } from "./go.js";
import { digest, safePath, sensitive } from "./safety.js";
import { terms } from "./text.js";

export type SymbolInfo = {
  name: string;
  kind: string;
  line: number;
  end: number;
  exported: boolean;
  complexity: number;
  /** Syntax nodes in the body. Small bodies are never reported as clones. */
  size: number;
  exact: string;
  shape: string;
  sketch?: number[];
};
export type Entry = {
  hash: string;
  symbols: SymbolInfo[];
  dependencies: string[];
  references: string[];
  /** Version of the Go reader that produced this entry. */
  go?: number;
};
/** Raise it when the Go reader changes, so that cached files are read again. */
export const goReader = 2;
/** Raise it when `newlyWatched` changes. */
export const watchVersion = 1;
/** Files that a cache older than `watchVersion` never read. */
export const newlyWatched = (path: string) =>
  /(?:\.(?:dart|luau?|s)|(?:^|\/)go\.(?:mod|sum|work(?:\.sum)?))$/i.test(
    path,
  ) || /(?:^|\/)(?:build|out|target|dist|coverage)\/.*\.go$/i.test(path);
export type Index = Record<string, Entry>;
export type FileMeta = {
  hash: string;
  size: number;
  mtime: number;
  /** When the hash was computed, to detect edits within the clock resolution. */
  seen: number;
};
/** Persistent cache of the scan. Entries are read only when they are needed. */
export interface FileCache {
  meta: Map<string, FileMeta>;
  /** Unchanged files whose entry was written by an older reader. */
  outdated: Set<string>;
  put(path: string, meta: FileMeta, entry?: Entry): void;
  remove(path: string): void;
}

let compiler: typeof TS | undefined;
// The compiler takes most of the startup time, so commands that do not parse
// changed files never load it.
const typescript = () =>
  (compiler ??= createRequire(import.meta.url)("typescript") as typeof TS);

const ignored = new Set(
  "dist build vendor coverage node_modules out target playwright-report test-results storybook-static bower_components __pycache__ venv".split(
    " ",
  ),
);
const structural = /(?:\.[cm]?[jt]sx?|\.css|(?:^|\/)package\.json)$/i;
/** Other sources are not parsed, but editing them still makes evidence stale. */
const tracked =
  /(?:\.(?:html?|vue|svelte|astro|s[ac]ss|less|py|go|rs|java|kt|cs|php|rb|swift|c|h|cpp|hpp|s|dart|lua|luau|sql|graphql|prisma|sh|ps1|ya?ml|toml)|(?:^|\/)(?:go\.(?:mod|sum|work(?:\.sum)?)|tsconfig[\w.-]*\.json))$/i;
const testFile =
  /(?:\.(?:test|spec|stories)\.|_test\.go$|(?:^|\/)(?:__tests__|tests?|fixtures?|mocks?)\/|\.d\.[cm]?ts$)/i;
const maxBytes = 2_000_000;
/** Output folders elsewhere, but ordinary package names inside a Go module. */
const goPackages = new Set("build out target dist coverage".split(" "));
const goSource = /\.(?:go|s)$/i;
/** The Go tool does not compile these, so they offer nothing to reuse. */
const goSkips = /(?:^|\/)(?:testdata\/|_)/;

function* walk(
  root: string,
  dir = "",
  module = false,
  goOnly = false,
): Generator<string> {
  const list = readdirSync(join(root, dir), { withFileTypes: true });
  module ||= list.some((f) => f.name === "go.mod" && f.isFile());
  for (const f of list.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const output = ignored.has(f.name);
    if (
      f.name.startsWith(".") ||
      (output && !(module && goPackages.has(f.name) && f.isDirectory())) ||
      f.isSymbolicLink() ||
      !(f.isDirectory() || structural.test(f.name) || tracked.test(f.name)) ||
      !safePath.safeParse(f.name).success
    )
      continue;
    if (f.isDirectory())
      yield* walk(root, dir + f.name + "/", module, goOnly || output);
    else if (
      f.isFile() &&
      !/\.min\.(?:js|css)$/i.test(f.name) &&
      (!goOnly || goSource.test(f.name))
    )
      yield dir + f.name;
  }
}

/** Order-independent similarity signature (MinHash) of a token sequence. */
function sketch(tokens: string[]) {
  const mins = new Array<number>(16).fill(0xffffffff);
  for (let i = 0; i + 4 <= tokens.length; i++) {
    let h = 2166136261;
    const gram = tokens.slice(i, i + 4).join(" ");
    for (let c = 0; c < gram.length; c++)
      h = Math.imul(h ^ gram.charCodeAt(c), 16777619);
    for (let k = 0; k < 16; k++) {
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d + k * 2);
      const value = (h ^ (h >>> 13)) >>> 0;
      if (value < mins[k]!) mins[k] = value;
    }
  }
  return mins;
}

function parseCss(source: string, entry: Entry) {
  for (const m of source.matchAll(/(--[\w-]+)\s*:[^;}]+/g)) {
    if (sensitive.test(m[1]!)) continue;
    const line = source.slice(0, m.index).split("\n").length;
    entry.symbols.push({
      name: m[1]!,
      kind: "token",
      line,
      end: line,
      exported: true,
      complexity: 1,
      size: 1,
      exact: digest(m[0]).slice(0, 20),
      shape: digest(m[0]).slice(0, 20),
    });
  }
}

function parseSource(path: string, source: string, entry: Entry) {
  const ts = typescript();
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const references = new Set<string>();
  const dependencies = new Set<string>();
  const exportedNames = new Set<string>();
  const lineOf = (pos: number) =>
    file.getLineAndCharacterOfPosition(pos).line + 1;
  const branches = new Set([
    ts.SyntaxKind.IfStatement,
    ts.SyntaxKind.ForStatement,
    ts.SyntaxKind.ForInStatement,
    ts.SyntaxKind.ForOfStatement,
    ts.SyntaxKind.WhileStatement,
    ts.SyntaxKind.DoStatement,
    ts.SyntaxKind.CaseClause,
    ts.SyntaxKind.ConditionalExpression,
    ts.SyntaxKind.CatchClause,
    ts.SyntaxKind.AmpersandAmpersandToken,
    ts.SyntaxKind.BarBarToken,
    ts.SyntaxKind.QuestionQuestionToken,
  ]);

  /**
   * Local names become numbers and literals lose their value, while called
   * functions, properties and JSX tags keep their names. Bodies that merely
   * share an outline therefore do not look like clones.
   */
  function measure(root: TS.Node) {
    const tokens: string[] = [];
    const locals = new Map<string, number>();
    let complexity = 1;
    let size = 0;
    function visit(n: TS.Node) {
      if (ts.isTypeNode(n)) return;
      size++;
      if (branches.has(n.kind)) complexity++;
      if (ts.isIdentifier(n)) {
        const p = n.parent;
        const named =
          (ts.isPropertyAccessExpression(p) && p.name === n) ||
          (ts.isCallExpression(p) && p.expression === n) ||
          ts.isJsxOpeningLikeElement(p) ||
          ts.isJsxAttribute(p);
        if (named) tokens.push(n.text);
        else {
          if (!locals.has(n.text)) locals.set(n.text, locals.size);
          tokens.push("$" + locals.get(n.text));
        }
      } else tokens.push(String(n.kind));
      ts.forEachChild(n, visit);
      tokens.push("/");
    }
    visit(root);
    return { tokens, complexity, size };
  }
  function kindOf(name: string, n: TS.Node, callable: boolean) {
    if (ts.isInterfaceDeclaration(n)) return "interface";
    if (ts.isClassDeclaration(n)) return "class";
    if (ts.isTypeAliasDeclaration(n)) return "type";
    if (ts.isMethodDeclaration(n)) return "method";
    if (callable && /^use[A-Z]/.test(name)) return "hook";
    if (callable && /service/i.test(name + path)) return "service";
    if (callable && /^[A-Z]/.test(name) && /x$/.test(path)) return "component";
    if (callable && /util|helper/i.test(path)) return "utility";
    if (callable) return "function";
    return /theme|color|token|spacing/i.test(name) ? "token" : "variable";
  }
  const isExported = (n: TS.Node): boolean =>
    ts.canHaveModifiers(n) &&
    !!ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

  function declaration(n: TS.Node) {
    if (
      !(
        ts.isFunctionDeclaration(n) ||
        ts.isMethodDeclaration(n) ||
        ts.isClassDeclaration(n) ||
        ts.isInterfaceDeclaration(n) ||
        ts.isVariableDeclaration(n) ||
        ts.isTypeAliasDeclaration(n)
      ) ||
      !n.name ||
      !ts.isIdentifier(n.name) ||
      sensitive.test(n.name.text)
    )
      return;
    let value: TS.Node | undefined = ts.isVariableDeclaration(n)
      ? n.initializer
      : n;
    // memo(() => ...), forwardRef(function ...) and similar wrappers.
    if (value && ts.isCallExpression(value))
      value = value.arguments.find((a) => ts.isFunctionLike(a)) ?? value;
    const callable = !!value && ts.isFunctionLike(value);
    const statement = ts.isVariableDeclaration(n) ? n.parent.parent : n;
    // Local variables are implementation details, not reusable symbols.
    if (!callable && ts.isVariableDeclaration(n) && statement.parent !== file)
      return;
    const body =
      callable && "body" in value! ? (value.body as TS.Node) : undefined;
    const part = body ?? n;
    const { tokens, complexity, size } = measure(part);
    const name = n.name.text;
    entry.symbols.push({
      name,
      kind: kindOf(name, n, callable),
      line: lineOf(n.getStart(file)),
      end: lineOf(n.end),
      exported: isExported(ts.isMethodDeclaration(n) ? n.parent : statement),
      complexity,
      size,
      exact: digest(part.getText(file).replace(/\s+/g, " ")).slice(0, 20),
      shape: digest(tokens.join(",")).slice(0, 20),
      ...(size >= similarSize ? { sketch: sketch(tokens) } : {}),
    });
  }
  function reference(n: TS.Identifier) {
    const p = n.parent;
    const declares =
      "name" in p &&
      p.name === n &&
      !ts.isPropertyAccessExpression(p) &&
      !ts.isImportSpecifier(p) &&
      !ts.isImportClause(p) &&
      !ts.isShorthandPropertyAssignment(p);
    if (ts.isExportSpecifier(p))
      exportedNames.add((p.propertyName ?? p.name).text);
    else if (ts.isExportAssignment(p)) exportedNames.add(n.text);
    else if (!declares && !sensitive.test(n.text)) references.add(n.text);
  }
  function visit(n: TS.Node) {
    const target =
      ts.isImportDeclaration(n) || ts.isExportDeclaration(n)
        ? n.moduleSpecifier
        : ts.isCallExpression(n) &&
            (n.expression.kind === ts.SyntaxKind.ImportKeyword ||
              (ts.isIdentifier(n.expression) &&
                n.expression.text === "require"))
          ? n.arguments[0]
          : undefined;
    if (target && ts.isStringLiteral(target)) dependencies.add(target.text);
    if (ts.isIdentifier(n)) reference(n);
    declaration(n);
    ts.forEachChild(n, visit);
  }
  visit(file);
  for (const s of entry.symbols)
    if (exportedNames.has(s.name)) s.exported = true;
  entry.dependencies = [...dependencies].filter(validDependency);
  entry.references = [...references];
}
const goFile = /\.go$/i;
/**
 * Go bodies are not compared for clones, so `size` stays zero. Names that look
 * like credentials are left out, as in the other languages.
 */
function readGo(source: string, entry: Entry) {
  const { symbols, references } = parseGo(source);
  entry.references = references.filter((name) => !sensitive.test(name));
  for (const { text, ...symbol } of symbols) {
    if (sensitive.test(symbol.name)) continue;
    const hash = digest(text).slice(0, 20);
    entry.symbols.push({ ...symbol, size: 0, exact: hash, shape: hash });
  }
}
const validDependency = (name: string) =>
  /^(?:@[\w.-]+\/)?[\w./:-]{1,150}$/.test(name) && !sensitive.test(name);

function parse(path: string, source: string, hash: string): Entry {
  const entry: Entry = {
    // First in the record, so that the store can check it without parsing.
    ...(goFile.test(path) ? { go: goReader } : {}),
    hash,
    symbols: [],
    dependencies: [],
    references: [],
  };
  if (path.endsWith("package.json")) {
    const pkg = JSON.parse(source) as Record<string, object | undefined>;
    entry.dependencies = [
      ...new Set(
        ["dependencies", "devDependencies", "peerDependencies"].flatMap(
          (group) => Object.keys(pkg[group] ?? {}),
        ),
      ),
    ].filter(validDependency);
  } else if (/\.css$/i.test(path)) parseCss(source, entry);
  else if (goFile.test(path)) {
    if (!goSkips.test(path)) readGo(source, entry);
  } else if (structural.test(path)) parseSource(path, source, entry);
  return entry;
}

/**
 * Updates the cache and returns what changed. A file is read again only when
 * its size or time changed, or when `verify` asks for the actual content.
 */
export function scan(root: string, cache: FileCache, verify = false) {
  const skipped: string[] = [];
  const changed: string[] = [];
  const hashes: [string, string][] = [];
  const missing = new Set(cache.meta.keys());
  let parsed = 0;
  for (const path of walk(root)) {
    const full = join(root, path);
    const stat = lstatSync(full, { throwIfNoEntry: false });
    if (!stat) continue; // removed during the scan
    if (stat.size > maxBytes || stat.nlink > 1) {
      skipped.push(path);
      continue;
    }
    const old = cache.meta.get(path);
    // An edit right after the previous read can keep the same timestamp.
    const settled =
      old?.size === stat.size &&
      old.mtime === stat.mtimeMs &&
      old.seen - stat.mtimeMs > 2000;
    const outdated = cache.outdated.has(path);
    if (old && settled && !verify && !outdated) {
      missing.delete(path);
      hashes.push([path, old.hash]);
      continue;
    }
    const seen = Date.now();
    const source = readFileSync(full, "utf8").replace(/^\uFEFF/, "");
    const hash = digest(source);
    const meta = { hash, size: stat.size, mtime: stat.mtimeMs, seen };
    if (old?.hash === hash && !outdated) {
      missing.delete(path);
      if (!settled) cache.put(path, meta);
    } else {
      try {
        cache.put(path, meta, parse(path, source, hash));
        if (structural.test(path) || goFile.test(path)) parsed++;
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        skipped.push(path);
        continue;
      }
      missing.delete(path);
      // Reading it again is not an edit of the project.
      if (old?.hash !== hash) changed.push(path);
    }
    hashes.push([path, hash]);
  }
  for (const path of missing) {
    cache.remove(path);
    changed.push(path);
  }
  return { changed, parsed, skipped, hash: digest(JSON.stringify(hashes)) };
}

const exactSize = 12;
const shapeSize = 24;
const similarSize = 40;
type Located = SymbolInfo & { file: string };
type Duplicate = {
  match: "exact" | "shape" | "similar";
  similarity?: number;
  locations: string[];
};
const at = (s: Located) => s.file + ":" + s.line + " " + s.name;

function duplicateGroups(all: Located[]) {
  const code = all.filter(
    (s) =>
      !["variable", "token", "type", "interface"].includes(s.kind) &&
      !testFile.test(s.file),
  );
  const found: {
    match: Duplicate["match"];
    items: Located[];
    similarity?: number;
  }[] = [];
  const collect = (key: "exact" | "shape", min: number) => {
    const groups = new Map<string, Located[]>();
    for (const s of code)
      if (s.size >= min) {
        const group = groups.get(s[key]);
        if (group) group.push(s);
        else groups.set(s[key], [s]);
      }
    for (const items of groups.values())
      if (
        items.length > 1 &&
        !(key === "shape" && items.every((s) => s.exact === items[0]!.exact))
      )
        found.push({ match: key, items });
  };
  collect("exact", exactSize);
  collect("shape", shapeSize);

  // Near clones: candidates share one band of the signature. One symbol stands
  // for each shape, since equal shapes were grouped above, and chains of pairs
  // become a single group.
  const bands = new Map<string, Located[]>();
  const parent = new Map<Located, Located>();
  const lowest = new Map<Located, number>();
  const root = (s: Located): Located => {
    const p = parent.get(s);
    if (!p) return s;
    const top = root(p);
    if (top !== p) parent.set(s, top);
    return top;
  };
  const shapes = new Set<string>();
  for (const s of code) {
    if (!s.sketch || shapes.has(s.shape)) continue;
    shapes.add(s.shape);
    for (let b = 0; b < 16; b += 4) {
      const key = b + ":" + s.sketch.slice(b, b + 4).join(",");
      const others = bands.get(key) ?? [];
      for (const o of others.slice(0, 20)) {
        const [x, y] = [root(o), root(s)];
        if (x === y) continue;
        const same = s.sketch.filter((v, i) => v === o.sketch![i]).length / 16;
        const ratio = Math.min(o.size, s.size) / Math.max(o.size, s.size);
        if (same < 0.8 || ratio < 0.7) continue;
        parent.set(y, x);
        lowest.set(x, Math.min(same, lowest.get(x) ?? 1, lowest.get(y) ?? 1));
      }
      others.push(s);
      bands.set(key, others);
    }
  }
  const clusters = new Map<Located, Located[]>();
  for (const s of parent.keys()) {
    const top = root(s);
    const items = clusters.get(top);
    if (items) items.push(s);
    else clusters.set(top, [top, s]);
  }
  for (const [top, items] of clusters)
    found.push({ match: "similar", items, similarity: lowest.get(top) });

  // A clone inside a bigger clone is the same finding.
  found.sort((a, b) => b.items[0]!.size - a.items[0]!.size);
  const kept: typeof found = [];
  const owners = new Map<string, { item: Located; group: number }[]>();
  const enclosing = (i: Located) =>
    new Set(
      (owners.get(i.file) ?? [])
        .filter(({ item: o }) => o !== i && o.line <= i.line && o.end >= i.end)
        .map((o) => o.group),
    );
  for (const g of found) {
    let common = enclosing(g.items[0]!);
    for (const i of g.items.slice(1)) {
      if (!common.size) break;
      const groups = enclosing(i);
      common = new Set([...common].filter((k) => groups.has(k)));
    }
    if (common.size) continue;
    for (const item of g.items) {
      const list = owners.get(item.file);
      const owner = { item, group: kept.length };
      if (list) list.push(owner);
      else owners.set(item.file, [owner]);
    }
    kept.push(g);
  }
  return kept;
}

// Libraries that solve a common need, offered only when already installed.
const libraryUses: [string, string][] = [
  ["zod yup joi valibot ajv", "validar schema"],
  ["date-fns dayjs luxon moment", "data date calendario"],
  ["react-hook-form formik", "form"],
  ["axios ky got undici", "http request requisicao"],
  ["@tanstack/react-query swr", "cache fetch"],
  ["zustand redux @reduxjs/toolkit jotai mobx", "state store"],
  [
    "lodash lodash-es ramda es-toolkit",
    "debounce throttle agrupar clone merge",
  ],
  ["recharts chart.js d3 echarts", "chart"],
  ["express fastify hono koa", "server route endpoint"],
  ["@prisma/client drizzle-orm knex typeorm mongoose", "database query"],
  ["vitest jest mocha", "test"],
  ["@playwright/test cypress", "e2e navegador browser"],
  ["framer-motion motion gsap", "animation"],
  ["three @react-three/fiber", "3d webgl"],
  ["i18next react-i18next react-intl", "translate i18n idioma"],
  ["uuid nanoid", "uuid identificador"],
  ["lucide-react react-icons @heroicons/react", "icon"],
];
function usefulLibraries(dependencies: Set<string>, query: Set<string>) {
  return libraryUses.flatMap(([names, uses]) => {
    const match = [...terms(uses)].filter((t) => query.has(t));
    return match.length
      ? names
          .split(" ")
          .filter((n) => dependencies.has(n))
          .map((name) => ({ name, for: match.join(", ") }))
      : [];
  });
}

/** Rare words identify a symbol better than words used everywhere. */
function weigh(documents: Iterable<Set<string>>, query: Set<string>) {
  const counts = new Map<string, number>();
  let total = 0;
  for (const words of documents) {
    total++;
    for (const w of query)
      if (words.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const weight = new Map(
    [...query].map((w) => [
      w,
      Math.log(1 + (total + 1) / (1 + (counts.get(w) ?? 0))),
    ]),
  );
  return { counts, weight };
}
// Verbs that say little about what a function is for.
const genericVerbs = terms(
  "get set load fetch save create update delete list find format parse render build make handle use validate",
);

function reuseCandidates(all: Located[], query: Set<string>) {
  if (!query.size) return [];
  const symbols = all
    .filter((s) => !testFile.test(s.file))
    .map((s) => ({ s, words: terms(s.name) }));
  const { counts, weight } = weigh(
    symbols.map((n) => n.words),
    query,
  );
  const sum = (list: Iterable<string>) =>
    [...list].reduce((n, w) => n + (weight.get(w) ?? 0), 0);
  const total = sum(query);
  return symbols
    .flatMap(({ s, words }) => {
      const matched = [...query].filter((w) => words.has(w));
      const precision = matched.length / Math.max(1, words.size);
      // A long request dilutes coverage, so a symbol also counts when the
      // request names all of it, or its whole subject and few others share it.
      const subject = [...words].filter((w) => !genericVerbs.has(w));
      const cited =
        precision === 1 ||
        (subject.length > 0 &&
          subject.every((w) => query.has(w) && (counts.get(w) ?? 0) <= 3));
      const coverage = matched.length ? sum(matched) / total : 0;
      if (!cited && coverage < 0.25) return [];
      return {
        name: s.name,
        kind: s.kind,
        file: s.file,
        line: s.line,
        end: s.end,
        exported: s.exported,
        complexity: s.complexity,
        coverage,
        precision,
      };
    })
    .sort(
      (a, b) =>
        b.coverage + b.precision / 2 - (a.coverage + a.precision / 2) ||
        Number(b.exported) - Number(a.exported) ||
        (a.file < b.file ? -1 : 1),
    )
    .map(({ precision, ...c }) => ({
      ...c,
      coverage: Math.round(c.coverage * 100) / 100,
      precision: Math.round(precision * 100) / 100,
    }));
}

/**
 * Programming languages whose files are watched but not parsed. An empty result
 * says nothing about them. Markup, styles, configuration and shell or SQL
 * scripts are left out: they rarely hold the code a request asks to reuse.
 */
const unread: Record<string, string> = {
  py: "Python",
  rs: "Rust",
  java: "Java",
  kt: "Kotlin",
  cs: "C#",
  php: "PHP",
  rb: "Ruby",
  swift: "Swift",
  c: "C",
  h: "C/C++",
  cpp: "C++",
  hpp: "C++",
  dart: "Dart",
  lua: "Lua",
  luau: "Luau",
  vue: "Vue",
  svelte: "Svelte",
  astro: "Astro",
};
function unreadLanguages(paths: string[]) {
  const found = new Map<string, { files: number; extensions: Set<string> }>();
  for (const path of paths) {
    const extension = posix.extname(path).slice(1).toLowerCase();
    const language = unread[extension];
    if (!language) continue;
    const item = found.get(language) ?? { files: 0, extensions: new Set() };
    item.files++;
    item.extensions.add(extension);
    found.set(language, item);
  }
  return [...found]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([language, { files, extensions }]) => ({
      language,
      files,
      extensions: [...extensions].sort(),
    }));
}
/** Words of the request as typed, safe to paste into a search command. */
const searchWords = (query: string) =>
  query.match(/[\p{L}\p{N}_]{3,}/gu)?.slice(0, 6) ?? [];
function manualSearch(
  languages: ReturnType<typeof unreadLanguages>,
  query: string,
) {
  const names = languages.map((l) => `${l.language} (${l.files})`).join(", ");
  const globs = languages
    .flatMap((l) => l.extensions.map((e) => `-g '*.${e}'`))
    .join(" ");
  const words = searchWords(query).join("|") || "termo";
  return `Análise incompleta: os símbolos de ${names} não são lidos. Procure manualmente antes de criar, por exemplo: rg -i '${words}' ${globs}`;
}

export function findings(index: Index, query = "", limit = 20) {
  const entries = Object.entries(index);
  const refs = new Set(entries.flatMap(([, e]) => e.references));
  const dependencies = new Set(entries.flatMap(([, e]) => e.dependencies));
  const all: Located[] = entries.flatMap(([file, e]) =>
    e.symbols.map((s) => ({ ...s, file })),
  );
  const groups = duplicateGroups(all);
  const wanted = terms(query);
  const candidates = reuseCandidates(all, wanted);
  const top = candidates.slice(0, limit);
  const cloned = groups.find((g) =>
    g.items.some((i) =>
      top.some((c) => c.file === i.file && c.line === i.line),
    ),
  );
  const best = candidates[0];
  const unanalyzed = best ? [] : unreadLanguages(Object.keys(index));
  const [recommendation, reason] =
    cloned || (!wanted.size && groups.length)
      ? ([
          "EXTRACT",
          "Há corpos equivalentes. Compare-os e unifique antes de criar outro.",
        ] as const)
      : best && best.coverage >= 0.75 && best.precision >= 0.5
        ? ([
            "REUSE",
            `${best.name} cobre o pedido pelo nome. Confirme o comportamento.`,
          ] as const)
        : best && best.coverage >= 0.5 && best.precision < 0.5
          ? ([
              "ADAPT",
              "Compare o formato de entrada e saída e adapte a fronteira local.",
            ] as const)
          : best
            ? ([
                "EXTEND",
                "Há símbolos relacionados. Verifique se podem ser adaptados.",
              ] as const)
            : unanalyzed.length
              ? (["SEARCH", manualSearch(unanalyzed, query)] as const)
              : (["CREATE", "Nenhum símbolo relacionado no índice."] as const);
  const unused = all.filter(
    (s) =>
      !refs.has(s.name) &&
      !["token", "method", "type", "interface"].includes(s.kind) &&
      !testFile.test(s.file),
  );
  return {
    files: entries.length,
    dependencies: [...dependencies].filter((d) => !d.startsWith(".")),
    patterns: [...new Set(all.map((s) => s.kind))],
    duplicates: groups.slice(0, limit).map((g): Duplicate => ({
      match: g.match,
      ...(g.similarity ? { similarity: g.similarity } : {}),
      locations: g.items.slice(0, 10).map(at),
    })),
    duplicateGroups: groups.length,
    possiblyUnused: [
      ...unused.filter((s) => !s.exported).map(at),
      ...unused.filter((s) => s.exported).map((s) => at(s) + " (exportado)"),
    ].slice(0, limit),
    mostComplex: all
      .filter((s) => s.complexity > 5)
      .sort((a, b) => b.complexity - a.complexity)
      .slice(0, Math.min(10, limit))
      .map(({ name, kind, file, line, end, complexity }) => ({
        name,
        kind,
        file,
        line,
        end,
        complexity,
      })),
    candidates: top,
    libraries: usefulLibraries(dependencies, wanted),
    recommendation,
    reason,
    ...(recommendation === "SEARCH"
      ? {
          unanalyzed: unanalyzed.map(({ language, files }) => ({
            language,
            files,
          })),
        }
      : {}),
  };
}

/** Files that import, or are imported by, the files of a task. */
function neighbors(index: Index, paths: string[]) {
  const bare = (p: string) =>
    p.replace(/\.[cm]?[jt]sx?$/i, "").replace(/\/index$/, "");
  const wanted = new Set(paths.map(bare));
  const near = new Set<string>();
  const imported = new Set<string>();
  for (const [path, e] of Object.entries(index)) {
    const targets = e.dependencies
      .filter((d) => d.startsWith("."))
      .map((d) => bare(posix.join(posix.dirname(path), d)));
    if (targets.some((t) => wanted.has(t))) near.add(path);
    if (paths.includes(path)) targets.forEach((t) => imported.add(t));
  }
  for (const path of Object.keys(index))
    if (imported.has(bare(path))) near.add(path);
  return near;
}

/**
 * One page of file summaries, most relevant first. Files without any relation
 * to the task are left out as soon as at least one related file exists.
 */
export function context(
  index: Index,
  options: {
    query: string;
    paths: string[];
    notes: string[];
    budget: number;
    offset: number;
  },
) {
  const { paths, budget, offset } = options;
  const wanted = terms(options.query);
  const near = neighbors(index, paths);
  const files = Object.entries(index).map(([path, e]) => ({
    path,
    symbols: e.symbols
      .filter((s) => s.kind !== "variable" || s.exported)
      .map((s) => ({ s, words: terms(s.name) })),
    words: terms(path),
  }));
  const { weight } = weigh(
    files.map(
      (f) => new Set([...f.words, ...f.symbols.flatMap((s) => [...s.words])]),
    ),
    wanted,
  );
  const score = (words: Set<string>) =>
    [...wanted].reduce((n, w) => n + (words.has(w) ? weight.get(w)! : 0), 0);
  const rows = files
    .map((f) => {
      const symbols = f.symbols
        .map(({ s, words }) => ({ s, score: score(words) }))
        .sort((a, b) => b.score - a.score || a.s.line - b.s.line);
      const shown = symbols
        .slice(0, 12)
        .map(({ s }) => `${s.kind} ${s.name} L${s.line}-${s.end}`);
      const rest = symbols.length - shown.length;
      return {
        text:
          f.path +
          (shown.length ? ": " + shown.join(", ") : "") +
          (rest > 0 ? ` (+${rest})` : ""),
        score:
          (paths.includes(f.path) ? 1000 : 0) +
          (near.has(f.path) ? 10 : 0) +
          score(f.words) * 2 +
          (symbols[0]?.score ?? 0),
      };
    })
    .sort((a, b) => b.score - a.score);
  const related = rows.filter((r) => r.score > 0);
  const chosen = related.length ? related : rows;
  const omitted = rows.length - chosen.length;
  const full = [
    ...new Set([
      ...options.notes.filter(Boolean),
      ...chosen.map((r) => r.text),
    ]),
  ].join("\n");
  const text = full.slice(offset, offset + budget * 3);
  return {
    text,
    estimatedTokens: Math.ceil(text.length / 3),
    actualTokens: null,
    omittedFiles: omitted,
    next: offset + text.length < full.length ? offset + text.length : null,
  };
}
