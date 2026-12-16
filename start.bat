@echo off
chcp 65001 >nul
cd /d "%~dp0"
start "" http://localhost:5173
rem Python이 있으면 serve.py, 없으면 Node.js의 serve.mjs로 띄운다 (WindowsApps의 python.exe는 Store 바로가기라 제외)
where py >nul 2>nul && (py serve.py & goto :end)
python -c "import sys" >nul 2>nul && (python serve.py & goto :end)
where node >nul 2>nul && (node serve.mjs & goto :end)
echo Python 또는 Node.js가 필요합니다. README.md를 참고하세요.
:end
pause
