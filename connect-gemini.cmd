@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run start.cmd once to install SupportIQ first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m backend.connect_gemini
pause
