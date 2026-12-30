# Instalar no Windows

## Requisitos

- Windows 10 ou 11 com Windows PowerShell 5.1 (já incluso).
- [Node.js](https://nodejs.org) 24.12 ou mais novo da linha 24, ou 26.
- Somente para instalar do código-fonte: pnpm 10.33 (`npm install -g pnpm@10.33.0`).
- Git é opcional. Só `prumo worktree` precisa dele.

## Pelo pacote

1. Confira o arquivo. O resultado deve ser igual ao conteúdo do `.sha256`:

   ```powershell
   (Get-FileHash .\prumo-orchestrator-0.2.0.zip).Hash
   ```

2. Extraia para uma pasta definitiva, por exemplo `C:\Ferramentas`. O atalho aponta para ela.
3. Dentro da pasta extraída:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -AddToUserPath
   ```

O pacote já traz as dependências. Nada é baixado.

## Pelo código-fonte

O mesmo comando instala as versões travadas no `pnpm-lock.yaml`, sem rodar scripts de pacotes, e compila.

## O que o instalador muda

| Item                  | Quando                  |
| --------------------- | ----------------------- |
| `bin\prumo.cmd`       | Sempre, dentro da pasta |
| `PATH` do seu usuário | Só com `-AddToUserPath` |

Ele não pede administrador e não altera Codex, Claude Code ou Antigravity. Para ver as ações sem executar, use `-DryRun`.

## Conferir

```powershell
powershell -ExecutionPolicy Bypass -File scripts\doctor.ps1
```

Com `-ProjectRoot C:\projetos\minha-loja` ele também mostra o que está configurado no projeto.

## Atualizar

- **Pacote:** extraia a versão nova em outra pasta, rode `install.ps1 -AddToUserPath` nela e repita `prumo configure` em cada projeto. O comando troca os caminhos antigos.
- **Código-fonte:** atualize os arquivos e rode `scripts\update.ps1 -InstallDependencies`.

O estado de projetos da versão 0.1.0 é migrado no primeiro uso. O banco original fica em `.prumo\state.v1.sqlite`.

## Desinstalar

Primeiro desfaça a conexão de cada projeto:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\uninstall.ps1 -ProjectRoot C:\projetos\minha-loja -KeepLaunchers
```

Depois remova o atalho e o `PATH`, e apague a pasta:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\uninstall.ps1
```

A memória do projeto em `.prumo\` é preservada. Acrescente `-RemoveMemory` ao primeiro comando para apagá-la; uma cópia vai para `.prumo-backups\`.
