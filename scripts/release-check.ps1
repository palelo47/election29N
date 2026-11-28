<#
.SYNOPSIS
Pre-release verification script before opening a `dev` -> `prod` Pull Request.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts/release-check.ps1
powershell -ExecutionPolicy Bypass -File scripts/release-check.ps1 -SkipBuild
#>
[CmdletBinding()]
param(
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

function Invoke-Step {
    param([string]$Label, [scriptblock]$Action)
    Write-Host "`n==> $Label" -ForegroundColor Cyan
    & $Action
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed: $Label (exit $LASTEXITCODE)"
    }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    & git fetch origin dev prod 2>&1 | Out-Null
    $ErrorActionPreference = $prevEap

    $aheadCount = (& git rev-list --count origin/prod..origin/dev).Trim()
    Write-Host "Commits en origin/dev por delante de origin/prod: $aheadCount"
    if ([int]$aheadCount -gt 0) {
        & git log origin/prod..origin/dev --oneline -n 20
    }

    if (-not $SkipBuild) {
        Invoke-Step "Typecheck" { npm run typecheck }
        Invoke-Step "Lint" { npm run lint }
        Invoke-Step "Prettier check" { npm run format:check }
        Invoke-Step "Unit tests" { npm test }
        Invoke-Step "Production build" { npm run build }
    }

    Write-Host "`nChecklist de release listo." -ForegroundColor Green
    Write-Host "Abre el PR dev -> prod con la plantilla de release:"
    Write-Host "  https://github.com/palelo47/election29N/compare/prod...dev?expand=1&template=release.md"
} finally {
    Pop-Location
}
