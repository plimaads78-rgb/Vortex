"""Limitador de velocidade (token bucket) compartilhado entre todas as conexões."""
import threading
import time


class TokenBucket:
    def __init__(self, rate: int = 0):
        self._lock = threading.Lock()
        self.rate = max(0, int(rate))
        self._tokens = float(self.rate)
        self._last = time.monotonic()

    def set_rate(self, rate: int):
        with self._lock:
            self.rate = max(0, int(rate))
            self._tokens = min(self._tokens, float(self.rate))
            self._last = time.monotonic()

    def consume(self, n: int, stop_event=None):
        with self._lock:
            rate = self.rate
            if rate <= 0:
                return
            now = time.monotonic()
            self._tokens = min(float(rate), self._tokens + (now - self._last) * rate)
            self._last = now
            self._tokens -= n
            deficit = -self._tokens if self._tokens < 0 else 0.0
        wait = deficit / rate
        while wait > 0:
            step = min(wait, 0.25)
            if stop_event is not None:
                if stop_event.wait(step):
                    return
            else:
                time.sleep(step)
            wait -= step
