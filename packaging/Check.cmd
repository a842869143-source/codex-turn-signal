@echo off
setlocal
title Turn Signal - reader check
set "details="
set "wait=1"
if /I "%~1"=="--details" set "details=--details"
if /I "%~2"=="--details" set "details=--details"
if /I "%~1"=="--no-pause" set "wait="
if /I "%~2"=="--no-pause" set "wait="
"%~dp0runtime\python.exe" -B -m turnsignal check %details%
set "result=%errorlevel%"
if defined wait pause
endlocal & exit /b %result%
