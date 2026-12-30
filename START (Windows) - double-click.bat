@echo off
cd /d "%~dp0app_files"
where python >nul 2>nul || (echo Python 3 is required. Install it from python.org ^(tick "Add to PATH"^), then run this again. & pause & exit /b 1)
if not exist .venv ( echo First start: installing, needs internet, about 1 minute... & python -m venv .venv & .venv\Scripts\pip install -q -r requirements.txt )
echo Starting... open http://127.0.0.1:8000 in your browser. Close this window to stop.
start "" http://127.0.0.1:8000
.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000
