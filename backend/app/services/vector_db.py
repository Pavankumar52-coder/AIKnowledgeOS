import os
import re
import uuid
import sqlite3
from typing import List, Dict, Any, Optional
import chromadb
from chromadb.config import Settings as ChromaSettings
from langchain_core.documents import Document
from app.core.config import settings
from app.core.logging import logger
from app.services.embedding import embedding_service


class VectorDBService:
    def __init__(self):
        logger.info(f"Initializing persistent ChromaDB client at: {settings.VECTOR_DB_DIR}")
        self.client = chromadb.PersistentClient(
            path=settings.VECTOR_DB_DIR,
            settings=ChromaSettings(anonymized_telemetry=False)
        )
        self.collection_name = "knowledge_base"
        self.collection = self.client.get_or_create_collection(
            name=self.collection_name,
            metadata={"hnsw:space": "cosine"}
        )

        # Persistent SQLite FTS5 (disk-backed BM25) + O(1) Document Catalog
        self.db_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
            "knowledge_os.db"
        )
        self._init_fts_and_catalog()

    def _get_conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_fts_and_catalog(self) -> None:
        try:
            with self._get_conn() as conn:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS documents_catalog (
                        filename TEXT PRIMARY KEY,
                        chunk_count INTEGER NOT NULL,
                        added_at REAL NOT NULL,
                        category TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
                        chunk_id UNINDEXED,
                        filename UNINDEXED,
                        page UNINDEXED,
                        category UNINDEXED,
                        content
                    )
                    """
                )
                conn.commit()

                # Auto-backfill if ChromaDB already has data but catalog is empty
                cat_count = conn.execute("SELECT COUNT(*) AS c FROM documents_catalog").fetchone()["c"]
                if cat_count == 0 and self.collection.count() > 0:
                    self._backfill_from_chroma(conn)
        except Exception as e:
            logger.error(f"Failed to initialize SQLite FTS5 & catalog: {e}")

    def _backfill_from_chroma(self, conn: sqlite3.Connection) -> None:
        logger.info("Backfilling SQLite FTS5 & document catalog from existing ChromaDB...")
        data = self.collection.get(include=["documents", "metadatas"])
        if not data or not data.get("documents"):
            return

        docs_summary: Dict[str, Dict[str, Any]] = {}
        fts_rows = []
        for cid, content, meta in zip(data["ids"], data["documents"], data["metadatas"]):
            fname = meta.get("filename", "Unknown")
            cat = meta.get("category", "operations")
            ts = float(meta.get("timestamp", 0.0))
            page = int(meta.get("page", 1))
            fts_rows.append((cid, fname, page, cat, content))

            if fname not in docs_summary:
                docs_summary[fname] = {"chunk_count": 0, "added_at": ts, "category": cat}
            docs_summary[fname]["chunk_count"] += 1
            if ts < docs_summary[fname]["added_at"]:
                docs_summary[fname]["added_at"] = ts

        conn.executemany(
            "INSERT INTO chunks_fts (chunk_id, filename, page, category, content) VALUES (?, ?, ?, ?, ?)",
            fts_rows
        )
        for fname, info in docs_summary.items():
            conn.execute(
                "INSERT OR REPLACE INTO documents_catalog (filename, chunk_count, added_at, category) VALUES (?, ?, ?, ?)",
                (fname, info["chunk_count"], info["added_at"], info["category"])
            )
        conn.commit()
        logger.info(f"Backfilled {len(fts_rows)} chunks across {len(docs_summary)} documents into SQLite FTS5.")

    def add_documents(self, documents: List[Document], batch_size: int = 250) -> None:
        """
        Adds LangChain Document chunks to ChromaDB and SQLite FTS5 in memory-safe batches.
        """
        if not documents:
            logger.info("No documents to add to vector database.")
            return

        total = len(documents)
        logger.info(f"Indexing {total} chunks in batches of {batch_size}...")

        fts_rows = []
        docs_summary: Dict[str, Dict[str, Any]] = {}

        for start in range(0, total, batch_size):
            batch = documents[start:start + batch_size]
            texts = [doc.page_content for doc in batch]
            metadatas = [doc.metadata for doc in batch]
            embeddings = embedding_service.embed_documents(texts, batch_size=64)
            ids = [str(uuid.uuid4()) for _ in range(len(texts))]

            self.collection.add(
                documents=texts,
                embeddings=embeddings,
                metadatas=metadatas,
                ids=ids
            )

            for cid, text, meta in zip(ids, texts, metadatas):
                fname = meta.get("filename", "Unknown")
                cat = meta.get("category", "operations")
                ts = float(meta.get("timestamp", 0.0))
                page = int(meta.get("page", 1))
                fts_rows.append((cid, fname, page, cat, text))

                if fname not in docs_summary:
                    docs_summary[fname] = {"chunk_count": 0, "added_at": ts, "category": cat}
                docs_summary[fname]["chunk_count"] += 1
                if ts < docs_summary[fname]["added_at"]:
                    docs_summary[fname]["added_at"] = ts

        try:
            with self._get_conn() as conn:
                conn.executemany(
                    "INSERT INTO chunks_fts (chunk_id, filename, page, category, content) VALUES (?, ?, ?, ?, ?)",
                    fts_rows
                )
                for fname, info in docs_summary.items():
                    existing = conn.execute(
                        "SELECT chunk_count, added_at FROM documents_catalog WHERE filename = ?",
                        (fname,)
                    ).fetchone()
                    if existing:
                        conn.execute(
                            "UPDATE documents_catalog SET chunk_count = ?, category = ? WHERE filename = ?",
                            (existing["chunk_count"] + info["chunk_count"], info["category"], fname)
                        )
                    else:
                        conn.execute(
                            "INSERT INTO documents_catalog (filename, chunk_count, added_at, category) VALUES (?, ?, ?, ?)",
                            (fname, info["chunk_count"], info["added_at"], info["category"])
                        )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to update SQLite FTS5 & catalog: {e}")

        logger.info("Documents successfully indexed in Vector DB and SQLite FTS5.")

    def list_documents(self) -> List[Dict[str, Any]]:
        """
        O(1) document listing from SQLite documents_catalog (avoids scanning millions of chunks).
        """
        try:
            with self._get_conn() as conn:
                rows = conn.execute(
                    "SELECT filename, chunk_count, added_at, category FROM documents_catalog ORDER BY added_at DESC"
                ).fetchall()
            return [
                {
                    "filename": r["filename"],
                    "chunk_count": r["chunk_count"],
                    "added_at": r["added_at"],
                    "category": r["category"],
                }
                for r in rows
            ]
        except Exception as e:
            logger.error(f"Failed to list documents from catalog: {str(e)}")
            return []

    def delete_document(self, filename: str) -> None:
        """
        Deletes all chunks associated with a specific filename from ChromaDB and SQLite FTS5.
        """
        logger.info(f"Purging document source '{filename}' from ChromaDB & FTS5.")
        try:
            self.collection.delete(where={"filename": filename})
            with self._get_conn() as conn:
                conn.execute("DELETE FROM chunks_fts WHERE filename = ?", (filename,))
                conn.execute("DELETE FROM documents_catalog WHERE filename = ?", (filename,))
                conn.commit()
            logger.info(f"Purged all chunks matching filename: {filename}")
        except Exception as e:
            logger.error(f"Failed to delete document '{filename}': {str(e)}")
            raise e

    def get_document_chunks(self, filename: str) -> List[Dict[str, Any]]:
        """
        Retrieves all chunks matching a specific filename, ordered by page index.
        """
        try:
            results = self.collection.get(
                where={"filename": filename},
                include=["documents", "metadatas"]
            )
            if not results or not results.get("documents"):
                return []

            formatted_chunks = []
            for cid, doc, meta in zip(results["ids"], results["documents"], results["metadatas"]):
                formatted_chunks.append({
                    "id": cid,
                    "content": doc,
                    "metadata": meta,
                    "page": int(meta.get("page", 1))
                })

            return sorted(formatted_chunks, key=lambda x: x["page"])
        except Exception as e:
            logger.error(f"Failed to retrieve chunks for document '{filename}': {str(e)}")
            return []

    def similarity_search(
        self,
        query: str,
        top_k: int = 5,
        allowed_filenames: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        """
        Dense vector cosine similarity search, optionally scoped to allowed_filenames.
        """
        if allowed_filenames is not None and len(allowed_filenames) == 0:
            return []

        query_embedding = embedding_service.embed_query(query)
        query_kwargs: Dict[str, Any] = {
            "query_embeddings": [query_embedding],
            "n_results": top_k
        }
        if allowed_filenames is not None:
            query_kwargs["where"] = {"filename": {"$in": allowed_filenames}}

        results = self.collection.query(**query_kwargs)

        formatted_results = []
        if results and "documents" in results and results["documents"]:
            docs = results["documents"][0]
            metadatas = results["metadatas"][0]
            distances = results["distances"][0] if "distances" in results else [0.0] * len(docs)
            ids = results["ids"][0]

            for i in range(len(docs)):
                similarity = 1.0 - distances[i]
                formatted_results.append({
                    "id": ids[i],
                    "content": docs[i],
                    "metadata": metadatas[i],
                    "similarity": similarity
                })
        return formatted_results

    def _fts5_bm25_search(
        self,
        query: str,
        limit: int = 15,
        allowed_filenames: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        """
        Disk-backed O(log N) BM25 keyword search using SQLite FTS5.
        """
        terms = [t.lower() for t in re.findall(r"\w+", query) if len(t) > 1]
        if not terms:
            return []

        # Quote each token safely for FTS5 MATCH syntax and combine with OR
        fts_query = " OR ".join(f'"{t}"' for t in dict.fromkeys(terms))
        try:
            with self._get_conn() as conn:
                if allowed_filenames is not None:
                    placeholders = ",".join("?" for _ in allowed_filenames)
                    sql = f"""
                        SELECT chunk_id, filename, page, category, content, bm25(chunks_fts) AS rank
                        FROM chunks_fts
                        WHERE chunks_fts MATCH ? AND filename IN ({placeholders})
                        ORDER BY rank
                        LIMIT ?
                    """
                    params = [fts_query, *allowed_filenames, limit]
                else:
                    sql = """
                        SELECT chunk_id, filename, page, category, content, bm25(chunks_fts) AS rank
                        FROM chunks_fts
                        WHERE chunks_fts MATCH ?
                        ORDER BY rank
                        LIMIT ?
                    """
                    params = [fts_query, limit]

                rows = conn.execute(sql, params).fetchall()

            return [
                {
                    "id": r["chunk_id"],
                    "content": r["content"],
                    "metadata": {
                        "filename": r["filename"],
                        "page": r["page"],
                        "category": r["category"],
                    },
                    "lexical_score": float(-r["rank"]),  # FTS5 bm25() returns negative values (more negative = better)
                }
                for r in rows
            ]
        except Exception as e:
            logger.error(f"FTS5 BM25 search failed: {e}")
            return []

    def hybrid_search(
        self,
        query: str,
        top_k: int = 5,
        allowed_filenames: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        """
        Hybrid retrieval combining ChromaDB dense vector search and SQLite FTS5 BM25
        via Reciprocal Rank Fusion (RRF). Scales to millions of chunks in milliseconds.
        """
        if allowed_filenames is not None and len(allowed_filenames) == 0:
            return []

        semantic_candidates = self.similarity_search(
            query,
            top_k=top_k * 3,
            allowed_filenames=allowed_filenames
        )
        lexical_candidates = self._fts5_bm25_search(
            query,
            limit=top_k * 3,
            allowed_filenames=allowed_filenames
        )

        rrf_scores: Dict[str, float] = {}
        candidate_map: Dict[str, Dict[str, Any]] = {}

        for rank, item in enumerate(semantic_candidates):
            doc_id = item["id"]
            rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + (1.0 / (60.0 + rank + 1))
            candidate_map[doc_id] = {
                "id": doc_id,
                "content": item["content"],
                "metadata": item["metadata"],
                "similarity": item["similarity"]
            }

        for rank, item in enumerate(lexical_candidates):
            doc_id = item["id"]
            rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + (1.0 / (60.0 + rank + 1))
            if doc_id not in candidate_map:
                candidate_map[doc_id] = {
                    "id": doc_id,
                    "content": item["content"],
                    "metadata": item["metadata"],
                    "similarity": 0.5
                }

        sorted_ids = sorted(rrf_scores.keys(), key=lambda k: rrf_scores[k], reverse=True)
        combined_results = [candidate_map[doc_id] for doc_id in sorted_ids[:top_k * 2]]

        logger.info(
            f"Hybrid search (Dense + FTS5 BM25 + RRF) retrieved {len(combined_results)} candidates."
        )
        return combined_results


vector_db_service = VectorDBService()
