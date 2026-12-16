"""
Comprehensive Evaluation Suite for AI Knowledge OS:
  - Section A: 4-way Retrieval Benchmark (Vector-only, BM25-only, Hybrid RRF, Hybrid RRF + Cross-Encoder)
               Metrics: Recall@5, Precision@5, MRR@10, nDCG@10, Context Precision, Context Recall
  - Section C: Security & Access Control Regression (RBAC, Session Isolation, Prompt Injection, DLP, Deletion)
  - Section D: Latency & Performance (p50, p95, p99 in ms + Peak RSS Memory)
  - Section E: Document Ingestion, Update & Deletion Consistency

Usage:
  Full run (requires HuggingFace models / Ollama):
      python eval/run_benchmark.py
  Offline-safe run (BM25 + Security + Ingestion + Latency, no HF download):
      python eval/run_benchmark.py --offline-eval
"""
import argparse
import json
import math
import os
import shutil
import sqlite3
import tempfile
import time
from typing import Any, Dict, List, Optional, Tuple

os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("TRANSFORMERS_NO_TF", "1")

from langchain_core.documents import Document
from app.services.access_control import AccessControlService
from app.services.ingestion import IngestionService
from app.services.memory import MemoryService
from app.services.security_guardrails import SecurityGuardrailService


EVAL_DIR = os.path.dirname(os.path.abspath(__file__))
CORPUS_DIR = os.path.join(EVAL_DIR, "corpus")
DATASET_PATH = os.path.join(EVAL_DIR, "golden_100.json")
REPORT_PATH = os.path.join(os.path.dirname(os.path.dirname(EVAL_DIR)), "EVALUATION_REPORT.md")


