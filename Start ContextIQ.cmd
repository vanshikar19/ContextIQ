@echo off
cd /d "%~dp0"
set HF_HUB_OFFLINE=1
curl.exe -fsS http://127.0.0.1:8523/health >nul 2>&1
if not errorlevel 1 (
 start "" http://127.0.0.1:8523/
 exit /b
)
".venv\Scripts\python.exe" research_server.py --open
if errorlevel 1 pause
