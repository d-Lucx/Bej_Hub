param([switch]$CheckOnly, [switch]$TrayOnly)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
. (Join-Path $PSScriptRoot 'hogwarts-discord-task-common.ps1')
$favicon = Join-Path $readerRepository 'app\favicon.ico'
$diagnostics = Join-Path $readerRepository 'data\diagnostics'

function New-HubIcon {
    return [Drawing.Icon]::new($favicon, [Windows.Forms.SystemInformation]::SmallIconSize)
}

function Get-TrayDiscordStatus {
    try {
        $lease = Get-HogwartsReaderLease
        $task = Get-HogwartsReaderTask
        if ($lease.State -eq 'Live') {
            $ready = Get-Item -LiteralPath (Join-Path $diagnostics 'hogwarts-discord-task.stdout.log') -ErrorAction SilentlyContinue
            $errorLog = Get-Item -LiteralPath (Join-Path $diagnostics 'hogwarts-discord-task.stderr.log') -ErrorAction SilentlyContinue
            if (!$ready -or $ready.LastWriteTimeUtc -lt $lease.CreatedAt) { return @{ Text = 'starting'; CanStart = $false } }
            if ($errorLog -and $errorLog.LastWriteTimeUtc -gt $ready.LastWriteTimeUtc) { return @{ Text = 'check link'; CanStart = $false } }
            return @{ Text = 'online'; CanStart = $false }
        }
        if ($task.State -in 'Queued', 'Running') { return @{ Text = 'starting'; CanStart = $false } }
        return @{ Text = 'offline'; CanStart = ($task.State -eq 'Ready') }
    } catch { return @{ Text = 'check setup'; CanStart = $false } }
}

function Update-TrayStatus {
    $ports = @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object { $_.Address.ToString() -eq '127.0.0.1' } | ForEach-Object Port)
    $hub = if ($ports -contains 3000) { 'online' } else { 'offline' }
    $hubStatus.Text = "Hub listener: $hub"
    $secretaryStatus.Text = if ($ports -contains 8766) { 'Secretary listener: online' } else { 'Secretary listener: offline' }
    if ($bootstrap -and $bootstrap.HasExited) {
        $startupStatus.Text = if ($bootstrap.ExitCode -eq 0) { 'Startup checks: complete' } else { 'Startup checks: see diagnostics' }
    }
    $discord = Get-TrayDiscordStatus
    $discordStatus.Text = "Discord reader: $($discord.Text)"
    $checkDiscord.Enabled = $hub -eq 'online' -and $discord.CanStart
    $tooltip = "Bej Hub | Hub: $hub | Discord: $($discord.Text)"
    $tray.Text = $tooltip.Substring(0, [Math]::Min($tooltip.Length, 63))
}

$mutex = if (!$CheckOnly) { [Threading.Mutex]::new($false, 'Local\Bej-Hub-Tray') }
$held = $false
$icon = $menu = $tray = $timer = $bootstrap = $null
try {
    if ($mutex) {
        try { $held = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $held = $true }
        if (!$held) { return }
    }

    $icon = New-HubIcon
    $menu = [Windows.Forms.ContextMenuStrip]::new()
    $tray = [Windows.Forms.NotifyIcon]::new()
    $timer = [Windows.Forms.Timer]::new()
    $tray.Icon = $icon
    $tray.ContextMenuStrip = $menu

    $open = $menu.Items.Add('Open Bej Hub')
    $open.Add_Click({ Start-Process 'http://127.0.0.1:3000/hogwarts' })
    $tray.Add_DoubleClick({ Start-Process 'http://127.0.0.1:3000/hogwarts' })
    $hubStatus = $menu.Items.Add('Hub listener: checking')
    $secretaryStatus = $menu.Items.Add('Secretary listener: checking')
    $discordStatus = $menu.Items.Add('Discord reader: checking')
    $startupStatus = $menu.Items.Add('Startup checks: pending')
    $hubStatus.Enabled = $secretaryStatus.Enabled = $discordStatus.Enabled = $startupStatus.Enabled = $false
    $checkDiscord = $menu.Items.Add('Check / Start Discord Reader')
    $checkDiscord.Add_Click({
        Update-TrayStatus
        if (!$checkDiscord.Enabled) { return }
        try { Start-HogwartsReader | Out-Null }
        catch { $startupStatus.Text = 'Reader start refused: see setup' }
        Update-TrayStatus
    })
    $refresh = $menu.Items.Add('Refresh status')
    $refresh.Add_Click({ Update-TrayStatus })
    $quit = $menu.Items.Add('Quit tray')
    $quit.Add_Click({ [Windows.Forms.Application]::ExitThread() })

    Update-TrayStatus
    if ($CheckOnly) {
        if ($menu.Items.Count -ne 8 -or $tray.Icon -ne $icon -or $tray.Text.Length -gt 63) { throw 'Hub tray initialization failed.' }
        foreach ($size in 16, 32) {
            $image = [Drawing.Icon]::new($favicon, $size, $size)
            try { if ($image.Width -ne $size -or $image.Height -ne $size) { throw 'Web favicon size unavailable.' } }
            finally { $image.Dispose() }
        }
        Write-Output "Hub tray initialized from app/favicon.ico. $($tray.Text). No service bootstrap requested."
        return
    }

    $tray.Visible = $true
    if ($TrayOnly) { $startupStatus.Text = 'Startup checks: tray reload only' }
    else { try {
        $hubRoot = Split-Path -Parent $PSScriptRoot
        $diagnostics = Join-Path $hubRoot 'data\diagnostics'
        New-Item -ItemType Directory -Path $diagnostics -Force | Out-Null
        $starter = Join-Path $PSScriptRoot 'Start-BejHub.ps1'
        $bootstrap = Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -WindowStyle Hidden -PassThru -WorkingDirectory $hubRoot `
            -ArgumentList ('-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -File "' + $starter + '"') `
            -RedirectStandardOutput (Join-Path $diagnostics 'bej-hub-tray-startup.stdout.log') `
            -RedirectStandardError (Join-Path $diagnostics 'bej-hub-tray-startup.stderr.log')
    } catch {
        $startupStatus.Text = 'Startup checks: could not start launcher'
    } }

    $timer.Interval = 5000
    $timer.Add_Tick({ Update-TrayStatus })
    $timer.Start()
    [Windows.Forms.Application]::Run()
} finally {
    if ($timer) { $timer.Stop(); $timer.Dispose() }
    if ($tray) { $tray.Visible = $false; $tray.Dispose() }
    if ($menu) { $menu.Dispose() }
    if ($icon) { $icon.Dispose() }
    if ($bootstrap) { $bootstrap.Dispose() }
    if ($held) { $mutex.ReleaseMutex() }
    if ($mutex) { $mutex.Dispose() }
}
