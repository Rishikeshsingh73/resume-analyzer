# Live Production Deployment & Verification Guide

This project uses a decoupled 4-tier cloud architecture:

| Component | Folder | Recommended Host | Port / Runtime |
|---|---|---|---|
| **Database** | `database/` (Mongoose ODM) | **MongoDB Atlas** (M0 Free / Dedicated) | Managed TLS (`mongodb+srv://`) |
| **AI Microservice** | `ai-resume-analyzer/` | **Render** or **Railway** (Docker / Python 3.14) | FastAPI + Uvicorn (Port `8000` locally, `$PORT` in cloud) |
| **Backend API** | `backend/` | **Render** or **Railway** (Node.js 20+) | Express 5 (Port `5000` locally, `$PORT` in cloud) |
| **Frontend SPA** | `frontend/` | **Vercel** | Vite React static build (`dist/`) |

> **Security Note:** Never commit `.env` files, database passwords, or `JWT_SECRET` values to Git. `.gitignore` excludes all `.env` files, `node_modules/`, `venv/`, runtime uploads, and local fallback DB snapshots. Set all secrets directly in your hosting provider's dashboard.

---

## Step 1: Database — MongoDB Atlas Setup

1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com) and create or open your cluster.
2. Go to **Database Access** → **Add New Database User**:
   - Create a dedicated username and strong password (avoid special characters like `@`, `:`, `/` unless URL-encoded).
   - Grant `readWrite` access to the `resume_analyzer` database (or `readWriteAnyDatabase`).
