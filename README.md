# FindMate
**Web-Based Lost and Found Item Catalog and Claim Verification System for the Student Affairs Office (OSAS)** — built from the DOST Form 1A capsule proposal (Next.js + Django + PostgreSQL).

## What is inside (mapped to your proposal's objectives)
| Proposal objective | Where it is in the system |
|---|---|
| 1. Digital catalog with search/filter + privacy masking | Public pages `/catalog`; sensitive categories hide title, description and photo; serial numbers, marks, exact locations, color and brand stay private |
| 2. Structured item logging + QR/barcode | `/staff/items/new`, auto tracking code `FM-YYYY-NNNN`, printable QR label, `/staff/scan` (camera or USB scanner) |
| 3. Two-step claim verification | Online proof of ownership (`/claim/<id>`) → OSAS review with match indicator (`/staff/claims/<id>`) → schedule pickup → QR claim pass → ID check and release |
| 4. Retention tracker + disposal audit | `/staff/retention`: due-soon / overdue flags per category, bulk disposal with memo/remarks, CSV reports, daily `maintenance` command |
| 5. ISO/IEC 25010 evaluation, time study, pilot log | `/evaluation` (respondent form, 8 characteristics, 5-point Likert), `/staff/evaluation` (means vs target n=30, mean ≥ 4.20; manual-vs-system time study; pilot feedback log) |
| Security / accountability | Roles (student, faculty, OSAS staff, security, admin); security can intake and release items but cannot read or change private item details; full audit trail (`/staff/audit`), Data Privacy Act consent on claims |

## Run it on Windows (step by step, Command Prompt)
You need **Python 3.10+** and **Node.js 18+** installed (tick "Add Python to PATH" in the installer).

1. Unzip the folder, e.g. to `C:\findmate`.
2. Double-click **`C:\findmate\setup.bat`** (once). It creates the virtual environment, installs everything, creates the database and loads demo data.
   Or in CMD:
   ```
   cd C:\findmate\backend
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   python manage.py migrate
   python manage.py seed_demo
   cd C:\findmate\frontend
   npm install
   ```
3. Open **CMD window 1** and run `C:\findmate\start-backend.bat` (API at http://localhost:8000).
4. Open **CMD window 2** and run `C:\findmate\start-frontend.bat` (site at http://localhost:3000).
5. Open http://localhost:3000 in Chrome.

### Demo accounts (password for all: `FindMate#2027`)
| Email | Role |
|---|---|
| admin@findmate.local | System administrator (also opens http://localhost:8000/admin) |
| osas.staff@findmate.local | OSAS staff (verify claims, dispose, audit, evaluation) |
| security@findmate.local | Security officer (log items, scan, release; no access to private proof) |
| student@findmate.local / faculty@findmate.local | Claimants |

**Change these passwords before any real use.** For a clean database with no sample data run `python manage.py seed_demo --no-samples`.

## Try the full flow (5 minutes)
1. Log in as `student@…` → Lost & Found → open "Black wireless earbuds" → **start a claim**. Mention the white star sticker and serial `SC-A3948-77XK`.
2. Log in as `osas.staff@…` → Claims → open it → see the match % → **Approve**.
3. Back as the student: My claims → schedule pickup → the **QR claim pass** appears.
4. Log in as `security@…` → Scan → type `FM-CLAIM:<code on the pass>` → open → tick ID check → **Confirm release**.

## Use PostgreSQL (as in the proposal)
1. Create a database named `findmate` in pgAdmin.
2. Copy `C:\findmate\backend\.env.example` to `C:\findmate\backend\.env`, open it in Notepad and set `DB_ENGINE=postgres`, `DB_PASSWORD=...`.
3. In CMD: `cd C:\findmate\backend`, `venv\Scripts\activate`, `python manage.py migrate`, `python manage.py seed_demo`.

## Daily housekeeping
`C:\findmate\run-daily-maintenance.bat` expires unclaimed pickups (the item returns to the catalog) and records the disposal-due list in `backend\logs\maintenance.log`. Schedule it daily in Windows Task Scheduler, enable task history, and assign an operator to review the log and task result. The script returns a non-zero exit code if maintenance fails.

## Render preview deployment
The root `render.yaml` defines a free preview with a Django API, Next.js frontend, and PostgreSQL database. To deploy it, open the Render Dashboard, choose **New → Blueprint**, connect `janreybaldonado/findmate`, and apply the blueprint. Render generates the Django secret and configures the frontend/backend hostnames and database connection.

This free setup is for preview only. Render's free PostgreSQL expires after 30 days, free web services can sleep when idle, and uploaded files on the backend filesystem are not durable across restarts or deploys. Upgrade PostgreSQL before storing real claim records, add durable object storage or a paid persistent disk for uploaded photos, and configure a Render Cron Job for daily `python manage.py maintenance` runs before a pilot. Render Cron Jobs have a minimum $1/month charge plus runtime. The blueprint does not create a paid cron job or persistent disk.

The production database starts empty. Do not run `seed_demo` on it; create an administrator with `python manage.py createsuperuser` from the API service's Render Shell.

## Customize
Open http://localhost:8000/admin as admin to edit **Categories** (retention days, sensitive flag), **Locations** (replace the sample campus places with the real map), and **Privacy rules** (regex masks). Business rules (office hours, pickup deadline, retention default) are in `backend\.env`.

Location names are visible only to signed-in OSAS roles. Public item records show only “Campus” and omit brand and color; public search cannot filter on hidden details.

## Tests
`cd C:\findmate\backend` → `venv\Scripts\activate` → `python manage.py test` (19 tests: masking, claim flow, roles, retention, evaluation).

## Notes / honest limits
- Claim emails print to the CMD window by default (console backend). Set SMTP settings in `.env` / `config\settings.py` to send real emails; SMS is not included.
- Camera scanning needs `localhost` or https and a camera; a USB scanner types into the code box.
- For deployment, use PostgreSQL and set `DEBUG=0`, a unique `SECRET_KEY` of at least 50 characters, production-only `ALLOWED_HOSTS`, and production-only `CORS_ORIGINS`. Django settings fail closed if these production requirements are not met. Serve Django with a production WSGI server behind HTTPS (not `runserver`), and run the frontend with `next build && next start`. Set up backups and verify both applications' health before the pilot.
