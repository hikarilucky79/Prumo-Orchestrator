// Regenerates examples/demo-snapshot.json by running a sample project through
// the real core. The dashboard shows it only in demonstration mode.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dispatch, inspect } from "../dist/packages/core/engine.js";
import { runChecks } from "../dist/packages/core/quality.js";

const root = mkdtempSync(join(tmpdir(), "prumo-demo-"));
const write = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const run = (op, args = {}) => dispatch(root, op, args);
const claim = () => run("build", { actor: "main" }).assignments[0];
const deliver = (job, decision, reason, file, observation, extra = {}) =>
  run("report", {
    task: job.id,
    lease: job.lease,
    decision,
    reason,
    evidence: [{ criterion: job.criteria[0], file, observation }],
    ...extra,
  });

try {
  write(
    "package.json",
    JSON.stringify({
      name: "loja-exemplo",
      dependencies: { react: "19", zod: "4" },
      devDependencies: { vitest: "5" },
    }),
  );
  write(
    "prumo.checks.json",
    JSON.stringify([
      { id: "test", kind: "test", args: ["-e", "setTimeout(()=>{},120)"] },
      { id: "typecheck", kind: "typecheck", args: ["-e", "0"] },
    ]),
  );
  const total = (name, item) =>
    `export function ${name}(${item}s: { price: number; amount: number }[]) {\n  let sum = 0;\n  for (const ${item} of ${item}s) {\n    if (${item}.amount > 0) sum += ${item}.price * ${item}.amount;\n  }\n  return Math.round(sum * 100) / 100;\n}\n`;
  write("src/cart/total.ts", total("cartTotal", "item"));
  write("src/orders/total.ts", total("orderTotal", "line"));
  write(
    "src/ui/ProductCard.tsx",
    "export function ProductCard(props: { name: string; price: number; onAdd: () => void }) {\n  return <button onClick={props.onAdd}>{props.name} {props.price}</button>;\n}\n",
  );
  write(
    "src/coupon/validate.ts",
    'export function validateCoupon(code: string, now: Date, coupon?: { code: string; until: Date; limit: number; used: number }) {\n  if (!coupon) return "inexistente";\n  if (coupon.code !== code.trim().toUpperCase()) return "inexistente";\n  if (coupon.until < now) return "expirado";\n  if (coupon.limit && coupon.used >= coupon.limit) return "esgotado";\n  return code.length > 3 && code.length < 20 ? "valido" : "invalido";\n}\n',
  );
  run("init");
  run("remember", {
    category: "architecture",
    note: "Regras de preço ficam em src/, sem dependência da interface.",
  });
  run("remember", {
    category: "decision",
    note: "Valores são arredondados para centavos no total, não por item.",
  });
  const requirement = (id, description, acceptance, check) => ({
    id,
    description,
    kind: "functional",
    acceptance,
    evidence: check ? "check" : "artifact",
    ...(check ? { check } : {}),
  });
  const task = (id, description, files, criteria, dependsOn, skills) => ({
    id,
    description,
    inputs: [],
    outputs: files.length ? files : ["Resultado conferido"],
    files,
    dependsOn,
    skills,
    criteria,
  });
  run("plan", {
    contract: {
      goal: "Adicionar cupom de desconto ao carrinho da loja",
      projectType: "e-commerce",
      expected: "Quem compra aplica um cupom e vê o total atualizado",
      features: [
        "Validação de cupom",
        "Total com desconto",
        "Campo no carrinho",
      ],
      scope: ["src/cart", "src/coupon", "src/ui"],
      constraints: ["Preservar o cálculo atual do total"],
      technologies: ["React", "TypeScript", "Zod"],
      behaviors: ["Cupom vencido mostra uma mensagem clara"],
      edgeCases: ["Carrinho vazio", "Cupom maior que o total"],
      risks: ["Total negativo"],
      missing: [],
      strategy: "Estender cartTotal e reutilizar ProductCard",
      testing: ["test", "typecheck"],
      done: "Critérios comprovados e revisão aceita",
      requirements: [
        requirement(
          "R1",
          "Validar o cupom",
          "Vencido e esgotado são recusados",
        ),
        requirement("R2", "Aplicar o desconto", "O total nunca fica negativo"),
        requirement("R3", "Campo de cupom", "Funciona com teclado e em 390 px"),
        requirement("R4", "Testes de regressão", "Todos passam", "test"),
      ],
      tasks: [
        task(
          "T1",
          "Definir a regra de validade do cupom",
          ["src/coupon/validate.ts"],
          ["R1"],
          [],
          ["backend-development"],
        ),
        task(
          "T2",
          "Aplicar o desconto no total do carrinho",
          ["src/cart/total.ts"],
          ["R2"],
          ["T1"],
          ["code-reuse"],
        ),
        task(
          "T3",
          "Criar o campo de cupom no carrinho",
          ["src/ui/CouponField.tsx"],
          ["R3"],
          ["T1"],
          ["frontend-design"],
        ),
        task(
          "T4",
          "Cobrir as regras com testes",
          [],
          ["R4"],
          ["T2", "T3"],
          ["unit-testing"],
        ),
      ],
      checks: ["test", "typecheck"],
      maxAgents: 2,
    },
  });
  let job = claim();
  deliver(
    job,
    "CREATE",
    "Não havia regra de validade no projeto",
    "src/coupon/validate.ts",
    "Trata cupom inexistente, vencido e esgotado",
    { tokens: { input: 5200, output: 1400, source: "exemplo" } },
  );
  job = claim();
  run("report", {
    task: job.id,
    lease: job.lease,
    error: "Total negativo com desconto maior que a compra",
  });
  run("resume");
  job = claim();
  write(
    "src/cart/total.ts",
    total("cartTotal", "item") +
      "export const applyDiscount = (total: number, discount: number) => Math.max(0, total - discount);\n",
  );
  deliver(
    job,
    "EXTEND",
    "cartTotal já somava os itens; foi mantido",
    "src/cart/total.ts",
    "Desconto limitado ao valor da compra",
  );
  await runChecks(root);
  claim();
  const { status, analyze, doctor, handoff, profile } = inspect(root, [
    "status",
    "analyze",
    "doctor",
    "handoff",
    "profile",
  ]);
  const context = run("context", { budget: 50000 });
  writeFileSync(
    "examples/demo-snapshot.json",
    JSON.stringify(
      { status, analysis: analyze, doctor, handoff, profile, context },
      null,
      2,
    ) + "\n",
  );
  console.log("examples/demo-snapshot.json atualizado");
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
