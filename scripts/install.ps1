<#
.SYNOPSIS
Instala o Prumo nesta pasta. Nao altera o PATH sem -AddToUserPath.
#>
[CmdletBinding()]
param(
    [switch]$SkipInstall,
    [switch]$SkipBuild,
    [switch]$AddToUserPath,
    [switch]$DryRun
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Write-Host "Prumo Orchestrator - instalacao" -ForegroundColor Cyan
$node = Test-Node
Write-Check $node
if (-not $node.ok) { throw "node: $($node.detail)" }

function Invoke-Pnpm([string]$Title, [string[]]$Arguments) {
    if ($DryRun) {
        Write-Host "  [simulacao] pnpm $($Arguments -join ' ')" -ForegroundColor Yellow
        return
    }
    Write-Host $Title -ForegroundColor Cyan
    & $pnpm.path @Arguments
    if ($LASTEXITCODE -ne 0) { throw "pnpm $($Arguments[0]) falhou com codigo $LASTEXITCODE" }
}

if ($FromSource -and -not ($SkipInstall -and $SkipBuild)) {
    $pnpm = Test-Pnpm
    Write-Check $pnpm
    if (-not $pnpm.ok) { throw "pnpm: $($pnpm.detail)" }
    Push-Location -LiteralPath $RepoRoot
    try {
        if (-not $SkipInstall) { Invoke-Pnpm "Instalando dependencias..." @("install", "--frozen-lockfile", "--ignore-scripts") }
        if (-not $SkipBuild) { Invoke-Pnpm "Compilando..." @("build") }
    } finally { Pop-Location }
}

$bin = Get-Launcher
if ($DryRun) {
    Write-Host "  [simulacao] criar $bin\prumo.cmd" -ForegroundColor Yellow
} else {
    New-Item -ItemType Directory -Path $bin -Force | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $bin "prumo.cmd"), "@echo off`r`nnode `"%~dp0..\dist\apps\cli\index.js`" %*`r`n")
    # 0.1.x also wrote a .ps1, which PowerShell prefers and blocks under its default policy.
    $old = Join-Path $bin "prumo.ps1"
    if (Test-Path -LiteralPath $old -PathType Leaf) { Remove-Item -LiteralPath $old }
    $version = & (Join-Path $bin "prumo.cmd") --version
    if ($LASTEXITCODE -ne 0) { throw "A CLI instalada nao respondeu." }
    Write-Host "  [OK] prumo $version em $bin" -ForegroundColor Green
}

if (-not $AddToUserPath) {
    Write-Host "O PATH nao foi alterado. Use -AddToUserPath para chamar 'prumo' de qualquer pasta."
} elseif (Test-InUserPath $bin) {
    Write-Host "O PATH do usuario ja contem $bin"
} elseif ($DryRun) {
    Write-Host "  [simulacao] adicionar $bin ao PATH do usuario" -ForegroundColor Yellow
} else {
    $current = Get-UserPath
    $new = if ($current.Trim()) { $current.TrimEnd(';') + ";" + $bin } else { $bin }
    Set-UserPath $new
    Write-Host "  [OK] $bin adicionado ao PATH do usuario. Abra um novo terminal." -ForegroundColor Green
}
