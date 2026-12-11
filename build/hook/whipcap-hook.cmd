@echo off
rem Claude-Code-Hook der installierten App: Whipcap.exe laeuft hier als Node, Ausgabe gibt es keine.
setlocal
set ELECTRON_RUN_AS_NODE=1
"%~dp0..\..\Whipcap.exe" "%~dp0..\app.asar\hook.js" %1 >nul 2>nul
exit /b 0
