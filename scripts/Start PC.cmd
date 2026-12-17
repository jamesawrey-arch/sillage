@echo off
cd /d "%~dp0.."
"runtime\node.exe" "scripts\local.mjs"
if errorlevel 1 pause
