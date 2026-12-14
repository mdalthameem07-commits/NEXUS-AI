# Nexus AI — Next-Gen IT Helpdesk (MERN + Gemini AI + Power BI)

A production-ready MERN (Native MongoDB Driver, Express.js, React, Node.js) IT Helpdesk & ITSM SaaS platform featuring a dark-neon glassmorphic UI, strict server-enforced Role-Based Access Control (`Employee`, `Technician`, `Admin`), Google Gemini AI integration with automatic fallback and MongoDB conversation persistence, real Remote Access TCP network probes, asset-driven Run Diagnostics with per-check timeouts, managed Departments with bulk reassignment, Admin Recycle Bin (30-day recovery), Knowledge Base, live-computed Analytics & Reports, and incremental Power BI Push Dataset sync.

---

## Key Features

- **Futuristic SaaS Landing & Separate Auth Flows:** Dedicated Landing Page (`/`), Sign-In (`/login`), and Sign-Up (`/signup`) routes with JWT authentication (`bcrypt` password hashing) and strict server-side RBAC.
- **Role-Scoped Command Center Dashboard:** Tailored metrics and views for **Admin** (global operations), **Technician** (assigned tickets & workspace tools), and **Employee** (personal tickets), complete with time-of-day greetings, SVG trend charts, SLA compliance gauge, department rings, and System Health telemetry.
- **Gemini AI Assistant & Multi-Turn Persistence:** Interactive AI assistant on the Dashboard and Create Ticket triage panel powered by Google Gemini (`gemini-3.5-flash-lite` default), automatic multi-tier fallback (OpenAI if configured → built-in live MongoDB Nexus AI engine), and per-user/per-channel history persisted in MongoDB (`ai_conversations`).
- **Interactive Ticket Lifecycle & Diagnostics Tools:**
  - Create tickets with drag-and-drop attachment uploads (PNG/JPG/GIF/WEBP/PDF, max `5 MB` enforced server-side).
  - Real-time chat conversation timeline and immutable activity audit log on every ticket change.
  - **Remote Access:** Performs live TCP reachability probes against technician-selected hosts and ports, reporting measured latency or exact failure reasons.
  - **Run Diagnostics:** Executes database-defined checks per asset record (`AST-*`) with independent per-check timeouts.
- **Analytics & Reports Command Center:** Date-range & department filtering, 6 live KPI cards, Ticket Analytics (Incoming vs. Resolved + Ticket Status donut), Priority Distribution donut, AI Insights modal, SLA & Agent Performance, Root Cause Analysis, Predictive Forecast + SLA Breach Risk, CSV export, Print/PDF support, and Admin Power BI sync.
- **Admin Settings & Recycle Bin:** Role-scoped Settings with User Directory, Managed Departments (bulk reassignment + protected deletion), Security policies, Power BI Integrations, and an **Admin Recycle Bin** offering 30-day soft-delete recovery (`Restore`, `Delete Forever`, `Empty Recycle Bin`) for accidentally deleted Tickets and Knowledge Base articles.

---

## Folder Structure

```text
nexus-ai-helpdesk/
├── .gitignore
├── README.md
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
│   │   │   ├── db.js                # Shared native MongoDB driver connection & indexes
│   │   │   └── env.js               # Environment configuration loader
│   │   ├── middleware/
│   │   │   ├── auth.js              # JWT authentication & requireRole() RBAC guard
│   │   │   ├── upload.js            # Multer attachment upload (images & PDFs <= 5 MB)
│   │   │   └── errorHandler.js      # Centralized error formatting
│   │   ├── routes/
│   │   │   ├── ai.routes.js         # Gemini AI chat + auto fallback + MongoDB history
│   │   │   ├── analytics.routes.js  # Live Dashboard, Reports & Public Summary aggregations
│   │   │   ├── auth.routes.js       # Login, Signup, /me & seeded-account metadata
│   │   │   ├── department.routes.js # Admin-only CRUD + bulk reassignment + safe delete
│   │   │   ├── kb.routes.js         # Knowledge Base CRUD + Recycle Bin soft-delete
│   │   │   ├── powerbi.routes.js    # Admin-only Power BI status & Push Now
│   │   │   ├── settings.routes.js   # Role-scoped Settings & Admin Recycle Bin endpoints
│   │   │   ├── ticket.routes.js     # Role-scoped Ticket CRUD, chat, activity & attachments
│   │   │   ├── tools.routes.js      # Remote Access & Run Diagnostics (Technician/Admin)
│   │   │   └── user.routes.js       # Admin-only user directory (rendered inside Settings)
│   │   └── services/
│   │       ├── diagnostics.service.js
│   │       ├── powerbi.service.js
│   │       ├── recycleBin.service.js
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
    ├── public/
    │   ├── _redirects               # SPA fallback for Netlify
    │   └── assets/                  # Drop user-supplied PNG/SVG illustrations here
    │       ├── README.md
    │       ├── robot-hero.svg
    │       ├── ai-assistant.svg
    │       └── ai-insights.svg
    └── src/
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── context/AuthContext.jsx
        ├── services/api.js
        ├── components/
        │   ├── Common/              # Charts, AssetImage, StatusBadge, Toast
        │   ├── Landing/             # LandingGraphics
        │   └── Layout/              # AppShell, Sidebar, TopBar, Footer
        └── pages/
            ├── LandingPage.jsx
            ├── LoginPage.jsx
            ├── SignupPage.jsx
            ├── DashboardPage.jsx
            ├── TicketsPage.jsx
            ├── TicketDetailPage.jsx
            ├── CreateTicketPage.jsx
            ├── KnowledgeBasePage.jsx
            ├── AnalyticsPage.jsx
            └── SettingsPage.jsx
```

