# 📚 DocuMentor

**DocuMentor** is an AI-powered document intelligence platform. Upload a PDF and chat with it, get an executive summary, generate flashcards, or take an auto-generated quiz — all grounded in the actual content of the document via a **Retrieval-Augmented Generation (RAG)** pipeline.

---

## ✨ Features

- 🔐 JWT-based authentication
- 📄 PDF upload with background processing (so large files don't block the app)
- 💬 Chat with your document, with conversation history support
- 📝 Auto-generated executive summaries
- 🃏 Flashcard generation (15–20 concept/definition pairs)
- 🧠 Multiple-choice quiz generation (Easy / Medium / Hard)
- 🖥️ In-browser PDF viewer with split view

---

## 🏗️ How It Works

1. **Upload** — User uploads a PDF. FastAPI saves it and creates a `document` record in Postgres.
2. **Background ingestion** — The API queues a job in **Redis**. A **Celery worker** extracts text (`pymupdf`), chunks it, embeds it via **Gemini embeddings**, and stores the vectors in **Qdrant**.
3. **Querying** — On a chat question, `rag_service.py` runs a similarity search in Qdrant (filtered by user/document), retrieves the most relevant chunks, and sends them — with chat history — to **Gemini** for a grounded answer.
4. **Summaries / flashcards / quizzes** — Same retrieval pattern with a wider chunk pull and a different prompt template, returning structured Markdown or JSON.

---

## 🧰 Tech Stack

**Backend:** FastAPI · PostgreSQL + SQLAlchemy + Alembic · Qdrant (vector DB) · Celery + Redis (background jobs) · LangChain · Google Gemini (LLM + embeddings) · PyMuPDF (PDF parsing) · python-jose + passlib (auth)

**Frontend:** React 19 + TypeScript · Vite · Tailwind CSS v4 · Axios · react-pdf · reactflow

**Infra:** Docker Compose orchestrating Postgres, Redis, Qdrant, the FastAPI API, and the Celery worker.

---

## 📁 Project Structure

```
DocuMentor/
├── backend/
│   ├── app/
│   │   ├── core/        # config, security, exceptions
│   │   ├── db/           # SQLAlchemy base + session
│   │   ├── models/       # ORM models
│   │   ├── schemas/      # Pydantic schemas
│   │   ├── services/     # auth, document, RAG logic
│   │   ├── tasks/        # Celery app + worker
│   │   └── main.py
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/   # LoginModal, PdfSplitViewer, QuizTab, Sidebar
│   │   ├── lib/api.ts
│   │   └── App.tsx
│   └── package.json
├── docker-compose.yml
└── .env
```

---

## 🚀 How to Run

### Prerequisites

- **[Docker](https://www.docker.com/products/docker-desktop/)** — required, since Postgres, Redis, Qdrant, and the backend all run as containers
- **Node.js (v18+) + npm** — for the frontend
- A **Google Gemini API key** set as `GEMINI_API_KEY` in your `.env` — the app won't start without it

### Step 1: Start the Backend (Docker)

From the project root, where `docker-compose.yml` is located:

```bash
docker compose up -d
```

This spins up all five services (Postgres, Redis, Qdrant, API, worker).

> ⏱️ First run takes **~5–15 minutes** (pulling images + installing dependencies); later runs start in seconds.
> 💾 Budget **~2–3 GB** of disk space for images and data volumes.

### Step 2: Start the Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

> ⏱️ `npm install` takes **~1–3 minutes** and adds **~300–500 MB** to `node_modules`.

Vite will print a local URL (typically `http://localhost:5173`) — open it to use the app.

### Stopping

```bash
docker compose down       # stop backend containers
docker compose down -v    # stop AND wipe all stored data
```

---

## 🔑 Key Environment Variables

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Required — used for embeddings and chat generation |
| `JWT_SECRET` | Signs auth tokens — change from the dev default before deploying |
| `DATABASE_URL` / `REDIS_URL` / `QDRANT_URL` | Auto-overridden inside Docker to point at the containerized services |

---

## 📄 License

_Add your license here._