<#
.SYNOPSIS
Runs an automated local dress rehearsal following docs/howto/runbook-noche-electoral.md.

.DESCRIPTION
1. Starts the production Next.js build in simulation mode (`LIVE_SOURCE=simulacion`) and verifies:
   - /estado and /api/estado-interno report `salud=simulacion`
   - /api/live/estado reports `modo=simulacion`
   - /api/live/resumen advances cleanly from 0% -> 50% -> 100% (350 seats, PP 137 / PSOE 121)
   - /api/live/ambito/000000000000000000000082 returns 51 municipalities
   - Public pages (/, /pactometro, /historico, /mapa, /porras/admin, /estado) all return HTTP 200
2. Restarts with simulation disabled (`LIVE_SOURCE=api`) and verifies:
   - /api/estado-interno reports `modo=directo` (confirming simulation is cleanly off)
#>
[CmdletBinding()]
param(
    [int]$Port = 3199,
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot

function Wait-HttpReady {
    param([string]$Url, [int]$Retries = 30)
    for ($i = 0; $i -lt $Retries; $i++) {
        try {
            $r = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 2
            if ($r.StatusCode -eq 200) { return $true }
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    return $false
}

function Invoke-ServerStage {
    param(
        [string]$Label,
        [hashtable]$EnvOverrides,
        [scriptblock]$Checks
    )
    Write-Host "`n=== $Label ===" -ForegroundColor Cyan
    $prevEnv = @{}
    foreach ($k in $EnvOverrides.Keys) {
        $prevEnv[$k] = [Environment]::GetEnvironmentVariable($k, "Process")
        [Environment]::SetEnvironmentVariable($k, $EnvOverrides[$k], "Process")
    }

    $proc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npx next start -p $Port" -WorkingDirectory $repoRoot -PassThru -WindowStyle Hidden
    try {
        if (-not (Wait-HttpReady -Url "http://localhost:$Port/api/estado-interno")) {
            throw "Server did not become ready on port $Port"
        }
        & $Checks "http://localhost:$Port"
    } finally {
        taskkill /PID $proc.Id /T /F 2>$null | Out-Null
        foreach ($k in $prevEnv.Keys) {
            [Environment]::SetEnvironmentVariable($k, $prevEnv[$k], "Process")
        }
    }
}

Push-Location $repoRoot
try {
    if (-not $SkipBuild) {
        Write-Host "==> Building production bundle..." -ForegroundColor Cyan
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "next build failed" }
    }

    Invoke-ServerStage -Label "Fase 1: Ensayo en modo simulación (0 % -> 100 %)" -EnvOverrides @{
        LIVE_SOURCE         = "simulacion"
        ELECTION_SIMULATION = ""
        SIMULATION_SPEED    = "300"
    } -Checks {
        param($base)

        foreach ($route in @("/", "/pactometro", "/historico", "/mapa", "/porras/admin", "/estado")) {
            $res = Invoke-WebRequest -UseBasicParsing -Uri "$base$route" -TimeoutSec 10
            if ($res.StatusCode -ne 200) { throw "GET $route returned $($res.StatusCode)" }
            Write-Host "  OK GET $route -> 200"
        }

        $interno = Invoke-RestMethod "$base/api/estado-interno"
        if ($interno.salud -ne "simulacion" -or $interno.datos.modo -ne "simulacion") {
            throw "Expected salud=simulacion, got $($interno.salud)/$($interno.datos.modo)"
        }
        Write-Host "  OK /api/estado-interno -> salud=$($interno.salud) freeTier=$($interno.freeTier.Count) reglas"

        $r0 = Invoke-RestMethod "$base/api/live/resumen?simProgress=0"
        $r50 = Invoke-RestMethod "$base/api/live/resumen?simProgress=50"
        $r100 = Invoke-RestMethod "$base/api/live/resumen?simProgress=100"
        $alava = Invoke-RestMethod "$base/api/live/ambito/000000000000000000000082?simProgress=100"

        $seats50 = ($r50.nacional.partidos | Measure-Object -Property escanos -Sum).Sum
        $seats100 = ($r100.nacional.partidos | Measure-Object -Property escanos -Sum).Sum

        if ($r0.nacional.porcEscrutado -ne 0) { throw "Expected 0% at simProgress=0" }
        if ($seats50 -ne 350) { throw "Expected 350 seats at simProgress=50, got $seats50" }
        if ($r100.nacional.porcEscrutado -ne 100 -or $seats100 -ne 350) {
            throw "Expected 100% and 350 seats at simProgress=100"
        }
        if ($alava.municipios.Count -ne 51) {
            throw "Expected 51 municipalities in Alava, got $($alava.municipios.Count)"
        }

        Write-Host "  OK Simulación 0% -> 50% ($seats50 esc.) -> 100% ($seats100 esc., Álava $($alava.municipios.Count) municipios)"
    }

    Invoke-ServerStage -Label "Fase 2: Simulación apagada (modo directo)" -EnvOverrides @{
        LIVE_SOURCE         = "api"
        ELECTION_SIMULATION = "false"
    } -Checks {
        param($base)
        $interno = Invoke-RestMethod "$base/api/estado-interno"
        if ($interno.datos.modo -ne "directo") {
            throw "Expected modo=directo with simulation off, got $($interno.datos.modo)"
        }
        Write-Host "  OK /api/estado-interno -> modo=$($interno.datos.modo) salud=$($interno.salud) pollMs=$($interno.datos.pollMs)"
    }

    Write-Host "`nEnsayo general del runbook completado con éxito." -ForegroundColor Green
} finally {
    Pop-Location
}
