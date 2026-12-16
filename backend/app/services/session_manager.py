import os
import uuid
import time
import sqlite3
from datetime import datetime
from typing import List, Dict, Any, Optional
from app.core.logging import logger


def parse_user_agent(ua: str) -> str:
    if not ua:
        return "Unknown Device"
    lower = ua.lower()
    browser = "Browser"
    if "edg/" in lower or "edge" in lower:
        browser = "Microsoft Edge"
    elif "chrome" in lower and "chromium" not in lower:
        browser = "Google Chrome"
    elif "firefox" in lower:
        browser = "Mozilla Firefox"
    elif "safari" in lower and "chrome" not in lower:
        browser = "Safari"
    elif "curl" in lower or "httpx" in lower or "python" in lower:
        browser = "API / CLI Client"

    os_name = "Unknown OS"
    if "windows" in lower:
        os_name = "Windows"
    elif "mac os" in lower or "macintosh" in lower:
        os_name = "macOS"
    elif "linux" in lower:
        os_name = "Linux"
    elif "android" in lower:
        os_name = "Android"
    elif "iphone" in lower or "ipad" in lower:
        os_name = "iOS"

    return f"{browser} on {os_name}" if os_name != "Unknown OS" else browser


class SessionManagerService:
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
                    CREATE TABLE IF NOT EXISTS user_sessions (
                        jti TEXT PRIMARY KEY,
                        username TEXT NOT NULL,
                        device_info TEXT NOT NULL,
                        ip_address TEXT NOT NULL,
                        created_at TEXT NOT NULL,
                        last_seen_at TEXT NOT NULL,
                        expires_at INTEGER NOT NULL,
                        revoked INTEGER NOT NULL DEFAULT 0
                    )
                    """
                )
                conn.execute(
                    "CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(username)"
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to initialize user_sessions table: {e}")

    def create_session(
        self,
        username: str,
        user_agent: str = "",
        ip_address: str = "127.0.0.1",
        expires_in: int = 14400,
    ) -> str:
        jti = str(uuid.uuid4())
        now_iso = datetime.now().isoformat()
        expires_at = int(time.time()) + expires_in
        device_info = parse_user_agent(user_agent)

        try:
            with self._get_conn() as conn:
                conn.execute(
                    """
                    INSERT INTO user_sessions (jti, username, device_info, ip_address, created_at, last_seen_at, expires_at, revoked)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (jti, username, device_info, ip_address or "127.0.0.1", now_iso, now_iso, expires_at)
                )
                conn.commit()
        except Exception as e:
            logger.error(f"Failed to create user session: {e}")
        return jti

    def is_session_active(self, jti: Optional[str]) -> bool:
        if not jti:
            return False
        now_ts = int(time.time())
        try:
            with self._get_conn() as conn:
                row = conn.execute(
                    "SELECT revoked, expires_at FROM user_sessions WHERE jti = ?",
                    (jti,)
                ).fetchone()
                if not row:
                    return False
                if row["revoked"] != 0 or row["expires_at"] < now_ts:
                    return False
                conn.execute(
                    "UPDATE user_sessions SET last_seen_at = ? WHERE jti = ?",
                    (datetime.now().isoformat(), jti)
                )
                conn.commit()
                return True
        except Exception as e:
            logger.error(f"Failed to validate user session: {e}")
            return False

    def list_user_sessions(self, username: str, current_jti: Optional[str] = None) -> List[Dict[str, Any]]:
        now_ts = int(time.time())
        try:
            with self._get_conn() as conn:
                rows = conn.execute(
                    """
                    SELECT jti, device_info, ip_address, created_at, last_seen_at, expires_at
                    FROM user_sessions
                    WHERE username = ? AND revoked = 0 AND expires_at > ?
                    ORDER BY last_seen_at DESC
                    """,
                    (username, now_ts)
                ).fetchall()
            return [
                {
                    "jti": r["jti"],
                    "device_info": r["device_info"],
                    "ip_address": r["ip_address"],
                    "created_at": r["created_at"],
                    "last_seen_at": r["last_seen_at"],
                    "expires_at": r["expires_at"],
                    "is_current": (r["jti"] == current_jti),
                }
                for r in rows
            ]
        except Exception as e:
            logger.error(f"Failed to list user sessions: {e}")
            return []

    def revoke_session(self, jti: str, username: str) -> bool:
        try:
            with self._get_conn() as conn:
                cur = conn.execute(
                    "UPDATE user_sessions SET revoked = 1 WHERE jti = ? AND username = ?",
                    (jti, username)
                )
                conn.commit()
                return cur.rowcount > 0
        except Exception as e:
            logger.error(f"Failed to revoke session {jti}: {e}")
            return False

    def revoke_other_sessions(self, username: str, current_jti: Optional[str]) -> int:
        try:
            with self._get_conn() as conn:
                if current_jti:
                    cur = conn.execute(
                        "UPDATE user_sessions SET revoked = 1 WHERE username = ? AND jti != ? AND revoked = 0",
                        (username, current_jti)
                    )
                else:
                    cur = conn.execute(
                        "UPDATE user_sessions SET revoked = 1 WHERE username = ? AND revoked = 0",
                        (username,)
                    )
                conn.commit()
                return cur.rowcount
        except Exception as e:
            logger.error(f"Failed to revoke other sessions for {username}: {e}")
            return 0


session_manager = SessionManagerService()
