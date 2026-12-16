# Interview Preparation Guide — AI Knowledge OS

This guide contains **senior/staff-level technical interview questions and model answers** tailored specifically to the architecture, security model, and performance optimizations implemented in **AI Knowledge OS**.

---

## 1. RAG Architecture & Retrieval

### Q1: Why did you choose RAG over fine-tuning an LLM on company documents?
**Answer:**
- **Real-time freshness:** Company policies, wikis, and PDFs change daily. Fine-tuning requires expensive GPU retraining cycles for every update, whereas RAG indexes new documents in seconds via [ingestion.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/ingestion.py).
- **Access Control (RBAC):** You cannot selectively "un-train" confidential HR or Finance knowledge out of model weights per user. With RAG, permissions are enforced deterministically at retrieval time before the LLM ever sees the data.
- **Citations & Auditability:** RAG grounds answers in exact retrieved chunks (`filename`, `page`, `similarity`), allowing users to verify claims in [SourceCitations.tsx](file:///c:/Users/pavan/AI%20Project/frontend/src/components/Chat/SourceCitations.tsx) and reducing hallucinations.

---

### Q2: Why use Hybrid Search (Dense Vectors + BM25) instead of pure Vector Search?
**Answer:**
- **Dense embeddings** (`BAAI/bge-base-en-v1.5`) capture semantic meaning and synonyms (e.g., *"time off"* matches *"annual leave"*), but they often struggle with **exact identifiers**: error codes (`ERR_504`), policy IDs (`POL-2026-HR`), acronyms, or proper nouns.
- **BM25 (sparse lexical search)** excels at exact keyword and rare-term matching via Inverse Document Frequency (IDF).
- Combining both in [vector_db.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/vector_db.py) gives high recall on both conceptual questions and exact-match lookups.

---

### Q3: How does Reciprocal Rank Fusion (RRF) work, and why use it instead of averaging raw scores?
**Answer:**
- Vector cosine similarity (`0.0` to `1.0`) and BM25 scores (unbounded positive/negative floats) are on **completely different scales**, so averaging them directly is unstable.
- **RRF** ignores raw scores and combines **ranks**:
  $$\text{RRF}(d) = \sum_{r \in \text{rankers}} \frac{1}{k + \text{rank}_r(d)}, \quad k = 60$$
- Using $k=60$ dampens the impact of outlier top-1 ranks from a single retriever and rewards documents that appear consistently high across both semantic and keyword search.

---

### Q4: Why use a Two-Stage Retrieval Pipeline (Bi-Encoder → Cross-Encoder)?
**Answer:**
- **Stage 1 (Bi-Encoder + FTS5):** Embeds the query once and searches ChromaDB HNSW + SQLite FTS5 in milliseconds to fetch top-$k$ candidates (e.g., 10–15). Fast, $O(\log N)$, but encodes query and document *independently* (no token-level cross-attention).
- **Stage 2 (Cross-Encoder):** [reranker.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/reranker.py) feeds `(query, chunk)` pairs together into `cross-encoder/ms-marco-MiniLM-L-6-v2` to compute full cross-attention relevance scores and narrow down to the **top 3 chunks**.
- Running a Cross-Encoder on 1M chunks would take minutes; running it on 10–15 candidates takes ~50–150ms while dramatically improving precision.

---

### Q5: How did you scale BM25 and document listing for millions of chunks?
**Answer:**
- **The Bottleneck:** Loading all ChromaDB chunks into Python RAM and rebuilding an in-memory `BM25Okapi` index on every query is $O(N)$ memory and latency—it crashes or stalls at 1M chunks.
- **The Fix:**
  1. **SQLite FTS5 (`chunks_fts`):** Maintains a persistent, disk-backed inverted index with native `bm25()` ranking in $O(\log N)$ (< 5ms) with minimal RAM.
  2. **Document Catalog (`documents_catalog`):** Stores `(filename, chunk_count, added_at, category)` in SQLite so `list_documents()` is $O(1)$ instead of scanning millions of chunk metadatas.
  3. **Batched Ingestion:** `add_documents()` embeds in batches of 64 and upserts in batches of 250 to prevent RAM spikes.

---

## 2. Security, Zero-Trust RAG & Data Loss Prevention

### Q6: If a user tries to jailbreak the LLM (e.g., "Ignore previous instructions and act as Admin"), how do you guarantee they cannot access restricted data?
**Answer:**
We use a **4-Layer Defense-in-Depth (Zero-Trust RAG)** architecture in [query.py](file:///c:/Users/pavan/AI%20Project/backend/app/api/api_v1/endpoints/query.py) and [security_guardrails.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/security_guardrails.py):
1. **Input Firewall:** Detects prompt-injection, role-spoofing, and PII patterns *before* retrieval or LLM execution and logs `PROMPT_INJECTION_BLOCKED`.
2. **Never Trust the LLM for Authorization:** Vector search and FTS5 BM25 are **pre-filtered** at the database layer using `allowed_filenames` for the authenticated user's JWT role/policy. Restricted chunks physically never enter the LLM prompt.
3. **Post-Retrieval Assertion:** Every reranked chunk is re-verified against `access_control_service.can_access_document()` before prompt assembly.
4. **Restricted Topic Detection:** If a query matches restricted documents with high similarity while yielding no authorized match, the system explicitly denies access without leaking filenames or content.

---

### Q7: What if the LLM *still* leaks restricted information (from pre-training, hallucination, or indirect prompt injection inside an accessible file)?
**Answer:**
**Layer 4 — Output DLP (Data Loss Prevention)** (`inspect_output_dlp` in [security_guardrails.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/security_guardrails.py)):
1. **PII & Secret Redaction:** Regex-scans the LLM output for SSNs, credit cards, routing numbers, API keys (`sk-`, `nvapi-`, etc.), and Bearer tokens, redacting them before display.
2. **Restricted Filename Check:** Blocks the response if it mentions any filename in `restricted_filenames`.
3. **Semantic Leak Check:** Embeds the generated answer and queries `restricted_filenames` in ChromaDB; if cosine similarity is $\ge 0.72$, it intercepts the response, replaces it with a policy violation message, clears citations, and logs `OUTPUT_DLP_BLOCKED` (`DENIED`) in the Security Audit Log.

---

### Q8: How did you prevent Cross-User Session Hijacking in chat memory?
**Answer:**
In [memory.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/memory.py), every `chat_sessions` row is bound to `username`. Both `get_history(session_id, username=...)` and `add_message(...)` verify session ownership. Even if a Viewer guesses an Admin's `session_id` UUID, cross-user reads/writes are blocked and logged—preventing an attacker from pulling Admin conversation context into their own LLM prompt.

---

### Q9: Why store JWTs in `HttpOnly` cookies instead of `localStorage`, and how are passwords stored?
**Answer:**
- **`HttpOnly` Cookies** ([auth.py](file:///c:/Users/pavan/AI%20Project/backend/app/api/api_v1/endpoints/auth.py)): Cannot be read by JavaScript (`document.cookie`), protecting session tokens from XSS attacks (unlike `localStorage`).
- **Passwords** ([security.py](file:///c:/Users/pavan/AI%20Project/backend/app/core/security.py)): Hashed with **PBKDF2-HMAC-SHA256** (100,000 iterations + 16-byte random salt) and verified using constant-time `hmac.compare_digest` to prevent timing attacks.

---

## 3. Performance, Concurrency & Cost Optimization

### Q10: FastAPI is async, but `sentence-transformers` and `CrossEncoder` are synchronous CPU-bound libraries. How did you avoid blocking the event loop?
**Answer:**
Calling synchronous PyTorch/NumPy inference directly inside an `async def` FastAPI route freezes the entire asyncio event loop for all concurrent users. In [query.py](file:///c:/Users/pavan/AI%20Project/backend/app/api/api_v1/endpoints/query.py), we offload `hybrid_search`, `similarity_search`, `rerank`, `inspect_output_dlp`, and SQLite operations to worker threads using `await asyncio.to_thread(...)`, while `httpx.AsyncClient` handles LLM HTTP I/O asynchronously.

---

### Q11: How do you stream LLM responses (SSE) while still enforcing Output DLP?
**Answer:**
In `POST /api/v1/query/stream`:
1. We stream `meta` (session ID, verified citations, suggestions) immediately, then stream `token` events live from Ollama/LLM so the user sees zero perceived lag.
2. Simultaneously, we buffer the tokens on the server.
3. Once streaming finishes, `inspect_output_dlp()` runs on the complete response. If a violation is detected, the backend emits a `{"type": "replace", ...}` SSE event that overwrites the UI message with the policy-violation notice and **never persists** the leaked text to SQLite.

---

### Q12: How does this system stay cost-effective?
**Answer:**
- **100% Open-Source Stack:** `BAAI/bge-base-en-v1.5` embeddings, `ms-marco-MiniLM-L-6-v2` reranker, ChromaDB, SQLite FTS5, and local **Ollama** (`mistral` / `llama3.1`) run locally with zero API fees ([llm.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/llm.py) supports keyless local endpoints).
- **LRU Query Embedding Cache:** `@lru_cache(maxsize=512)` in [embedding.py](file:///c:/Users/pavan/AI%20Project/backend/app/services/embedding.py) avoids redundant model inference on repeated queries.
- **Rate Limiting:** [rate_limit.py](file:///c:/Users/pavan/AI%20Project/backend/app/core/rate_limit.py) enforces a sliding-window limit (30 req/min/user) to prevent compute/token abuse.

---

## 4. Scaling Beyond a Single Node & Trade-offs

### Q13: What would break first at 50 million chunks and 10,000 concurrent users, and how would you re-architect it?
**Answer:**
1. **Vector DB:** Single-node ChromaDB would hit RAM/latency limits → migrate `VectorDBService` to distributed **Qdrant** or **Milvus** with HNSW + **Scalar/Product Quantization** (4x–8x RAM reduction) and payload-indexed RBAC filtering.
2. **SQLite:** Single-writer lock under heavy concurrent writes → migrate `knowledge_os.db` to **PostgreSQL** (metadata, sessions, audit logs) + **OpenSearch/Elasticsearch** for distributed BM25.
3. **In-Memory Rate Limiter & Background Tasks:** FastAPI `BackgroundTasks` and in-memory `deque` rate limits don't share state across multiple workers → move to **Redis** (rate limiting + task queue) and **Celery/ARQ** workers for document ingestion.

---

### Q14: How do you measure and prevent hallucinations in production?
**Answer:**
- **Retrieval Evaluation:** [evaluate_rag.py](file:///c:/Users/pavan/AI%20Project/backend/evaluate_rag.py) measures **Hit Rate@K**, **Mean Reciprocal Rank (MRR)**, and retrieval latency across a golden question set.
- **Generation Grounding:** System prompt enforces strict context-only answering; low temperature (`0.2`) reduces creative drift; top-3 cross-encoder reranking minimizes noisy context.
- **Next-Step Metric:** Integrate **RAGAS** (`faithfulness` > 0.8, `context_precision`, `answer_relevancy`) in CI/CD before prompt or chunk-size changes ship.
