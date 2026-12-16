# AI Knowledge OS

An open-source, privacy-first **Local RAG (Retrieval-Augmented Generation) Knowledge Operating System** for indexing company documentation (PDF, DOCX, TXT, MD, CSV, JSON, and internal Wiki articles) and answering employee questions with source citations, hybrid retrieval, cross-encoder reranking, and granular role/topic/document access control.

---

## Architecture

```mermaid
flowchart LR
    User["Employee / Admin (React UI)"] -->|Auth Cookie + Query| API["FastAPI Backend"]
    API --> Access["Access Control & RBAC"]
    Access -->|Denied| Audit["Security Audit Log"]
    Access -->|Allowed Filenames| Hybrid["Hybrid Search (Dense + BM25 + RRF)"]
    Hybrid --> Chroma["ChromaDB (HNSW Cosine)"]
    Hybrid --> Rerank["Cross-Encoder Reranker (ms-marco-MiniLM-L-6-v2)"]
    Rerank -->|Top 3 Chunks| LLM["OpenAI-Compatible LLM / Local Ollama"]
    API <--> SQLite["SQLite (Persistent Chat History)"]
    Ingest["Document Upload / Wiki"] --> Split["RecursiveCharacterTextSplitter + PII Scrub"]
    Split --> Embed["SentenceTransformers (BAAI/bge-base-en-v1.5)"]
    Embed --> Chroma
```

---

## Key Features

### 1. Document Ingestion & PII Redaction
- Supports **PDF** (`UnstructuredFileLoader` + `PyPDFLoader` fallback), **DOCX/DOC** (`Docx2txtLoader`), **CSV**, **TXT**, **MD**, and **JSON**.
- Splits text using `RecursiveCharacterTextSplitter` (`chunk_size=2000`, `chunk_overlap=200`) and enriches metadata (`filename`, `page`, `timestamp`, `section_heading`, `category`).
- Automatically classifies documents into topics (`hr`, `finance`, `engineering`, `operations`) and redacts SSNs, credit card numbers, and routing numbers before indexing.

### 2. Hybrid Retrieval & Cross-Encoder Reranking
- **Embeddings:** `BAAI/bge-base-en-v1.5` via `sentence-transformers` (auto-detects CUDA or CPU).
- **Vector Store:** Persistent local `ChromaDB` (`./chroma_db`) using HNSW cosine similarity.
- **Hybrid Search:** Combines dense semantic vector search with **BM25** lexical keyword scoring (`rank-bm25` with pure-Python BM25 fallback) merged via **Reciprocal Rank Fusion (RRF)**.
- **Reranking:** `cross-encoder/ms-marco-MiniLM-L-6-v2` reranks candidates down to the top 3 most relevant chunks.

### 3. Granular Access Control, Zero-Trust RAG & Output DLP
- **Admin Access Control Panel:** Admins can create/delete employee accounts, toggle **AI Assistant (LLM) access** per user, assign allowed topic categories (`hr`, `finance`, `engineering`, `operations`), and set per-document role permissions.
- **Input Prompt-Injection Firewall:** Blocks jailbreaks, role-spoofing (`act as admin`, `ignore previous instructions`, `bypass access`), and PII before reaching retrieval or the LLM.
- **Zero-Trust Retrieval & Session Isolation:** Vector and BM25 queries are strictly pre-filtered to `allowed_filenames`, post-verified chunk-by-chunk before prompting, and SQLite chat sessions are ownership-locked per user to prevent cross-user session hijacking.
- **Output DLP (Data Loss Prevention) Guardrail:** Even if the LLM attempts to reference a restricted filename, leak PII/API keys, or output text semantically overlapping restricted documents, the Output DLP scanner intercepts and blocks/redacts the response before it reaches the user and logs a `DENIED` event in the **Security Audit Log**.

### 4. Persistent Chat History & Corporate Wiki
- **SQLite Chat Memory (`knowledge_os.db`):** Conversations and citations persist across server restarts; users can switch between past sessions or start a new chat.
- **Corporate Wiki:** Admins and Editors can author Markdown wiki articles that are immediately chunked and indexed into ChromaDB.

### 5. Analytics & Security Audit Log
- Tracks total queries, average latency, retrieval relevance scores, recent ingestions, and a **Security & Access Audit Log** (`DENIED` queries, document deletions, user creation/deletion, policy updates).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | FastAPI, Uvicorn, Pydantic v2, httpx, SQLite3 |
| **RAG & NLP** | LangChain Loaders/Splitters, `sentence-transformers`, `rank-bm25`, `chromadb` |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons |
| **Auth** | Custom HS256 JWT (`HttpOnly` cookies) + PBKDF2-SHA256 password hashing |

---

## Project Structure

