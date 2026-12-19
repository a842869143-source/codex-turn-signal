@echo off
setlocal
title Turn Signal - reader check
"%~dp0runtime\python.exe" -B -m turnsignal check
if /I not "%~1"=="--no-pause" pause
endlocal
