$readerTaskName = 'BejHub-HogwartsReadonly'
$readerRepository = Split-Path -Parent $PSScriptRoot
$readerWrapper = Join-Path $PSScriptRoot 'hogwarts-discord-service.vbs'
$readerHost = Join-Path $env:SystemRoot 'System32\wscript.exe'
$readerArguments = '//B //Nologo "' + $readerWrapper + '"'
$readerLegacyHost = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$readerLegacyScript = Join-Path $PSScriptRoot 'hogwarts-discord-service.ps1'
$readerLegacyArguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $readerLegacyScript + '"'

function Get-HogwartsReaderTask([switch]$AllowLegacy) {
    $task = Get-ScheduledTask -TaskName $readerTaskName -TaskPath '\' -ErrorAction Stop
    $owner = $task.Principal.UserId
    if ($owner -notmatch '^S-\d-') {
        $owner = ([Security.Principal.NTAccount]$owner).Translate([Security.Principal.SecurityIdentifier]).Value
    }
    $action = $task.Actions[0]
    $hidden = $action.Execute -eq $readerHost -and $action.Arguments -eq $readerArguments
    $legacy = $AllowLegacy -and $action.Execute -eq $readerLegacyHost -and $action.Arguments -eq $readerLegacyArguments
    if ($owner -ne [Security.Principal.WindowsIdentity]::GetCurrent().User.Value -or
        $task.Principal.RunLevel -ne 'Limited' -or $task.Principal.LogonType -ne 'Interactive' -or
        $task.Settings.MultipleInstances -ne 'IgnoreNew' -or $task.Actions.Count -ne 1 -or
        (!$hidden -and !$legacy) -or $action.WorkingDirectory -ne $readerRepository -or
        !(Test-Path -LiteralPath $readerWrapper -PathType Leaf) -or !(Test-Path -LiteralPath $readerLegacyScript -PathType Leaf)) {
        throw 'The installed Hogwarts Discord task differs from the reviewed configuration.'
    }
    return $task
}

function Get-HogwartsReaderLease {
    $path = Join-Path $readerRepository 'data\discord-gateway\worker.lock'
    try { $file = Get-Item -LiteralPath $path -Force -ErrorAction Stop }
    catch [System.Management.Automation.ItemNotFoundException] { return @{ State = 'Absent' } }
    if ($file.PSIsContainer -or $file.Length -gt 4096 -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Reader lock cannot be verified.'
    }
    $stream = [IO.File]::Open($file.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite,Delete')
    try {
        if ($stream.Length -gt 4096) { throw 'Reader lock cannot be verified.' }
        $reader = [IO.StreamReader]::new($stream)
        try { $lease = $reader.ReadToEnd() | ConvertFrom-Json }
        finally { $reader.Dispose() }
    } finally { $stream.Dispose() }
    $created = [DateTime]::MinValue
    if (@($lease.PSObject.Properties).Count -ne 5 -or $lease.version -ne 1 -or $lease.mode -ne 'hogwarts-readonly' -or
        ($lease.pid -isnot [int] -and $lease.pid -isnot [long]) -or $lease.pid -lt 1 -or $lease.pid -gt [int]::MaxValue -or
        $lease.nonce -notmatch '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' -or
        ![DateTime]::TryParseExact([string]$lease.createdAt, "yyyy-MM-ddTHH:mm:ss.fff'Z'", [Globalization.CultureInfo]::InvariantCulture,
            [Globalization.DateTimeStyles]'AssumeUniversal,AdjustToUniversal', [ref]$created)) {
        throw 'Reader lock cannot be verified.'
    }
    try { $process = [Diagnostics.Process]::GetProcessById([int]$lease.pid) }
    catch [ArgumentException] { return @{ State = 'Stale' } }
    try {
        if ($process.ProcessName -ne 'node' -or $process.StartTime.ToUniversalTime() -gt $created) {
            throw 'Reader lock PID identity cannot be verified.'
        }
        return @{ State = 'Live'; CreatedAt = $created }
    } finally { $process.Dispose() }
}

function Start-HogwartsReader([switch]$CheckOnly) {
    $task = Get-HogwartsReaderTask
    $lease = Get-HogwartsReaderLease
    if ($lease.State -eq 'Live') { return 'Hogwarts Discord reader already holds the singleton lock.' }
    if ($task.State -in 'Running', 'Queued') { return "Hogwarts Discord reader task is $($task.State)." }
    if ($task.State -ne 'Ready') { throw "Hogwarts Discord reader task is $($task.State)." }
    if ($CheckOnly) { return 'Hogwarts Discord reader task is ready to start after Hub readiness.' }
    Start-ScheduledTask -TaskName $readerTaskName -TaskPath '\'
    return 'Hogwarts Discord reader task start requested.'
}
