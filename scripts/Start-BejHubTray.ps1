param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BejHubTrayNative {
    [DllImport("user32.dll")]
    internal static extern bool DestroyIcon(IntPtr icon);
    public static void ReleaseIcon(IntPtr icon) { DestroyIcon(icon); }
}
'@

function New-HubIcon {
    $bitmap = [Drawing.Bitmap]::new(32, 32)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $font = [Drawing.Font]::new('Segoe UI', 24, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel)
    $format = [Drawing.StringFormat]::new()
    try {
        $graphics.Clear([Drawing.ColorTranslator]::FromHtml('#235e44'))
        $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
        $format.Alignment = $format.LineAlignment = [Drawing.StringAlignment]::Center
        $graphics.DrawString('b', $font, [Drawing.Brushes]::White, [Drawing.RectangleF]::new(0, 0, 32, 30), $format)
        $handle = $bitmap.GetHicon()
        $drawingIcon = [Drawing.Icon]::FromHandle($handle)
        try { return [Drawing.Icon]$drawingIcon.Clone() }
        finally {
            $drawingIcon.Dispose()
            [BejHubTrayNative]::ReleaseIcon($handle)
        }
    } finally {
        $format.Dispose()
        $font.Dispose()
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}

function Update-TrayStatus {
    $ports = @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object { $_.Address.ToString() -eq '127.0.0.1' } | ForEach-Object Port)
    $hubStatus.Text = if ($ports -contains 3000) { 'Hub listener: online' } else { 'Hub listener: offline' }
    $secretaryStatus.Text = if ($ports -contains 8766) { 'Secretary listener: online' } else { 'Secretary listener: offline' }
    if ($bootstrap -and $bootstrap.HasExited) {
        $startupStatus.Text = if ($bootstrap.ExitCode -eq 0) { 'Startup checks: complete' } else { 'Startup checks: see diagnostics' }
    }
    $tray.Text = 'Bej Hub | ' + $hubStatus.Text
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
    $startupStatus = $menu.Items.Add('Startup checks: pending')
    $hubStatus.Enabled = $secretaryStatus.Enabled = $startupStatus.Enabled = $false
    $refresh = $menu.Items.Add('Refresh status')
    $refresh.Add_Click({ Update-TrayStatus })
    $quit = $menu.Items.Add('Quit tray')
    $quit.Add_Click({ [Windows.Forms.Application]::ExitThread() })

    Update-TrayStatus
    if ($CheckOnly) {
        if ($menu.Items.Count -ne 6 -or $tray.Icon -ne $icon) { throw 'Hub tray initialization failed.' }
        Write-Output 'Hub tray initialized. No service bootstrap requested.'
        return
    }

    $tray.Visible = $true
    try {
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
    }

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
