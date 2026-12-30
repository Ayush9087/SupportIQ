@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv || goto fail
)
.venv\Scripts\python.exe -c "import uvicorn, fastapi, mcp, pypdf, langgraph, rank_bm25, psycopg, psycopg_pool, dotenv, multipart" 2>nul
if errorlevel 1 (
  .venv\Scripts\python.exe -m pip install -r requirements.txt || goto fail
)
if not exist "dist\index.html" (
  call npm.cmd ci || goto fail
  call npm.cmd run build || goto fail
)
echo Open http://127.0.0.1:8141 when the server is ready.
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8141
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check the message above. If the port is already in use, try http://127.0.0.1:8141
pause
exit /b 1
