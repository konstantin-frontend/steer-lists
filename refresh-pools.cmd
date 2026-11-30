@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\refresh-pools.ps1"
set RC=%ERRORLEVEL%
echo.
if not "%RC%"=="0" (
  echo FAILED with code %RC% - see messages above.
) else (
  echo Done.
)
echo.
pause