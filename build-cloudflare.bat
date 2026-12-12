@echo off
cd /d "%~dp0"
echo Installing dependencies...
call npm install
if errorlevel 1 (
  echo.
  echo npm install failed. Make sure Node.js is installed.
  pause
  exit /b 1
)
echo.
echo Building EasyAI for Cloudflare Pages (dist folder)...
call npm run build:pages
if errorlevel 1 (
  echo.
  echo Build failed.
  pause
  exit /b 1
)
echo.
echo Done! Opening the "dist" folder — drag and drop its contents into Cloudflare Pages.
start "" "%~dp0dist"
pause
