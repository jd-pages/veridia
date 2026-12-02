@echo off
chcp 65001 >nul
cd /d "%~dp0"
setlocal EnableExtensions DisableDelayedExpansion
title VERIDIA Local Package Acceptance

if exist "%~dp0..\Tools\veridia-bin\node.exe" (
  set "PATH=%~dp0..\Tools\veridia-bin;%PATH%"
)

if exist "%~dp0..\DevCache\ms-playwright" (
  set "PLAYWRIGHT_BROWSERS_PATH=%~dp0..\DevCache\ms-playwright"
)

if not defined PLAYWRIGHT_BROWSERS_PATH if not defined PLAYWRIGHT_EXECUTABLE_PATH if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
  set "PLAYWRIGHT_EXECUTABLE_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe"
)

echo Playwright browsers path: %PLAYWRIGHT_BROWSERS_PATH%
echo Playwright executable path: %PLAYWRIGHT_EXECUTABLE_PATH%
echo.

call node scripts\fixed-workflow.mjs package %*
set "VERIDIA_EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%VERIDIA_EXIT_CODE%"=="0" echo Local package acceptance stopped. Nothing was published.
pause
exit /b %VERIDIA_EXIT_CODE%
