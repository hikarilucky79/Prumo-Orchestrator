<#
.SYNOPSIS
Conecta um projeto a um ambiente. Atalho para: prumo configure.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ProjectRoot,
    [ValidateSet("codex", "claude-code", "antigravity", "chatgpt", "mcp", "all")]
    [string]$Platform = "codex",
    [switch]$Force,
    [switch]$DryRun
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

$arguments = @("configure", $Platform, "--root", $ProjectRoot)
if ($Force) { $arguments += "--force" }
if ($DryRun) { $arguments += "--dry-run" }
Write-InstallResult (Invoke-Prumo $arguments)
