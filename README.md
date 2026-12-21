# ATEXRA Billing & Inventory 1.0

## Ubuntu setup

Use Python 3.12 or 3.13 with venv and Node.js 24. Keep TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the repository root .env on your development machine. The .env.example file documents the variable names. Never commit credentials.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
(cd frontend && npm ci)
chmod +x start.sh
./start.sh
```

Use `./start.sh` on its own. It starts both services. To run them in two terminals instead, use `.venv/bin/python backend/app.py` and `cd frontend && npm run dev`. Repeating a command while the billing service is active reports its address. Stop the original command with Ctrl+C before restarting it.

Open http://127.0.0.1:5173 in a browser. Vite proxies /api to Flask on port 5000. Both bind to loopback. Use Ctrl+C to stop both servers. Subsequent launches only need ./start.sh. Turso requires network access. The launcher verifies /api/health through Vite before announcing readiness. Use separate browser profiles to operate two accounts simultaneously.

## Database and deployment

- The default BILLING_DATABASE=turso uses the Marketplace database. Flask-SQLAlchemy uses libSQL for ORM login and schema health. The other operations use the same SQLAlchemy models with parameterized Turso HTTP batches to keep network round trips short. Writes acquire BEGIN IMMEDIATE before allocating IDs or reading stock and commit only after all statements succeed.
- Run `BILLING_DATABASE=sqlite ./start.sh` after stopping the existing services to work locally on instance/billing.db. Set BILLING_DB to select a different existing SQLite file. No automatic synchronization or seeding occurs. Local edits stay local.
- On the Turso-backed local app change the passwords for both accounts in Settings before making the URL public. Both accounts have full access. Use separate browser profiles if signing in concurrently.
- Push the reviewed changes to GitHub. Import the repository root once into Vercel with the committed vercel.json. Its two Services share one project URL. Verify the Marketplace database is connected to Production and exposes TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to the backend. Add SECRET_KEY generated privately with `openssl rand -hex 32`. Keep it stable across deployments. Never use VITE_ for database credentials. Use a separate database for preview environments.
- Leave project build overrides blank. The frontend service runs npm ci and npm run build. Flask serves /api including /api/health. Production rejects SQLite and missing credentials. Test /api/health, login and a refresh of /sales on the deployment domain.

### One-time migration and backups

The existing migration is complete. Do not run migration on startup or during a deployment. For a future empty destination, pause writes and use `.venv/bin/python backend/migrate.py` for inspection. It creates a private local SQLite backup and checks the destination. Only `--apply` creates tables and copies records. The script checks exact schema and row equality, totals, integrity and foreign keys. It leaves identical data alone and refuses mismatched or partial schemas. Keep backups outside version control.

Settings downloads an authenticated SQLite backup of the active database. Turso exports are reconstructed from a consistent read transaction and verified before delivery. The export includes password hashes. Store securely. A local backup does not overwrite Turso.

## First use

Check the company, GSTIN, state codes, units, opening quantities, HSN and GST rates before issuing real bills. Sample taxes are unverified. Update the three customer type labels under Settings. Set selling rates under Pricing. New products initially use purchase cost across tiers.

Choose a buyer before adding products. Search and press Enter to insert the first match. Changing buyers resets manual prices. Use the two-digit place of supply code. Prices exclude GST. Amounts use integer paise, quantities use thousandths, and Python Decimal rounds half up. Each line rounds GST to paise. Local tax assigns any odd paisa to CGST. Sales round to whole rupees. Credit with zero received leaves the invoice unpaid. Choose Cash, UPI or Bank Transfer for collections.

Drafts exist only in the open form. Click an invoice number for payment, printing, PDF and cancellation. Cancellation preserves payment history and restores stock. Manage refunds separately. Opening receivables are edited in Customers. Current stock includes all dates. Outstanding reports include opening balances and the current unpaid portion of invoices dated in the selected period. Refresh to see another operator's changes.



## Verification

```bash
.venv/bin/pytest -q backend
(cd frontend && npm run build)
```

For browser testing, run `./frontend/test-browser.sh` with Playwright Chromium installed. It creates a separate disposable database and starts its own local servers.

ATEXRA — Beyond the Obvious.

## Responsive browser layout

Open the same web address at any screen size. Below 768 px, navigation moves to the bottom and records use cards. Tablets use compact navigation. From 1024 px the desktop sidebar and tables are available. All layouts use the same React frontend, Flask API and SQLite database.

The default address works on the computer running the app. To preview a phone layout there, resize the browser window. For phone access use a trusted HTTPS server serving frontend/dist with SPA fallback to index.html and forwarding /api to Flask. Keep development servers private.

With Playwright Chromium installed, run `./frontend/test-browser.sh` to check the mobile and desktop workflows on a disposable database using ports 5012 and 5192.
