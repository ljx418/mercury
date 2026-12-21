"""Bounded process-local timings. Never retain media, paths or model payloads."""
from collections import OrderedDict, deque
from contextlib import contextmanager
from contextvars import ContextVar
from threading import Lock
from time import monotonic_ns, thread_time_ns

_tasks = OrderedDict()
_owner = ContextVar("reading_task", default=None)
_lock = Lock()


@contextmanager
def span(task_id, stage):
    task_id = task_id or _owner.get()
    if not task_id:
        yield
        return
    token = _owner.set(task_id)
    start, cpu = monotonic_ns(), thread_time_ns()
    success = False
    try:
        yield
        success = True
    finally:
        elapsed, active = monotonic_ns() - start, thread_time_ns() - cpu
        _owner.reset(token)
        with _lock:
            if task_id not in _tasks:
                if len(_tasks) >= 32:
                    _tasks.popitem(last=False)
                _tasks[task_id] = deque(maxlen=160)
            _tasks.move_to_end(task_id)
            _tasks[task_id].append((start, stage, elapsed, active, success))


def timings(task_id):
    with _lock:
        rows = sorted(_tasks.get(task_id, ()))
    return [{"stage": stage, "startMs": round((start - rows[0][0]) / 1e6, 2),
             "wallMs": round(elapsed / 1e6, 2), "threadCpuMs": round(cpu / 1e6, 2),
             "ok": ok} for start, stage, elapsed, cpu, ok in rows]
