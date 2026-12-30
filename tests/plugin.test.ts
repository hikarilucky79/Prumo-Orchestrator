import { expect, test } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, parse, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ListRootsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { writePlugin } from "../adapters/plugin.js";
import { folder } from "./helpers.js";

const entry = resolve("dist/apps/cli/index.js");
type Options = {
  cwd: string;
  roots?: string[];
  env?: Record<string, string>;
};
async function connect({ cwd, roots, env }: Options) {
  const client = new Client(
    { name: "plugin-test", version: "1.0.0" },
    { capabilities: roots ? { roots: {} } : {} },
  );
  if (roots)
    client.setRequestHandler(ListRootsRequestSchema, () => ({
      roots: roots.map((path) => ({ uri: pathToFileURL(path).href })),
    }));
  // The command that the generated plugin declares.
  const plugin = folder();
  writePlugin(plugin, entry);
  for (const manifest of [".codex-plugin", ".claude-plugin"]) {
    const config = JSON.parse(
      readFileSync(join(plugin, "prumo", manifest, "plugin.json"), "utf8"),
    );
    expect(config.mcpServers).toBe("./mcp_config.json");
  }
  const { command, args } = (
    JSON.parse(readFileSync(join(plugin, "prumo/mcp_config.json"), "utf8")) as {
      mcpServers: { prumo: { command: string; args: string[] } };
    }
  ).mcpServers.prumo;
  await client.connect(new StdioClientTransport({ command, args, cwd, env }));
  const call = async (op: string, input: Record<string, unknown> = {}) => {
    const r = await client.callTool({
      name: "prumo-build",
      arguments: {
        action: op,
        input: Object.fromEntries(
          Object.entries(input).filter(([k]) => k !== "root"),
        ),
        root: input.root,
      },
    });
    const [first] = r.content as { text: string }[];
    if (r.isError) throw Error(first!.text);
    return first!.text;
  };
  return { client, call };
}
const memory = (root: string) => existsSync(join(root, ".prumo/state.sqlite"));

test("plugin global usa a pasta de trabalho, a variável do host e o parâmetro root", async () => {
  const [a, b, c] = [folder(), folder(), folder()];
  const { client, call } = await connect({ cwd: a });
  await call("init");
  await call("init", { root: b });
  await client.close();
  expect([memory(a), memory(b)]).toEqual([true, true]);

  const claude = await connect({
    cwd: homedir(),
    env: { CLAUDE_PROJECT_DIR: c },
  });
  await claude.call("init");
  await claude.client.close();
  expect(memory(c)).toBe(true);
});

test("plugin global não cria memória na pasta pessoal nem na raiz do disco", async () => {
  const { client, call } = await connect({ cwd: homedir() });
  await expect(call("init")).rejects.toThrow(/root/);
  for (const root of [homedir(), parse(homedir()).root, resolve("."), "x"])
    await expect(call("init", { root })).rejects.toThrow(/root/);
  await client.close();
});

test("plugin global respeita as pastas abertas no host", async () => {
  const [open, other, second] = [folder(), folder(), folder()];
  const one = await connect({ cwd: homedir(), roots: [open] });
  await one.call("init");
  await expect(one.call("init", { root: other })).rejects.toThrow(/aberta/);
  await one.client.close();
  expect([memory(open), memory(other)]).toEqual([true, false]);

  // Antigravity starts the server in the folder of the plugin.
  const none = await connect({ cwd: other, roots: [] });
  await expect(none.call("init")).rejects.toThrow(/Nenhuma pasta aberta/);
  await none.client.close();
  expect(memory(other)).toBe(false);

  const two = await connect({ cwd: homedir(), roots: [open, second] });
  await expect(two.call("status")).rejects.toThrow(/mais de uma/);
  await two.call("init", { root: second });
  await two.client.close();
  expect(memory(second)).toBe(true);
});

test("o plugin é regravado no próprio lugar e não substitui outra pasta", () => {
  const target = folder();
  const first = writePlugin(target, entry);
  expect(writePlugin(target, entry).files).toEqual(first.files);
  const skill = readFileSync(
    join(first.plugin, "skills/prumo-build/SKILL.md"),
    "utf8",
  );
  expect(skill).toMatch(/^---\nname: prumo-build\ndescription: .+\n---\n/);
  expect(skill).not.toContain("{{");
  expect(skill).toContain(entry.replaceAll("\\", "/"));
  const occupied = folder({ "meu.txt": "x" });
  expect(() => writePlugin(occupied, entry)).toThrow(/outros arquivos/);
});
