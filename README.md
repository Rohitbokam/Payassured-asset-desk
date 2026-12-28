# Asset Desk

[Open the live demo](https://rohitbokam.github.io/Payassured-asset-desk/) on GitHub Pages. The demo uses fictional data and resets on reload. To run the full Flask and PostgreSQL app, follow the local setup below.

Asset Desk keeps track of employees, company hardware and recurring software costs. It was built for the PayAssured full-stack internship assignment and uses fictional seed data.

## What's included

- Employees: create, edit, filter by department and see their assigned assets.
- Assets: register and edit hardware, search by name/ID/serial number, filter by status/category/assignee, sort by date or price, and assign or unassign assets.
- Subscriptions: create, update, filter and renew subscriptions. The detail page shows monthly and yearly equivalents, seat usage and estimated unused-seat cost.
- Dashboard: 12 metrics, two category charts, upcoming renewals and expiring warranties.

**Stack:** React + Vite (Node.js), Flask + psycopg (Python), PostgreSQL.

| Path | Contents |
| --- | --- |
| `frontend/` | Dashboard, lists and forms |
| `backend/` | REST API, validation and calculations |
| `db/` | PostgreSQL schema and optional sample data |
| `tests/` | API and calculation checks |
| `screenshots/` | Five views of the seeded app |

## Run it locally

Install Node.js 22.12 or newer, Python 3.11 or newer, and PostgreSQL 15 or newer. Make sure `psql` and `createdb` are available and PostgreSQL is running.

From the repository root:

```sh
createdb assetdesk
psql -d assetdesk -v ON_ERROR_STOP=1 -f db/schema.sql
psql -d assetdesk -v ON_ERROR_STOP=1 -f db/seed.sql
python -m venv .venv
```

The seed adds 5 employees, 10 assets and 8 subscriptions. The renewal and warranty dates are relative to setup day so the dashboard has upcoming items.

On macOS or Linux:

```sh
source .venv/bin/activate
pip install -r backend/requirements.txt
export DATABASE_URL=postgresql://localhost:5432/assetdesk
flask --app backend/app.py run
```

On Windows PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
$env:DATABASE_URL = "postgresql://localhost:5432/assetdesk"
.\.venv\Scripts\python.exe -m flask --app backend/app.py run
```

Use a local PostgreSQL login or include your own username and URL-encoded password in `DATABASE_URL`. Match the credentials used for `createdb` and `psql`. The example environment file lists the one required variable. Do not commit actual credentials.

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite forwards `/api` to Flask at `127.0.0.1:5000`, so the browser does not need a separate CORS configuration for local use. `npm run build` checks the production frontend build.

## API

Call Flask directly at `http://127.0.0.1:5000`. Requests use JSON. Success responses have a `data` field (201 when a record is created); errors have an `error` string. Invalid input is 400, missing records 404 and a duplicate or invalid state transition 409. Dates use ISO format; money uses decimal strings in INR.

| Methods and paths | Notes |
| --- | --- |
| `GET /employees`, `POST /employees` | Optional `department`, `status`, `search` filters. Create with employee ID, name, email, department and optionally status. |
| `GET /employees/:id`, `PATCH /employees/:id` | Detail includes assigned assets. PATCH accepts only fields being changed. |
| `GET /assets`, `POST /assets` | Filter with `category`, `status`, `employee` (internal ID or `unassigned`), `search`; sort with `sort=purchase_price` or `sort=purchase_date` and `order=asc\|desc`. New assets default to Available. |
| `GET /assets/:id`, `PATCH /assets/:id` | View or update asset details. Assigned status is controlled by the assignment endpoints. |
| `POST /assets/:id/assign`, `POST /assets/:id/unassign` | Assign with `{"employee_id": 1}` using the internal numeric ID; unassign needs no body. |
| `GET /subscriptions`, `POST /subscriptions` | Optional `category`, `billing_cycle`, `status`, `search` filters. Sort by renewal date, cost or name. |
| `GET /subscriptions/:id`, `PATCH /subscriptions/:id` | Read or update subscription information, including seats, price and auto-renewal flag. |
| `POST /subscriptions/:id/renew` | Advance the saved renewal date by one billing cycle for an active subscription. |
| `GET /dashboard/summary`, `GET /dashboard/expenses`, `GET /dashboard/upcoming-renewals` | Live totals, chart data, renewals and warranties. |

Example employee creation:

```sh
curl -X POST http://localhost:5000/employees -H 'Content-Type: application/json' \
  -d '{"employee_id":"E106","employee_name":"Sam Patel","email":"sam@example.test","department":"Support"}'
```

## Business rules

- Employees with assigned assets cannot be made inactive. Release their devices first; assignment and offboarding lock the same employee row so concurrent API calls are serialized.
- The database enforces unique employee codes/emails and asset IDs, date and price checks, valid seat counts, and the employee foreign key. The API locks the asset row while assigning it so two requests cannot claim the same device.
- Monthly cost divides the cycle price by 1, 3, 6 or 12. Annual cost multiplies by 12, 4, 2 or 1. Totals exclude expired and cancelled subscriptions. Calculations use decimals and round only at output.
- License utilization is used seats divided by purchased seats; below 50% is flagged. Estimated unused-seat cost is the monthly equivalent times the unused-seat share.
- Renewal adds calendar months to the existing date, clamping to the destination month's last day if needed. Auto-renewal is an informational flag.
- Alerts use today's date in Asia/Kolkata and include today through 30 days later. Retired assets don't appear in warranty alerts.

## Try the workflow

[Open the fictional-data demo](https://rohitbokam.github.io/Payassured-asset-desk/) and try this end-to-end scenario (reload to restore the sample state):

1. Employees: search for `E101`; open Asha Rao and attempt to change status to Inactive while she holds a laptop. The edit is rejected and her status remains Active.
2. IT Assets: open `IT-101` (Developer laptop) and choose Unassign.
3. Return to Asha's employee record and set status to Inactive. The change now succeeds. She is no longer eligible for asset assignment.
4. Open `IT-101` again, assign it to Mira Das, then check Mira's assigned assets and the dashboard totals.
5. Subscriptions: open Design workspace, inspect its utilization and unused-seat cost, try entering 11 used seats out of 10, then renew after correcting the value. The renewal advances a calendar quarter.

The public demo is an in-memory browser simulation. It does not connect to Flask or PostgreSQL and changes do **not** survive a reload. To test real persistence and transactions, use the local full-stack setup and run the API tests against the dedicated test database.

## Tests and limits

Browser demo regression tests: `cd frontend && npm test` (Node's built-in test runner). Each test starts with fresh sample data. Build the real API-based UI with `npm run build` or the demo with `npm run build -- --mode demo --base ./`. [CI runs](https://github.com/Rohitbokam/Payassured-asset-desk/actions) check both builds, demo tests, and the Python suite with a separate PostgreSQL 16 service.

Calculation tests: `python -m unittest discover -s tests`. For database integration checks, first create a separate database named `assetdesk_test`, then set `TEST_DATABASE_URL` to its URL and run the same command. The test suite initializes, clears and reseeds only that dedicated database.

The full-stack app runs locally and does not include user accounts or payment processing. Do not expose it publicly with real inventory or employee data.

## Case study and maintenance

This was an assignment prototype, not a production rollout. The practical workflow is hardware accountability: register a device, assign it to an active employee, release it during offboarding, and monitor recurring software costs. The asset desk separates state transitions from ordinary edits so inventory cannot silently lose its assignee. PostgreSQL constraints provide a second line of defense; the browser demo mirrors the key transitions without pretending to provide persistent storage.

See [CHANGELOG.md](CHANGELOG.md) for the maintenance change and verification steps. No real employees, customer usage or production performance are claimed. Authentication, authorization, audit history and backup/restore would be necessary before a real deployment.
