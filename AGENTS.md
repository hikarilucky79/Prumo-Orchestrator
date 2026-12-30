# Prumo Orchestrator

Trabalhe nesta pasta e no mesmo repositório Git. Não publique, faça push, instale plugins ou altere configurações globais sem autorização. Preserve alterações locais. Respeite as instruções de coordenação Concord recebidas no ambiente.

- Leia README.md, docs/ARCHITECTURE.md e docs/API.md. Antes de editar, rastreie chamadores, testes, tipos, scripts e configurações.
- Use Node 24.12+ da linha 24 ou 26 e pnpm 10.33. Rode `pnpm install --frozen-lockfile --ignore-scripts` e `pnpm verify`. Após alterar a CLI, teste também `node examples/demo.mjs` e `pnpm scenarios`. Após alterar o resultado de `status`, `analyze` ou `context`, atualize os dados de exemplo com `pnpm demo`.
- Mantenha regras determinísticas em packages/core. Valide fronteiras com Zod e mantenha a CLI e o MCP sobre o mesmo dispatch. O stdout de MCP é reservado ao protocolo.
- O host fornece semântica e efetua edições. Use subagentes nativos somente se autorizados e disponíveis, com arquivos independentes. Só o principal reserva trabalho. Registre a execução real e respeite o limite do contrato. Nunca redelegue em cascata.
- Não grave segredos, stdout bruto de verificações ou conteúdo de outros projetos. Não habilite execução de scripts via MCP. Não edite as projeções geradas em .prumo.
- Toda mudança em persistência exige teste de recuperação. Mudanças de protocolo exigem teste com o cliente oficial. Registre limitações e evidências da entrega.
