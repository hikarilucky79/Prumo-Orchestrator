Set-StrictMode -Version Latest

$script:RepoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$script:CliEntry = Join-Path $RepoRoot "dist\apps\cli\index.js"
# The release archive has no sources: dependencies and build come ready.
$script:FromSource = Test-Path -LiteralPath (Join-Path $RepoRoot "tsconfig.json") -PathType Leaf

function Get-ToolPath([string]$Name) {
    $cmd = Get-Command -Name $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -ne $cmd) { return $cmd.Source }
    return $null
}

function Get-ToolVersion([string]$Path, [string]$Argument) {
    $raw = & $Path $Argument 2>$null | Select-Object -First 1
    if ($raw -match '(\d+)\.(\d+)\.(\d+)') {
        return New-Object Version ([int]$Matches[1]), ([int]$Matches[2]), ([int]$Matches[3])
    }
    return $null
}

function Test-Node {
    $path = Get-ToolPath "node"
    $ver = if ($path) { Get-ToolVersion $path "-v" } else { $null }
    $ok = $null -ne $ver -and (($ver.Major -eq 24 -and $ver.Minor -ge 12) -or $ver.Major -eq 26)
    $detail = if ($ok) { "$ver" } elseif ($ver) { "$ver nao e suportado. Instale Node.js 24.12+ (linha 24) ou 26: https://nodejs.org" } else { "nao encontrado. Instale Node.js 24.12+ (linha 24) ou 26: https://nodejs.org" }
    return [PSCustomObject]@{ name = "node"; ok = $ok; path = $path; detail = $detail }
}

function Test-Pnpm {
    $path = Get-ToolPath "pnpm"
    $ver = if ($path) { Get-ToolVersion $path "--version" } else { $null }
    $ok = $null -ne $ver -and $ver.Major -ge 10
    $detail = if ($ok) { "$ver" } elseif ($ver) { "$ver e antigo. Instale com: npm install -g pnpm@10.33.0" } else { "nao encontrado. Instale com: npm install -g pnpm@10.33.0" }
    return [PSCustomObject]@{ name = "pnpm"; ok = $ok; path = $path; detail = $detail }
}

function Write-Check($Check, [string]$Failure = "FALHA") {
    if ($Check.ok) {
        Write-Host ("  [OK] {0}: {1}" -f $Check.name, $Check.detail) -ForegroundColor Green
    } else {
        $color = if ($Failure -eq "FALHA") { "Red" } else { "Yellow" }
        Write-Host ("  [{0}] {1}: {2}" -f $Failure, $Check.name, $Check.detail) -ForegroundColor $color
    }
}

# Runs the CLI with UTF-8 output, so paths with accents survive PowerShell 5.1.
function Invoke-Prumo([string[]]$Arguments) {
    if (-not (Test-Path -LiteralPath $script:CliEntry -PathType Leaf)) {
        throw "Prumo ainda nao foi instalado. Execute scripts\install.ps1."
    }
    $node = Test-Node
    if (-not $node.ok) { throw "node: $($node.detail)" }
    $previous = [Console]::OutputEncoding
    try {
        [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
        $out = & $node.path $script:CliEntry @Arguments
        if ($LASTEXITCODE -ne 0) { throw "prumo $($Arguments[0]) falhou com codigo $LASTEXITCODE" }
        return ($out -join "`n") | ConvertFrom-Json
    } finally {
        [Console]::OutputEncoding = $previous
    }
}

function Write-InstallResult($Result) {
    $labels = @{
        created = "criado"; updated = "atualizado"; unchanged = "sem mudanca"; kept = "mantido"
        review = "revisar"; removed = "removido"; missing = "ausente"
    }
    Write-Host "Projeto: $($Result.root)"
    if ($Result.dryRun) { Write-Host "Simulacao: nenhum arquivo foi alterado." -ForegroundColor Yellow }
    foreach ($f in $Result.files) {
        if ($f.action -eq "missing") { continue }
        $detail = if ($f.PSObject.Properties["detail"]) { " - $($f.detail)" } else { "" }
        $color = if (@("review", "kept") -contains $f.action) { "Yellow" } else { "Gray" }
        Write-Host ("  [{0}] {1}{2}" -f $labels[$f.action], $f.path, $detail) -ForegroundColor $color
    }
    if ($Result.backup) { Write-Host "Copia de seguranca: $($Result.backup)" }
    foreach ($n in $Result.notes) { Write-Host "  - $n" }
}

function Get-Launcher { return Join-Path $script:RepoRoot "bin" }

# Reads and writes the raw value: [Environment]::GetEnvironmentVariable would expand
# entries such as %USERPROFILE% and save them expanded.
# PRUMO_PATH_KEY lets the tests use a throwaway key instead of the real one.
function Get-UserPathKey {
    if ($env:PRUMO_PATH_KEY) { return $env:PRUMO_PATH_KEY }
    return "Environment"
}

function Get-UserPath {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey((Get-UserPathKey))
    if ($null -eq $key) { return "" }
    try {
        return [string]$key.GetValue("Path", "", [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    } finally { $key.Close() }
}

function Set-UserPath([string]$Value) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey((Get-UserPathKey))
    try {
        $kind = if (@($key.GetValueNames()) -contains "Path") { $key.GetValueKind("Path") } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }
        $key.SetValue("Path", $Value, $kind)
    } finally { $key.Close() }
    if (-not $env:PRUMO_PATH_KEY) {
        # Removing a variable that does not exist only tells other programs to reload.
        [Environment]::SetEnvironmentVariable("PRUMO_REFRESH", $null, "User")
    }
}

function Test-InUserPath([string]$Dir) {
    foreach ($part in (Get-UserPath).Split(';')) {
        if ($part.Trim().TrimEnd('\') -ieq $Dir.TrimEnd('\')) { return $true }
    }
    return $false
}
