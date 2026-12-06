param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
$hubRoot = Split-Path -Parent $PSScriptRoot
$secretaryRoot = Join-Path (Split-Path -Parent $hubRoot) 'Bej-Secretary'
$diagnostics = Join-Path $hubRoot 'data\diagnostics'

function Test-LoopbackListener($port) {
    $listeners = @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object { $_.Port -eq $port })
    if ($listeners | Where-Object { $_.Address.ToString() -ne '127.0.0.1' }) {
        throw "Port $port has a non-loopback listener."
    }
    return $listeners.Count -gt 0
}

function Start-LocalService($name, $port, $root, $executable, $arguments, $required, $logging = @{}) {
    foreach ($path in @($executable) + $required) {
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "$name requires $path" }
    }
    if (Test-LoopbackListener $port) { return "$name already listening on 127.0.0.1:$port" }
    if ($CheckOnly) { return "$name is ready to start on 127.0.0.1:$port" }

    $child = Start-Process -FilePath $executable -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru @logging
    $deadline = [DateTime]::UtcNow.AddSeconds(20)
    do {
        $child.Refresh()
        if ($child.HasExited) { throw "$name exited before binding port $port (exit $($child.ExitCode))." }
        if (Test-LoopbackListener $port) { return "$name listening on 127.0.0.1:$port" }
        Start-Sleep -Milliseconds 250
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "$name has not bound port $port. Check its startup logs."
}

function Wait-HubReady {
    $deadline = [DateTime]::UtcNow.AddSeconds(20)
    do {
        try {
            $response = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/hogwarts' -UseBasicParsing -TimeoutSec 2 -MaximumRedirection 0
            if ($response.StatusCode -eq 200) { return }
        } catch { }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'Hub did not return HTTP 200 before Discord reader startup.'
}

function Start-HogwartsReader {
    $name = 'BejHub-HogwartsReadonly'
    $task = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction Stop
    $wrapper = Join-Path $PSScriptRoot 'hogwarts-discord-service.ps1'
    $powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $arguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $wrapper + '"'
    $owner = $task.Principal.UserId
    if ($owner -notmatch '^S-\d-') {
        $owner = ([Security.Principal.NTAccount]$owner).Translate([Security.Principal.SecurityIdentifier]).Value
    }
    if ($owner -ne [Security.Principal.WindowsIdentity]::GetCurrent().User.Value -or
        $task.Principal.RunLevel -ne 'Limited' -or $task.Principal.LogonType -ne 'Interactive' -or
        $task.Settings.MultipleInstances -ne 'IgnoreNew' -or $task.Actions.Count -ne 1 -or
        $task.Actions[0].Execute -ne $powershell -or $task.Actions[0].Arguments -ne $arguments -or
        $task.Actions[0].WorkingDirectory -ne $hubRoot -or !(Test-Path -LiteralPath $wrapper -PathType Leaf)) {
        throw 'The installed Hogwarts Discord task differs from the reviewed configuration.'
    }
    if ($task.State -in 'Running', 'Queued') { return "Hogwarts Discord reader task is $($task.State)." }
    if ($task.State -ne 'Ready') { throw "Hogwarts Discord reader task is $($task.State)." }
    if ($CheckOnly) { return 'Hogwarts Discord reader task is ready to start after Hub readiness.' }
    Start-ScheduledTask -TaskName $name -TaskPath '\'
    return 'Hogwarts Discord reader task start requested.'
}

$mutex = [System.Threading.Mutex]::new($false, 'Local\Bej-Hub-Startup')
$held = $false
$failures = 0
try {
    try { $held = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $held = $true }
    if (!$held) { Write-Output 'A Bej startup attempt is already in progress.'; return }

    try {
        $python = Join-Path $secretaryRoot '.bej-local\venv\Scripts\pythonw.exe'
        $server = Join-Path $secretaryRoot 'bej-companion\server.py'
        $ui = Join-Path $secretaryRoot 'dist-bej\bej.html'
        Start-LocalService 'Bej Secretary' 8766 $secretaryRoot $python @(('"' + $server + '"'), '--no-open') @($server, $ui)
    } catch { $failures++; Write-Warning $_.Exception.Message }

    try {
        $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
        $next = 'node_modules/next/dist/bin/next'
        $logging = @{}
        if (!$CheckOnly) {
            New-Item -ItemType Directory -Path $diagnostics -Force | Out-Null
            $logging.RedirectStandardOutput = Join-Path $diagnostics 'bej-hub-startup.stdout.log'
            $logging.RedirectStandardError = Join-Path $diagnostics 'bej-hub-startup.stderr.log'
        }
        Start-LocalService 'Bej Hub' 3000 $hubRoot $node @('--experimental-sqlite', $next, 'start', '--hostname', '127.0.0.1', '--port', '3000') @((Join-Path $hubRoot $next), (Join-Path $hubRoot '.next\BUILD_ID')) $logging
        if (!$CheckOnly -or (Test-LoopbackListener 3000)) { Wait-HubReady }
        Start-HogwartsReader
    } catch { $failures++; Write-Warning $_.Exception.Message }
} finally {
    if ($held) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}

if ($failures) { exit 1 }
