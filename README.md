# Nexus AI — Next-Gen IT Helpdesk (MERN + Power BI)

A production-ready MERN (Native MongoDB Driver, Express.js, React, Node.js) IT Helpdesk application featuring dark-neon glassmorphic UI, strict server-enforced Role-Based Access Control (Employee, Technician, Admin), real Remote Access network reachability probes, asset-driven Run Diagnostics with per-check timeouts, managed Departments with bulk reassignment, Knowledge Base, live-computed Analytics, and incremental Power BI Push Dataset integration.

---

## Folder Structure

```text
nexus-ai-helpdesk/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── scripts/
│   │   ├── seed.js                  # Wipes & reseeds DB + uploads + generates PNG/PDF attachments
│   │   └── setupPowerBI.js          # One-time Power BI Push dataset + 3 tables creation script
│   ├── src/
│   │   ├── app.js                   # Express app, cross-origin CORS, API routing, error handler
│   │   ├── server.js                # Single-process entrypoint + Power BI push timer
│   │   ├── config/
│   │   │   ├── db.js                # Single shared native MongoDB driver module
│   │   │   └── env.js               # Environment configuration loader
│   │   ├── middleware/
│   │   │   ├── auth.js              # JWT authentication & requireRole() RBAC guard
│   │   │   ├── upload.js            # Multer attachment upload (images & PDFs <= 5 MB)
│   │   │   └── errorHandler.js      # Centralized error formatting
│   │   ├── routes/
│   │   │   ├── auth.routes.js
│   │   │   ├── ticket.routes.js
│   │   │   ├── tools.routes.js      # Remote Access & Run Diagnostics (Technician/Admin)
│   │   │   ├── analytics.routes.js  # Live MongoDB aggregations scoped by role
│   │   │   ├── kb.routes.js
│   │   │   ├── user.routes.js       # Admin-only user directory (rendered inside Settings)
│   │   │   ├── department.routes.js # Admin-only CRUD + bulk reassignment + safe delete
│   │   │   ├── settings.routes.js   # Role-scoped settings panels
│   │   │   └── powerbi.routes.js    # Admin-only Power BI status & Push Now
│   │   └── services/
│   │       ├── diagnostics.service.js
│   │       ├── powerbi.service.js
│   │       └── validation.service.js
│   ├── tests/
│   │   └── api.test.js
│   └── uploads/                     # Local attachment disk storage (configurable via UPLOAD_DIR)
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js               # Local dev proxy (/api -> http://localhost:5000)
    ├── vercel.json                  # SPA fallback for Vercel
    └── public/
        ├── _redirects               # SPA fallback for Netlify
        └── assets/                  # Drop user-supplied PNG/SVG illustrations here
            ├── README.md
            ├── robot-hero.svg       # Placeholder 3D robotic assistant
            ├── ai-assistant.svg     # Placeholder AI assistant
            └── ai-insights.svg      # Placeholder AI chip core
```

---

## Local Setup & Running the App

### 1. Prerequisites
- **Node.js** 18+ (tested with Node 24)
- **MongoDB Community Server** running locally on `mongodb://localhost:27017` (or a hosted MongoDB Atlas URI)

### 2. Start MongoDB Locally
On Windows (PowerShell / Services):
```powershell
net start MongoDB
```
On macOS / Linux:
```bash
brew services start mongodb-community   # macOS
# or: sudo systemctl start mongod       # Linux
```

### 3. Configure & Seed the Backend
```bash
cd backend
cp .env.example .env
npm install
npm run seed
```
**What `npm run seed` does:**
- Deletes any existing files inside `UPLOAD_DIR` (`./uploads`)
- Wipes and recreates `departments`, `users`, `tickets` (1,248 tickets matching initial Admin metrics: 1,248 Total, 342 Open, 906 Resolved, 2.4 hrs Avg Resolution, 94.2% SLA Resolution Rate, 12 min Avg Response, 4.9/5 Satisfaction), `ticket_messages`, `ticket_activity`, `assets`, `kb_articles`, `settings`, and `integration_state`
- Generates real placeholder `.png` and `.pdf` attachment files for seeded Ticket `#TK-1007`
- Seeds one Admin (`john@nexusai.com`), four Technicians (`sarah@nexusai.com`, `mike@nexusai.com`, `elena@nexusai.com`, `david@nexusai.com`), and one Employee (`alex@nexusai.com`), all sharing the default password **`Password123!`**

### 4. Start the Backend Dev Server
```bash
cd backend
npm run dev
```
The API server starts on `http://localhost:5000`. If Power BI credentials are blank in `.env`, the backend logs `[PowerBI] Integration disabled` and runs normally on MongoDB data alone.

### 5. Configure & Start the Frontend Dev Server
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests directly to `http://localhost:5000`.

### 6. Exercising Roles, Sign-Up, and Log Out
1. On the Landing / Sign-In screen, use the **Quick Seeded Role Switcher** to jump straight into **Employee**, **Technician** (choose any seeded technician), or **Admin**, or enter any seeded email with password `Password123!`.
2. Navigate through the persistent 7-item sidebar (**Dashboard**, **Tickets**, **Create Ticket**, **My Tickets**, **Knowledge Base**, **Analytics**, **Settings**). Notice the active role badge in the top bar.
3. Click your profile menu in the top-right and select **Log out** to return to the Sign-In screen.
4. Click **Sign Up** on the Sign-In card to register a new Employee account (duplicate emails are rejected with `409 Conflict`).

