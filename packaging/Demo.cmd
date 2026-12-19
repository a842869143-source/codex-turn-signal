@echo off
setlocal
title Turn Signal - demo
set "option="
if /I "%~1"=="--no-browser" set "option=--no-browser"
"%~dp0runtime\python.exe" -B -m turnsignal demo %option%
if errorlevel 1 pause
endlocal
