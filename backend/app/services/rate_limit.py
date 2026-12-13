import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    """In-memory sliding-window rate limiter (one process; resets on restart)."""

    def __init__(self, max_requests: int, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window = window_seconds
        self._calls: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        current = time.monotonic()
        with self._lock:
            calls = self._calls[key]
            while calls and current - calls[0] > self.window:
                calls.popleft()
            if len(calls) >= self.max_requests:
                return False
            calls.append(current)
            return True
