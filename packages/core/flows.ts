export const flows = ["build", "finish", "debug", "refator"] as const;
export type Flow = (typeof flows)[number];
export const descriptions: Record<Flow, string> = {
  build: "Planejar, implementar e validar uma funcionalidade",
  finish: "Auditar, corrigir e concluir com evidências atuais",
  debug: "Reproduzir uma falha, provar a causa e prevenir regressão",
  refator: "Simplificar a estrutura preservando o comportamento",
};