---

## Power BI Push Integration Setup

Power BI push remains **disabled by default** until credentials are supplied in `backend/.env`.

1. Register an Azure AD App in Microsoft Entra ID with Power BI Service `Dataset.ReadWrite.All` permissions (and enable service principal access in the Power BI Admin Portal for your workspace).
2. Add these variables to `backend/.env`:
   ```env
   POWERBI_CLIENT_ID=<your-azure-app-client-id>
   POWERBI_CLIENT_SECRET=<your-azure-app-client-secret>
   POWERBI_TENANT_ID=<your-azure-tenant-id>
   POWERBI_WORKSPACE_ID=<your-powerbi-workspace-group-id>
   POWERBI_PUSH_INTERVAL_MINUTES=1
   ```
3. Run the **one-time dataset setup script** before the first push:
   ```bash
   cd backend
   npm run setup:powerbi
   ```
   This creates the `NexusAIHelpdesk` Push dataset with three related tables (`tickets`, `departments`, `categories`) and prints the generated `Dataset ID`.
4. Copy the printed ID into `backend/.env`:
   ```env
   POWERBI_DATASET_ID=<printed-dataset-id>
   ```
5. Restart the backend (`npm run dev` or `npm start`).
   - **Scheduled Timer:** Runs in-process every `POWERBI_PUSH_INTERVAL_MINUTES` (default `1` minute).
   - **Immediate Push:** Automatically triggered whenever a ticket is created, updated, or receives a message, or when a department is updated/reassigned.
   - **Manual "Push Now":** Available to Admins in **Analytics** and **Settings → Integrations**.

---

## Split-Host Production Deployment Notes

### Backend (Render Web Service)
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Environment Variables on Render:**
  - `NODE_ENV=production`
  - `MONGODB_URI=<your-mongodb-atlas-connection-string>`
  - `MONGODB_DB_NAME=nexus_ai_helpdesk`
  - `JWT_SECRET=<strong-random-64-char-secret>`
  - `ALLOWED_ORIGINS=https://your-frontend.netlify.app` (or Vercel URL; comma-separated if multiple)
  - `UPLOAD_DIR=/var/data/uploads` (mount a Render Persistent Disk at `/var/data` so uploaded attachments survive redeploys; falls back to `./uploads` on ephemeral disk)
  - `POWERBI_*` variables if enabling Power BI push
- Run `npm run seed` once against your production Atlas URI (e.g. via Render Shell or locally with `MONGODB_URI` set).

### Frontend (Netlify or Vercel Static Site)
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Publish / Output Directory:** `dist`
- **Environment Variables on Netlify / Vercel:**
  - `VITE_API_BASE_URL=https://your-backend-service.onrender.com` (exact Render URL with **no trailing slash**)
- Do **not** add `/api` proxy rewrites on Netlify/Vercel—the React app calls `VITE_API_BASE_URL` directly using CORS. SPA fallback routing (`_redirects` and `vercel.json`) is already included.

---

## Troubleshooting

- **MongoDB Connection Failed (`ECONNREFUSED 127.0.0.1:27017`):**
  Verify the local MongoDB service is running (`net start MongoDB` on Windows) or check `MONGODB_URI` in `backend/.env`.
- **CORS Blocked Across Origins:**
  Ensure `ALLOWED_ORIGINS` on Render matches the exact frontend origin (`https://your-site.netlify.app` with no trailing slash).
- **Frontend Requests Hit 404 or Wrong Host in Production:**
  Confirm `VITE_API_BASE_URL` was set in Netlify/Vercel *before* running `npm run build` (Vite bakes `VITE_*` variables at build time).
- **JWT Errors / Unexpected Logouts:**
  Ensure `JWT_SECRET` is identical across restarts and does not rotate unexpectedly; verify system clock sync if tokens expire early.
- **Power BI Authentication / Push Failures:**
  Confirm the Azure AD Service Principal is added as an Admin/Member of the target Power BI workspace and that `Service principals can use Fabric APIs` is enabled in the Power BI Tenant Admin settings. Re-check `POWERBI_DATASET_ID` from `npm run setup:powerbi`.
- **Upload Directory Permissions (`EACCES` / `ENOENT`):**
  Verify `UPLOAD_DIR` points to a writable path (on Render, ensure the Persistent Disk mount path matches `UPLOAD_DIR`). Note that uploads are capped at 5 MB and restricted to PNG, JPG, GIF, WEBP, and PDF files.
- **Remote Access Probe Failures:**
  Target hosts must be resolvable and listening on the specified TCP port; firewalled or closed ports return `ECONNREFUSED` or `Connection timed out`.
- **Run Diagnostics Timeouts:**
  Each check on an asset record enforces its configured `timeoutMs` independently (e.g., `AST-104` targets non-routable `192.0.2.1` to verify timeout handling).
- **Duplicate-Email Registration (`409 Conflict`):**
  `POST /api/auth/register` rejects existing emails cleanly; sign in with that email or register with a new address.
- **Department Deletion Blocked (`409 Conflict`):**
  By design, the server rejects deleting any department that still has attached users or tickets. Open **Settings → Departments**, click **Bulk Reassign**, move all users and tickets to another department, and then delete.
