@echo off
echo ===================================
echo Gait Analysis Expo Wrapper Setup
echo ===================================
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    exit /b 1
)

echo Installing dependencies...
call npm install

if errorlevel 1 (
    echo ERROR: Failed to install dependencies
    exit /b 1
)

echo.
echo ===================================
echo Setup Complete!
echo ===================================
echo.
echo Next steps:
echo 1. Update the URL in App.js with your deployed app URL
echo 2. Run: npx expo start
echo 3. Scan the QR code with your iPhone
echo.
echo To deploy your web app first:
echo   cd ..
echo   npx vercel --prod
echo.
pause
