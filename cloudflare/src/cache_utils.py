"""
Lightweight in-isolate TTL cache for Cloudflare Workers Python.

Strictly scoped to non-PII catalog data (semesters, PGPA components, point settings)
and short-lived aggregate counts (overview) with explicit mutation-driven invalidation.
Never caches per-student grades, points, submissions, or verification statuses.
"""

import copy
import time
from typing import Any, Dict, Optional, Tuple


class IsolateTTLCache:
    def __init__(self, max_entries: int = 256) -> None:
        self._store: Dict[str, Tuple[float, Any]] = {}
        self._max_entries = max_entries

    def get(self, key: str) -> Optional[Any]:
        entry = self._store.get(key)
        if entry is None:
            return None
        expires_at, value = entry
        if time.monotonic() >= expires_at:
            self._store.pop(key, None)
            return None
        # Return a deep copy so callers mutating dicts/lists never corrupt cached state
        return copy.deepcopy(value)

    def set(self, key: str, value: Any, ttl_seconds: float = 60.0) -> None:
        if len(self._store) >= self._max_entries:
            now = time.monotonic()
            expired = [k for k, (exp, _) in self._store.items() if now >= exp]
            for k in expired:
                self._store.pop(k, None)
            if len(self._store) >= self._max_entries:
                oldest_key = next(iter(self._store))
                self._store.pop(oldest_key, None)
        self._store[key] = (time.monotonic() + ttl_seconds, copy.deepcopy(value))

    def invalidate(self, key: str) -> None:
        self._store.pop(key, None)

    def invalidate_prefix(self, prefix: str) -> None:
        keys = [k for k in self._store if k.startswith(prefix)]
        for k in keys:
            self._store.pop(k, None)

    def clear(self) -> None:
        self._store.clear()


worker_cache = IsolateTTLCache(max_entries=256)
