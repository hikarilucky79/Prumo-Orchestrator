import { read } from "./safety.js";
import { base } from "./version.js";
import { terms } from "./text.js";
import type { Contract, Job } from "./schema.js";
import { highRisk } from "./catalogs.js";
import { levels, type ActiveProfile } from "./profiles.js";

function indexCatalog() {
  const index = new Map<string, Set<string>>();
  const rows = new Map<string, { group: string[]; fields: string[] }>();
  let group: string[] = [];
  for (const row of read(base, "strategies/catalog.txt")
    .trim()
    .split(/\r?\n/)) {
    const fields = row.split("|");
    const id = row.startsWith("#") ? undefined : fields.shift();
    if (fields.length !== 4 || fields.some((f) => !f.trim()))
      throw Error("Estratégia incompleta");
    if (row.startsWith("#")) {
      group = fields;
      continue;
    }
    if (!id || !/^S\d{3}$/.test(id) || rows.has(id) || !group.length)
      throw Error("Identificador de estratégia inválido");
    rows.set(id, { group, fields });
    for (const word of terms(fields[1]!)) {
      if (!index.has(word)) index.set(word, new Set());
      index.get(word)!.add(id);
    }
  }
  return { rows, index };
}
let cache: ReturnType<typeof indexCatalog> | undefined;
const catalog = () => (cache ??= indexCatalog());
// Relations that change which procedure should be used together.
const conflicts = [
  [3, 64],
  [44, 50],
  [38, 32],
  [71, 72],
  [71, 73],
  [71, 74],
  [72, 73],
  [91, 92],
  [94, 99],
];
const complements = [
  [1, 181],
  [2, 57],
  [3, 4],
  [11, 12],
  [13, 115],
  [14, 126],
  [33, 85],
  [40, 81],
  [51, 58],
  [62, 74],
  [68, 123],
  [81, 90],
  [92, 183],
  [103, 137],
  [111, 130],
  [112, 115],
  [121, 130],
  [153, 154],
  [162, 196],
  [176, 60],
  [187, 200],
  [191, 192],
];
function links(n: number, pairs: number[][]) {
  return pairs
    .filter((p) => p.includes(n))
    .map((p) => "S" + String(p.find((i) => i !== n)).padStart(3, "0"));
}
export function strategy(id: string) {
  const row = catalog().rows.get(id);
  if (!row) throw Error("Estratégia desconhecida");
  const { group, fields } = row;
  const n = Number(id.slice(1));
  const [name, activation, procedure, result] = fields as [
    string,
    string,
    string,
    string,
  ];
  return {
    id,
    name,
    category: group[0]!.slice(1),
    description: name + " — " + procedure,
    objective: result,
    activation: activation.split(" "),
    avoid: group[2]!,
    prerequisites: group[1]!,
    cost: /benchmark|carga|jornada|perfil|restaura|migra|integração|ponta a ponta/i.test(
      name,
    )
      ? 3
      : /análise|teste|comparação|busca/i.test(name)
        ? 2
        : 1,
    priority:
      /causa raiz|reprodução|contrato|segurança|caracterização|evidências|aceitação|regressão|estagnação/i.test(
        name,
      )
        ? 100
        : 70,
    procedure,
    expected: result + " · " + group[3]!,
    validation: group[3]!,
    complementary: links(n, complements),
    conflicting: links(n, conflicts),
  };
}
export function depth(c: Contract, profile: ActiveProfile) {
  if (profile.name !== "ECONOMY" && profile.name !== "BALANCED")
    return profile.name;
  if (profile.name === "ECONOMY") return "FAST";
  const risk = highRisk([...c.risks, c.goal]);
  const size =
    c.tasks.length +
    c.requirements.length +
    Math.ceil(c.tasks.reduce((n, j) => n + j.files.length, 0) / 4);
  return risk && size >= 8
    ? "MAXIMUM"
    : risk || size >= 12
      ? "DEEP"
      : size >= 6 || c.flow === "finish"
        ? "ADVANCED"
        : size > 3 || c.flow === "debug" || c.flow === "refator"
          ? "STANDARD"
          : "FAST";
}
export function selectStrategies(c: Contract, j: Job, profile: ActiveProfile) {
  const level = depth(c, profile);
  const scores = new Map<string, number>();
  const add = (query: string, weight: number) => {
    for (const w of terms(query))
      for (const id of catalog().index.get(w) ?? [])
        scores.set(id, (scores.get(id) ?? 0) + weight);
  };
  const flow = c.flow ?? "build";
  add([j.description, ...j.files, ...j.skills].join(" "), 4);
  const outputs = j.outputs.filter(
    (text) => text !== "Demonstrar o resultado solicitado e um caso de erro",
  );
  add(outputs.join(" "), 2);
  add(c.tasks.length === 1 ? c.goal : c.projectType, 2);
  if (flow !== "build") add(flow, 12);
  else scores.set("S162", 1);
  if (j.errors.length) add("hipótese falha replanejar", 9);
  if (j.stalled || j.errors.length >= 2) add("estagnação", 30);
  if (j.dependsOn.length) add("tarefas", 2);
  if (highRisk(c.risks)) add(c.risks.join(" "), 3);
  const limit = levels.indexOf(level) * 2 + 1;
  const ranked = [...scores].map(([id, score]) => {
    const s = strategy(id);
    return { s, rank: score * s.priority - s.cost * 5 };
  });
  const selected: string[] = [];
  for (const { s } of ranked.sort((a, b) => b.rank - a.rank)) {
    if (s.conflicting.some((id) => selected.includes(id))) continue;
    selected.push(s.id);
    if (selected.length >= limit) break;
  }
  return { level, strategies: selected };
}
