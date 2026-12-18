@echo off
cd /d "%~dp0"
if not exist node_modules\electron\dist\electron.exe call setup.cmd
if not exist node_modules\electron\dist\electron.exe exit /b 1
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
