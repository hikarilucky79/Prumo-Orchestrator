import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { startDashboardServer } from "../dist/apps/dashboard/server.js";
import { dispatch } from "../dist/packages/core/engine.js";
import { draft, builtins } from "../dist/packages/core/planner.js";
import type { Job } from "../dist/packages/core/schema.js";
import { transaction } from "../dist/packages/core/store.js";

const SCREENSHOT_DIR = join("test-results", "dashboard");

const ALL_PAGES = [
  { id: "overview", title: "Visão geral" },
  { id: "analysis", title: "Projeto" },
  { id: "timeline", title: "Linha do tempo" },
  { id: "graph", title: "Tarefas" },
  { id: "agents", title: "Agentes" },
  { id: "skills", title: "Skills" },
  { id: "workflows", title: "Workflows" },
  { id: "code-intelligence", title: "Código" },
  { id: "context", title: "Contexto" },
  { id: "quality", title: "Qualidade" },
  { id: "performance", title: "Desempenho" },
  { id: "history", title: "Histórico" },
  { id: "settings", title: "Configurações" },
];

const dirs: string[] = [];
function createTempProject(): string {
  const dir = mkdtempSync(join(tmpdir(), "prumo-e2e-"));
  dirs.push(dir);
  return dir;
}

function seedPopulatedProject(root: string) {
  writeFileSync(
    join(root, "app.tsx"),
    "export function DashboardHero(){ return null; }\nexport const useMetrics = () => ({ ok: true });\n",
  );
  writeFileSync(
    join(root, "styles.css"),
    ":root { --accent: #8b5cf6; --canvas: #0d0f13; }\n",
  );
  dispatch(root, "init");
  dispatch(root, "remember", {
    category: "architecture",
    note: "Dashboard local servido exclusivamente em 127.0.0.1 via HTTP + SSE.",
  });
  dispatch(root, "remember", {
    category: "decision",
    note: "Sem tokens fictícios: métricas exibem Não medido quando ausentes.",
  });

  const base = draft("Implementar painel de controle responsivo", {}, builtins);
  const firstTask = base.tasks[0]!;
  const firstReq = base.requirements[0]!;
  base.maxAgents = 2;
  base.tasks = [
    {
      ...firstTask,
      id: "T1",
      description: "Criar layout responsivo principal",
      files: ["app.tsx"],
      skills: ["frontend-design", "responsive-design"],
      criteria: ["R1"],
    },
    {
      ...firstTask,
      id: "T2",
      description: "Aplicar tokens do tema escuro",
      files: ["styles.css"],
      dependsOn: ["T1"],
      skills: ["design-system", "accessibility"],
      criteria: ["R2"],
    },
    {
      ...firstTask,
      id: "T3",
      description: "Revisar qualidade e acessibilidade",
      files: ["result.md"],
      dependsOn: ["T2"],
      skills: ["quality-assurance"],
      criteria: ["R3", "R4"],
    },
  ];
  base.requirements = [
    {
      ...firstReq,
      id: "R1",
      description: "Layout principal renderiza sem overflow",
    },
    {
      ...firstReq,
      id: "R2",
      description: "Tokens de cor do tema grafite aplicados",
    },
    {
      ...firstReq,
      id: "R3",
      description: "Critérios de qualidade revisados",
    },
    { ...firstReq, id: "R4", description: "Foco nos controles revisado" },
  ];
  dispatch(root, "plan", { contract: base });

  const b1 = dispatch(root, "build", { actor: "author" }) as {
    assignments: Job[];
  };
  dispatch(root, "report", {
    task: b1.assignments[0]!.id,
    lease: b1.assignments[0]!.lease,
    decision: "EXTEND",
    reason: "Reaproveitado componente base existente",
    evidence: [
      {
        criterion: "R1",
        file: "app.tsx",
        observation: "Componente DashboardHero validado",
      },
    ],
    tokens: { input: 420, output: 180, source: "host-meter" },
  });

  const b2 = dispatch(root, "build", { actor: "author" }) as {
    assignments: Job[];
  };
  dispatch(root, "report", {
    task: b2.assignments[0]!.id,
    lease: b2.assignments[0]!.lease,
    decision: "REUSE",
    reason: "Tokens CSS já definidos no projeto",
    evidence: [
      {
        criterion: "R2",
        file: "styles.css",
        observation: "Variáveis --accent e --canvas presentes",
      },
    ],
  });
}

function trackErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

test.afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

