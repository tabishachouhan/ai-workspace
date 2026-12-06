<div align="center">

  # AI Workspace

  **Turn your documents into source-grounded briefings with verifiable page citations.**

  An end-to-end, full-stack document intelligence workspace built with React 19, Node.js, PostgreSQL (`pgvector`), local MiniLM embeddings, and Google Gemini. Upload PDFs, inspect sources inline, ask questions in plain language, and receive grounded answers with verifiable page-level citations.

  <br />

  [![Live App](https://img.shields.io/badge/Frontend-Vercel-black?style=for-the-badge&logo=vercel)](https://ai-workspace-gamma-six.vercel.app)
  [![API Service](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://ai-workspace-api-v5nl.onrender.com)
  [![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
  [![PostgreSQL + pgvector](https://img.shields.io/badge/Database-PostgreSQL_|_pgvector-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
  [![Prisma](https://img.shields.io/badge/ORM-Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://prisma.io)

  <br />

  [Live Demo](https://ai-workspace-gamma-six.vercel.app) •
  [Features](#-key-features) •
  [Architecture](#-rag-architecture) •
  [API Reference](#-api-reference) •
  [Local Setup](#-local-setup) •
  [Deployment](#-production-deployment)

</div>

---

## Overview

Generic AI chat tools often guess answers or cite pages that do not exist. **AI Workspace** focuses on **source-grounded answers and verifiable citations**:

1. Every uploaded PDF is parsed **page by page** so each chunk retains its exact `pageNumber`.
2. Answers are synthesized exclusively from the top-k most semantically similar chunks stored in `pgvector`.
3. Every response includes **clickable page-level citations**, expandable **source quote snippets**, and an **inline PDF previewer** that opens directly to the cited page.

---

## Key Features

### Document Intelligence & Trust
- **Page-Level PDF Citations:** Extracts per-page text during ingestion (`pdf-parse` + `chunkPages`) and returns verifiable `[n] filename · Page X` receipts with expandable source snippets.
- **Inline Document Preview:** View uploaded PDFs directly inside the workspace via time-limited Supabase signed URLs (`GET /api/documents/:id/preview`), with jump-to-page support from citations.
- **Full Document Lifecycle:** Upload PDFs, monitor live indexing status (`PENDING` → `PROCESSING` → `DONE`), inspect `parseError` details on failure, **re-index** (`POST /api/documents/:id/reprocess`), **replace/re-upload**, or **delete**.
- **Persistent Conversation History:** Sessions and Q&A pairs are persisted in PostgreSQL (`GET /api/projects/:projectId/chat`) with multi-session switching and **New chat** creation.
- **Answer Quality Feedback:** Thumbs-up / thumbs-down feedback with optional inaccuracy notes saved per assistant message (`POST /api/chat/messages/:messageId/feedback`).
- **Multi-Format Export:** Export research briefings as **Markdown (`.md`)**, **Plain Text (`.txt`)**, **Word (`.doc`)**, or print-ready **PDF**.

### Interface & User Experience
- **Liquid Metallic Glass Design System:** Translucent frosted-glass cards, specular metallic chrome buttons, and *Instrument Serif* / *Work Sans* / *IBM Plex Mono* typography.
- **Dark & Light Theme Preference:** Persistent theme toggle (`localStorage`) switching between **Dark Obsidian Glass** and **Light Soft-Pink Glow**.
- **Resilient UX States:** Skeleton loaders, empty-state prompt starters, retryable error banners, and responsive mobile layouts.

### Security & Authentication
- **Dual Auth:** Email/password registration & login (with Zod validation) plus **Google OAuth 2.0** via Passport.js.
- **Rotating JWT Sessions:** Short-lived access tokens paired with hashed, rotating refresh tokens and reuse-detection revocation.
- **Scoped Access Control:** Ownership verification on every project, document, preview URL, chat session, and feedback submission, alongside Helmet, CORS origin normalization, and rate limiting.

---

## RAG Architecture

```mermaid
flowchart TD
    subgraph INGESTION ["1. Ingestion & Page Indexing"]
        A["PDF Upload"] --> B["Supabase Storage"]
        B --> C["Per-Page PDF Parsing"]
        C --> D["Overlapping Chunks + pageNumber"]
        D --> E["all-MiniLM-L6-v2 Embeddings (384-d)"]
        E --> F[("PostgreSQL + pgvector")]
    end

    subgraph RETRIEVAL ["2. Grounded Retrieval & Synthesis"]
        G["User Question"] --> H["Query Embedding (384-d)"]
        H --> I["Cosine Similarity Top-K"]
        F --> I
        I --> J["Google Gemini Grounded Prompt"]
        J --> K["Cited Answer + Page Receipts"]
    end
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite, TanStack Query, React Hook Form, Framer Motion, Tailwind CSS, Lucide Icons |
| **Backend** | Node.js (20 LTS), Express, Passport.js (Google OAuth 2.0), Zod, Multer, `pdf-parse` |
| **Database & Storage** | PostgreSQL, `pgvector`, Prisma ORM, Supabase Storage |
| **AI & Embeddings** | `@xenova/transformers` (`Xenova/all-MiniLM-L6-v2`), Google Gemini API |
| **Testing** | Node.js built-in test runner (`node --test`) |
| **Deployment** | Vercel (Frontend), Render (Backend) |

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `POST` | `/api/auth/register` | Register a local account |
| `POST` | `/api/auth/login` | Sign in with email & password |
| `POST` | `/api/auth/refresh` | Rotate access & refresh tokens |
| `GET` | `/api/auth/google` | Start Google OAuth 2.0 flow |
| `GET` | `/api/projects` | List user's projects |
| `POST` | `/api/projects` | Create a new project |
| `POST` | `/api/projects/:projectId/documents` | Upload & index a PDF |
| `GET` | `/api/projects/:projectId/documents` | List project documents |
| `GET` | `/api/documents/:id/preview` | Get signed PDF preview URL |
| `POST` | `/api/documents/:id/reprocess` | Re-index an existing PDF |
| `DELETE` | `/api/documents/:id` | Delete a document & its chunks |
| `GET` | `/api/projects/:projectId/chat` | Load project chat sessions & citations |
| `POST` | `/api/projects/:projectId/chat` | Ask a question & receive cited answer |
| `POST` | `/api/chat/messages/:messageId/feedback` | Submit 👍 / 👎 feedback on an answer |

---

## Environment Variables

> [!IMPORTANT]
> Never commit `.env` files or real credentials to version control. Configure secrets locally in `.env` and in your Render / Vercel dashboards.

<details>
<summary><strong>Backend (<code>apps/api/.env</code>)</strong></summary>

```env
PORT=5000
NODE_ENV=development

# Database (PostgreSQL with pgvector)
DATABASE_URL="postgresql://user:password@host:6543/postgres?pgbouncer=true&sslmode=require&sslaccept=accept_invalid_certs"
DIRECT_URL="postgresql://user:password@host:5432/postgres?sslmode=require"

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
<summary><strong>Frontend (<code>apps/web/.env</code>)</strong></summary>

```env
# Optional locally (Vite proxies /api to http://localhost:5000 automatically)
# Required in production on Vercel:
VITE_API_URL="https://your-backend.onrender.com"
```
</details>

---

## Local Setup

1. **Clone & install dependencies:**
   ```bash
   git clone https://github.com/tabishachouhan/ai-workspace.git
   cd ai-workspace
   npm install
   ```

2. **Generate Prisma Client & sync database:**
   ```bash
   npm --workspace=apps/api run prisma:generate
   npm --workspace=apps/api run prisma:migrate
   ```

3. **Run Backend & Frontend (two terminals):**
   ```bash
   # Terminal 1 — API (http://localhost:5000)
   npm run dev:api

   # Terminal 2 — Web (http://localhost:5173)
   npm run dev:web
   ```

4. **Run automated backend tests:**
   ```bash
   npm run test:api
   ```

---

## Production Deployment

- **Backend (Render):**
  - Pin Node 20 LTS (`.node-version`: `20.18.0`)
  - **Build Command:** `npm install && npx prisma generate`
  - **Start Command:** `npm run start`
  - Configure all `apps/api` environment variables (with `CLIENT_URL=https://ai-workspace-gamma-six.vercel.app` and `GOOGLE_CALLBACK_URL` matching Google Cloud Console).
- **Frontend (Vercel):**
  - **Root Directory:** `apps/web`
  - **Environment Variable:** `VITE_API_URL=https://ai-workspace-api-v5nl.onrender.com`

---

<div align="center">

  Built by **Tabisha Chouhan** • [@tabishachouhan](https://github.com/tabishachouhan)

</div>
