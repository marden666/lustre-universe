@echo off
setlocal
cd /d "%~dp0"
set "RUNTIME="
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework" set /p RUNTIME=<"%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework"
set "BIN=node.exe"
if defined RUNTIME set "BIN=%RUNTIME%\dependencies\node\bin\node.exe"
if not exist "%BIN%" set "BIN=node.exe"
"%BIN%" -e "process.exit(((v)=>+v[0]>22||+v[0]===22&&+v[1]>=12)(process.versions.node.split('.'))?0:1)"
if errorlevel 1 (
 echo Please install Node.js 24 LTS.
 pause
 exit /b 1
)
chcp 65001 >nul
if not exist "server.js" (
 echo Missing server.js. Extract the entire ZIP before running this file.
 goto failed
)
"%BIN%" server.js --route-menu
if errorlevel 1 goto failed
:menu
set "ROUTE="
set /p "ROUTE=1 / 2 / Q > "
if not defined ROUTE goto menu
setlocal EnableDelayedExpansion
if /i "!ROUTE!"=="Q" exit /b 0
if "!ROUTE!"=="2" goto alternate
if "!ROUTE!"=="1" goto primary
endlocal
goto menu
:primary
endlocal
if not exist "tools\cloudflared.exe" (
 powershell.exe -NoProfile -File "tools\get-tunnel.ps1"
 if errorlevel 1 (
  echo Cloudflare download failed. Select 2 for localhost.run.
  goto menu
 )
)
"%BIN%" server.js --online --open
goto stopped
:alternate
endlocal
"%BIN%" server.js --alternate --open
:stopped
echo Server stopped. Press any key to close.
pause >nul
exit /b
:failed
echo Startup failed. Check the message above.
pause
exit /b 1
