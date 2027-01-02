import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const digest = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("hex");
export const id = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/)
  .refine(
    (v) => !Object.hasOwn(Object.prototype, v),
    "Identificador reservado",
  );
// A keyword followed by prose ("senha: mínimo de 8 caracteres") is a requirement,
// not a credential, so an unquoted plain word with more text after it is allowed.
const prose =
  "(?!\\s*:\\s+\\p{L}{1,20}[,.;]?\\s+\\p{L}|\\s*:\\s+\\p{L}{1,20}\\s+\\d{1,3}\\s+\\p{L})";
export const sensitive = new RegExp(
  [
    "-----BEGIN [^-]*PRIVATE KEY",
    "(?:password|passwd|senha|secret|token|api[_-]?key|authorization)" +
      prose +
      "[\"']?\\s*[:=]\\s*[\"']?[^\\s\"',}]{3,}",
    "bearer\\s+(?=\\S*[\\d._-])\\S{8,}",
    "(?:sk-|github_pat_|gh[pousr]_|glpat-|AKIA|AIza)[\\w-]{12,}",
    "(?:sk|rk|pk)_(?:live|test)_\\w{12,}",
    "(?:npm|hf)_[a-z0-9]{30,}",
    "xox[abeoprs]-[\\w-]{10,}",
    "eyJ[\\w-]{8,}\\.eyJ[\\w-]{8,}\\.[\\w-]{8,}",
    "://[^/\\s]+:[^/\\s]+@",
  ].join("|"),
  "iu",
);
/**
 * For text about to be saved. The state is checked as JSON, where an escaped
 * quote or backslash can complete what the plain text did not.
 */
export const unsafeToStore = (text: string) =>
  sensitive.test(text) || sensitive.test(JSON.stringify(text));
/** One readable, sanitized sentence for the CLI, MCP and dashboard. */
export function describeError(error: unknown) {
  const text =
    error instanceof z.ZodError
      ? error.issues
          .map(
            (i) => (i.path.length ? i.path.join(".") + ": " : "") + i.message,
          )
          .join("; ")
      : error instanceof Error
        ? error.message
        : "Falha interna";
  return sensitive.test(text) ? "Entrada sensível recusada" : text;
}
export const line = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((v) => !sensitive.test(v), "Remova credenciais ou segredos");
export const safePath = line.refine(
  (p) =>
    p
      .split("/")
      .every(
        (c) =>
          c.length > 0 &&
          !/^(?:\.{1,2}|\.git|\.prumo|node_modules|\.env.*|\.npmrc|\.netrc|id_rsa.*|(?:con|aux|prn|nul|com\d|lpt\d)(?:\..*)?)$/i.test(
            c,
          ) &&
          !/[\\:*?"<>|\x00-\x1f]|[ .]$|(?:\.(pem|key|p12|pfx)|credentials\.json|secrets?\.json)$/i.test(
            c,
          ),
      ),
  "Use caminho relativo seguro com /",
);
export function local(root: string, rel: string) {
  let path = realpathSync.native(root);
  for (const name of safePath.parse(rel).split("/")) {
    path = join(path, name);
    let stat;
    try {
      stat = lstatSync(path, { throwIfNoEntry: false });
    } catch (e) {
      // A parent is a file, so nothing exists below it.
      if ((e as NodeJS.ErrnoException).code !== "ENOTDIR") throw e;
    }
    if (
      stat &&
      (stat.isSymbolicLink() ||
        (stat.isFile() && stat.nlink > 1) ||
        realpathSync.native(path).toLowerCase() !== path.toLowerCase())
    )
      throw Error("Link ou alias recusado: " + rel);
  }
  return path;
}
export function bytes(root: string, rel: string, limit = 16_000_000) {
  const path = local(root, rel);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > limit)
    throw Error("Arquivo inválido ou acima do limite: " + rel);
  return readFileSync(path);
}
export function read(root: string, rel: string) {
  return bytes(root, rel, 2_000_000)
    .toString("utf8")
    .replace(/^\uFEFF/, "");
}
export function unique(values: string[], what: string) {
  if (new Set(values).size !== values.length) throw Error("Duplicado: " + what);
}
