' Startet das Overlay ohne Konsolenfenster (Doppelklick genuegt)
Option Explicit
Dim shell, fso, folder, exe

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
exe = folder & "\node_modules\electron\dist\electron.exe"

If Not fso.FileExists(exe) Then
  MsgBox "Electron fehlt. Bitte einmal im Ordner ausfuehren:  npm install" & vbCrLf & folder, 48, "Whipcap"
  WScript.Quit 1
End If

' Falls aus einem Electron-Programm heraus gestartet: sonst liefe electron.exe nur als Node
On Error Resume Next
shell.Environment("PROCESS").Remove "ELECTRON_RUN_AS_NODE"
On Error GoTo 0

shell.CurrentDirectory = folder
shell.Run """" & exe & """ """ & folder & """", 1, False
