param(
    [switch]$Apply,
    [ValidateRange(0, 25)][int]$OutageSeconds = 0
)
$ErrorActionPreference = 'Stop'
$secretaryRoot = (Resolve-Path -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) '..\Bej-Secretary')).Path
$secretaryServer = Join-Path $secretaryRoot 'bej-companion\server.py'
$secretaryPidFile = Join-Path $secretaryRoot '.bej-local\runtime.pid'
$secretaryListener = Get-NetTCPConnection -State Listen -LocalPort 8766 -ErrorAction Stop
if (@($secretaryListener).Count -ne 1 -or $secretaryListener.LocalAddress -ne '127.0.0.1') {
    throw 'One verified loopback Secretary listener is required; nothing stopped.'
}
$secretaryRecordedId = [int](Get-Content -LiteralPath $secretaryPidFile -Raw)
$secretaryProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $secretaryRecordedId"
if ($secretaryListener.OwningProcess -ne $secretaryRecordedId -or
    $secretaryProcess.Name -notin @('python.exe', 'pythonw.exe') -or
    -not $secretaryProcess.CommandLine.Contains($secretaryServer)) {
    throw 'The recorded process does not match this Secretary checkout and port; nothing stopped.'
}
if (-not $Apply) {
    [pscustomobject]@{ Verified = $true; WouldRestart = $true; OutageSeconds = $OutageSeconds; Changed = $false }
    return
}
$secretaryLogDirectory = Join-Path $secretaryRoot '.bej-local\logs'
New-Item -ItemType Directory -Path $secretaryLogDirectory -Force | Out-Null
$secretaryShell = (Get-Command pwsh).Source
$secretaryStopAttempted = $false
try {
    $secretaryStopAttempted = $true
    & (Join-Path $secretaryRoot 'Stop-Bej.ps1')
    if ($OutageSeconds -gt 0) { Start-Sleep -Seconds $OutageSeconds }
} finally {
    # Stop and recovery are reviewed/executed together. No separate approval gap.
    if ($secretaryStopAttempted) {
        Wait-Process -Id $secretaryRecordedId -Timeout 10 -ErrorAction SilentlyContinue
        if (Get-Process -Id $secretaryRecordedId -ErrorAction SilentlyContinue) {
            throw 'Secretary exit is not confirmed. Inspect the original process; no duplicate launcher was started.'
        }
        if (Get-NetTCPConnection -State Listen -LocalPort 8766 -ErrorAction SilentlyContinue) {
            throw 'Another listener appeared during recovery; no duplicate launcher started.'
        }
        Start-Process -FilePath $secretaryShell -ArgumentList @('-NoProfile', '-File', (Join-Path $secretaryRoot 'Start-Bej.ps1'), '-NoBrowser') -WorkingDirectory $secretaryRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $secretaryLogDirectory 'hogwarts-service.stdout.log') -RedirectStandardError (Join-Path $secretaryLogDirectory 'hogwarts-service.stderr.log')
    }
}
for ($secretaryProbe = 0; $secretaryProbe -lt 40; $secretaryProbe++) {
    $secretaryReady = Get-NetTCPConnection -State Listen -LocalPort 8766 -ErrorAction SilentlyContinue
    if ($secretaryReady) {
        $secretaryNewId = [int](Get-Content -LiteralPath $secretaryPidFile -Raw)
        $secretaryNewProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $secretaryNewId"
        if (@($secretaryReady).Count -ne 1 -or $secretaryReady.LocalAddress -ne '127.0.0.1' -or $secretaryReady.OwningProcess -ne $secretaryNewId -or $secretaryNewProcess.Name -notin @('python.exe', 'pythonw.exe') -or -not $secretaryNewProcess.CommandLine.Contains($secretaryServer)) {
            throw 'The new listener does not match the approved Secretary checkout; inspect recovery manually.'
        }
        [pscustomobject]@{ Restarted = $true; LoopbackListening = $true; ReminderStateChangedByScript = $false }
        return
    }
    Start-Sleep -Milliseconds 250
}
throw 'Recovery was launched but is not yet listening. Inspect the private Secretary startup logs; do not rearm reminders.'