test("navigates all 13 pages without errors, checks desktop/mobile layout and captures screenshots", async ({
  page,
}) => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const root = createTempProject();
  seedPopulatedProject(root);
  const server = await startDashboardServer({ root, port: 0 });
  const { consoleErrors, pageErrors } = trackErrors(page);

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(server.url, { waitUntil: "networkidle" });
    await expect(
      page.getByText("Implementar painel de controle responsivo").first(),
    ).toBeVisible();

    // Two of three tasks and two of four requirements are complete.
    await expect(page.getByText("4/7", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("progressbar", {
        name: "Tarefas concluídas e requisitos comprovados",
      }),
    ).toHaveAttribute("aria-valuenow", "57");

    for (const p of ALL_PAGES) {
      await page.locator(`nav a[href="#/${p.id}"]`).first().click();
      await expect(page.locator("header h1")).toHaveText(p.title);
      await expect(page.locator(`nav a[href="#/${p.id}"]`)).toHaveAttribute(
        "aria-current",
        "page",
      );
      if (p.id === "quality") {
        await expect(page.getByText("Cobertura da revisão")).toBeVisible();
        await expect(page.getByText("Estratégias por tarefa")).toBeVisible();
        await expect(page.getByText("NOT_VERIFIED").first()).toBeVisible();
        await expect(page.getByText(/Reuso de estilos/)).toBeVisible();
        await expect(
          page.getByText(/Erro numérico|Reprodução mínima/),
        ).toHaveCount(0);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `desktop overflow on ${p.id}`).toBe(false);
    }

    const shoot = async (suffix: string) => {
      for (const p of ALL_PAGES) {
        await page.goto(`${server.url}/#/${p.id}`);
        await expect(page.locator("header h1")).toHaveText(p.title);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(overflow, `overflow on ${p.id} (${suffix})`).toBe(false);
        await page.screenshot({
          path: join(SCREENSHOT_DIR, `${p.id}-${suffix}.png`),
          fullPage: true,
        });
      }
    };
    await shoot("desktop");

    await page.goto(`${server.url}/#/skills`, { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: /frontend-design/i })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/name:\s*frontend-design/)).toBeVisible();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();

    // Mobile 390x844 responsiveness + drawer navigation
    await page.setViewportSize({ width: 390, height: 844 });
    await shoot("mobile");

    await page.getByRole("button", { name: "Abrir menu de navegação" }).click();
    await page.getByRole("link", { name: "Agentes" }).click();
    await expect(page.locator("header h1")).toHaveText("Agentes");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await server.close();
  }
});

test("updates UI in real time over SSE without reloading", async ({ page }) => {
  const root = createTempProject();
  dispatch(root, "init");
  const server = await startDashboardServer({ root, port: 0 });
  const { consoleErrors, pageErrors } = trackErrors(page);

  try {
    await page.goto(`${server.url}/#/overview`, { waitUntil: "networkidle" });
    await expect(page.getByText(/Ao vivo/).first()).toBeVisible();
    await expect(page.getByText(/Nenhum plano neste projeto/i)).toBeVisible();

    // Mutate project in background via core dispatch
    dispatch(root, "plan", { goal: "Objetivo em tempo real SSE" });
    await expect(
      page.getByText("Objetivo em tempo real SSE").first(),
    ).toBeVisible({ timeout: 8000 });

    const { assignments } = dispatch(root, "build", { actor: "author" }) as {
      assignments: Job[];
    };
    writeFileSync(join(root, "result.md"), "ok");
    dispatch(root, "report", {
      task: assignments[0]!.id,
      lease: assignments[0]!.lease,
      decision: "CREATE",
      reason: "Criado durante teste SSE",
      evidence: [
        {
          criterion: "R1",
          file: "result.md",
          observation: "Arquivo gerado",
        },
      ],
    });
    await expect(page.getByText(/1\/1/).first()).toBeVisible({ timeout: 8000 });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await server.close();
  }
});