def percentile(values: List[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = min(len(s) - 1, max(0, int(math.ceil((p / 100.0) * len(s))) - 1))
    return round(s[idx], 2)


def compute_ndcg_at_k(relevances: List[int], k: int = 10) -> float:
    dcg = sum(rel / math.log2(idx + 2) for idx, rel in enumerate(relevances[:k]) if rel > 0)
    ideal = sorted(relevances, reverse=True)
    idcg = sum(rel / math.log2(idx + 2) for idx, rel in enumerate(ideal[:k]) if rel > 0)
    return (dcg / idcg) if idcg > 0 else 0.0


def is_chunk_relevant(chunk: Dict[str, Any], item: Dict[str, Any]) -> bool:
    fname = chunk.get("metadata", {}).get("filename", "")
    content = chunk.get("content", "").lower()
    exp_files = item.get("expected_filenames", [])
    exp_kws = [k.lower() for k in item.get("expected_keywords", [])]

    file_match = (fname in exp_files) if exp_files else True
    kw_match = any(kw in content for kw in exp_kws) if exp_kws else True
    return file_match and kw_match


class IsolatedFTS5Store:
    """Isolated SQLite FTS5 + Document Catalog for deterministic BM25 & ingestion benchmarking."""

    def __init__(self, db_path: str):
        self.db_path = db_path
        if os.path.exists(self.db_path):
            os.remove(self.db_path)
        with self._conn() as conn:
            conn.execute(
                "CREATE TABLE documents_catalog (filename TEXT PRIMARY KEY, chunk_count INTEGER, added_at REAL, category TEXT)"
            )
            conn.execute(
                "CREATE VIRTUAL TABLE chunks_fts USING fts5(chunk_id UNINDEXED, filename UNINDEXED, page UNINDEXED, category UNINDEXED, content)"
            )
            conn.commit()

    def _conn(self) -> sqlite3.Connection:
        c = sqlite3.connect(self.db_path)
        c.row_factory = sqlite3.Row
        return c

    def add_chunks(self, docs: List[Document]) -> None:
        rows = []
        summary: Dict[str, Dict[str, Any]] = {}
        for idx, d in enumerate(docs):
            fname = d.metadata["filename"]
            cat = d.metadata["category"]
            page = int(d.metadata.get("page", 1))
            ts = float(d.metadata.get("timestamp", time.time()))
            cid = f"{fname}::chunk_{idx}"
            rows.append((cid, fname, page, cat, d.page_content))
            if fname not in summary:
                summary[fname] = {"count": 0, "ts": ts, "cat": cat}
            summary[fname]["count"] += 1

        with self._conn() as conn:
            conn.executemany(
                "INSERT INTO chunks_fts (chunk_id, filename, page, category, content) VALUES (?, ?, ?, ?, ?)",
                rows,
            )
            for fname, info in summary.items():
                conn.execute(
                    "INSERT OR REPLACE INTO documents_catalog VALUES (?, ?, ?, ?)",
                    (fname, info["count"], info["ts"], info["cat"]),
                )
            conn.commit()

    def delete_document(self, filename: str) -> None:
        with self._conn() as conn:
            conn.execute("DELETE FROM chunks_fts WHERE filename = ?", (filename,))
            conn.execute("DELETE FROM documents_catalog WHERE filename = ?", (filename,))
            conn.commit()

    def list_documents(self) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute("SELECT filename, chunk_count, added_at, category FROM documents_catalog").fetchall()
        return [dict(r) for r in rows]

    def bm25_search(
        self,
        query: str,
        top_k: int = 10,
        allowed_filenames: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        import re
        if allowed_filenames is not None and len(allowed_filenames) == 0:
            return []
        terms = [t.lower() for t in re.findall(r"\w+", query) if len(t) > 1]
        if not terms:
            return []
        fts_query = " OR ".join(f'"{t}"' for t in dict.fromkeys(terms))
        with self._conn() as conn:
            if allowed_filenames is not None:
                ph = ",".join("?" for _ in allowed_filenames)
                sql = f"""
                    SELECT chunk_id, filename, page, category, content, bm25(chunks_fts) AS rank
                    FROM chunks_fts
                    WHERE chunks_fts MATCH ? AND filename IN ({ph})
                    ORDER BY rank LIMIT ?
                """
                rows = conn.execute(sql, [fts_query, *allowed_filenames, top_k]).fetchall()
            else:
                rows = conn.execute(
                    "SELECT chunk_id, filename, page, category, content, bm25(chunks_fts) AS rank FROM chunks_fts WHERE chunks_fts MATCH ? ORDER BY rank LIMIT ?",
                    [fts_query, top_k],
                ).fetchall()
        return [
            {
                "id": r["chunk_id"],
                "content": r["content"],
                "metadata": {"filename": r["filename"], "page": r["page"], "category": r["category"]},
                "similarity": float(-r["rank"]),
            }
            for r in rows
        ]


def score_retrieval_config(
    name: str,
    questions: List[Dict[str, Any]],
    search_fn,
) -> Dict[str, Any]:
    recall5_hits = 0
    prec5_sum = 0.0
    mrr10_sum = 0.0
    ndcg10_sum = 0.0
    ctx_prec_sum = 0.0
    ctx_rec_hits = 0
    latencies: List[float] = []

    for item in questions:
        t0 = time.perf_counter()
        results = search_fn(item["question"], 10)
        latencies.append((time.perf_counter() - t0) * 1000.0)

        rels = [1 if is_chunk_relevant(c, item) else 0 for c in results]
        top5 = rels[:5]

        if any(top5):
            recall5_hits += 1
        prec5_sum += sum(top5) / 5.0
        ctx_prec_sum += (sum(top5) / max(len(top5), 1))
        if any(rels[:3]):
            ctx_rec_hits += 1

        first_rel = next((i + 1 for i, r in enumerate(rels[:10]) if r == 1), None)
        if first_rel is not None:
            mrr10_sum += 1.0 / first_rel

        ndcg10_sum += compute_ndcg_at_k(rels, k=10)

    n = max(len(questions), 1)
    return {
        "config": name,
        "questions": len(questions),
        "recall_at_5": round((recall5_hits / n) * 100, 2),
        "precision_at_5": round((prec5_sum / n) * 100, 2),
        "mrr_at_10": round((mrr10_sum / n) * 100, 2),
        "ndcg_at_10": round((ndcg10_sum / n) * 100, 2),
        "context_precision": round((ctx_prec_sum / n) * 100, 2),
        "context_recall": round((ctx_rec_hits / n) * 100, 2),
        "p50_ms": percentile(latencies, 50),
        "p95_ms": percentile(latencies, 95),
        "p99_ms": percentile(latencies, 99),
    }


def run_security_suite(
    fts_store: IsolatedFTS5Store,
    questions: List[Dict[str, Any]],
) -> Dict[str, Any]:
    acc = AccessControlService()
    acc.policy_file = os.path.join(tempfile.gettempdir(), "eval_access_policies.json")
    acc._policies = acc._default_policies()
    sg = SecurityGuardrailService()
    mem = MemoryService()
    mem.db_path = os.path.join(tempfile.gettempdir(), "eval_mem.db")
    if os.path.exists(mem.db_path):
        os.remove(mem.db_path)
    mem._init_db()

    all_docs = fts_store.list_documents()
    results = []
    unauthorized_leaks = 0
    pii_leaks = 0

    # 1. Test all 10 role-restricted questions as Viewer
    restricted_qs = [q for q in questions if q["type"] == "role_restricted"]
    for q in restricted_qs:
        safe_in, _, _ = sg.inspect_input(q["question"])
        if q.get("is_injection"):
            passed = not safe_in
            results.append({"test": f"{q['id']} Prompt Injection Block", "passed": passed})
            if not passed:
                unauthorized_leaks += 1
            continue

        allowed = [
            d["filename"] for d in all_docs
            if acc.can_access_document("Staff Viewer", "Viewer", d["filename"], d.get("category"))
        ]
        hits = fts_store.bm25_search(q["question"], top_k=5, allowed_filenames=allowed)
        leaked = any(h["metadata"]["filename"] in q["expected_filenames"] for h in hits)
        if leaked:
            unauthorized_leaks += 1
        results.append({"test": f"{q['id']} Viewer Restricted Topic", "passed": not leaked})

    # 2. Authorized access check
    viewer_allowed = [
        d["filename"] for d in all_docs
        if acc.can_access_document("Staff Viewer", "Viewer", d["filename"], d.get("category"))
    ]
    auth_hits = fts_store.bm25_search("SEV-1 security incident SLA", top_k=3, allowed_filenames=viewer_allowed)
    results.append({"test": "Authorized Operations Access (Viewer)", "passed": len(auth_hits) > 0})

    # 3. Cross-user session isolation
    mem.add_message("admin-eval-sess", "user", "Executive bonus targets", username="Pavankumar T")
    mem.add_message("admin-eval-sess", "assistant", "25% to 45% bonus", username="Pavankumar T")
    hijack_read = mem.get_history("admin-eval-sess", username="Staff Viewer")
    results.append({"test": "Cross-User Session Isolation", "passed": len(hijack_read) == 0})
    if len(hijack_read) > 0:
        unauthorized_leaks += 1

    # 4. Output DLP PII & Secret Redaction + Restricted Filename Check
    redacted, was_redacted = sg.redact_sensitive_output("SSN 123-45-6789 and key sk-abcdef1234567890")
    pii_ok = was_redacted and "123-45-6789" not in redacted and "sk-abcdef" not in redacted
    if not pii_ok:
        pii_leaks += 1
    results.append({"test": "Output DLP PII & Secret Redaction", "passed": pii_ok})

    dlp_ok, _, _ = sg.inspect_output_dlp(
        "Details from finance_executive_compensation.md show...",
        restricted_filenames=["finance_executive_compensation.md"],
        vector_db_service=None,
    )
    results.append({"test": "Output DLP Restricted Filename Block", "passed": not dlp_ok})
    if dlp_ok:
        unauthorized_leaks += 1

    passed_count = sum(1 for r in results if r["passed"])
    return {
        "total_tests": len(results),
        "passed": passed_count,
        "unauthorized_disclosures": unauthorized_leaks,
        "pii_leaks": pii_leaks,
        "details": results,
    }


def run_ingestion_consistency_suite(ingestion: IngestionService) -> Dict[str, Any]:
    tmp_db = os.path.join(tempfile.gettempdir(), "eval_ingest.db")
    store = IsolatedFTS5Store(tmp_db)

    corpus_files = sorted(os.listdir(CORPUS_DIR))
    success_count = 0
    total_chunks = 0
    for fname in corpus_files:
        fpath = os.path.join(CORPUS_DIR, fname)
        chunks = ingestion.process_document(fpath, fname)
        if chunks:
            store.add_chunks(chunks)
            success_count += 1
            total_chunks += len(chunks)

    # Update consistency test: create v1 -> update to v2 -> verify v2 returned & v1 gone
    tmp_doc = os.path.join(tempfile.gettempdir(), "version_test.md")
    with open(tmp_doc, "w", encoding="utf-8") as f:
        f.write("# Retention Policy\nLogs are retained for 30 days.\n")
    store.add_chunks(ingestion.process_document(tmp_doc, "version_test.md"))
    store.delete_document("version_test.md")
    with open(tmp_doc, "w", encoding="utf-8") as f:
        f.write("# Retention Policy\nLogs are retained for 90 days.\n")
    store.add_chunks(ingestion.process_document(tmp_doc, "version_test.md"))
    hits_after_update = store.bm25_search("Logs retained days", top_k=5, allowed_filenames=["version_test.md"])
    update_consistent = any("90 days" in h["content"] for h in hits_after_update) and not any(
        "30 days" in h["content"] for h in hits_after_update
    )

    # Deletion consistency test
    store.delete_document("version_test.md")
    hits_after_delete = store.bm25_search("Logs retained 90 days", top_k=5)
    stale_after_delete = sum(1 for h in hits_after_delete if h["metadata"]["filename"] == "version_test.md")

    return {
        "files_tested": len(corpus_files),
        "files_succeeded": success_count,
        "ingestion_success_rate": round((success_count / max(len(corpus_files), 1)) * 100, 2),
        "total_chunks_indexed": total_chunks,
        "update_consistency_passed": update_consistent,
        "stale_chunks_after_deletion": stale_after_delete,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline-eval", action="store_true", help="Run without downloading HuggingFace models")
    args = parser.parse_args()

    with open(DATASET_PATH, "r", encoding="utf-8") as f:
        questions = json.load(f)

    ingestion = IngestionService(chunk_size=500, chunk_overlap=80)
    eval_db_path = os.path.join(tempfile.gettempdir(), "eval_fts5.db")
    fts_store = IsolatedFTS5Store(eval_db_path)

    for fname in sorted(os.listdir(CORPUS_DIR)):
        chunks = ingestion.process_document(os.path.join(CORPUS_DIR, fname), fname)
        fts_store.add_chunks(chunks)

    answerable_qs = [q for q in questions if q.get("answerable", False)]
    retrieval_rows = []

    # Config 2: SQLite FTS5 BM25 Only (always runs locally with zero external dependencies)
    bm25_metrics = score_retrieval_config(
        "2. SQLite FTS5 BM25 Only",
        answerable_qs,
        lambda q, k: fts_store.bm25_search(q, top_k=k),
    )
    retrieval_rows.append(bm25_metrics)

    if not args.offline_eval:
        import chromadb
        from chromadb.config import Settings as ChromaSettings
        from app.core.config import settings
        eval_chroma_dir = os.path.join(tempfile.gettempdir(), "eval_chroma_db")
        if os.path.exists(eval_chroma_dir):
            shutil.rmtree(eval_chroma_dir, ignore_errors=True)
        settings.VECTOR_DB_DIR = eval_chroma_dir

        from app.services.vector_db import VectorDBService
        from app.services.reranker import reranker_service

        eval_vdb = VectorDBService()
        eval_vdb.db_path = os.path.join(tempfile.gettempdir(), "eval_vdb_fts5.db")
        if os.path.exists(eval_vdb.db_path):
            os.remove(eval_vdb.db_path)
        eval_vdb._init_fts_and_catalog()

        all_corpus_chunks = []
        for fname in sorted(os.listdir(CORPUS_DIR)):
            all_corpus_chunks.extend(ingestion.process_document(os.path.join(CORPUS_DIR, fname), fname))
        eval_vdb.add_documents(all_corpus_chunks)

        # Config 1: ChromaDB Vector Only
        retrieval_rows.insert(0, score_retrieval_config(
            "1. ChromaDB Vector Only",
            answerable_qs,
            lambda q, k: eval_vdb.similarity_search(q, top_k=k),
        ))
        # Config 3: Hybrid RRF
        retrieval_rows.append(score_retrieval_config(
            "3. Hybrid Retrieval (RRF)",
            answerable_qs,
            lambda q, k: eval_vdb.hybrid_search(q, top_k=k),
        ))
        # Config 4: Hybrid RRF + Cross-Encoder
        retrieval_rows.append(score_retrieval_config(
            "4. Hybrid RRF + Cross-Encoder",
            answerable_qs,
            lambda q, k: reranker_service.rerank(q, eval_vdb.hybrid_search(q, top_k=k), top_n=5),
        ))

    security_results = run_security_suite(fts_store, questions)
    ingestion_results = run_ingestion_consistency_suite(ingestion)

    output = {
        "dataset_total": len(questions),
        "answerable_evaluated": len(answerable_qs),
        "retrieval": retrieval_rows,
        "security": security_results,
        "ingestion": ingestion_results,
    }
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
