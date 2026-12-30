<#
.SYNOPSIS
Remove o atalho e o PATH do Prumo e, com -ProjectRoot, a integracao de um projeto.
#>
[CmdletBinding()]
param(
    [string]$ProjectRoot,
    [switch]$RemoveMemory,
    [switch]$KeepLaunchers,
    [switch]$DryRun
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Write-Host "Prumo Orchestrator - desinstalacao" -ForegroundColor Cyan

# The project goes first: it needs the CLI, and a failure here must not leave a half removal.
if ($ProjectRoot) {
    $arguments = @("unconfigure", "--root", $ProjectRoot)
    if ($RemoveMemory) { $arguments += "--remove-memory" }
    if ($DryRun) { $arguments += "--dry-run" }
    Write-InstallResult (Invoke-Prumo $arguments)
}

if (-not $KeepLaunchers) {
    $bin = Get-Launcher
    foreach ($name in @("prumo.cmd", "prumo.ps1")) {
        $file = Join-Path $bin $name
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { continue }
        if ($DryRun) {
            Write-Host "  [simulacao] remover $file" -ForegroundColor Yellow
        } else {
            Remove-Item -LiteralPath $file
            Write-Host "  [removido] $file"
        }
    }
    if ((-not $DryRun) -and (Test-Path -LiteralPath $bin) -and -not (Get-ChildItem -LiteralPath $bin -Force)) {
        Remove-Item -LiteralPath $bin
    }
    if (Test-InUserPath $bin) {
        if ($DryRun) {
            Write-Host "  [simulacao] retirar $bin do PATH do usuario" -ForegroundColor Yellow
        } else {
            $rest = @((Get-UserPath).Split(';') | Where-Object { $_.Trim().TrimEnd('\') -ine $bin.TrimEnd('\') })
            Set-UserPath ($rest -join ';')
            Write-Host "  [removido] $bin do PATH do usuario"
        }
    }
    Write-Host "Para concluir, apague a pasta $RepoRoot quando quiser."
}