---

## Local Setup & Running the App

### 1. Prerequisites
- **Node.js** 18+ (tested with Node 24)
- **MongoDB Community Server** running locally on `mongodb://localhost:27017` (or a MongoDB Atlas connection string)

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
**Optional AI & Environment Settings (`backend/.env`):**
- `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `UPLOAD_DIR`
- `GEMINI_API_KEY` (leave blank to automatically use the built-in live MongoDB Nexus AI engine; set a Gemini key to enable Gemini primary responses with `GEMINI_MODEL=gemini-3.5-flash-lite`)
- `OPENAI_API_KEY` (optional secondary fallback if Gemini fails)

**What `npm run seed` does:**
- Clears files in `UPLOAD_DIR` (`./uploads`)
- Wipes and recreates `departments`, `users`, `tickets` (1,248 seeded tickets with `#TK-1007` and sample `.png`/`.pdf` attachments), `ticket_messages`, `ticket_activity`, `assets`, `kb_articles`, `settings`, and `integration_state`
- Seeds Admin, Technician (`sarah@nexusai.com`, `mike@nexusai.com`, `elena@nexusai.com`, `david@nexusai.com`), and Employee (`alex@nexusai.com`) accounts sharing default password **`Password123!`**

### 4. Start the Backend Server & Run Tests
```bash
cd backend
npm run dev      # Starts API server on http://localhost:5000
npm test         # Runs backend unit & diagnostic probe tests
```

### 5. Configure & Start the Frontend Dev Server
```bash
cd frontend
cp .env.example .env
npm install
npm run dev      # Starts Vite dev server on http://localhost:5173
```
Vite proxies `/api/*` requests to `http://localhost:5000` during local development.

---

## Power BI Push Integration Setup

Power BI push remains **disabled by default** until Azure AD credentials are configured in `backend/.env`:

1. Register an Azure AD App in Microsoft Entra ID with Power BI Service `Dataset.ReadWrite.All` permission and enable service principal access in your Power BI Admin Portal.
2. Set `POWERBI_CLIENT_ID`, `POWERBI_CLIENT_SECRET`, `POWERBI_TENANT_ID`, `POWERBI_WORKSPACE_ID`, and `POWERBI_PUSH_INTERVAL_MINUTES=1` in `backend/.env`.
3. Run the one-time dataset setup script:
   ```bash
   cd backend
   npm run setup:powerbi
   ```
4. Add the printed `POWERBI_DATASET_ID` to `backend/.env` and restart the backend.
   - **In-Process Timer:** Runs every `POWERBI_PUSH_INTERVAL_MINUTES` (default `1` minute).
   - **Immediate Push:** Triggered automatically on ticket create, update, message, soft-delete/restore, and department changes.
   - **Manual Trigger:** **Power BI Sync / Push Now** in **Analytics** and **Settings → Integrations**.

---

## Split-Host Production Deployment

### Backend (Render Web Service)
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Environment Variables:** `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `ALLOWED_ORIGINS` (exact frontend URL, comma-separated if multiple), `UPLOAD_DIR=/var/data/uploads` (with Render Persistent Disk mounted at `/var/data`), and optional `GEMINI_API_KEY` / `POWERBI_*`.

### Frontend (Netlify or Vercel Static Site)
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:** `VITE_API_BASE_URL=https://your-backend-service.onrender.com` (no trailing slash). SPA fallback routing (`public/_redirects` and `vercel.json`) is preconfigured.

---

## Troubleshooting

- **MongoDB Connection Failed (`ECONNREFUSED 127.0.0.1:27017`):** Start local MongoDB (`net start MongoDB`) or verify `MONGODB_URI` in `backend/.env`.
- **CORS Blocked Across Origins:** Ensure `ALLOWED_ORIGINS` matches the exact frontend origin (no trailing slash).
- **Frontend Requests Miss Production API:** Ensure `VITE_API_BASE_URL` is configured *before* running `npm run build`.
- **Gemini AI Returns HTTP 404 or Falls Back:** Confirm `GEMINI_MODEL` uses an active model (default `gemini-3.5-flash-lite`); if unavailable, `ai.routes.js` automatically falls back to OpenAI (if set) or the live MongoDB Nexus AI engine without failing the chat request.
- **Department Deletion Blocked (`409 Conflict`):** Open **Settings → Departments**, click **Bulk Reassign** to move attached users and tickets first, then delete.
- **Accidentally Deleted Tickets or KB Articles:** Admins can open **Settings → Recycle Bin** within 30 days to restore deleted items cleanly back to their previous state or purge them permanently.
