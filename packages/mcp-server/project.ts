import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { existsSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, parse, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const inside = (parent: string, child: string) => {
  const path = relative(parent, child);
  return !path || (!path.startsWith("..") && !isAbsolute(path));
};
/** Works from both the sources and dist. */
function installation() {
  let dir = import.meta.dirname;
  while (!existsSync(join(dir, "plugin.json")) && dir !== dirname(dir))
    dir = dirname(dir);
  return dir;
}
const ask =
  " Repita a chamada com `root`: o caminho completo da pasta do projeto.";

/** Refuses folders that would turn into the memory of everything below them. */
function projectFolder(path: string) {
  if (!isAbsolute(path) || !existsSync(path) || !statSync(path).isDirectory())
    throw Error("Pasta de projeto inválida: " + path + "." + ask);
  const root = realpathSync.native(path);
  const system = process.env.SystemRoot;
  if (
    root === parse(root).root ||
    inside(root, realpathSync.native(homedir())) ||
    (system && inside(resolve(system), root)) ||
    root === installation()
  )
    throw Error("Esta pasta não é um projeto: " + root + "." + ask);
  return root;
}

/**
 * A server installed for every project learns the folder from the call, the
 * workspace the client declares, the host variable, or where it was started.
 */
export async function findProject(server: McpServer, requested?: string) {
  let open: string[] = [];
  // A host that lists its folders may start the server anywhere, such as in
  // the folder of the plugin, so its working directory means nothing.
  let fallback: string | undefined = process.cwd();
  if (server.server.getClientCapabilities()?.roots) {
    const { roots } = await server.server
      .listRoots(undefined, { timeout: 5000 })
      .catch(() => ({ roots: [] as { uri: string }[] }));
    fallback = undefined;
    open = roots
      .filter((r) => r.uri.startsWith("file:"))
      .map((r) => fileURLToPath(r.uri))
      .filter((path) => existsSync(path))
      .map((path) => realpathSync.native(path));
  }
  if (requested) {
    const root = projectFolder(requested);
    if (open.length && !open.some((path) => inside(path, root)))
      throw Error("A pasta não está aberta neste ambiente: " + root);
    return root;
  }
  if (open.length > 1)
    throw Error("Há mais de uma pasta aberta: " + open.join(", ") + "." + ask);
  const path = open[0] ?? process.env.CLAUDE_PROJECT_DIR ?? fallback;
  if (!path) throw Error("Nenhuma pasta aberta neste ambiente." + ask);
  return projectFolder(path);
}
