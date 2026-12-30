<#
.SYNOPSIS
Recompila o Prumo depois de atualizar o codigo-fonte.
#>
[CmdletBinding()]
param(
    [switch]$InstallDependencies,
    [switch]$SkipDashboard,
    [switch]$SkipDoctor,
    [string]$ProjectRoot
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

if (-not $FromSource) {
    throw "Esta copia veio de um pacote pronto. Extraia a nova versao em outra pasta, execute scripts\install.ps1 nela e rode configure-project.ps1 de novo em cada projeto."
}
$pnpm = Test-Pnpm
if (-not $pnpm.ok) { throw "pnpm: $($pnpm.detail)" }
$steps = @()
if ($InstallDependencies) { $steps += , @("install", "--frozen-lockfile", "--ignore-scripts") }
$steps += , @("build:core")
if (-not $SkipDashboard) { $steps += , @("build:dashboard") }

Push-Location -LiteralPath $RepoRoot
try {
    foreach ($step in $steps) {
        Write-Host "pnpm $($step -join ' ')" -ForegroundColor Cyan
        & $pnpm.path @step
        if ($LASTEXITCODE -ne 0) { throw "pnpm $($step[0]) falhou com codigo $LASTEXITCODE" }
    }
} finally { Pop-Location }

if (-not $SkipDoctor) {
    $extra = @{}
    if ($ProjectRoot) { $extra.ProjectRoot = $ProjectRoot }
    & (Join-Path $PSScriptRoot "doctor.ps1") @extra
    exit $LASTEXITCODE
}
