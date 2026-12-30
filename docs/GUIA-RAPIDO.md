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
prumo init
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

O agente analisa, planeja, implementa e entrega. Quando ele pedir as verificações, revise `prumo.checks.json` e rode no terminal:

```powershell
prumo check --trust
```

Para revisar e concluir:

```text
/prumo-finish
```

## 5. Acompanhe

```powershell
prumo dashboard
```

Abra o endereço mostrado. A visão geral diz qual é o próximo passo e o que está pendente.

## Parar e voltar depois

Feche o terminal quando quiser. Na próxima conversa, peça ao agente para chamar `prumo_status` e seguir o campo `next`. Se ele foi interrompido no meio de uma tarefa, rode antes `prumo resume`.

## Pedido pequeno?

Para trocar um texto ou uma cor, peça direto ao agente, sem Prumo. O plano compensa quando há várias etapas, risco de regressão ou chance de a conversa ser interrompida.
