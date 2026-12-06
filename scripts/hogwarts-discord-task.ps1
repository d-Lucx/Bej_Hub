param([ValidateSet('Preview','Install','Start')][string]$Action = 'Preview')
$ErrorActionPreference = 'Stop'
$taskName = 'BejHub-HogwartsReadonly'
$taskRepository = Split-Path -Parent $PSScriptRoot
$taskScript = Join-Path $PSScriptRoot 'hogwarts-discord-service.ps1'
$taskPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$taskOwnerSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$taskArguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $taskScript + '"'
$taskDiagnostics = Join-Path $taskRepository 'data\diagnostics'
[void][IO.Directory]::CreateDirectory($taskDiagnostics)
$taskXmlPath = Join-Path $taskDiagnostics 'hogwarts-discord-task.xml'
function Encode-TaskXml([string]$Value) { return [Security.SecurityElement]::Escape($Value) }
$taskXml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.4" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Private owner-only Hogwarts Discord reader. No model, mission queue or reminder scheduler.</Description></RegistrationInfo>
  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>$(Encode-TaskXml $taskOwnerSid)</UserId></LogonTrigger></Triggers>
  <Principals><Principal id="Owner"><UserId>$(Encode-TaskXml $taskOwnerSid)</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><AllowHardTerminate>true</AllowHardTerminate><StartWhenAvailable>true</StartWhenAvailable><RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable><Enabled>true</Enabled><Hidden>true</Hidden><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><RestartOnFailure><Interval>PT1M</Interval><Count>3</Count></RestartOnFailure></Settings>
  <Actions Context="Owner"><Exec><Command>$(Encode-TaskXml $taskPowerShell)</Command><Arguments>$(Encode-TaskXml $taskArguments)</Arguments><WorkingDirectory>$(Encode-TaskXml $taskRepository)</WorkingDirectory></Exec></Actions>
</Task>
"@
[IO.File]::WriteAllText($taskXmlPath,$taskXml,[Text.Encoding]::Unicode)
if ($Action -eq 'Preview') {
  [pscustomobject]@{ mode='preview'; task=$taskName; trigger='current-user logon'; runLevel='least privilege'; storedPassword=$false; startsModels=$false; startsSecretary=$false; startupMessage=$false; installed=$false; xmlPath=$taskXmlPath } | ConvertTo-Json -Compress
  exit 0
}
$taskExisting = Get-ScheduledTask -TaskPath '\' | Where-Object { $_.TaskName -eq $taskName }
if ($Action -eq 'Install') {
  if ($taskExisting) { throw 'A task with this name already exists. Inspect it; it was not replaced.' }
  Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Xml $taskXml | Out-Null
  [pscustomobject]@{ mode='installed'; task=$taskName; started=$false; storedPassword=$false; startsModels=$false; startsSecretary=$false } | ConvertTo-Json -Compress
  exit 0
}
if (-not $taskExisting) { throw 'The reviewed reader task is not installed.' }
$taskPrincipal = $taskExisting.Principal.UserId
if ($taskPrincipal -notmatch '^S-\d-') { $taskPrincipal = ([Security.Principal.NTAccount]$taskPrincipal).Translate([Security.Principal.SecurityIdentifier]).Value }
if ($taskPrincipal -ne $taskOwnerSid -or $taskExisting.Principal.RunLevel -ne 'Limited' -or $taskExisting.Principal.LogonType -ne 'Interactive' -or $taskExisting.Actions.Count -ne 1 -or $taskExisting.Actions[0].Execute -ne $taskPowerShell -or $taskExisting.Actions[0].Arguments -ne $taskArguments -or $taskExisting.Actions[0].WorkingDirectory -ne $taskRepository) { throw 'Installed task identity/action changed; start refused.' }
Start-ScheduledTask -TaskName $taskName -TaskPath '\'
[pscustomobject]@{ mode='start-requested'; task=$taskName; startsModels=$false; startsSecretary=$false } | ConvertTo-Json -Compress
