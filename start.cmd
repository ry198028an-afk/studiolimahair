@echo off
setlocal

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$source = '%~dp0';" ^
  "$runtime = Join-Path $env:TEMP 'studio-lima-hair-runtime';" ^
  "New-Item -ItemType Directory -Force -Path $runtime | Out-Null;" ^
  "Copy-Item -Path (Join-Path $source '*') -Destination $runtime -Recurse -Force;" ^
  "$env:STUDIO_SOURCE_ROOT = $source;" ^
  "$env:STUDIO_RUNTIME_ROOT = $runtime;" ^
  "$env:STUDIO_DATA_DIR = Join-Path $source 'data';" ^
  "node (Join-Path $runtime 'server\\index.js')"
