<#
.SYNOPSIS
Confere se a instalacao esta pronta e, com -ProjectRoot, o que um projeto tem configurado.
#>
[CmdletBinding()]
param(
    [string]$ProjectRoot,
    [switch]$Json
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

$node = Test-Node
$checks = @($node)
if ($FromSource) { $checks += Test-Pnpm }

function Test-File([string]$Name, [string]$Relative) {
    $found = Test-Path -LiteralPath (Join-Path $RepoRoot $Relative) -PathType Leaf
    return [PSCustomObject]@{ name = $Name; ok = $found; path = $Relative; detail = $(if ($found) { "pronto" } else { "ausente; execute scripts\install.ps1" }) }
}
$checks += Test-File "cli" "dist\apps\cli\index.js"
$checks += Test-File "painel" "apps\dashboard\dist\index.html"

if ($node.ok -and (Test-Path -LiteralPath $CliEntry -PathType Leaf)) {
    # Starting the CLI also loads and validates the catalogs.
    $catalogs = [PSCustomObject]@{ name = "catalogos"; ok = $true; path = $null; detail = "" }
    try {
        $counts = foreach ($name in @("agents", "skills", "workflows")) {
            $list = Invoke-Prumo @($name, "--root", $RepoRoot)
            "{0} {1}" -f @($list).Count, $name
        }
        $catalogs.detail = $counts -join ", "
    } catch {
        $catalogs.ok = $false
        $catalogs.detail = $_.Exception.Message
    }
    $checks += $catalogs
}

$optional = foreach ($name in @("git", "codex", "claude")) {
    $path = Get-ToolPath $name
    [PSCustomObject]@{ name = $name; ok = ($null -ne $path); path = $path; detail = $(if ($path) { $path } else { "nao encontrado (opcional)" }) }
}

$project = $null
if ($ProjectRoot) {
    $full = if (Test-Path -LiteralPath $ProjectRoot -PathType Container) { (Resolve-Path -LiteralPath $ProjectRoot).Path } else { $null }
    $has = { param($rel) $null -ne $full -and (Test-Path -LiteralPath (Join-Path $full $rel) -PathType Leaf) }
    $project = [PSCustomObject]@{
        root           = $ProjectRoot
        exists         = ($null -ne $full)
        initialized    = (& $has ".prumo\state.sqlite")
        codexConfig    = (& $has ".codex\config.toml")
        claudeMcp      = (& $has ".mcp.json")
        antigravityDir = (& $has ".agents\rules\prumo.md")
        chatgptDir     = (& $has ".prumo-integration\chatgpt\mcp.json")
    }
}

$ok = -not (@($checks | Where-Object { -not $_.ok }).Count)
if ($Json) {
    [PSCustomObject]@{ ok = $ok; repoRoot = $RepoRoot; checks = @($checks); optional = @($optional); project = $project } | ConvertTo-Json -Depth 6
} else {
    Write-Host "Prumo Orchestrator - diagnostico" -ForegroundColor Cyan
    foreach ($c in $checks) { Write-Check $c }
    foreach ($c in $optional) { Write-Check $c "AVISO" }
    if ($null -ne $project) {
        Write-Host "Projeto: $($project.root)" -ForegroundColor Cyan
        if (-not $project.exists) {
            Write-Host "  [AVISO] pasta nao encontrada" -ForegroundColor Yellow
        } else {
            foreach ($p in @("initialized", "codexConfig", "claudeMcp", "antigravityDir", "chatgptDir")) {
                Write-Host ("  {0}: {1}" -f $p, $(if ($project.$p) { "sim" } else { "nao" }))
            }
        }
    }
}
if (-not $ok) { exit 1 }
exit 0
