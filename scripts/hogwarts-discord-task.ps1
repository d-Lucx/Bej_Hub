param([ValidateSet('Preview','Install','UpdateAction','Start')][string]$Action = 'Preview')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'hogwarts-discord-task-common.ps1')
$taskName = $readerTaskName
$taskRepository = $readerRepository
$taskOwnerSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
if ($Action -eq 'Start') {
  $result = Start-HogwartsReader
  $mode = if ($result -eq 'Hogwarts Discord reader task start requested.') { 'start-requested' } else { 'already-active' }
  [pscustomobject]@{ mode=$mode; task=$taskName; startsModels=$false; startsSecretary=$false } | ConvertTo-Json -Compress
  exit 0
}
if ($Action -eq 'UpdateAction') {
  $task = Get-HogwartsReaderTask -AllowLegacy
  if ($task.Actions[0].Execute -ne $readerHost) {
    $hiddenAction = New-ScheduledTaskAction -Execute $readerHost -Argument $readerArguments -WorkingDirectory $readerRepository
    Set-ScheduledTask -TaskName $readerTaskName -TaskPath '\' -Action $hiddenAction | Out-Null
    Get-HogwartsReaderTask | Out-Null
  }
  Write-Output 'Hidden reader action verified. No task start or stop requested.'
  exit 0
}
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
  <Actions Context="Owner"><Exec><Command>$(Encode-TaskXml $readerHost)</Command><Arguments>$(Encode-TaskXml $readerArguments)</Arguments><WorkingDirectory>$(Encode-TaskXml $taskRepository)</WorkingDirectory></Exec></Actions>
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
