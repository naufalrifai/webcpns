@echo off
cd /d "%~dp0"

where pythonw >nul 2>nul
if %errorlevel% neq 0 (
    echo PythonW tidak ditemukan. Pastikan Python sudah terpasang.
    pause
    exit /b 1
)

start "" pythonw scripts\serve.py
timeout /t 1 /nobreak >nul
start "" http://127.0.0.1:8000
exit
