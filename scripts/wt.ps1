<#
.SYNOPSIS
Multi-agent git worktree helper for Election Night 29N.

.DESCRIPTION
Manages one isolated git worktree + branch (`task/<ID>`) per Kanvas task and merges
completed tasks atomically into `dev` and pushes to `origin/dev` for real-time updates.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts/wt.ps1 start DG-03
powershell -ExecutionPolicy Bypass -File scripts/wt.ps1 merge DG-03
powershell -ExecutionPolicy Bypass -File scripts/wt.ps1 list
powershell -ExecutionPolicy Bypass -File scripts/wt.ps1 clean DG-03
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet("start", "merge", "list", "clean")]
    [string]$Action,

    [Parameter(Position = 1)]
    [string]$TaskId,

    [switch]$NoPush,
    [switch]$Force
)

$ErrorActionPreference = "Stop"

function Invoke-Git {
    param(
        [string]$RepoPath,
        [string[]]$GitArgs
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & git -C $RepoPath @GitArgs 2>&1
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($exitCode -ne 0) {
        $msg = ($output | Out-String).Trim()
        throw "git -C `"$RepoPath`" $($GitArgs -join ' ') failed (exit $exitCode): $msg"
    }
    return ($output | Out-String).Trim()
}

function Get-RepoInfo {
    $commonDirRaw = Invoke-Git -RepoPath $PSScriptRoot -GitArgs @("rev-parse", "--git-common-dir")
    if (-not [System.IO.Path]::IsPathRooted($commonDirRaw)) {
        $commonDir = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot $commonDirRaw))
    } else {
        $commonDir = [System.IO.Path]::GetFullPath($commonDirRaw)
    }
    $mainRoot = Split-Path -Parent $commonDir
    $wtBase = Join-Path (Split-Path -Parent $mainRoot) "e29n-wt"
    return @{
        CommonDir = $commonDir
        MainRoot  = $mainRoot
        WtBase    = $wtBase
        BoardPath = (Join-Path $mainRoot "kanvas.json").Replace("\", "/")
    }
}

function Assert-TaskId {
    param([string]$Id)
    if ([string]::IsNullOrWhiteSpace($Id) -or $Id -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*$') {
        throw "Invalid or missing TaskId '$Id'. Example: DG-03"
    }
}

function Acquire-MergeLock {
    param([string]$CommonDir, [int]$TimeoutSeconds = 45)
    $lockPath = Join-Path $CommonDir "wt-merge.lock"
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

    while ($true) {
        try {
            $fs = [System.IO.File]::Open(
                $lockPath,
                [System.IO.FileMode]::CreateNew,
                [System.IO.FileAccess]::Write,
                [System.IO.FileShare]::None
            )
            $info = "pid=$PID at=$((Get-Date).ToUniversalTime().ToString('o'))"
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($info)
            $fs.Write($bytes, 0, $bytes.Length)
            $fs.Close()
            return $lockPath
        } catch [System.IO.IOException] {
            # Remove stale lock older than 5 minutes
            if (Test-Path $lockPath) {
                $age = (Get-Date) - (Get-Item $lockPath).LastWriteTime
                if ($age.TotalMinutes -gt 5) {
                    Remove-Item -Force $lockPath -ErrorAction SilentlyContinue
                    continue
                }
            }
            if ((Get-Date) -gt $deadline) {
                throw "Timed out waiting for merge lock ($lockPath). Another agent may still be merging."
            }
            Start-Sleep -Milliseconds 300
        }
    }
}

$repo = Get-RepoInfo

switch ($Action) {
    "list" {
        Write-Host (Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("worktree", "list"))
    }

    "start" {
        Assert-TaskId $TaskId
        $branch = "task/$TaskId"
        $wtPath = Join-Path $repo.WtBase $TaskId

        if (Test-Path $wtPath) {
            Write-Host "Worktree already exists: $wtPath"
            Write-Host "Branch: $branch"
            Write-Host "Kanvas: python `"$($repo.MainRoot)/.agents/skills/kanvas/kanvas.py`" -b `"$($repo.BoardPath)`" status"
            exit 0
        }

        if (-not (Test-Path $repo.WtBase)) {
            New-Item -ItemType Directory -Path $repo.WtBase -Force | Out-Null
        }

        # Best-effort fetch of origin/dev so new tasks start from latest dev
        try {
            & git -C $repo.MainRoot fetch origin dev 2>$null | Out-Null
        } catch {
            # Offline or remote unreachable; proceed from local dev
        }

        $branchExists = $false
        & git -C $repo.MainRoot show-ref --verify --quiet "refs/heads/$branch"
        if ($LASTEXITCODE -eq 0) {
            $branchExists = $true
        }

        if ($branchExists) {
            Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("worktree", "add", $wtPath, $branch) | Out-Null
        } else {
            Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("worktree", "add", $wtPath, "-b", $branch, "dev") | Out-Null
        }

        # Copy local env file if present in root (never tracked)
        $rootEnv = Join-Path $repo.MainRoot ".env.local"
        $wtEnv = Join-Path $wtPath ".env.local"
        if ((Test-Path $rootEnv) -and -not (Test-Path $wtEnv)) {
            Copy-Item $rootEnv $wtEnv
        }

        Write-Host "Created worktree: $wtPath"
        Write-Host "Branch:           $branch"
        Write-Host "Kanvas command:   python `"$($repo.MainRoot)/.agents/skills/kanvas/kanvas.py`" -b `"$($repo.BoardPath)`" status"
    }

    "merge" {
        Assert-TaskId $TaskId
        $branch = "task/$TaskId"
        $wtPath = Join-Path $repo.WtBase $TaskId

        if (-not (Test-Path $wtPath)) {
            throw "Worktree not found at $wtPath"
        }

        $dirty = Invoke-Git -RepoPath $wtPath -GitArgs @("status", "--porcelain")
        if (-not [string]::IsNullOrWhiteSpace($dirty)) {
            throw "Worktree $wtPath has uncommitted changes. Commit or stash everything before merging:`n$dirty"
        }

        $lockPath = Acquire-MergeLock -CommonDir $repo.CommonDir
        try {
            $currentMainBranch = Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("rev-parse", "--abbrev-ref", "HEAD")
            if ($currentMainBranch -ne "dev") {
                throw "Main checkout ($($repo.MainRoot)) is on '$currentMainBranch', expected 'dev'. Switch it back to 'dev' before merging."
            }

            if (-not $NoPush) {
                try {
                    Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("fetch", "origin", "dev") | Out-Null
                    $behind = Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("rev-list", "--count", "dev..origin/dev")
                    if ([int]$behind -gt 0) {
                        Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("merge", "--ff-only", "origin/dev") | Out-Null
                    }
                } catch {
                    throw "Failed to sync local dev with origin/dev before merge: $_"
                }
            }

            try {
                Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("merge", "--no-ff", $branch, "-m", "Merge $branch into dev") | Out-Null
            } catch {
                & git -C $repo.MainRoot merge --abort 2>$null | Out-Null
                throw "Merge conflict merging $branch into dev. Run `git -C `"$wtPath`" rebase dev`, resolve conflicts, re-run tests, and retry `wt.ps1 merge $TaskId`."
            }

            if (-not $NoPush) {
                Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("push", "origin", "dev") | Out-Null
            }

            # Clean up worktree and merged branch
            $removeArgs = @("worktree", "remove", $wtPath)
            if ($Force) { $removeArgs = @("worktree", "remove", "--force", $wtPath) }
            Invoke-Git -RepoPath $repo.MainRoot -GitArgs $removeArgs | Out-Null
            Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("branch", "-d", $branch) | Out-Null

            Write-Host "Merged $branch into dev, pushed to origin/dev, and cleaned up $wtPath."
        } finally {
            Remove-Item -Force $lockPath -ErrorAction SilentlyContinue
        }
    }

    "clean" {
        Assert-TaskId $TaskId
        $branch = "task/$TaskId"
        $wtPath = Join-Path $repo.WtBase $TaskId

        if (Test-Path $wtPath) {
            $removeArgs = @("worktree", "remove", $wtPath)
            if ($Force) { $removeArgs = @("worktree", "remove", "--force", $wtPath) }
            Invoke-Git -RepoPath $repo.MainRoot -GitArgs $removeArgs | Out-Null
            Write-Host "Removed worktree: $wtPath"
        }

        & git -C $repo.MainRoot show-ref --verify --quiet "refs/heads/$branch"
        if ($LASTEXITCODE -eq 0) {
            $flag = if ($Force) { "-D" } else { "-d" }
            Invoke-Git -RepoPath $repo.MainRoot -GitArgs @("branch", $flag, $branch) | Out-Null
            Write-Host "Deleted branch: $branch"
        }
    }
}
