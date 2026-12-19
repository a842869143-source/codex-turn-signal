@echo off
setlocal
title Turn Signal - live
set "option="
if /I "%~1"=="--no-browser" set "option=--no-browser"
"%~dp0runtime\python.exe" -B -m turnsignal live %option%
if errorlevel 1 pause
endlocal