3. Go to **Network Access** → **Add IP Address**:
   - For local testing from your machine: add your current public IP address.
   - For cloud hosting on Render / Railway (which use dynamic outbound IPs unless static IPs are configured): allow `0.0.0.0/0` (or add your provider's static outbound IP ranges).
4. Go to **Database** → **Connect** → **Drivers (Node.js)** and copy your connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster-host>/resume_analyzer?retryWrites=true&w=majority
   ```
5. Verify your local Atlas connection without exposing secrets:
   ```bash
   cd backend
   npm run test:db
   ```

---

## Step 2: Python AI Resume Analyzer Microservice (Port 8000)

The AI service (`ai-resume-analyzer/main.py`) handles PDF/DOCX/TXT text extraction, ATS scoring, skill extraction, and job-skill matching. It accepts both local file paths and cross-host `fileContentBase64` payloads.

### Local Run (Port 8000)
```bash
cd ai-resume-analyzer
# Activate your Python virtual environment
uvicorn main:app --host 0.0.0.0 --port 8000
```
Verify health at `http://127.0.0.1:8000/health`.

### Cloud Deployment (Render or Railway)
- **Render**:
  - Defined automatically in [`render.yaml`](./render.yaml) under `resume-analyzer-ai` (`runtime: docker`, `rootDir: ai-resume-analyzer`, `healthCheckPath: /health`).
  - **Environment Variables**:
    - `ENV=production`
    - `HOST=0.0.0.0`
    - `CORS_ORIGINS=https://<your-backend-domain>` (comma-separated if multiple)
- **Railway**:
  - Create a new service pointing to Root Directory `ai-resume-analyzer` (uses [`ai-resume-analyzer/railway.json`](./ai-resume-analyzer/railway.json) and [`ai-resume-analyzer/Dockerfile`](./ai-resume-analyzer/Dockerfile)).
  - Set `ENV=production`, `HOST=0.0.0.0`, `CORS_ORIGINS=https://<your-backend-domain>`.
- Copy the deployed AI service public URL (e.g. `https://resume-analyzer-ai.onrender.com`).

---

## Step 3: Node.js Express Backend API

The backend (`backend/index.js`) handles authentication, multi-company & job management, candidate applications, RBAC, and resume file uploads/downloads.

### File Upload & Ephemeral Cloud Storage Resilience
- Resumes (`PDF`, `DOCX`, `DOC`, `TXT`, up to `10MB` via `MAX_FILE_SIZE_BYTES`) are stored under `backend/uploads/resumes/` with sanitized filenames and served only behind authenticated owner/recruiter endpoints (never publicly).
- Because cloud free-tier containers (Render Free / Railway without persistent volumes) have ephemeral local disks, `backend` also stores `fileContentBase64` (excluded by default via Mongoose `select: false`) on the `Resume` record so resume downloads continue working even after container restarts.
- Company logos (`PNG`, `JPG`, `WEBP`, `SVG`, up to `5MB`) are stored under `backend/uploads/logos/`. On Render/Railway, attach a persistent disk mounted at `/app/uploads` if you want uploaded company logo images to persist across redeploys.

### Cloud Deployment (Render or Railway)
- **Option A — Render Blueprint (`render.yaml`)**:
  1. Push this repository to GitHub.
  2. In Render Dashboard, click **New + → Blueprint** and select your repository.
  3. Render reads [`render.yaml`](./render.yaml) and provisions both `resume-analyzer-ai` and `resume-analyzer-backend`.
  4. Fill in the prompted secrets for `resume-analyzer-backend`:
     - `MONGODB_URI`: your MongoDB Atlas connection string from Step 1
     - `AI_SERVICE_URL`: the public URL of `resume-analyzer-ai` from Step 2 (e.g. `https://resume-analyzer-ai.onrender.com`)
     - `CORS_ORIGIN`: your Vercel frontend URL from Step 4 (update once Vercel deploys)
- **Option B — Railway (`backend/railway.json`)**:
  1. Create a second service in your Railway project with Root Directory `backend` (uses [`backend/railway.json`](./backend/railway.json)).
  2. Configure the production environment variables listed in [`backend/.env.production.example`](./backend/.env.production.example).

Copy your deployed Backend URL (e.g. `https://resume-analyzer-backend.onrender.com`).

---

## Step 4: React Frontend SPA (Vercel)

1. Import the repository in [Vercel](https://vercel.com/new) and set **Root Directory** to `frontend`.
2. Vercel auto-detects Vite and applies [`frontend/vercel.json`](./frontend/vercel.json) (SPA rewrite to `/index.html` and security headers).
3. Under **Settings → Environment Variables**, add:
   - `VITE_API_URL` = `https://<your-backend-domain>/api` (e.g. `https://resume-analyzer-backend.onrender.com/api`)
4. Deploy the project and copy your production Vercel URL (e.g. `https://resume-analyzer.vercel.app`).

---

## Step 5: Wire CORS & Environment Variables Across Services

Once all 3 services have live URLs, verify these exact cross-service variables:

### 1. Backend (`backend/.env.production.example`)
- `NODE_ENV=production`
- `PORT` (provided automatically by Render/Railway; `5000` locally)
- `MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/resume_analyzer?retryWrites=true&w=majority`
- `JWT_SECRET=<strong-64-char-random-secret>` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
- `JWT_EXPIRES_IN=7d`
- `CORS_ORIGIN=https://<your-frontend>.vercel.app` (comma-separated if you also include a custom domain)
- `AI_SERVICE_URL=https://<your-ai-service-domain>`
- `AI_SERVICE_TIMEOUT_MS=20000`
- `MAX_FILE_SIZE_BYTES=10485760`
- `BREVO_API_KEY=<your-brevo-v3-api-key>` (required on Render Free Tier, which blocks outbound SMTP ports 25/465/587)
- `BREVO_SENDER_EMAIL=<your-verified-sender-email-in-brevo>`
- `BREVO_SENDER_NAME=SmartCareer AI`
- `OTP_EXPIRY_MINUTES=10`
- `OTP_RESEND_COOLDOWN_SECONDS=30`

### 2. Python AI Service (`ai-resume-analyzer/.env.production.example`)
- `ENV=production`
- `HOST=0.0.0.0`
- `PORT` (provided automatically by Render/Railway; `8000` locally)
- `CORS_ORIGINS=https://<your-backend-domain>`

### 3. Frontend (`frontend/.env.production.example`)
- `VITE_API_URL=https://<your-backend-domain>/api`

> **Important:** After changing `VITE_API_URL` in Vercel, trigger a **Redeploy** so Vite embeds the updated API URL into the static bundle. After updating `CORS_ORIGIN` on Render/Railway, let the backend service restart.

---

## Step 6: Docker Compose (Optional Self-Hosted / Local Production Simulation)

To run MongoDB, Python AI service (port `8000`), Backend (port `5000`), and Nginx Frontend (port `3000`) together via Docker:
```bash
docker compose up --build -d
```

---

## Step 7: Test All Production API Connections

Run the automated end-to-end API verification script [`scripts/test-api-urls.mjs`](./scripts/test-api-urls.mjs) against your live deployed URLs (or local preview URLs):

```bash
node scripts/test-api-urls.mjs \
  --frontend https://<your-frontend>.vercel.app \
  --backend https://<your-backend-domain> \
  --ai https://<your-ai-service-domain>
```

This tests:
- Frontend reachability & SPA routing (`/`, `/dashboard`)
- AI Service health, parsing, skill extraction, resume analysis, skill matching, and job recommendation
- Backend root & deep health check (`/api/health?deep=true`, verifying `aiService.alive === true`)
- CORS preflight (`OPTIONS`) from your Frontend origin
- Recruiter & Candidate registration, login, `/api/auth/me`, job posting, resume upload connected to live AI service (`aiService.status === 'connected'`), job matching, applying, shortlisting, and cleanup.
