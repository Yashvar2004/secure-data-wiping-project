@echo off
echo ========================================
echo SecureWipe Pro - Setup Script
echo ========================================
echo.

echo [1/3] Installing dependencies...
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install dependencies
    pause
    exit /b 1
)

echo.
echo [2/3] Creating .env file...
if not exist .env (
    copy env.example.txt .env
    echo Created .env file. Please edit it with your configuration.
) else (
    echo .env file already exists.
)

echo.
echo [3/3] Creating required directories...
if not exist uploads mkdir uploads
if not exist temp mkdir temp

echo.
echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo Next steps:
echo 1. Edit .env file with your email and blockchain settings
echo 2. Run: npm start
echo 3. Open secure wipe.html in your browser
echo.
pause

