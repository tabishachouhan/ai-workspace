<div align="center">

  # ⚡ AI WORKSPACE
  ### *Turn raw documents into verified executive intelligence — zero hallucinations.*

  <br />

  [![Deploy with Vercel](https://img.shields.io/badge/Frontend-Vercel-black?style=for-the-badge&logo=vercel)](https://ai-workspace-gamma-six.vercel.app)
  [![Deploy on Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://ai-workspace-h8lp.onrender.com)
  [![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
  [![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini-8E44AD?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev)
  [![Prisma](https://img.shields.io/badge/Database-PostgreSQL_|_pgvector-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://prisma.io)

  <br />

  [🌐 **Live App**](https://ai-workspace-gamma-six.vercel.app) • [🧠 **RAG Architecture**](#-how-it-works-rag-architecture) • [⚡ **Quickstart**](#-quickstart-run-locally) • [🚀 **Deployment**](#-production-deployment)

  ---

</div>

## 🌟 Why AI Workspace?

> **The Problem:** Generic AI chatbots hallucinate facts, guess page numbers, and fabricate quotes.  
> **The Solution:** **AI Workspace** is a grounded document intelligence desk. Every answer is retrieved from your uploaded PDF chunks using vector similarity search (`pgvector`) and synthesized strictly from your sources.

---

## ✨ Key Features

<details open>
<summary><strong>🎨 1. Liquid Metallic Glass UI & Dual Theme Preference</strong></summary>

- **Dark Obsidian & Light Pink-Glow Modes:** Built-in theme toggle persisted in `localStorage`, switching seamlessly between **Dark Liquid Metallic Glass** and **Light Soft-Pink Glow**.
- **Glossy Chrome Interactions:** Specular metallic buttons, physics-damped 3D hero preview (`Framer Motion`), and frosted glass cards (`backdrop-filter: blur(22px)`).
- **Editorial Typography:** *Instrument Serif* display headings paired with *Work Sans* body copy and *IBM Plex Mono* metadata pills.
</details>

<details open>
<summary><strong>📑 2. Autonomous Document Research Desk</strong></summary>

- **Frictionless PDF Ingestion:** Upload PDFs to Supabase Storage with live status tracking (`PENDING` → `PROCESSING` → `DONE`).
- **1-Click Executive Prompts:** Instant prompt starters (*"Executive Summary"*, *"Qualifications & Achievements"*, *"Key Metrics & Timeline"*).
- **Verified Source Receipts:** Every answer displays the verified chunk count used to ground the response.
- **Multi-Format Export:** Export Q&A dossiers to **Markdown (`.md`)**, **Plain Text (`.txt`)**, **Word (`.doc`)**, or **Print / PDF**.
</details>

<details open>
<summary><strong>🛡️ 3. Security & Dual Authentication</strong></summary>

- **Local + Google OAuth 2.0:** Email/password registration (with Zod validation) and Google Sign-In via Passport.js.
- **Rotating JWT Sessions:** 15-minute access tokens + 7-day hashed refresh tokens with automatic reuse detection.
- **Project-Scoped Isolation:** Ownership checks on every project, document, chunk, and chat query.
</details>

---

## 🧠 How It Works (RAG Architecture)

```mermaid
flowchart TD
    subgraph INGESTION ["📥 1. Ingestion Phase"]
        A[📄 PDF Upload] -->|Supabase Storage + pdf-parse| B[🧩 Semantic Chunks]
        B -->|Xenova/all-MiniLM-L6-v2| C[🔢 384-d Vector Embeddings]
        C -->|Prisma Raw SQL| D[(🗄️ PostgreSQL + pgvector)]
    end

    subgraph QUERY ["🔍 2. Retrieval & Generation"]
        E[💬 User Question] -->|Query Embedding| F[🎯 Cosine Similarity Search]
        D -->|Top Matching Chunks| F
        F -->|Grounded Context| G[🧠 Google Gemini]
        G -->|Synthesize| H[✅ Cited Answer]
    end
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | `React 19` • `Vite` • `Tailwind CSS` • `Framer Motion` • `TanStack Query` • `Lucide Icons` |
| **Backend** | `Node.js` • `Express` • `Passport.js` (Google OAuth 2.0) • `Zod` • `pdf-parse` |
| **Database & Storage** | `PostgreSQL` • `pgvector` • `Prisma ORM` • `Supabase Storage` |
| **AI & Embeddings** | `@xenova/transformers` (`all-MiniLM-L6-v2`) • `Google Gemini API` |
| **Hosting** | `Vercel` (Frontend) • `Render` (Backend) |

---

## ⚙️ Environment Variables

> [!IMPORTANT]
> Never commit `.env` files or real secrets to GitHub. Configure secrets locally in `.env` and in your Render / Vercel dashboards.

<details>
<summary><strong>🔑 Backend (<code>apps/api/.env</code>)</strong></summary>

```env
PORT=5000
NODE_ENV=development

# Database (PostgreSQL with pgvector)
DATABASE_URL="postgresql://user:password@host:5432/postgres?pgbouncer=true"

# JWT Secrets
JWT_ACCESS_SECRET="your_jwt_access_secret"
JWT_REFRESH_SECRET="your_jwt_refresh_secret"
JWT_ACCESS_EXPIRY="15m"
JWT_REFRESH_EXPIRY="7d"

# Google OAuth 2.0
GOOGLE_CLIENT_ID="your_google_client_id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your_google_client_secret"
GOOGLE_CALLBACK_URL="http://localhost:5000/api/auth/google/callback"

# Supabase & Gemini
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your_supabase_service_role_key"
GEMINI_API_KEY="your_gemini_api_key"

# Frontend URL for CORS & OAuth Redirect
CLIENT_URL="http://localhost:5173"
```
</details>

<details>
<summary><strong>🎨 Frontend (<code>apps/web/.env</code> — Production / Custom API)</strong></summary>

```env
# Optional locally (Vite proxies /api to http://localhost:5000 automatically)
# Required on Vercel:
VITE_API_URL="https://your-backend.onrender.com"
```
</details>

---

## 🚀 Quickstart: Run Locally

1. **Clone & install dependencies:**
   ```bash
   git clone https://github.com/tabishachouhan/ai-workspace.git
   cd ai-workspace
   npm install
   ```

2. **Generate Prisma Client & run migrations:**
   ```bash
   npm --workspace=apps/api run prisma:generate
   npm --workspace=apps/api run prisma:migrate
   ```

3. **Start Backend & Frontend (in two terminals):**
   ```bash
   # Terminal 1 — API (http://localhost:5000)
   npm run dev:api

   # Terminal 2 — Web (http://localhost:5173)
   npm run dev:web
   ```

---

## 🌐 Production Deployment

<details>
<summary><strong>☁️ Backend on Render</strong></summary>

1. Create a **Web Service** on [Render](https://render.com) connected to `tabishachouhan/ai-workspace`.
2. Set **Root Directory** to `apps/api` (or keep root and configure workspace start):
   - **Build Command:** `npm install && npx prisma generate`
   - **Start Command:** `npm run start`
3. Add all backend environment variables (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL=https://ai-workspace-h8lp.onrender.com/api/auth/google/callback`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `CLIENT_URL=https://ai-workspace-gamma-six.vercel.app`).
</details>

<details>
<summary><strong>▲ Frontend on Vercel</strong></summary>

1. Import `tabishachouhan/ai-workspace` into [Vercel](https://vercel.com).
2. Set **Root Directory** to `apps/web`.
3. Add Environment Variable:
   - `VITE_API_URL` = `https://ai-workspace-h8lp.onrender.com`
4. Deploy — pushes to `main` will auto-deploy!
</details>

---

<div align="center">

  ### 👤 Crafted by **Tabisha Chouhan**
  [![GitHub](https://img.shields.io/badge/GitHub-100000?style=for-the-badge&logo=github&logoColor=white)](https://github.com/tabishachouhan)

</div>
