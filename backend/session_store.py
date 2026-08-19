"""
In-memory session store for DataFrames.

Simpler than the original flask-caching approach — for dev / demo.
For production, replace with Redis or disk-backed cache.
"""

from __future__ import annotations
import uuid
import threading
import time
from typing import Any, Dict

_LOCK = threading.RLock()
_STORE: Dict[str, Dict[str, Any]] = {}  # session_id -> {key: value, "_ts": ts}
_TTL_SECONDS = 60 * 60 * 4  # 4h


def generate_session_id() -> str:
    return str(uuid.uuid4())


def _touch(session_id: str) -> None:
    _STORE[session_id]["_ts"] = time.time()


def set_value(session_id: str, key: str, value: Any) -> None:
    with _LOCK:
        bucket = _STORE.setdefault(session_id, {})
        bucket[key] = value
        _touch(session_id)


def get_value(session_id: str, key: str) -> Any | None:
    with _LOCK:
        bucket = _STORE.get(session_id)
        if not bucket:
            return None
        _touch(session_id)
        return bucket.get(key)


def drop_session(session_id: str) -> None:
    with _LOCK:
        _STORE.pop(session_id, None)


def gc() -> int:
    """Drop expired sessions. Returns count dropped."""
    now = time.time()
    dropped = 0
    with _LOCK:
        stale = [sid for sid, b in _STORE.items() if now - b.get("_ts", now) > _TTL_SECONDS]
        for sid in stale:
            _STORE.pop(sid, None)
            dropped += 1
    return dropped
