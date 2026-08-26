"""Emergency priority queue using Python's documented heapq entry-finder /
REMOVED-sentinel pattern (https://docs.python.org/3/library/heapq.html#priority-queue-implementation-notes),
so `update_priority` is a real O(log n) amortized decrease-key rather than a
linear scan.

Priority key tuple, compared left-to-right by heapq:
    (severity_rank, -elapsed_wait_seconds, sla_deadline_ts, emergency_id)

- severity_rank: lower = more severe (CRITICAL=0 ... LOW=3), compared first.
- -elapsed_wait_seconds: longer-waiting emergencies sort earlier (negated so
  a larger wait produces a smaller/earlier tuple).
- sla_deadline_ts: earlier deadlines sort earlier.
- emergency_id: final deterministic tie-break so two identical emergencies
  always produce the same ordering.
"""
from __future__ import annotations

import itertools
from typing import Any

REMOVED = "<removed>"


class EmergencyPriorityQueue:
    def __init__(self) -> None:
        self._heap: list[tuple[tuple, int, Any]] = []
        self._entry_finder: dict[int, tuple[tuple, int, Any]] = {}
        self._counter = itertools.count()

    def push(self, emergency_id: int, priority_key: tuple) -> None:
        if emergency_id in self._entry_finder:
            self.remove(emergency_id)
        count = next(self._counter)
        entry = [priority_key, count, emergency_id]
        self._entry_finder[emergency_id] = entry
        _heappush(self._heap, entry)

    def remove(self, emergency_id: int) -> None:
        entry = self._entry_finder.pop(emergency_id, None)
        if entry is not None:
            entry[2] = REMOVED

    def update_priority(self, emergency_id: int, new_priority_key: tuple) -> None:
        """Real decrease-key: remove old entry (lazy) and push a fresh one."""
        if emergency_id not in self._entry_finder:
            self.push(emergency_id, new_priority_key)
            return
        self.remove(emergency_id)
        self.push(emergency_id, new_priority_key)

    def pop_highest_priority(self) -> int | None:
        while self._heap:
            priority, count, emergency_id = _heappop(self._heap)
            if emergency_id is not REMOVED:
                del self._entry_finder[emergency_id]
                return emergency_id
        return None

    def peek_all_ordered(self) -> list[int]:
        """Non-destructive ordered snapshot (for the UI queue panel)."""
        live = [e for e in self._heap if e[2] is not REMOVED]
        live.sort(key=lambda e: (e[0], e[1]))
        return [e[2] for e in live]

    def __len__(self) -> int:
        return len(self._entry_finder)

    def __contains__(self, emergency_id: int) -> bool:
        return emergency_id in self._entry_finder


# heapq operates on plain tuples; using a tiny wrapper keeps entries mutable
# (so REMOVED can be set in place) while still satisfying heap ordering,
# which compares list/tuple elements lexicographically same as tuples.
import heapq as _heapq


def _heappush(heap, entry):
    _heapq.heappush(heap, entry)


def _heappop(heap):
    return _heapq.heappop(heap)
