Option Explicit

Dim shell, files, scriptPath, powershell, command, checkOnly
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
scriptPath = files.BuildPath(files.GetParentFolderName(WScript.ScriptFullName), "Start-BejHubTray.ps1")
powershell = shell.ExpandEnvironmentStrings("%SystemRoot%") & "\System32\WindowsPowerShell\v1.0\powershell.exe"
command = """" & powershell & """ -NoLogo -NoProfile -NonInteractive -STA -WindowStyle Hidden -File """ & scriptPath & """"
checkOnly = False
If WScript.Arguments.Count > 0 Then
    If WScript.Arguments.Count <> 1 Then WScript.Quit 2
    If WScript.Arguments(0) <> "--check-only" Then WScript.Quit 2
    checkOnly = True
    command = command & " -CheckOnly"
End If

WScript.Quit shell.Run(command, 0, checkOnly)