test("handles uninitialized empty state, demo banner and error retry flow", async ({
  page,
}) => {
  const emptyRoot = createTempProject();
  const server = await startDashboardServer({ root: emptyRoot, port: 0 });

  try {
    // 1. Uninitialized project empty state
    await page.goto(server.url, { waitUntil: "networkidle" });
    await expect(page.getByText(/não inicializado/i)).toBeVisible();
    for (const p of ALL_PAGES) {
      await page.goto(`${server.url}/#/${p.id}`);
      await expect(page.locator("header h1")).toHaveText(p.title);
      await expect(page.getByText(/prumo (init|analyze|plan)\b/i)).toHaveCount(
        0,
      );
      if (!["agents", "skills", "workflows", "settings"].includes(p.id))
        await expect(
          page.getByText("/prumo-build Descreva o objetivo", { exact: true }),
        ).toBeVisible();
    }

    // 2. Demo mode explicit amber banner
    const snapshot = Promise.withResolvers<void>();
    await page.route("**/api/snapshot?demo=1", async (route) => {
      await snapshot.promise;
      await route.continue();
    });
    await page.goto(`${server.url}/?demo=1#/overview`);
    try {
      await expect(page.getByText("Carregando o projeto…")).toBeVisible();
    } finally {
      snapshot.resolve();
    }
    await expect(
      page.getByText(/MODO DEMONSTRAÇÃO — dados ilustrativos isolados/),
    ).toBeVisible();

    // 3. Error state when /api/snapshot fails with 500 + working retry
    await page.route("**/api/snapshot", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Falha simulada" }),
      }),
    );
    await page.route("**/api/events", (route) => route.abort());
    await page.goto(`${server.url}/?demo=0#/overview`, {
      waitUntil: "domcontentloaded",
    });
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible({ timeout: 8000 });
    await expect(alert).toContainText("500");

    await page.unroute("**/api/snapshot");
    await page.unroute("**/api/events");
    await page.getByRole("button", { name: "Tentar novamente" }).click();
    await expect(page.getByText(/não inicializado/i)).toBeVisible({
      timeout: 8000,
    });
  } finally {
    await server.close();
  }
});

test("meets baseline accessibility checks and persists state across server restarts", async ({
  page,
}) => {
  const root = createTempProject();
  seedPopulatedProject(root);
  const server1 = await startDashboardServer({ root, port: 0 });

  try {
    await page.goto(server1.url, { waitUntil: "networkidle" });

    // Skip link, landmarks, aria-current, accessible buttons
    const skipLink = page.locator('a[href="#main-content"]');
    await expect(skipLink).toHaveCount(1);
    await expect(page.locator("nav").first()).toBeVisible();
    await expect(page.locator("main#main-content")).toBeVisible();
    await expect(page.locator('nav a[aria-current="page"]')).toHaveCount(1);

    const unnamedButtons = await page.evaluate(() => {
      return [...document.querySelectorAll("button")]
        .filter((btn) => {
          const style = window.getComputedStyle(btn);
          if (style.display === "none" || style.visibility === "hidden")
            return false;
          const text = btn.textContent?.trim() ?? "";
          const label = btn.getAttribute("aria-label")?.trim() ?? "";
          const title = btn.getAttribute("title")?.trim() ?? "";
          return !text && !label && !title;
        })
        .map((b) => b.outerHTML);
    });
    expect(unnamedButtons).toEqual([]);

    // Keyboard navigation from skip link
    await page.keyboard.press("Tab");
    const focusedHref = await page.evaluate(() =>
      document.activeElement?.getAttribute("href"),
    );
    expect(focusedHref).toBe("#main-content");
  } finally {
    await server1.close();
  }

  // Restart dashboard server against the same project root
  const server2 = await startDashboardServer({ root, port: 0 });
  try {
    await page.goto(server2.url, { waitUntil: "networkidle" });
    await expect(
      page.getByText("Implementar painel de controle responsivo").first(),
    ).toBeVisible();
  } finally {
    await server2.close();
  }
});

