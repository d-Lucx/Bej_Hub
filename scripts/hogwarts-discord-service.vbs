Option Explicit

Dim shell, files, scriptPath, powershell, command
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
If WScript.Arguments.Count <> 0 Then WScript.Quit 2
scriptPath = files.BuildPath(files.GetParentFolderName(WScript.ScriptFullName), "hogwarts-discord-service.ps1")
powershell = shell.ExpandEnvironmentStrings("%SystemRoot%") & "\System32\WindowsPowerShell\v1.0\powershell.exe"
command = """" & powershell & """ -NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & scriptPath & """"
WScript.Quit shell.Run(command, 0, True)
