@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Start SupportIQ with start.cmd once to install the dependencies.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m backend.connect_supabase
pause
