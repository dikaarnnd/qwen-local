import os
import sqlite3
from pathlib import Path
from typing import Optional

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "qwen_local.db"
DB_PATH = Path(os.getenv("DB_PATH", DEFAULT_DB_PATH))


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS chat_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL DEFAULT 'default',
                model_name TEXT NOT NULL DEFAULT 'Qwen3.5-4B',
                prompt TEXT NOT NULL,
                response TEXT NOT NULL,
                ttft_ms REAL NOT NULL,
                tps REAL NOT NULL,
                total_latency_ms REAL NOT NULL,
                prompt_tokens INTEGER NOT NULL,
                completion_tokens INTEGER NOT NULL,
                ram_mb REAL NOT NULL,
                rating INTEGER DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(chat_logs)").fetchall()]
        if "session_id" not in cols:
            conn.execute("ALTER TABLE chat_logs ADD COLUMN session_id TEXT NOT NULL DEFAULT 'default'")
        if "model_name" not in cols:
            conn.execute("ALTER TABLE chat_logs ADD COLUMN model_name TEXT NOT NULL DEFAULT 'Qwen3.5-4B'")
        conn.commit()


def get_recent_context(session_id: str, max_turns: int) -> list[dict]:
    if max_turns <= 0:
        return []
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT prompt, response
            FROM chat_logs
            WHERE session_id = ? AND session_id != 'tool_exec'
            ORDER BY id DESC
            LIMIT ?
            """,
            (session_id, max_turns),
        ).fetchall()
    return [dict(r) for r in reversed(rows)]


def insert_log(
    session_id: str,
    model_name: str,
    prompt: str,
    response: str,
    ttft_ms: float,
    tps: float,
    total_latency_ms: float,
    prompt_tokens: int,
    completion_tokens: int,
    ram_mb: float,
) -> dict:
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO chat_logs (
                session_id, model_name, prompt, response, ttft_ms, tps,
                total_latency_ms, prompt_tokens, completion_tokens, ram_mb
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                model_name,
                prompt,
                response,
                ttft_ms,
                tps,
                total_latency_ms,
                prompt_tokens,
                completion_tokens,
                ram_mb,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM chat_logs WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return dict(row)


def get_logs(limit: int = 50) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM chat_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]


def get_stats(current_ram_mb: float) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_requests,
                ROUND(AVG(ttft_ms), 1) AS avg_ttft_ms,
                ROUND(AVG(tps), 2) AS avg_tps,
                ROUND(AVG(total_latency_ms), 1) AS avg_latency_ms,
                COALESCE(SUM(prompt_tokens), 0) AS total_prompt_tokens,
                COALESCE(SUM(completion_tokens), 0) AS total_completion_tokens,
                ROUND(AVG(ram_mb), 0) AS avg_ram_mb,
                COUNT(rating) AS rated_count,
                COALESCE(SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END), 0) AS positive_count
            FROM chat_logs
            """
        ).fetchone()

    total_in = row["total_prompt_tokens"]
    total_out = row["total_completion_tokens"]
    rated = row["rated_count"]

    return {
        "total_requests": row["total_requests"],
        "avg_ttft_ms": row["avg_ttft_ms"] or 0.0,
        "avg_tps": row["avg_tps"] or 0.0,
        "avg_latency_ms": row["avg_latency_ms"] or 0.0,
        "total_prompt_tokens": total_in,
        "total_completion_tokens": total_out,
        "token_ratio": round(total_out / total_in, 2) if total_in > 0 else 0.0,
        "avg_ram_mb": row["avg_ram_mb"] or current_ram_mb,
        "current_ram_mb": current_ram_mb,
        "accuracy_rate": round((row["positive_count"] / rated) * 100, 1) if rated > 0 else None,
    }


def update_rating(log_id: int, rating: Optional[int]) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("UPDATE chat_logs SET rating = ? WHERE id = ?", (rating, log_id))
        conn.commit()
        return cursor.rowcount > 0


def delete_log(log_id: int) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM chat_logs WHERE id = ?", (log_id,))
        conn.commit()
        return cursor.rowcount > 0