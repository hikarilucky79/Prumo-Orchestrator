import { test, expect, afterEach } from "vitest";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { dispatch } from "../packages/core/engine.js";
import type { Job } from "../packages/core/schema.js";

const cli = resolve("dist/apps/cli/index.js");
const runCli = (args: string[]) =>
  promisify(execFile)(process.execPath, [cli, ...args]);

const dirs: string[] = [];
function temp() {
  const dir = mkdtempSync(join(tmpdir(), "prumo mcp "));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function withMcpClient<T>(
  root: string,
  fn: (
    client: Client,
    call: (key: string, args?: Record<string, unknown>) => Promise<unknown>,
  ) => Promise<T>,
): Promise<T> {
  const client = new Client({ name: "prumo-test", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [cli, "mcp", "--root", root],
  });
  await client.connect(transport);
  const call = async (key: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({
      name: key === "finish" ? "prumo-finish" : "prumo-build",
      arguments: { action: key, input: args },
    });
    if (result.isError) throw Error(JSON.stringify(result.content));
    return (result.structuredContent as { result: unknown }).result;
  };
  try {
    return await fn(client, call);
  } finally {
    await client.close();
  }
}

test("SDK client negotiates stdio, rejects invalid inputs and completes a real workflow", async () => {
  const root = temp();
  await withMcpClient(root, async (client, call) => {
    const tools = await client.listTools();
    const toolNames = tools.tools.map((t) => t.name);
    expect(toolNames.sort()).toEqual([
      "prumo-build",
      "prumo-debug",
      "prumo-finish",
      "prumo-refator",
    ]);
    expect(
      (
        await client.callTool({
          name: "prumo-build",
          arguments: { action: "check" },
        })
      ).isError,
    ).toBe(true);

    await call("init");
    await expect(call("plan", { goal: "" })).rejects.toThrow();
    await call("plan", { goal: "Criar README" });
    await call("remember", { category: "decision", note: "Usar Markdown" });
    const { assignments } = (await call("build", { actor: "host" })) as {
      assignments: Job[];
    };
    writeFileSync(join(root, "README.md"), "# Projeto\n");
    await expect(call("finish")).rejects.toThrow();
    await call("report", {
      task: "T1",
      lease: assignments[0]!.lease,
      decision: "CREATE",
      reason: "Projeto vazio",
      evidence: [
        { criterion: "R1", file: "README.md", observation: "Título presente" },
      ],
    });
    await call("review", {
      actor: "host",
      observation: "Conferido título do README",
    });
    expect(await call("finish")).toMatchObject({ stage: "COMPLETED" });
    expect(await call("handoff")).toMatchObject({
      markdown: expect.stringContaining("Usar Markdown"),
    });
  });
});

test("MCP exposes new tools and official prompts, and persists state across restarts", async () => {
  const root = temp();
  await withMcpClient(root, async (client, call) => {
    await call("init");
    await call("remember", {
      category: "architecture",
      note: "Persistir entre reinícios",
    });
    await call("plan", { goal: "Criar página inicial responsiva" });

    const workflows = (await call("workflows")) as Array<{ id: string }>;
    expect(workflows).toHaveLength(12);
    expect(workflows.some((w) => w.id === "3d-application")).toBe(true);

    const adapted = (await call("workflows", {
      id: "3d-application",
      adapt: true,
      goal: "Visualizador 3D",
    })) as { workflow: { id: string }; adaptedStages: unknown[] };
    expect(adapted.workflow.id).toBe("3d-application");
    expect(adapted.adaptedStages.length).toBeGreaterThan(0);

    const route = (await call("route", {
      goal: "Implementar rota API REST segura",
      files: ["src/server/users.ts"],
      maxAgents: 2,
    })) as {
      executionMode: string;
      realDelegation: boolean;
      skills: { selected: Array<{ name: string }> };
    };
    expect(route.executionMode).toBe("main-only");
    expect(route.realDelegation).toBe(false);
    expect(route.skills.selected.length).toBeGreaterThan(0);

    const caps = (await call("capabilities")) as {
      matrix: Array<{ host: string }>;
      environment: { node: { version: string } };
    };
    expect(caps.matrix).toHaveLength(5);
    expect(caps.environment.node.version).toMatch(/^v\d+/);

    const promptTool = (await call("prompts", {
      flow: "build",
      goal: "Nova funcionalidade",
    })) as { id: string; text: string };
    expect(promptTool.id).toBe("prumo-build");
    expect(promptTool.text).toContain("Nova funcionalidade");

    const promptList = await client.listPrompts();
    expect(promptList.prompts.map((p) => p.name)).toEqual([
      "prumo-build",
      "prumo-finish",
      "prumo-debug",
      "prumo-refator",
    ]);

    const buildPrompt = await client.getPrompt({
      name: "prumo-build",
      arguments: { goal: "Fluxo de login" },
    });
    expect(buildPrompt.messages[0]?.role).toBe("user");
    expect(JSON.stringify(buildPrompt.messages[0]?.content)).toContain(
      "Fluxo de login",
    );

    const finishPrompt = await client.getPrompt({
      name: "prumo-finish",
      arguments: { goal: "Auditar login" },
    });
    expect(JSON.stringify(finishPrompt.messages[0]?.content)).toContain(
      "Auditar login",
    );
  });

  // Reopen a brand new MCP client process on the same directory
  await withMcpClient(root, async (_, call) => {
    const status = (await call("status")) as {
      goal: string;
      notes: Array<{ note: string }>;
    };
    expect(status.goal).toBe("Criar página inicial responsiva");
    expect(
      status.notes.some((n) => n.note === "Persistir entre reinícios"),
    ).toBe(true);
  });
});

test("CLI supports workflows, route, capabilities, prompts and adapter bundle", async () => {
  const root = temp();
  await runCli(["init", "--root", root]);

  const wfOut = JSON.parse(
    (await runCli(["workflows", "--root", root])).stdout,
  ) as Array<{ id: string }>;
  expect(wfOut).toHaveLength(12);

  const routeOut = JSON.parse(
    (
      await runCli([
        "route",
        "Corrigir bug visual",
        "--files",
        "src/App.tsx",
        "--root",
        root,
      ])
    ).stdout,
  ) as { executionMode: string; skills: { selected: unknown[] } };
  expect(routeOut.executionMode).toBe("main-only");
  expect(routeOut.skills.selected.length).toBeGreaterThan(0);

  const capsOut = JSON.parse(
    (await runCli(["capabilities", "--root", root])).stdout,
  ) as { matrix: unknown[]; environment: unknown };
  expect(capsOut.matrix).toHaveLength(5);
  expect(capsOut.environment).toBeTruthy();

  const promptOut = JSON.parse(
    (
      await runCli([
        "prompts",
        "build",
        "--goal",
        "CLI prompt check",
        "--root",
        root,
      ])
    ).stdout,
  ) as { id: string; text: string };
  expect(promptOut.id).toBe("prumo-build");
  expect(promptOut.text).toContain("CLI prompt check");

  const bundleOut = JSON.parse(
    (await runCli(["adapter", "codex", "--bundle", "--root", root])).stdout,
  ) as {
    host: string;
    files: Array<{ relativePath: string }>;
  };
  expect(bundleOut.host).toBe("codex");
  expect(bundleOut.files.map((f) => f.relativePath)).toEqual(
    expect.arrayContaining([".codex/config.toml", "AGENTS.md"]),
  );
});

test("two CLI processes race for one reservation, only one wins", async () => {
  const root = temp();
  dispatch(root, "init");
  dispatch(root, "plan", { goal: "documentar biblioteca" });
  const run = () =>
    promisify(execFile)(process.execPath, [cli, "build", "--root", root]);
  const attempts = await Promise.allSettled([run(), run()]);
  expect(attempts.filter((p) => p.status === "fulfilled")).toHaveLength(1);
  expect(dispatch(root, "status")).toMatchObject({
    jobs: [{ attempts: 1, state: "RUNNING" }],
  });
});

test("isolated worktree uses committed HEAD and leaves dirty source intact", async () => {
  const root = temp();
  const git = (...args: string[]) =>
    promisify(execFile)("git", args, { cwd: root });
  await git("init");
  writeFileSync(join(root, "sample.txt"), "original");
  await git("add", "sample.txt");
  await git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "fixture",
  );
  writeFileSync(join(root, "sample.txt"), "local changes");
  dispatch(root, "init");
  dispatch(root, "plan", { goal: "documentar biblioteca" });
  dispatch(root, "build", { actor: "host" });
  await promisify(execFile)(process.execPath, [
    cli,
    "worktree",
    "T1",
    "--trust",
    "--root",
    root,
  ]);
  expect(
    readFileSync(join(root, ".prumo/worktrees/T1/sample.txt"), "utf8"),
  ).toBe("original");
  expect(readFileSync(join(root, "sample.txt"), "utf8")).toBe("local changes");
});

