// Writes docs/COMPATIBILITY.md from the matrix that the product itself reports.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { compatibilityMatrix } from "../dist/adapters/capabilities.js";

const levels = {
  tested: "Testado",
  implemented: "Implementado",
  experimental: "Experimental",
  unsupported: "Não suportado",
};
const columns = {
  mcpStdio: "MCP stdio",
  skills: "Skills",
  instructions: "Instruções",
  rules: "Regras",
  hooks: "Hooks",
  subagents: "Subagentes",
  fourPromptCommands: "Quatro comandos",
  manifest: "Manifesto",
};
const matrix = compatibilityMatrix();
const row = (cells) => `| ${cells.join(" | ")} |`;
const text = `# Compatibilidade

Gerado por \`node scripts/make-compat.mjs\`. O mesmo conteúdo sai com \`prumo capabilities\`.

- **Testado:** executado de verdade nesta versão.
- **Implementado:** gerado e conferido, sem uma sessão completa no produto.
- **Experimental:** depende de recursos do produto que não foram confirmados.
- **Não suportado:** não existe ou não é oferecido.

${row(["Ambiente", "Geral", ...Object.values(columns)])}
${row(Array(Object.keys(columns).length + 2).fill("---"))}
${matrix
  .map((h) =>
    row([
      h.displayName,
      levels[h.overall],
      ...Object.keys(columns).map((k) => levels[h.capabilities[k].level]),
    ]),
  )
  .join("\n")}

${matrix
  .map(
    (h) =>
      `## ${h.displayName}\n\n**Evidência**\n\n${h.evidence.map((e) => "- " + e).join("\n")}\n\n**Limites**\n\n${h.limitations.map((e) => "- " + e).join("\n")}\n`,
  )
  .join("\n")}
## Sistemas

| Sistema | Situação |
| --- | --- |
| Windows 11, Node.js 26 | Testado |
| Windows 10, Node.js 24.12+ | Suportado, não testado nesta versão |
| Linux | Sem instalador; testes e cenários rodados no Ubuntu 24.04 |
| macOS | Sem instalador; a CLI não usa recursos exclusivos do Windows, mas não foi testada |
`;
writeFileSync(join(import.meta.dirname, "../docs/COMPATIBILITY.md"), text);
