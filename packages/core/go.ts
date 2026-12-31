/**
 * Reads the declarations of a Go file: functions, methods, structs and
 * interfaces. It is a tokenizer plus a walk over the top level, not a parser.
 * Go has no syntax that hides where a comment or string ends, so names written
 * inside them never become symbols. Broken code yields fewer symbols, never an
 * error. See docs/ARCHITECTURE.md for why tree-sitter was not used.
 */

type Token = { text: string; line: number; word: boolean; name: boolean };
export type GoSymbol = {
  name: string;
  kind: "function" | "method" | "struct" | "interface";
  line: number;
  end: number;
  exported: boolean;
  complexity: number;
  /** Source of the declaration without comments, for the content digest. */
  text: string;
};

// Line breaks, comments, literals, identifiers, numbers and the operators that
// matter here. Spaces are consumed along with whatever follows them.
const lexeme =
  /[^\S\n]*(?:(\n)|(\/\/[^\n]*)|(\/\*[\s\S]*?(?:\*\/|$))|(`[^`]*(?:`|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|([\p{L}_][\p{L}\p{Nd}_]*)|(\d[\p{L}\p{Nd}_.]*)|(&&|\|\||\+\+|--|\S))/uy;

/** A line break ends the statement after these, as the Go specification says. */
const closesLine = (t: Token | undefined) =>
  !!t &&
  (t.word
    ? !/^(?:case|chan|const|default|defer|else|for|func|go|goto|if|import|interface|map|package|range|select|struct|switch|type|var)$/.test(
        t.text,
      )
    : /^(?:\)|\]|\}|\+\+|--)$/.test(t.text));

function tokenize(source: string) {
  const tokens: Token[] = [];
  let line = 1;
  const newline = () => {
    if (closesLine(tokens.at(-1)))
      tokens.push({ text: ";", line, word: false, name: false });
    line++;
  };
  lexeme.lastIndex = 0;
  for (let m; (m = lexeme.exec(source));) {
    const [, lineBreak, lineComment, blockComment, literal, name, number] = m;
    if (lineBreak) newline();
    else if (blockComment) {
      const breaks = blockComment.split("\n").length - 1;
      for (let i = 0; i < breaks; i++) newline();
    } else if (lineComment) continue;
    else {
      const text = literal ?? name ?? number ?? m[7]!;
      // Literals count as words: they also end a statement.
      const word = !!(literal || name || number);
      tokens.push({ text, line, word, name: !!name });
      if (literal) line += literal.split("\n").length - 1;
    }
  }
  return tokens;
}

const open = new Set(["(", "[", "{"]);
const shut = new Set([")", "]", "}"]);
const identifier = /^[\p{L}_]/u;
const branches = new Set(["if", "for", "case", "&&", "||"]);

export function parseGo(source: string) {
  const tokens = tokenize(source);
  const symbols: GoSymbol[] = [];
  const declared = new Set<number>();
  const is = (i: number, text: string) => tokens[i]?.text === text;
  /** Index after the bracket that matches the one at `i`. */
  const skip = (i: number) => {
    let depth = 0;
    for (; i < tokens.length; i++) {
      if (open.has(tokens[i]!.text)) depth++;
      else if (shut.has(tokens[i]!.text) && --depth <= 0) return i + 1;
    }
    return i;
  };
  /** Index of the `;` that ends the statement, or of an unmatched bracket. */
  const statementEnd = (i: number) => {
    while (i < tokens.length && !is(i, ";") && !shut.has(tokens[i]!.text))
      i = open.has(tokens[i]!.text) ? skip(i) : i + 1;
    return i;
  };
  function add(
    at: number,
    kind: GoSymbol["kind"],
    start: number,
    after: number,
  ) {
    const name = tokens[at]!.text;
    if (!identifier.test(name) || name === "_") return;
    const body = tokens.slice(start, after);
    declared.add(at);
    symbols.push({
      name,
      kind,
      line: tokens[start]!.line,
      end: body.at(-1)!.line,
      exported: /^\p{Lu}/u.test(name),
      complexity: 1 + body.filter((t) => branches.has(t.text)).length,
      text: body.map((t) => t.text).join(" "),
    });
  }

  function func(start: number) {
    let i = start + 1;
    const method = is(i, "(");
    if (method) i = skip(i); // receiver
    const at = i++;
    if (!is(i, "(") && !is(i, "[")) return at;
    // Parameters and results, up to the body. A result type may carry braces.
    while (i < tokens.length && !is(i, ";")) {
      if (is(i, "{") && !is(i - 1, "struct") && !is(i - 1, "interface")) break;
      i = open.has(tokens[i]!.text) ? skip(i) : i + 1;
    }
    const after = is(i, "{") ? skip(i) : i; // assembly functions have no body
    add(at, method ? "method" : "function", start, after);
    return after;
  }

  /**
   * `Name[T any]` declares type parameters; `[10]T`, `[N]T` and `[N * 2]T` are
   * arrays. As in the Go parser, `[P *C]` is an array unless something shows
   * that `*C` is a type: a comma, `~` or a type literal.
   */
  function generic(i: number) {
    if (!is(i, "[") || !identifier.test(tokens[i + 1]?.text ?? ""))
      return false;
    const next = tokens[i + 2]?.text ?? "";
    if (identifier.test(next) || next === "," || next === "~") return true;
    if (next === "[") return !is(skip(i + 2), "]"); // `[a[0]]T` is an array
    if (next !== "*") return false;
    if (
      /^(?:struct|interface|func|map|chan|\[)$/.test(tokens[i + 3]?.text ?? "")
    )
      return true;
    for (let j = i + 3, end = skip(i) - 1; j < end;) {
      if (is(j, ",") || is(j, "~")) return true;
      j = open.has(tokens[j]!.text) ? skip(j) : j + 1;
    }
    return false;
  }

  /** One `Name Type` of a type declaration; returns where it ends. */
  function spec(at: number, start: number) {
    let i = at + 1;
    if (generic(i)) i = skip(i);
    if (is(i, "=")) i++;
    const kind = tokens[i]?.text;
    const after = statementEnd(i);
    if ((kind === "struct" || kind === "interface") && is(i + 1, "{"))
      add(at, kind, start, skip(i + 1));
    return after;
  }

  function type(start: number) {
    let i = start + 1;
    if (!is(i, "(")) return spec(i, start);
    for (i++; i < tokens.length && !is(i, ")");) {
      if (is(i, ";")) i++;
      else i = Math.max(spec(i, i), i + 1);
    }
    return i + 1;
  }

  for (let i = 0; i < tokens.length;) {
    const first = i === 0 || is(i - 1, ";");
    let next = i;
    if (first && is(i, "func")) next = func(i);
    else if (first && is(i, "type")) next = type(i);
    else if (open.has(tokens[i]!.text)) next = skip(i);
    i = Math.max(next, i + 1);
  }
  // The runtime calls `main` and `init`, so they are never unused.
  const references = new Set(["main", "init"]);
  tokens.forEach((t, i) => {
    if (t.name && !declared.has(i)) references.add(t.text);
  });
  return { symbols, references: [...references] };
}
