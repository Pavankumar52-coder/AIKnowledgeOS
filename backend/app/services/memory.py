import os
import json
import sqlite3
from datetime import datetime
from typing import List, Dict, Any, Optional
from app.core.logging import logger


class MemoryService:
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
                    CREATE TABLE IF NOT EXISTS chat_sessions (
                        session_id TEXT PRIMARY KEY,
                        username TEXT NOT NULL,
                        title TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS chat_messages (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        session_id TEXT NOT NULL,
                        role TEXT NOT NULL,
                        content TEXT NOT NULL,
                        sources_json TEXT,
                        created_at TEXT NOT NULL
                    )
                    """
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to initialize SQLite chat memory DB: {e}")

    def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        username: str = "Unknown",
        sources: Optional[List[Dict[str, Any]]] = None
    ) -> None:
        """
        Persists a conversation message to SQLite and updates session metadata.
        """
        if not session_id:
            return

        now = datetime.now().isoformat()
        sources_json = json.dumps(sources) if sources else None
        title_preview = content.strip().replace("\n", " ")[:60] or "New Conversation"

        try:
            with self._get_conn() as conn:
                existing = conn.execute(
                    "SELECT session_id FROM chat_sessions WHERE session_id = ?",
                    (session_id,)
                ).fetchone()

                if not existing:
                    conn.execute(
                        "INSERT INTO chat_sessions (session_id, username, title, updated_at) VALUES (?, ?, ?, ?)",
                        (session_id, username, title_preview, now)
                    )
                else:
                    owner = conn.execute(
                        "SELECT username FROM chat_sessions WHERE session_id = ?",
                        (session_id,)
                    ).fetchone()
                    if owner and owner["username"] != username:
                        logger.warning(f"Cross-user session write blocked: '{username}' tried to write to session '{session_id}' owned by '{owner['username']}'")
                        return
                    conn.execute(
                        "UPDATE chat_sessions SET updated_at = ? WHERE session_id = ?",
                        (now, session_id)
                    )

                conn.execute(
                    "INSERT INTO chat_messages (session_id, role, content, sources_json, created_at) VALUES (?, ?, ?, ?, ?)",
                    (session_id, role, content, sources_json, now)
                )
                conn.commit()
            logger.info(f"Persisted {role} message to SQLite session: {session_id}")
        except Exception as e:
            logger.error(f"Error persisting chat message to SQLite: {e}")

    def get_history(self, session_id: str, limit: int = 6, username: Optional[str] = None) -> List[Dict[str, str]]:
        """
        Retrieves the last N messages of conversation history for LLM prompting,
        enforcing session ownership when username is provided.
        """
        if not session_id:
            return []
        try:
            with self._get_conn() as conn:
                if username:
                    sess = conn.execute(
                        "SELECT username FROM chat_sessions WHERE session_id = ?",
                        (session_id,)
                    ).fetchone()
                    if sess and sess["username"] != username:
                        logger.warning(f"Cross-user session read blocked: '{username}' tried to read session '{session_id}'")
                        return []

                rows = conn.execute(
                    """
                    SELECT role, content FROM (
                        SELECT id, role, content FROM chat_messages
                        WHERE session_id = ?
                        ORDER BY id DESC
                        LIMIT ?
                    ) ORDER BY id ASC
                    """,
                    (session_id, limit)
                ).fetchall()
            return [{"role": r["role"], "content": r["content"]} for r in rows]
        except Exception as e:
            logger.error(f"Error reading chat history from SQLite: {e}")
            return []

    def get_session_messages(self, session_id: str, username: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        Retrieves all messages (with citations) for a given session.
        """
        if not session_id:
            return []
        try:
            with self._get_conn() as conn:
                if username:
                    sess = conn.execute(
                        "SELECT username FROM chat_sessions WHERE session_id = ?",
                        (session_id,)
                    ).fetchone()
                    if not sess or sess["username"] != username:
                        return []

                rows = conn.execute(
                    "SELECT id, role, content, sources_json, created_at FROM chat_messages WHERE session_id = ? ORDER BY id ASC",
                    (session_id,)
                ).fetchall()

            messages = []
            for r in rows:
                sources = json.loads(r["sources_json"]) if r["sources_json"] else []
                messages.append({
                    "id": str(r["id"]),
                    "role": r["role"],
                    "content": r["content"],
                    "sources": sources,
                    "created_at": r["created_at"],
                })
            return messages
        except Exception as e:
            logger.error(f"Error reading session messages: {e}")
            return []

    def list_sessions(self, username: str, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Lists recent chat sessions for a specific user.
        """
        try:
            with self._get_conn() as conn:
                rows = conn.execute(
                    """
                    SELECT session_id, title, updated_at
                    FROM chat_sessions
                    WHERE username = ?
                    ORDER BY updated_at DESC
                    LIMIT ?
                    """,
                    (username, limit)
                ).fetchall()
            return [
                {
                    "session_id": r["session_id"],
                    "title": r["title"],
                    "updated_at": r["updated_at"],
                }
                for r in rows
            ]
        except Exception as e:
            logger.error(f"Error listing chat sessions: {e}")
            return []

    def clear_session(self, session_id: str, username: Optional[str] = None) -> None:
        """
        Deletes a conversation session and its messages from SQLite.
        """
        try:
            with self._get_conn() as conn:
                if username:
                    sess = conn.execute(
                        "SELECT username FROM chat_sessions WHERE session_id = ?",
                        (session_id,)
                    ).fetchone()
                    if sess and sess["username"] != username:
                        return
                conn.execute("DELETE FROM chat_messages WHERE session_id = ?", (session_id,))
                conn.execute("DELETE FROM chat_sessions WHERE session_id = ?", (session_id,))
                conn.commit()
            logger.info(f"Cleared SQLite session history for: {session_id}")
        except Exception as e:
            logger.error(f"Error clearing SQLite session {session_id}: {e}")


memory_service = MemoryService()
