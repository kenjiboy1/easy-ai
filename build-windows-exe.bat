@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================
echo   EasyAI Windows Desktop (.exe) Builder
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed or not in PATH.
  echo Install Node.js LTS from https://nodejs.org and try again.
  pause
  exit /b 1
)

set "CSC_IDENTITY_AUTO_DISCOVERY=false"
set "CLOUDFLARE_URL="
set /p "CLOUDFLARE_URL=Optional: Paste your live Cloudflare EasyAI URL (or press Enter to use local .env GEMINI_API_KEY): "

if not "%CLOUDFLARE_URL%"=="" (
  node -e "const fs=require('fs'); fs.writeFileSync('desktop/desktop-config.json', JSON.stringify({remoteUrl: process.argv[1].trim()}, null, 2));" "%CLOUDFLARE_URL%"
  echo Configured desktop app to use backend: %CLOUDFLARE_URL%
) else (
  node -e "const fs=require('fs'); fs.writeFileSync('desktop/desktop-config.json', JSON.stringify({remoteUrl: ''}, null, 2));"
  echo Configured desktop app to use local GEMINI_API_KEY from .env
)

echo.
echo [1/5] Installing web dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo Retrying npm install with --legacy-peer-deps...
  call npm install --legacy-peer-deps --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo ERROR: Web npm install failed. Check the error output above.
    pause
    exit /b 1
  )
)

echo.
echo [2/5] Building EasyAI web bundle...
call npm run build
if errorlevel 1 (
  echo.
  echo ERROR: Web build failed. Check the error output above.
  pause
  exit /b 1
)

echo.
echo [3/5] Preparing desktop bundle files...
node -e "const fs=require('fs'), path=require('path'); fs.rmSync('desktop/web',{recursive:true,force:true}); fs.rmSync('desktop/release',{recursive:true,force:true}); fs.cpSync('dist','desktop/web',{recursive:true,filter:(src)=>path.basename(src)!=='_worker.js'});"
if errorlevel 1 (
  echo.
  echo ERROR: Failed to copy built dist files into desktop\web.
  pause
  exit /b 1
)

echo.
echo [4/5] Installing Electron desktop packager...
call npm --prefix desktop install --no-audit --no-fund
if errorlevel 1 (
  echo Retrying desktop npm install with --legacy-peer-deps...
  call npm --prefix desktop install --legacy-peer-deps --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo ERROR: Electron install failed. Check the error output above.
    pause
    exit /b 1
  )
)

echo.
echo [5/5] Packaging EasyAI.exe and EasyAI-Setup.exe...
call npm --prefix desktop run dist:win
if errorlevel 1 (
  echo.
  echo Standard resource-edit packaging failed (often due to Windows symlink permissions without Admin).
  echo Retrying without winCodeSign resource editing...
  call npm --prefix desktop run dist:win:nosign
  if errorlevel 1 (
    node -e "require('fs').rmSync('desktop/web',{recursive:true,force:true});"
    echo.
    echo ERROR: Windows .exe build failed. Screenshot or copy the error message above.
    pause
    exit /b 1
  )
)

node -e "require('fs').rmSync('desktop/web',{recursive:true,force:true});"
echo.
echo Build complete! Your EasyAI.exe is inside desktop\release\
start "" "%~dp0desktop\release"
pause
