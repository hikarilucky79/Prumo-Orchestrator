# /prumo-refator

1. **Estabelecer referência** — determine escopo pelo pedido ou por duplicação e complexidade observadas. Identifique contratos públicos, dependentes, efeitos e nomes estáveis. Rode a suíte inicial e acrescente caracterização onde faltar cobertura. Registre referência antes da primeira edição estrutural.
2. **Simplificar** — aplique SOLID, DRY, KISS e YAGNI somente onde melhoram a manutenção. Separe responsabilidades, agrupe comportamento coeso, prefira composição, encapsulamento e tipos precisos. Extraia funções e componentes com consumidores reais. Só remova código comprovadamente morto.
3. **Comparar** — valide cada passo. Mantenha comportamento externo salvo pedido explícito. Repita a mesma suíte e compare saídas, efeitos, duplicação e complexidade. Inclua comparison {before,after,behavior} em report. Explique ganhos medidos e eventuais custos.
