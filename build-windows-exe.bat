@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================
echo   EasyAI Windows Desktop (.exe) Builder
echo ============================================
echo.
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
echo [1/4] Installing web dependencies...
call npm install
if errorlevel 1 (
  echo.
  echo npm install failed. Make sure Node.js is installed.
  pause
  exit /b 1
)

echo.
echo [2/4] Building EasyAI web bundle...
call npm run build
if errorlevel 1 (
  echo.
  echo Web build failed.
  pause
  exit /b 1
)

echo.
echo [3/4] Installing Electron desktop packager...
call npm --prefix desktop install
if errorlevel 1 (
  echo.
  echo Electron install failed.
  pause
  exit /b 1
)

echo.
echo [4/4] Packaging EasyAI Windows .exe (Portable + Installer)...
call npm --prefix desktop run dist:win
if errorlevel 1 (
  echo.
  echo Windows .exe build failed.
  pause
  exit /b 1
)

echo.
echo Build complete! Opening desktop\release folder...
start "" "%~dp0desktop\release"
pause
