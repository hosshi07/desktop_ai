@echo off
setlocal
cd /d "%~dp0"
call npm ci --no-audit --no-fund || goto fail
call npx --no-install install-electron --no || goto fail
python -m venv .venv || goto fail
.venv\Scripts\python.exe -m pip install faster-whisper==1.2.1 || goto fail
.venv\Scripts\python.exe -X utf8 listen.py --setup || goto fail
if not exist runtime\windows-cpu\run.exe powershell.exe -NoProfile -ExecutionPolicy Bypass -File voice.ps1
if errorlevel 1 goto fail
exit /b 0
:fail
echo Setup failed. Check Python, Node.js and the network.
pause
exit /b 1
