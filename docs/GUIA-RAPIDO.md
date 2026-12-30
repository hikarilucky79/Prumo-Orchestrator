# Guia rápido

Dez minutos do zero até a primeira tarefa concluída.

## 1. Instale

Na pasta do Prumo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -AddToUserPath
```

Abra um novo terminal. `prumo --version` deve mostrar a versão.

## 2. Conecte o seu projeto

```powershell
cd C:\projetos\minha-loja
```

```powershell
prumo configure claude-code
```

Troque `claude-code` por `codex`, `antigravity` ou `chatgpt`. Para ver antes o que será gravado, acrescente `--dry-run`. Arquivos existentes são mesclados e copiados para `.prumo-backups/`.

## 3. Diga como verificar

Crie `prumo.checks.json` na raiz do projeto. Cada item roda com o Node.js, sem shell:

```json
[
  { "id": "test", "kind": "test", "args": ["--test"] },
  {
    "id": "types",
    "kind": "typecheck",
    "args": ["node_modules/typescript/bin/tsc", "--noEmit"]
  }
]
```

Sem esse arquivo o Prumo ainda funciona, mas só pode conferir se os arquivos foram entregues.

## 4. Faça o primeiro pedido

No Claude Code:

```text
/prumo-build Mostrar "Esgotado" quando o estoque for zero
```

O agente planeja, implementa e valida. Ele revisa os scripts antes de executá-los com a sua autorização no ambiente. Para investigar uma falha, use `/prumo-debug`. Para simplificar preservando o comportamento, use `/prumo-refator`.

Para revisar e concluir uma entrega, inclusive sem plano anterior, envie

```text
/prumo-finish
```

## 5. Acompanhe

```powershell
prumo dashboard
```

Abra o endereço mostrado. A visão geral diz qual é o próximo passo e o que está pendente.

## Parar e voltar depois

Reabra a mesma pasta com o mesmo estado em `.prumo/` e peça ao agente para continuar com o comando original. Em caso de queda, confirme que a execução antiga parou. O agente pode retomar com uma nova reserva sem repetir as tarefas comprovadas.

Mudanças pequenas usam uma tarefa com o principal.
