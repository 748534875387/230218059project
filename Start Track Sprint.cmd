@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title Track Sprint
if not defined PORT set "PORT=8080"
echo Open http://localhost:%PORT%/app in your browser.
echo Keep this window open while using Track Sprint. Press Ctrl+C to stop.
"%~dp0TrackSprint.exe"
if errorlevel 1 (
  echo If the port is already in use, check whether Track Sprint is already running.
  pause
)
