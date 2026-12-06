$ErrorActionPreference = 'Stop'
$taskRepository = Split-Path -Parent $PSScriptRoot
$taskRuntime = Join-Path $env:ProgramFiles 'nodejs\node.exe'
$taskDiagnostics = Join-Path $taskRepository 'data\diagnostics'
[void][IO.Directory]::CreateDirectory($taskDiagnostics)
Set-Location -LiteralPath $taskRepository
$stdout = Join-Path $taskDiagnostics 'hogwarts-discord-task.stdout.log'
$stderr = Join-Path $taskDiagnostics 'hogwarts-discord-task.stderr.log'
$workerLock = Join-Path $taskRepository 'data\discord-gateway\worker.lock'

function Write-ReaderDiagnostic([string]$message) {
    Add-Content -LiteralPath $stderr -Value ('{0:o} {1}' -f [DateTime]::UtcNow, $message) -ErrorAction Stop
}

function Test-ExistingReader {
    try { $item = Get-Item -LiteralPath $workerLock -Force -ErrorAction Stop }
    catch [System.Management.Automation.ItemNotFoundException] { return $false }
    if ($item.PSIsContainer -or $item.Length -gt 4096 -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Reader lock cannot be verified.'
    }
    $lease = Get-Content -LiteralPath $workerLock -Raw | ConvertFrom-Json
    if (($lease.pid -isnot [int] -and $lease.pid -isnot [long]) -or $lease.pid -lt 1 -or $lease.pid -gt [int]::MaxValue) {
        throw 'Reader lock PID cannot be verified.'
    }
    try {
        [Diagnostics.Process]::GetProcessById([int]$lease.pid).Dispose()
        return $true
    } catch [ArgumentException] { return $false }
}

function Test-HubReady {
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/hogwarts' -UseBasicParsing -TimeoutSec 2 -MaximumRedirection 0
        return $response.StatusCode -eq 200
    } catch { return $false }
}

function Wait-ForRetry([int]$seconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($seconds)
    do {
        if (Test-ExistingReader) { return $false }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    return $true
}

# The scheduled reader loads local overrides but never enables the outbound delivery pump.
$env:BEJ_HUB_LIVE_DISCORD = '0'
$backoff = @(5, 15, 30, 60)
$safeDiagnostics = @(
    'Read-only Discord connection interrupted; inspect connectivity in the local office.',
    'Hogwarts Discord Gateway shard disconnected. Waiting for automatic reconnect.',
    'Hogwarts Discord Gateway did not recover. Requesting a supervised restart.',
    'Hogwarts Discord reader encountered an unhandled rejection.',
    'Hogwarts Discord reader encountered an uncaught exception.',
    'Hogwarts Discord interaction failed. Review the local office.',
    'Reader shutdown timed out. Inspect its gateway lock before restarting.',
    'Reader shutdown was not confirmed. Inspect its gateway lock before restarting.'
)
try {
    if (Test-ExistingReader) { exit 0 }
    if (-not (Test-Path -LiteralPath $taskRuntime -PathType Leaf)) {
        Write-ReaderDiagnostic 'The reviewed Node runtime is unavailable.'
        exit 1
    }
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    while (-not (Test-HubReady)) {
        if (Test-ExistingReader) { exit 0 }
        if ([DateTime]::UtcNow -ge $deadline) {
            Write-ReaderDiagnostic 'Hub did not become ready on port 3000 before reader startup.'
            exit 1
        }
        Start-Sleep -Milliseconds 500
    }

    for ($attempt = 0; $attempt -le $backoff.Count; $attempt++) {
        if (Test-ExistingReader) { exit 0 }
        # Only fixed lifecycle strings reach the logs. The Node lease remains authoritative.
        $ErrorActionPreference = 'Continue'
        try {
            & $taskRuntime --env-file-if-exists=.env --env-file-if-exists=.env.local --experimental-sqlite --import tsx scripts/hogwarts-discord.ts run --connect 2>&1 | ForEach-Object {
                $line = ([string]$_).Trim()
                if ($line -ceq 'Read-only Hogwarts Discord reader connected.') {
                    Add-Content -LiteralPath $stdout -Value $line -ErrorAction Stop
                } elseif ($line -cin $safeDiagnostics) {
                    Write-ReaderDiagnostic $line
                } elseif ($line -match '^Discord setup was not confirmed(?: \(HTTP ([1-5][0-9]{2})\))?\.') {
                    if ($Matches[1]) { Write-ReaderDiagnostic "Discord reader setup failed (HTTP $($Matches[1]))." }
                    else { Write-ReaderDiagnostic 'Discord reader setup failed. Check the local setup guide.' }
                }
            }
            $exitCode = $LASTEXITCODE
        } finally { $ErrorActionPreference = 'Stop' }
        if ($exitCode -eq 0) { exit 0 }
        Write-ReaderDiagnostic "Discord reader exited with code $exitCode."
        if ($attempt -eq $backoff.Count) { exit $exitCode }
        if (-not (Wait-ForRetry $backoff[$attempt])) { exit 0 }
    }
} catch {
    Write-ReaderDiagnostic 'Discord reader supervisor stopped because startup or singleton state could not be verified.'
    exit 1
}
