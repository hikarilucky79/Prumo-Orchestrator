# /prumo-debug

1. **Reproduzir** — colete ambiente, entrada, versões, logs sanitizados, resultado esperado, sintoma e consequências. Fixe o menor caso que falha. Sem reprodução, instrumente ou registre o bloqueio.
2. **Isolar** — rastreie até o primeiro desvio. Considere lógica, tipos, corrida, estado, dependências, configuração, compatibilidade, rede, banco, memória, desempenho, renderização e integrações.
3. **Testar hipóteses** — priorize por evidência. Preveja o resultado de cada experimento, altere uma variável, descarte explicações refutadas. Reavalie a hipótese se não houver progresso.
4. **Corrigir e provar** — corrija apenas a causa comprovada. Repita a reprodução e teste efeitos vizinhos. Fixe a regressão quando aplicável. Nunca oculte exceções. Inclua diagnosis {symptom,hypothesis,cause,regression} em report e registre a solução em reason.
