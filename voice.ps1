$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force runtime | Out-Null
$base = "https://github.com/VOICEVOX/voicevox_engine/releases/download/0.26.2/voicevox_engine-windows-cpu-0.26.2.7z"
curl.exe -fL --retry 3 -C - "$base.001" -o runtime/voice.7z
if ($LASTEXITCODE) { throw "Download failed" }
$release = Invoke-RestMethod https://api.github.com/repos/VOICEVOX/voicevox_engine/releases/tags/0.26.2
$hash = ($release.assets | Where-Object browser_download_url -eq "$base.001").digest
if ("sha256:" + (Get-FileHash runtime/voice.7z -Algorithm SHA256).Hash -ne $hash) { throw "Checksum mismatch $hash" }
& "$env:SystemRoot/System32/tar.exe" -xf runtime/voice.7z -C runtime
if ($LASTEXITCODE) { throw "Extraction failed" }
Get-ChildItem runtime -Recurse -Filter run.exe
