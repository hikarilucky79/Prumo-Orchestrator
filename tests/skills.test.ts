import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import {
  builtins,
  importSkill,
  loadSkill,
  prepare,
} from "../packages/core/planner.js";
import {
  agentSchema,
  loadAgents,
  loadWorkflows,
  selectSkillsContextual,
} from "../packages/core/catalogs.js";
import { getPromptTemplate } from "../adapters/capabilities.js";
import { flows } from "../packages/core/flows.js";
import { folder, plan } from "./helpers.js";

type Case = {
  goal: string;
  files?: string[];
  expect: string[];
  reject: string[];
};
const data = JSON.parse(
  readFileSync("tests/fixtures/skill-selection.json", "utf8"),
) as { tune: Case[]; holdout: Case[] };
const pick = (c: Pick<Case, "goal" | "files">, maxSkills = 4) =>
  selectSkillsContextual(builtins, { ...c, maxSkills }).selected.map(
    (s) => s.name,
  );

test.each(data.tune)("seleção: $goal", (c) => {
  const names = pick(c);
  expect(names).toEqual(expect.arrayContaining(c.expect));
  for (const name of c.reject) expect(names).not.toContain(name);
});

test("contrato sem skills recebe a seleção automática; lista vazia é respeitada", () => {
  const jobs = (skills?: string[]) => {
    const contract = plan([
      { id: "tela", description: "Landing page responsiva", files: ["a.html"] },
      { id: "texto", description: "Trocar o telefone", files: ["b.txt"] },
    ]);
    for (const t of contract.tasks) t.skills = skills;
    return prepare(contract, builtins, { maxSkills: 2 }).jobs;
  };
  expect(jobs()[0]!.skills).toEqual(["frontend-design", "responsive-design"]);
  expect(jobs()[1]!.skills).toEqual([]);
  expect(jobs([])[0]!.skills).toEqual([]);
});

// Written before the selector was changed and never used to adjust it. The
// known misses are listed in docs/FINAL-AUDIT.md; this keeps them from growing.
test("conjunto reservado: nenhuma skill indevida e ao menos 14 de 17 acertos", () => {
  let hits = 0;
  let wrong = 0;
  for (const c of data.holdout) {
    const names = pick(c);
    hits += c.expect.filter((e) => names.includes(e)).length;
    wrong += c.reject.filter((r) => names.includes(r)).length;
  }
  expect(wrong).toBe(0);
  expect(hits).toBeGreaterThanOrEqual(14);
});

test("limite, veto explícito e motivo legível", () => {
  const goal = "Corrigir bug de layout responsivo com teste";
  expect(pick({ goal }, 1)).toHaveLength(1);
  expect(pick({ goal: goal + " skip:debugging" })).not.toContain("debugging");
  const { selected } = selectSkillsContextual(builtins, { goal });
  for (const s of selected) expect(s.reason).toMatch(/termos do pedido/);
});