test("keyboard works in dialogs, focus returns and contrast meets AA", async ({
  page,
}) => {
  const root = createTempProject();
  seedPopulatedProject(root);
  const server = await startDashboardServer({ root, port: 0 });
  try {
    await page.goto(`${server.url}/#/skills`);
    const card = page.getByRole("button", { name: /frontend-design/i }).first();
    await card.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(card).toBeFocused();

    await page.goto(`${server.url}/#/graph`);
    const node = page.getByRole("button", { name: /Tarefa T2/ });
    await node.focus();
    await page.keyboard.press("Enter");
    await expect(node).toHaveAttribute("aria-pressed", "true");

    for (const p of ALL_PAGES) {
      await page.goto(`${server.url}/#/${p.id}`);
      await expect(page.locator("header h1")).toHaveText(p.title);
      const weak = await page.evaluate(() => {
        const canvas = document.createElement("canvas").getContext("2d", {
          willReadFrequently: true,
        })!;
        const rgba = (color: string) => {
          canvas.clearRect(0, 0, 1, 1);
          canvas.fillStyle = color;
          canvas.fillRect(0, 0, 1, 1);
          return [...canvas.getImageData(0, 0, 1, 1).data];
        };
        const light = (c: number[]) => {
          const [r, g, b] = c.slice(0, 3).map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const background = (el: Element | null): number[] => {
          if (!el) return [13, 15, 19];
          const own = rgba(getComputedStyle(el).backgroundColor);
          const alpha = own[3]! / 255;
          if (alpha === 1) return own;
          const under = background(el.parentElement);
          return under.map((v, i) => own[i]! * alpha + v * (1 - alpha));
        };
        const found = new Set<string>();
        for (const el of document.querySelectorAll("body *")) {
          const text = [...el.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent!.trim(),
          );
          if (!text || !el.getClientRects().length) continue;
          const style = getComputedStyle(el);
          const svg = el instanceof SVGElement;
          const a = light(rgba(svg ? style.fill : style.color));
          const b = light(background(el));
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < 4.5 && !el.closest("[aria-hidden=true]"))
            found.add(el.textContent!.slice(0, 40) + " " + ratio.toFixed(2));
          if (parseFloat(style.fontSize) < 12)
            found.add("fonte pequena: " + el.textContent!.slice(0, 40));
        }
        return [...found];
      });
      expect(weak, p.id).toEqual([]);
    }
  } finally {
    await server.close();
  }
});

test("shows loop tokens by role, never zero for a missing number", async ({
  page,
}) => {
  const root = createTempProject();
  seedPopulatedProject(root);
  const round = (n: number, verdict: "APROVADO" | "REPROVADO") => ({
    n,
    lease: "l",
    verdict,
    reasons: [],
    diff: "",
    durationMs: 1,
    at: "2027-01-01T00:00:00.000Z",
  });
  transaction(root, false, (s) => {
    s.loops = {
      T3: {
        status: "APPLIED",
        isolation: "none",
        lease: "l",
        rounds: [
          {
            ...round(1, "REPROVADO"),
            tokens: 1200,
            roles: { implementer: 1200 },
          },
          {
            ...round(2, "APROVADO"),
            tokens: 300,
            roles: { implementer: null, judge: 300 },
          },
        ],
      },
    };
  });
  const server = await startDashboardServer({ root, port: 0 });
  const { consoleErrors, pageErrors } = trackErrors(page);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${server.url}/#/performance`, {
      waitUntil: "networkidle",
    });
    const panel = page.locator("section", { hasText: "Tokens do loop" });
    for (const text of [
      "Total do loop",
      "1.500",
      "Parcial: só o que foi informado",
      "Média por tarefa",
      "Em rodadas reprovadas",
      "1 de 1 informaram",
      "Tentativas até aprovar",
      "2 de 2",
      "aprovada em 2 tentativa(s)",
      "não chamado",
      "não informado",
    ])
      await expect(panel.getByText(text).first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: join(SCREENSHOT_DIR, "loop-tokens.png"),
      fullPage: true,
    });
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await server.close();
  }
});

test("shows empty and legacy loop tokens as not informed", async ({ page }) => {
  const root = createTempProject();
  seedPopulatedProject(root);
  const server = await startDashboardServer({ root, port: 0 });
  const { consoleErrors, pageErrors } = trackErrors(page);
  const panel = page.locator("section", { hasText: "Tokens do loop" });
  try {
    await page.goto(`${server.url}/#/performance`, {
      waitUntil: "networkidle",
    });
    await expect(
      panel.getByText("Nenhuma rodada do loop no plano atual."),
    ).toBeVisible();
    await expect(panel.getByText("não informado").first()).toBeVisible();
    transaction(root, false, (s) => {
      s.loops = {
        T3: {
          status: "APPLIED",
          isolation: "none",
          lease: "l",
          rounds: [
            {
              n: 1,
              lease: "l",
              verdict: "APROVADO",
              reasons: [],
              diff: "",
              durationMs: 1,
              tokens: 900,
              at: "2027-01-01T00:00:00.000Z",
            },
          ],
        },
      };
    });
    await page.reload({ waitUntil: "networkidle" });
    await expect(
      panel.getByText("900 (sem separação por papel)"),
    ).toBeVisible();
    await expect(
      panel.getByText("Implementador: não informado · Juiz: não informado"),
    ).toBeVisible();
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await server.close();
  }
});
