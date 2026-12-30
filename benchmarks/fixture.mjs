import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Deterministic PRNG so every run indexes exactly the same bytes. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const nouns = [
  "Invoice",
  "Customer",
  "Payment",
  "Order",
  "Product",
  "Session",
  "Report",
  "Shipment",
  "Ledger",
  "Profile",
];
const verbs = ["load", "save", "format", "validate", "merge", "filter", "sum"];

export const SIZES = { small: 50, medium: 500, large: 2000 };

/** Writes a synthetic TypeScript/React repository with `count` source files. */
export function createFixture(root, count) {
  const random = mulberry32(count);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const write = (rel, text) => {
    const path = join(root, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  write(
    "package.json",
    JSON.stringify({
      name: "fixture",
      type: "module",
      dependencies: { react: "19.0.0", zod: "4.0.0" },
    }),
  );
  for (let i = 0; i < count; i++) {
    const noun = pick(nouns);
    const area = "area" + (i % 20);
    const kind = i % 5;
    if (kind === 0) {
      write(
        `src/${area}/components/${noun}Card${i}.tsx`,
        `import { use${noun}${i} } from "../hooks/use${noun}${i}";\nexport function ${noun}Card${i}({ id }: { id: string }) {\n  const data = use${noun}${i}(id);\n  if (!data) return <p>Loading ${i}</p>;\n  return <section><h2>{data.title}</h2><p>{data.total + ${i}}</p></section>;\n}\n`,
      );
    } else if (kind === 1) {
      write(
        `src/${area}/styles/${noun}${i}.css`,
        `:root { --${noun.toLowerCase()}-${i}: #${(i * 7919).toString(16).padStart(6, "0").slice(0, 6)}; }\n.${noun}-${i} { color: var(--${noun.toLowerCase()}-${i}); }\n`,
      );
    } else {
      let text = `import { z } from "zod";\n`;
      for (let f = 0; f < 6; f++) {
        const name = `${pick(verbs)}${noun}${i}x${f}`;
        const limit = Math.floor(random() * 1000);
        const branches = 1 + Math.floor(random() * 4);
        text += `export function ${name}(input: number[], factor = ${limit}) {\n  let result = ${f};\n`;
        for (let b = 0; b < branches; b++)
          text += `  for (const value of input) {\n    if (value > ${limit + b}) result += value * factor;\n    else if (value === ${b}) result -= ${limit};\n  }\n`;
        text += `  return result;\n}\n`;
      }
      text += `export const schema${i} = z.object({ id: z.string(), total: z.number() });\n`;
      write(`src/${area}/services/${noun.toLowerCase()}${i}.ts`, text);
    }
  }
}
