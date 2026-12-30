import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** Installation root, both from the sources and from the compiled output. */
export const base = resolve(
  import.meta.dirname,
  existsSync(join(import.meta.dirname, "../../skills/catalog.json"))
    ? "../.."
    : "../../..",
);
export const { version } = JSON.parse(
  readFileSync(join(base, "package.json"), "utf8"),
) as { version: string };
