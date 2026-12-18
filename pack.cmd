@echo off
cd /d "%~dp0"
"%SystemRoot%\System32\tar.exe" -a -cf Shinano-personal.zip README.md start.cmd setup.cmd pack.cmd voice.ps1 listen.py main.cjs bridge.cjs panel.html panel.js pet.html pet.js package.json package-lock.json Shinano/FBX/Shinano.fbx Shinano/PNG/Shinano_hair.png Shinano/PNG/Shinano_body.png Shinano/PNG/Shinano_costume.png Shinano/PNG/Shinano_face.png
if errorlevel 1 pause
