#!/bin/bash
echo "============================================"
echo "  KYC Management System - Setup Script"
echo "============================================"

echo ""
echo "[1/3] Installing Python dependencies..."
cd backend
pip3 install -r requirements.txt
if [ $? -ne 0 ]; then
    echo "ERROR: pip install failed."
    exit 1
fi

echo ""
echo "[2/3] Creating uploads folder..."
mkdir -p uploads
echo "Done."

echo ""
echo "============================================"
echo "NEXT STEPS:"
echo ""
echo "1. Edit backend/.env and set your PostgreSQL password"
echo ""
echo "2. Create the database:"
echo "   psql -U postgres -c 'CREATE DATABASE kyc_db;'"
echo ""
echo "3. Run the schema:"
echo "   psql -U postgres -d kyc_db -f backend/schema.sql"
echo ""
echo "4. Start the server:"
echo "   cd backend && uvicorn main:app --reload --port 8000"
echo ""
echo "5. Open: http://localhost:8000"
echo "============================================"
