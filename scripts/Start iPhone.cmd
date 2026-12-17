@echo off
cd /d "%~dp0.."
"runtime\node.exe" "scripts\local.mjs" --wifi
if errorlevel 1 pause
