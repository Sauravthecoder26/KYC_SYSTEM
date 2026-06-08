@echo off
echo ============================================
echo   KYC Management System - Setup Script
echo ============================================

echo.
echo [1/4] Installing Python dependencies...
cd backend
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo ERROR: pip install failed. Make sure Python is installed.
    pause
    exit /b 1
)

echo.
echo [2/4] Creating uploads folder...
if not exist "uploads" mkdir uploads
echo Done.

echo.
echo [3/4] Setup complete!
echo.
echo ============================================
echo NEXT STEPS:
echo.
echo 1. Open backend\.env and set your PostgreSQL password
echo.
echo 2. Create the database in PostgreSQL:
echo    psql -U postgres -c "CREATE DATABASE kyc_db;"
echo.
echo 3. Run the SQL schema:
echo    psql -U postgres -d kyc_db -f schema.sql
echo.
echo 4. Start the server:
echo    cd backend
echo    python -m uvicorn main:app --reload --port 8000
echo.
echo 5. Open browser at: http://localhost:8000
echo ============================================
pause
