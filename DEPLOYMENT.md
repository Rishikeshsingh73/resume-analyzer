# Cloud Deployment & Production Verification Guide

This project uses a decoupled 4-tier cloud architecture:

| Component | Folder | Recommended Host | Port / Runtime |
|---|---|---|---|
| **Database** | `database/` (Mongoose ODM) | **MongoDB Atlas** (M0 Free / Dedicated) | Managed TLS (`mongodb+srv://`) |
| **AI Microservice** | `ai-resume-analyzer/` | **Render** or **Railway** (Docker / Python 3.14) | FastAPI + Uvicorn (`$PORT`) |
| **Backend API** | `backend/` | **Render** or **Railway** (Node.js 22) | Express 5 (`$PORT`) |
| **Frontend SPA** | `frontend/` | **Vercel** | Vite React static build (`dist/`) |

---

## 1. Database — MongoDB Atlas

1. Create or open your cluster in [MongoDB Atlas](https://cloud.mongodb.com).
2. Under **Database Access**, ensure a user exists with `readWriteAnyDatabase` (or `readWrite` on `resume_analyzer`).
3. Under **Network Access**, allow your Backend host outbound IPs (or `0.0.0.0/0` if using dynamic Render/Railway IPs).
4. Copy the connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster-host>/resume_analyzer?retryWrites=true&w=majority
   ```

---

## 2. AI Service + Backend — Render Blueprint (or Railway)

### Option A: Render (`render.yaml`)
1. Push this repository to GitHub (`.gitignore` excludes `.env`, `node_modules`, `venv`, and `uploads`).
2. In Render Dashboard, click **New + -> Blueprint** and select your repository.
3. Render reads [`render.yaml`](./render.yaml) and provisions:
   - `resume-analyzer-ai` (`ai-resume-analyzer/Dockerfile`)
   - `resume-analyzer-backend` (`backend/`, auto-wired with `AI_SERVICE_URL` pointing to `resume-analyzer-ai`)
4. Set the prompted secrets in Render:
   - `MONGODB_URI`: your MongoDB Atlas connection string
   - `CORS_ORIGIN`: your Vercel frontend URL (e.g. `https://resume-analyzer.vercel.app`)
   - `CORS_ORIGINS` (on AI service): your backend Render URL (e.g. `https://resume-analyzer-backend.onrender.com`)

### Option B: Railway (`backend/railway.json` & `ai-resume-analyzer/railway.json`)
1. Create a Railway project with two services from the same GitHub repo:
   - Service 1 Root Directory: `ai-resume-analyzer`
   - Service 2 Root Directory: `backend`
2. Set environment variables using [`ai-resume-analyzer/.env.production.example`](./ai-resume-analyzer/.env.production.example) and [`backend/.env.production.example`](./backend/.env.production.example).

---

## 3. Frontend — Vercel (`frontend/vercel.json`)

1. Import the repository in [Vercel](https://vercel.com/new) with **Root Directory** set to `frontend`.
2. Vercel auto-detects Vite and applies [`frontend/vercel.json`](./frontend/vercel.json) (SPA routing rewrite + security headers).
3. Add Environment Variable in Vercel Project Settings:
   - `VITE_API_URL` = `https://<your-backend-domain>/api`
4. Deploy and copy the production Vercel URL (e.g. `https://resume-analyzer.vercel.app`) back into the Backend `CORS_ORIGIN` env var.

---

## 4. Production Environment Variables Checklist

### Frontend (`frontend/.env.production.example`)
- `VITE_API_URL`: `https://<backend-domain>/api`

### Backend (`backend/.env.production.example`)
- `NODE_ENV`: `production`
- `PORT`: provided automatically by host (fallback `5000`)
- `MONGODB_URI`: `mongodb+srv://...`
- `JWT_SECRET`: strong 64-char random secret
- `JWT_EXPIRES_IN`: `7d`
- `CORS_ORIGIN`: `https://<frontend-domain>` (comma-separated if multiple)
- `AI_SERVICE_URL`: `https://<ai-service-domain>`
- `AI_SERVICE_TIMEOUT_MS`: `20000`
- `MAX_FILE_SIZE_BYTES`: `10485760`

### AI Service (`ai-resume-analyzer/.env.production.example`)
- `ENV`: `production`
- `HOST`: `0.0.0.0`
- `PORT`: provided automatically by host (fallback `8000`)
- `CORS_ORIGINS`: `https://<backend-domain>`

---

## 5. Test All Live API URLs

Run the end-to-end verification script against your deployed URLs:

```bash
node scripts/test-api-urls.mjs \
  --frontend https://<your-frontend>.vercel.app \
  --backend https://<your-backend>.onrender.com \
  --ai https://<your-ai-service>.onrender.com
```
