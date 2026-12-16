import os
import sqlite3
from datetime import datetime
from typing import Optional, List, Dict, Any
from app.core.logging import logger


class AnalyticsService:
    def __init__(self):
        self.db_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
            "knowledge_os.db"
        )
        self._init_db()

    def _get_conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        try:
            with self._get_conn() as conn:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ingestion_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        filename TEXT NOT NULL,
                        chunks_count INTEGER NOT NULL,
                        status TEXT NOT NULL,
                        error TEXT,
                        timestamp TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS query_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        query TEXT NOT NULL,
                        latency_ms REAL NOT NULL,
                        relevance_score REAL NOT NULL,
                        session_id TEXT NOT NULL,
                        timestamp TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS audit_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        event_type TEXT NOT NULL,
                        username TEXT NOT NULL,
                        role TEXT NOT NULL,
                        target TEXT NOT NULL,
                        status TEXT NOT NULL,
                        details TEXT,
                        timestamp TEXT NOT NULL
                    )
                    """
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to initialize analytics SQLite tables: {e}")

    def log_ingestion(self, filename: str, chunks_count: int, status: str, error: Optional[str] = None):
        try:
            with self._get_conn() as conn:
                conn.execute(
                    "INSERT INTO ingestion_logs (filename, chunks_count, status, error, timestamp) VALUES (?, ?, ?, ?, ?)",
                    (filename, chunks_count, status, error, datetime.now().isoformat())
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to log ingestion: {e}")

    def log_query(self, query: str, latency_ms: float, mean_relevance: float, session_id: str):
        try:
            with self._get_conn() as conn:
                conn.execute(
                    "INSERT INTO query_logs (query, latency_ms, relevance_score, session_id, timestamp) VALUES (?, ?, ?, ?, ?)",
                    (query, latency_ms, mean_relevance, session_id or "", datetime.now().isoformat())
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to log query: {e}")

    def log_audit_event(
        self,
        event_type: str,
        username: str,
        role: str,
        target: str,
        status: str,
        details: str = ""
    ):
        try:
            with self._get_conn() as conn:
                conn.execute(
                    """
                    INSERT INTO audit_logs (event_type, username, role, target, status, details, timestamp)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (event_type, username, role, target, status, details, datetime.now().isoformat())
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to log audit event: {e}")

    def get_audit_logs(self, limit: int = 50) -> List[Dict[str, Any]]:
        try:
            with self._get_conn() as conn:
                rows = conn.execute(
                    """
                    SELECT event_type, username, role, target, status, details, timestamp
                    FROM audit_logs
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (limit,)
                ).fetchall()
            return [
                {
                    "type": "audit",
                    "event_type": r["event_type"],
                    "username": r["username"],
                    "role": r["role"],
                    "target": r["target"],
                    "status": r["status"],
                    "details": r["details"] or "",
                    "timestamp": r["timestamp"],
                }
                for r in rows
            ]
        except Exception as e:
            logger.error(f"Error reading audit logs: {e}")
            return []

    def get_summary_stats(self) -> Dict[str, Any]:
        try:
            with self._get_conn() as conn:
                agg = conn.execute(
                    """
                    SELECT
                        COUNT(*) AS total_queries,
                        COALESCE(AVG(latency_ms), 0.0) AS avg_latency,
                        COALESCE(AVG(relevance_score), 0.0) AS avg_relevance
                    FROM query_logs
                    """
                ).fetchone()

                ing_rows = conn.execute(
                    "SELECT filename, chunks_count, status, error, timestamp FROM ingestion_logs ORDER BY id DESC LIMIT 10"
                ).fetchall()

                qry_rows = conn.execute(
                    "SELECT query, latency_ms, relevance_score, session_id, timestamp FROM query_logs ORDER BY id DESC LIMIT 10"
                ).fetchall()

            return {
                "total_queries": int(agg["total_queries"]),
                "average_latency_ms": round(float(agg["avg_latency"]), 2),
                "average_relevance_score": round(float(agg["avg_relevance"]), 2),
                "recent_ingestions": [
                    {
                        "type": "ingestion",
                        "filename": r["filename"],
                        "chunks_count": r["chunks_count"],
                        "status": r["status"],
                        "error": r["error"],
                        "timestamp": r["timestamp"],
                    }
                    for r in reversed(ing_rows)
                ],
                "recent_queries": [
                    {
                        "type": "query",
                        "query": r["query"],
                        "latency_ms": r["latency_ms"],
                        "relevance_score": r["relevance_score"],
                        "session_id": r["session_id"],
                        "timestamp": r["timestamp"],
                    }
                    for r in reversed(qry_rows)
                ],
                "recent_audit_logs": self.get_audit_logs(limit=20),
            }
        except Exception as e:
            logger.error(f"Error reading analytics stats: {e}")
            return {
                "total_queries": 0,
                "average_latency_ms": 0.0,
                "average_relevance_score": 0.0,
                "recent_ingestions": [],
                "recent_queries": [],
                "recent_audit_logs": [],
            }


analytics_service = AnalyticsService()