describe("cada skill", () => {
  const sections = [
    "Quando utilizar",
    "Quando não utilizar",
    "Pré-requisitos",
    "Procedimento",
    "Saídas",
    "Critérios de aceitação",
    "Tratamento de erros",
    "Exemplo",
  ];
  test.each(builtins.map((s) => s.name))("%s é completa e enxuta", (name) => {
    const body = loadSkill(name, []);
    const headings = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    expect(headings).toEqual(sections);
    // It also carries the rules of five page types.
    expect(body.length).toBeLessThan(name === "frontend-design" ? 3600 : 2500);
    // Hosts cannot call internal functions of this repository.
    expect(body).not.toMatch(/packages\/core|dispatch\(|transaction\(/);
    const meta = builtins.find((s) => s.name === name)!;
    expect(pick({ goal: meta.when[0]! }, 6)).toContain(name);
  });
  test("agentes e workflows só citam skills e agentes que existem", () => {
    const names = new Set(builtins.map((s) => s.name));
    const agents = loadAgents();
    const ids = new Set(agents.map((a) => a.id).concat("main"));
    for (const s of builtins)
      for (const d of [...s.dependencies, ...s.conflicts])
        expect(names).toContain(d);
    for (const a of agents)
      for (const s of [a.specialty, ...a.skills]) expect(names).toContain(s);
    for (const stage of loadWorkflows().flatMap((w) => w.stages)) {
      expect(ids).toContain(stage.agent);
      for (const s of stage.skills) expect(names).toContain(s);
    }
  });
});

// The process depends on these rules being spread over three skills.
test("processo de design: cada passo está na skill responsável", () => {
  const rules: Record<string, RegExp[]> = {
    "frontend-design": [
      /usuário, ação principal, aparelho e referências/,
      /3 layouts com estruturas diferentes/,
      /espere a pessoa escolher/,
      /carregando, vazio, erro .*preenchido, em 1440 e 390 px/,
      /carregue `design-system`/,
      /carregue `visual-review`/,
      /Ajuste pequeno segue só/,
      // Entry flows: welcome, questions, sign-up and sign-in.
      /liste cada uma e o uso da resposta\. Sem uso, corte/,
      /uma pergunta por tela, progresso visível, voltar sem perder respostas e pular o opcional/,
      /peça depois de mostrar valor, se o produto permitir\. "Já tenho conta" fica no welcome/,
      /peça o mínimo e exija aceite da política de privacidade/,
      /e-mail já usado, senha errada, esqueci a senha, sem internet e app fechado no meio/,
      /retome sem gravar a senha/,
      /não copie marca, mascote ou telas/,
      /carregue `accessibility`/,
      // Web pages.
      /identifique o tipo/,
      /na web, em 360, 768, 1440 e 1920 px/,
      /\*\*Landing page\*\*: uma ação principal, visível sem rolar/,
      /\*\*Painel\*\*: .*tabela com rolagem própria/,
      /\*\*Loja\*\*: preço, frete e estoque antes da compra/,
      /\*\*Blog\*\*: .*data, autor e títulos em ordem/,
      /\*\*Formulário\*\*: rótulo sempre visível, erro junto do campo e dados mantidos/,
      /o que o hover mostra também aparece com foco e toque/,
      /Tab, Enter, Espaço, setas e Escape/,
      /título e descrição próprios, um `h1`/,
    ],
    "design-system": [
      /paleta, até 2 famílias de fonte e uma escala de espaço/,
      /grid fluido/,
      /`clamp\(\)` com `rem`/,
      /45 a 75 caracteres/,
    ],
    "visual-review": [
      /4,5:1 \(3:1 em texto/,
      /24×24 px/,
      /foco visível/,
      /subagente que não implementou/,
      /hierarquia, contraste, equilíbrio, escala e agrupamento/,
      /Máximo de 3 ciclos/,
      /em 1440 e 390 px/,
      /na web, em 360, 768, 1440 e 1920 px/,
      /sem rolagem horizontal/,
      /45 a 75 caracteres por linha a partir de 768 px/,
      /fluxo principal completo, sem mouse/,
      /título, descrição, um `h1` e HTML semântico/,
      /LCP até 2,5 s e CLS até 0,1/,
      /teste de laboratório/,
      /INP até 200 ms só com dados de usuários reais/,
      /melhor versão, não a última/,
      /Sem captura.*não afirme que revisou/,
      /Sem subagente.*sem crítica independente/,
    ],
  };
  for (const [name, list] of Object.entries(rules)) {
    const body = loadSkill(name, []);
    for (const rule of list) expect(body).toMatch(rule);
    const meta = builtins.find((s) => s.name === name)!;
    expect(body).toContain(`description: ${meta.description}\n`);
  }
});

// Only frontend-design is selected for a new screen, so the other two are
// reached through its text. The shared rules must allow that.
test("comandos permitem carregar as skills que a selecionada pede", () => {
  const files = ["pedidos.html"];
  const goal = "Criar a tela de pedidos com lista e filtro";
  expect(pick({ goal, files })).not.toContain("visual-review");
  for (const flow of flows)
    expect(getPromptTemplate(flow).text).toContain(
      "apenas das selecionadas e das que elas mandarem carregar",
    );
});

test("os exemplos dos guias de skill e agente funcionam como escritos", () => {
  const block = (file: string, language: string) =>
    new RegExp("```" + language + "\\n([\\s\\S]*?)```").exec(
      readFileSync(`docs/guides/${file}`, "utf8").replaceAll("\r\n", "\n"),
    )![1]!;
  const dir = folder({
    "SKILL.md": block("create-skill.md", "markdown"),
    "metadata.json": block("create-skill.md", "json"),
  });
  const skill = importSkill(dir, []);
  const { selected } = selectSkillsContextual([...builtins, skill.meta], {
    goal: "Criar paginação com cursor na rota de pedidos",
  });
  expect(selected[0]!.name).toBe("api-pagination");
  const agent = JSON.parse(block("create-agent.md", "json")) as unknown;
  expect(agentSchema.safeParse(agent).success).toBe(true);
});
