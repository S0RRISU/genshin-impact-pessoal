@echo off
setlocal
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo Python 3.13 was not found on PATH.
  exit /b 1
)

python --version 2>nul | findstr /R /C:"^Python 3\.13\." >nul
if errorlevel 1 (
  echo Python 3.13 is required. No global packages will be installed.
  exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv
  if errorlevel 1 exit /b 1
)

".venv\Scripts\python.exe" -c "import fastapi, genshin, keyring, uvicorn" >nul 2>nul
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install -e .
  if errorlevel 1 exit /b 1
)

".venv\Scripts\python.exe" -m bridge.cli serve
exit /b %ERRORLEVEL%
