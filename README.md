# OPCD Expense Portal

Internal expense tracking for OPCD. Next.js (App Router) + Google Sheets + Google Drive.

## Features

- **Submit Expense** — form with live Config dropdowns, Drive bill upload, server-side approval/reimbursement rules
- **Approval Queue** — pending items (> ₹5,000), approve/reject as a selected team member
- **Reimbursement Tracker** — group by payee, mark paid, toggle paid history
- **Cost Report** — pivot by college / Transit / General × sub-categories

## Google Cloud setup (do this first)

1. Create a Google Cloud project and enable **Sheets API** + **Drive API**.
2. Create a **service account**, download a JSON key.
3. Create a Sheet named `OPCD Expense Tracker` with tabs `Config` and `Expenses`.
4. Share the Sheet with the service account `client_email` as **Editor**.
5. Create a Drive folder `OPCD Bills`, share with the same email as **Editor**.
6. Copy Sheet ID and Drive folder ID from their URLs.

See [`docs/sheet-setup.md`](docs/sheet-setup.md) for Config / Expenses headers and starter lists.

## Environment

Copy `.env.example` → `.env.local`:

```
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY=
GOOGLE_SHEET_ID=
GOOGLE_DRIVE_FOLDER_ID=
```

Private key: if stored with literal `\n`, the app replaces them with real newlines at runtime.

## Develop

```bash
npm install
npm run dev
```

Isolation checks (requires real credentials):

```bash
npm run test:google   # reads Config + uploads a dummy PDF
npm test              # business-logic unit tests (no Google needed)
```

## Deploy (Vercel)

Set the four `GOOGLE_*` env vars in the Vercel project. Redeploy after sharing Sheet/Drive with the service account.

## Business rules (server-side)

| Event | Result |
|---|---|
| Create | `Approval Required = Amount > 5000`; status Pending or Not Required; reimbursement N/A if Company Finance else Owed |
| Approve | Status Approved; if Owed → Approved for Payment |
| Reject | Status Rejected; reimbursement forced to N/A |
| Mark Paid | Status Paid + paid date |

Exactly ₹5,000 does **not** require approval (strict `>`).