```text
AI Project/
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   └── app/
│       ├── main.py
│       ├── core/           # Config, logging, JWT & PBKDF2 security
│       ├── schemas/        # Pydantic request/response models
│       ├── services/       # Ingestion, embedding, vector DB, reranker, LLM, memory, access control, analytics
│       └── api/api_v1/     # Auth, documents, query, wiki, analytics, access endpoints
└── frontend/
    ├── package.json
    └── src/
        ├── App.tsx
        ├── services/api.ts
        └── components/     # Chat, Documents, Wiki, Analytics, AccessControlPanel, LoginGate, Sidebar
```

---

## Setup & Running Locally

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

Configure `backend/.env` (copy from `backend/.env.example`):
```env
PROJECT_NAME="AI Knowledge OS"
API_V1_STR="/api/v1"
VECTOR_DB_DIR="./chroma_db"
EMBED_MODEL_NAME="BAAI/bge-base-en-v1.5"

# OpenAI-compatible LLM endpoint (e.g. Nvidia NIM, Groq, or local Ollama)
LLM_API_BASE="https://integrate.api.nvidia.com/v1"
LLM_API_KEY="your_api_key_here"
LLM_MODEL="meta/llama-3.1-8b-instruct"
```

Start the FastAPI server (default frontend expects port `4000`):
```bash
uvicorn app.main:app --host 0.0.0.0 --port 4000 --reload
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3001** in your browser.

---

## Docker & Free Deployment

### Option 1: Local Multi-Container (`docker-compose.yml`)
Runs Backend (`4000`), Frontend (`3001`), and local Ollama (`11434`):
```bash
docker compose up --build
```

### Option 2: Free Cloud Deployment (HuggingFace Spaces — 16 GB RAM Free)
The root [Dockerfile](file:///c:/Users/pavan/AI%20Project/Dockerfile) bundles the React production build (`VITE_API_BASE_URL=/api/v1`) and FastAPI backend into a single container on port `7860`:
1. Create a new **Docker Space** on HuggingFace Spaces (2 vCPU, 16 GB RAM free tier).
2. Push this repository (`.gitignore` excludes `.env` and local databases).
3. Add `LLM_API_BASE`, `LLM_API_KEY`, and `LLM_MODEL` as Space **Secrets** in Settings.

---

## Evaluation & Benchmarks

Measured results across **100 curated questions** (4-way Retrieval Comparison, Answer Quality, Security & DLP Regression, and Ingestion Consistency) are documented in [EVALUATION_REPORT.md](file:///c:/Users/pavan/AI%20Project/EVALUATION_REPORT.md).

---

## Default Accounts

On first startup, `backend/access_policies.json` is seeded with three default accounts (default access code: `2026`):

| Username | Role | Default Topic Scope |
| :--- | :--- | :--- |
| `Pavankumar T` | `Admin` | All topics (`*`), full document & user management |
| `Staff Editor` | `Editor` | `engineering`, `operations` |
| `Staff Viewer` | `Viewer` | `operations` |

Admins can create additional accounts, update passwords/roles, and customize topic or document permissions from the **Access Control** tab.

---

## Key API Endpoints (`/api/v1`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Authenticate & set `HttpOnly` JWT cookie |
| `POST` | `/auth/logout` | Public | Clear session cookie |
| `GET` | `/auth/verify` | Authenticated | Validate current session |
| `POST` | `/documents/upload` | Admin | Upload & background-index a document |
| `GET` | `/documents` | Authenticated | List documents accessible to current user |
| `GET` | `/documents/content/{filename}` | Authenticated | Preview document chunks (enforces access control) |
| `DELETE` | `/documents/{filename}` | Admin | Delete document & policy |
| `POST` | `/query` | Authenticated | Hybrid BM25 + vector search, rerank, & LLM answer |
| `POST` | `/query/stream` | Authenticated | Streaming SSE RAG endpoint with Output DLP |
| `GET` | `/query/sessions` | Authenticated | List user's persisted SQLite chat sessions |
| `GET` | `/query/session/{session_id}` | Authenticated | Load messages for a saved session |
| `DELETE` | `/query/session/{session_id}` | Authenticated | Delete a chat session |
| `POST` | `/wiki` | Admin, Editor | Create & index a Markdown wiki article |
| `GET` | `/analytics/stats` | Admin | Query, latency, ingestion, & audit log summary |
| `GET` | `/analytics/audit` | Admin | Retrieve security audit log entries |
| `GET` | `/access/policies` | Admin | View all user & document access policies |
| `POST` | `/access/users` | Admin | Create a new employee account |
| `PUT` | `/access/users/{username}` | Admin | Update user role, topics, or LLM access |
| `DELETE` | `/access/users/{username}` | Admin | Delete an employee account |
| `PUT` | `/access/documents/{filename}` | Admin | Update per-document allowed roles/users |

---

## Interview Preparation

For senior/staff-level architecture, Zero-Trust RAG security, scaling (1M+ chunks), and performance Q&A tailored to this codebase, see [INTERVIEW_PREP.md](file:///c:/Users/pavan/AI%20Project/INTERVIEW_PREP.md).
