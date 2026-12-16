@echo off
cd /d "%~dp0"
rem Dev server: serve.py if real Python exists, otherwise serve.mjs (Node.js)
rem (WindowsApps python.exe is only a Store shortcut, so test it before use)
where py >nul 2>nul
if not errorlevel 1 goto run_py
python -c "import sys" >nul 2>nul
if not errorlevel 1 goto run_python
where node >nul 2>nul
if not errorlevel 1 goto run_node
echo Python or Node.js is required. See README.md
goto end

:run_py
start "" http://localhost:5173
py serve.py
goto end

:run_python
start "" http://localhost:5173
python serve.py
goto end

:run_node
start "" http://localhost:5173
node serve.mjs
goto end

:end
pause
