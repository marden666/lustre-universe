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
echo 1. Cloudflare 临时隧道
echo 2. localhost.run 备用线路（遇到 429 时选这个，需要 OpenSSH 客户端）
echo 只将邀请发给好友。公网开启后，选中的服务会中转游戏和牌库。
choice /c 12 /n /m "请选择 1 或 2："
if errorlevel 3 exit /b 1
if errorlevel 2 goto alternate
if not exist "tools\cloudflared.exe" (
 powershell.exe -NoProfile -File "tools\get-tunnel.ps1"
 if errorlevel 1 (
  echo Unable to download cloudflared. Please check the connection.
  pause
  exit /b 1
 )
)
"%BIN%" server.js --online --open
if errorlevel 1 pause
exit /b
:alternate
"%BIN%" server.js --alternate --open
if errorlevel 1 pause