# ATEXRA Billing & Inventory 1.0

## Ubuntu setup

Use Python 3.11+ with venv and Node.js 24 with npm. From this directory, install once with internet access.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
(cd frontend && npm ci)
chmod +x start.sh
./start.sh
```

Open http://127.0.0.1:5173 in a browser. Vite proxies /api to Flask on port 5000. Both bind to loopback. Use Ctrl+C to stop both servers. Subsequent launches only need ./start.sh and work offline. Use separate browser profiles to operate two accounts simultaneously.

| Development user | Initial password |
|---|---|
| admin | Admin@123 |
| operator | Operator@123 |

Both users have full access. Change both passwords under Settings. This setup uses local development servers. Keep them private.

## First use

SQLite initializes in backend/instance/billing.db with six sample products, six buyers and fictional company details. Check the company, GSTIN, state codes, units, opening quantities, HSN and GST rates before issuing real bills. Sample taxes are unverified. Update the three customer type labels under Settings. Set selling rates under Pricing. New products initially use purchase cost across tiers.

Choose a buyer before adding products. Search and press Enter to insert the first match. Changing buyers resets manual prices. Use the two-digit place of supply code. Prices exclude GST. Amounts use integer paise, quantities use thousandths, and Python Decimal rounds half up. Each line rounds GST to paise. Local tax assigns any odd paisa to CGST. Sales round to whole rupees. Credit with zero received leaves the invoice unpaid. Choose Cash, UPI or Bank Transfer for collections.

Drafts exist only in the open form. Click an invoice number for payment, printing, PDF and cancellation. Cancellation preserves payment history and restores stock. Manage refunds separately. Opening receivables are edited in Customers. Current stock includes all dates. Outstanding reports include opening balances and the current unpaid portion of invoices dated in the selected period. Refresh to see another operator's changes.

Settings downloads a consistent SQLite backup including password hashes and customer records. Store securely. To restore, stop both servers, preserve a copy of the current database, replace backend/instance/billing.db with the backup and restart. BILLING_DB can specify an alternate absolute path.

## Verification

```bash
.venv/bin/pytest -q backend
(cd frontend && npm run build)
```

For browser testing, stop the normal servers first. Install Chromium with `cd frontend && npx playwright install chromium` or set CHROME to a compatible executable. From the project root run `BILLING_DB="$(mktemp -d)/test.db" ./start.sh`. In a second terminal run `cd frontend && TEST_DB_ONLY=yes npm test`. This writes an invoice to the running app and exports test documents to /tmp. Only use a disposable database.

The sample-invoice.pdf fixture uses quantities 360, 200, 500, 240, 555 and 240 in seed order. These reproduce the supplied totals. No original invoice images were included. PDF output uses Latin text and Rs. for compatibility with built-in fonts.

ATEXRA — Beyond the Obvious.

## Responsive browser layout

Open the same web address at any screen size. Below 768 px, navigation moves to the bottom and records use cards. Tablets use compact navigation. From 1024 px the desktop sidebar and tables are available. All layouts use the same React frontend, Flask API and SQLite database.

The default address works on the computer running the app. To preview a phone layout there, resize the browser window. For phone access use a trusted HTTPS server serving frontend/dist with SPA fallback to index.html and forwarding /api to Flask. Keep development servers private.

With Playwright Chromium installed, run `./frontend/test-browser.sh` to check the mobile and desktop workflows on a disposable database using ports 5012 and 5192.

## Single Vercel deployment

Use the repository root as one project. The [Vercel Services configuration](https://vercel.com/docs/services/config-reference) in vercel.json routes /api and its subpaths to the Flask service. The Vite service builds frontend/dist and handles browser history fallback. Keep both variables in the Production environment only. Use a separate database and key if enabling previews.

1. Create a Supabase project. Copy the [transaction pooler URI](https://supabase.com/docs/guides/database/connecting-to-postgres) on port 6543 from Connect, replacing the password placeholder with the URL-encoded password.
2. Pause local billing. Run `./migrate.sh` in the repository root on the machine with the original database. Enter the pooler URI when prompted. If a login still has a sample password, the script asks for a new production password. Save the generated SECRET_KEY securely. The local logins stay unchanged. Resume billing on the deployed site after checking the imported data.
3. Push the deployment commit to GitHub and import that repository once in Vercel. Use the repository root with no custom build overrides. Set DATABASE_URL to the same URI and SECRET_KEY to the generated key, then deploy. Open the deployment URL, sign in, and refresh /sales to check routing.

The importer defaults to backend/instance/billing.db. Pass `--source /absolute/path/to/backup.db` for another SQLite file. A read-only check runs with `.venv/bin/python backend/migrate.py`. The importer creates the private atexra_billing schema in a transaction, checks rows and ID sequences, and refuses to replace an existing schema. It does not sync later changes. The production app never initializes or seeds a database. Download database backup returns a compressed JSON snapshot on PostgreSQL. Use Supabase database backups for full recovery. Local backups retain the SQLite format.

The previously tracked instance/secret may remain in Git history. Never reuse it in production. Keep both deployment secrets out of client-side variables, Git and build logs.
