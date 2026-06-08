# KYC Management System — Complete Setup Guide
## For Beginners (Copy-Paste Everything)

---

## WHAT YOU WILL BUILD
A web application to manage KYC (Know Your Customer) documents for company directors.
- Add companies and their directors
- Upload KYC documents (PAN, Aadhaar, Passport, etc.)
- Approve or reject documents
- Track overall KYC status per director

---

## FOLDER STRUCTURE (what you will have)
```
kyc_system/
├── backend/
│   ├── main.py          ← FastAPI server (all the logic)
│   ├── database.py      ← PostgreSQL connection
│   ├── schema.sql       ← Database tables setup
│   ├── requirements.txt ← Python packages needed
│   ├── .env             ← Your database password (edit this!)
│   └── uploads/         ← Uploaded files stored here
├── frontend/
│   ├── index.html       ← Main web page
│   └── static/
│       ├── css/style.css
│       └── js/app.js
└── setup_windows.bat    ← Run this on Windows
```

---

## STEP 1 — INSTALL POSTGRESQL

### Windows:
1. Go to: https://www.postgresql.org/download/windows/
2. Download the installer (choose the latest version)
3. Run the installer. When asked for a password, use something simple like: `postgres`
4. Keep all default settings, click Next until done
5. PostgreSQL is now installed!

### Mac:
```bash
brew install postgresql
brew services start postgresql
```

### Linux (Ubuntu):
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

---

## STEP 2 — CREATE THE DATABASE

### Windows:
1. Press the Windows key, search for "SQL Shell (psql)", open it
2. Press Enter for all prompts until it asks for Password
3. Type your password (the one you set during install, e.g. `postgres`)
4. You should see: `postgres=#`
5. Now type this command and press Enter:
```sql
CREATE DATABASE kyc_db;
```
6. You should see: `CREATE DATABASE`
7. Now EXIT psql:
```sql
\q
```

### Mac/Linux:
```bash
psql -U postgres -c "CREATE DATABASE kyc_db;"
```

---

## STEP 3 — EDIT YOUR PASSWORD IN .env

Open the file `backend/.env` in any text editor (Notepad on Windows):

```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=kyc_db
DB_USER=postgres
DB_PASSWORD=yourpassword    ← CHANGE THIS to your actual PostgreSQL password
UPLOAD_DIR=uploads
SECRET_KEY=changethissecretkeyinproduction
```

Save the file.

---

## STEP 4 — RUN THE SQL SCHEMA (Create the tables)

### Windows:
Open Command Prompt (press Windows key, type "cmd", press Enter).
Navigate to your project folder, then run:

```cmd
cd path\to\kyc_system
psql -U postgres -d kyc_db -f backend/schema.sql
```

When prompted for password, enter your PostgreSQL password.

### Mac/Linux:
```bash
cd path/to/kyc_system
psql -U postgres -d kyc_db -f backend/schema.sql
```

You should see many lines like `CREATE TABLE`, `CREATE INDEX`, etc. That means it worked!

---

## STEP 5 — INSTALL PYTHON PACKAGES

Open Command Prompt / Terminal, navigate to the project:

```cmd
cd path\to\kyc_system\backend
pip install -r requirements.txt
```

Wait for all packages to install. This takes 1-3 minutes.

---

## STEP 6 — START THE SERVER

In the same Command Prompt / Terminal (still inside the `backend` folder):

```cmd
python -m uvicorn main:app --reload --port 8000
```

You should see something like:
```
INFO:     Started server process
INFO:     Waiting for application startup.
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
```

**Leave this window open! Don't close it.**

---

## STEP 7 — OPEN THE APPLICATION

1. Open your web browser (Chrome, Firefox, Edge)
2. Go to: **http://localhost:8000**
3. You should see the KYC Management System dashboard!

---

## HOW TO USE THE APPLICATION

### Adding your first Company:
1. Click "Companies" in the left sidebar
2. Click "+ Add Company"
3. Fill in: Company Name (required), CIN number, email, phone
4. Click "Save"

### Setting KYC Requirements:
1. Click on the company name to open it
2. Click "⚙ KYC Requirements" button at the top right
3. Check all the document types you want to collect (PAN, Aadhaar, etc.)
4. Click "Save Requirements"

### Adding a Director:
1. Inside the company page, click "+ Add Director"
2. Fill in: Name (required), DIN (required), and other details
3. Click "Save"

### Uploading KYC Documents:
1. Click "View KYC" on any director
2. Click "+ Upload Document"
3. Select the document type from the dropdown
4. Enter the document number (PAN number, Aadhaar number, etc.)
5. Click the upload zone and select the file (PDF, JPG, PNG)
6. Click "Upload"

### Approving/Rejecting Documents:
1. On the director's KYC page, you'll see document cards
2. Click "Approve" (green) or "Reject" (red) on each document
3. For rejection, you can optionally enter a reason
4. The KYC Summary on the right updates automatically

### Checking KYC Status:
- Green checkmark (✅) = document type fulfilled
- Red cross (❌) = document type missing or not approved
- Overall status shows "Approved" when ALL mandatory docs are approved

---

## TROUBLESHOOTING

### "Cannot connect to database" error:
- Make sure PostgreSQL is running
- Check your password in `backend/.env`
- Make sure the database `kyc_db` exists

### "Module not found" error:
- Run: `pip install -r requirements.txt` again

### Page shows error / blank:
- Make sure the server is still running (the Command Prompt window)
- Refresh the browser with Ctrl+F5

### Port already in use:
- Try a different port: `python -m uvicorn main:app --reload --port 8001`
- Then open: http://localhost:8001

### Uploaded files not showing:
- Make sure the `backend/uploads/` folder exists
- The server creates it automatically when it starts

---

## TO STOP AND RESTART THE SERVER

- To stop: Press `CTRL + C` in the Command Prompt window
- To restart: Run `python -m uvicorn main:app --reload --port 8000` again

---

## PROJECT IS READY! ✅

Your KYC Management System has:
- ✅ Companies management (add, edit, delete)
- ✅ Per-company KYC document requirements
- ✅ Directors with full profile details
- ✅ DIN uniqueness enforcement (per company)
- ✅ File upload (PDF, JPG, PNG)
- ✅ Document approval workflow (pending → approved/rejected)
- ✅ Auto KYC summary computation
- ✅ Audit log for every action
- ✅ Search and filter
- ✅ Dashboard with stats
