@echo off
setlocal
title Navia Preview
wsl.exe -d Ubuntu-24.04 --cd "%~dp0." --exec /bin/bash scripts/start_navia_preview.sh %1
set "rc=%ERRORLEVEL%"
if not "%rc%"=="0" pause
exit /b %rc%
