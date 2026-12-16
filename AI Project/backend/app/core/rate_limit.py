import time
from collections import defaultdict, deque
from typing import Dict
from fastapi import HTTPException


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, deque] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.time()
        cutoff = now - self.window_seconds
        q = self._hits[key]

        while q and q[0] < cutoff:
            q.popleft()

        if len(q) >= self.max_requests:
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded ({self.max_requests} requests per {self.window_seconds}s). Please wait a moment."
            )

        q.append(now)


query_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)