test("calculator example, real check and invalidation on source change", async () => {
  const root = temp();
  for (const file of [
    "sum.js",
    "sum.test.js",
    "plan.json",
    "prumo.checks.json",
  ])
    copyFileSync(join("examples/calculator", file), join(root, file));
  dispatch(root, "init");
  const contract = JSON.parse(readFileSync(join(root, "plan.json"), "utf8"));
  dispatch(root, "plan", { contract });
  const { assignments } = dispatch(root, "build", { actor: "maker" }) as {
    assignments: Job[];
  };
  const args = {
    task: "sum",
    lease: assignments[0]!.lease,
    decision: "REUSE",
    reason: "Já implementada",
  };
  expect(() => dispatch(root, "report", args)).toThrow(/Verificação/);
  const run = (...args: string[]) =>
    promisify(execFile)(process.execPath, [cli, ...args, "--root", root]);
  await expect(run("check")).rejects.toThrow(/trust/);
  // Test runners print freely; stdout still has to be the JSON result alone.
  const { stdout, stderr } = await run("check", "--trust");
  expect(JSON.parse(stdout)).toMatchObject([{ passed: true }]);
  expect(stderr).not.toBe("");
  dispatch(root, "report", args);
  dispatch(root, "review", {
    actor: "auditor",
    observation: "Conferidos casos de borda",
  });
  expect(dispatch(root, "finish")).toMatchObject({ stage: "COMPLETED" });
  writeFileSync(join(root, "sum.js"), "export function sum(){return 1}");
  expect(dispatch(root, "status")).toMatchObject({
    stage: "BLOCKED",
    checks: [],
  });
});

test("o cliente oficial recebe os campos novos de analyze e doctor", async () => {
  const root = temp();
  writeFileSync(join(root, "go.mod"), "module x\n");
  writeFileSync(join(root, "main.dart"), "void filterByCategory() {}");
  await withMcpClient(root, async (client) => {
    const { structuredContent } = await client.callTool({
      name: "prumo-build",
      arguments: { action: "start", goal: "filter category" },
    });
    expect(structuredContent).toMatchObject({
      result: {
        analysis: {
          recommendation: "SEARCH",
          unanalyzed: [{ language: "Dart", files: 1 }],
        },
        checks: {
          checks: [],
          suggestion: { detected: ["go.mod"], content: [{ id: "go-test" }] },
        },
      },
    });
  });
});
