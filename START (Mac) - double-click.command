#!/bin/bash
cd "$(dirname "$0")/app_files"
if ! command -v python3 >/dev/null; then echo "Python 3 is required. Install it from python.org, then run this again."; read -p "Press Enter"; exit 1; fi
if [ ! -d .venv ]; then echo "First start: installing (needs internet, ~1 minute)..."; python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt || { echo "Install failed"; read -p "Press Enter"; exit 1; }; fi
echo "Starting... open  http://127.0.0.1:8000  in your browser. Close this window to stop."
(sleep 3; open http://127.0.0.1:8000) &
exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
