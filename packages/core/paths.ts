import { plain } from "./text.js";

/** Areas of a repository recognized by whole path words, never substrings. */
type Rule = { ext?: RegExp; words: string };
const rule = <K extends string>(rules: Record<K, Rule>) => rules;
const areas = rule({
  interface: {
    ext: /\.(?:tsx|jsx|css|s[ac]ss|less|html?|vue|svelte|astro)$/i,
    words: "",
  },
  visual: {
    words:
      "component components page pages view views layout layouts style styles theme themes token tokens design",
  },
  graphics: {
    ext: /\.(?:glsl|wgsl|glb|gltf)$/i,
    words: "three threejs webgl shader shaders",
  },
  server: {
    words:
      "server api route routes router controller controllers handler handlers middleware backend endpoint endpoints",
  },
  database: {
    ext: /\.(?:sql|prisma)$/i,
    words:
      "schema schemas migration migrations prisma drizzle sqlite database db",
  },
  test: { ext: /\.(?:test|spec)\.[cm]?[jt]sx?$/i, words: "" },
  e2e: { words: "e2e playwright cypress" },
  security: {
    words:
      "auth authentication authorization login security crypto session sessions permission permissions rbac safety",
  },
  docs: { ext: /\.mdx?$/i, words: "docs readme changelog" },
  performance: { words: "perf performance bench benchmark benchmarks" },
  accessibility: { words: "a11y accessibility aria" },
});
export type Area = keyof typeof areas;
const wordSets = new Map(
  Object.entries<Rule>(areas).map(([k, v]) => [k, new Set(v.words.split(" "))]),
);

export function inArea(path: string, area: Area) {
  if (areas[area].ext?.test(path)) return true;
  const words = plain(path)
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z\d]+/);
  return words.some((w) => w && wordSets.get(area)!.has(w));
}
