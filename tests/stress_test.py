"""
Async stress test for the /upload endpoint.

What this tests:
  - N concurrent requests all complete successfully (no drops, no hangs)
  - The semaphore ceiling holds: never more than PIPELINE_CONCURRENCY pipelines
    run at the same time, even under 50 concurrent uploads
  - Throughput and per-request latency are measured and reported

All LLM calls and PDF extraction are mocked — no real API key or PDF needed.

Run:
    python tests/stress_test.py
"""

import asyncio
import sys
import threading
import time
from io import BytesIO
from unittest.mock import patch

import httpx

sys.path.insert(0, ".")  # run from project root

from pipeline.generate import Flashcard  # noqa: E402

# ── Config ─────────────────────────────────────────────────────────────────
CONCURRENT_REQUESTS = 50      # total simultaneous uploads to fire
PIPELINE_CONCURRENCY = 10     # must match api/main.py PIPELINE_CONCURRENCY
SIMULATED_PIPELINE_DELAY = 0.15  # seconds — simulates LLM latency per request
TIMEOUT_PER_REQUEST = 60.0    # seconds — how long to wait before declaring a request hung
# ───────────────────────────────────────────────────────────────────────────

_FAKE_PDF = b"%PDF-1.4 fake pdf for stress test"

_SAMPLE_CARD = Flashcard(
    question="What is a virtual environment?",
    answer="An isolated Python runtime with its own packages.",
    difficulty="easy",
    tags=["python"],
    example="python -m venv myenv",
    analogy=None,
    hint=None,
    common_mistake=None,
)


def _make_mock_generate(counter: dict, lock: threading.Lock):
    """
    Returns a mock generate_deck that:
    - Tracks peak concurrency so we can assert the semaphore held.
    - Sleeps to simulate real LLM latency.
    """
    def mock_generate(chunks):
        with lock:
            counter["active"] += 1
            counter["peak"] = max(counter["peak"], counter["active"])

        time.sleep(SIMULATED_PIPELINE_DELAY)

        with lock:
            counter["active"] -= 1
            counter["completed"] += 1

        return [_SAMPLE_CARD]

    return mock_generate


async def run() -> bool:
    counter = {"active": 0, "peak": 0, "completed": 0}
    lock = threading.Lock()
    mock_generate = _make_mock_generate(counter, lock)

    with (
        patch("api.routes.upload.extract_text", return_value="Study material content."),
        patch("api.routes.upload.generate_deck", side_effect=mock_generate),
    ):
        from api.main import app, lifespan  # import after patches are applied

        transport = httpx.ASGITransport(app=app)
        async with lifespan(app):  # triggers startup: sets semaphore + executor on app.state
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                wall_start = time.perf_counter()

                tasks = [
                    client.post(
                        "/upload",
                        files={"file": ("notes.pdf", BytesIO(_FAKE_PDF), "application/pdf")},
                        timeout=TIMEOUT_PER_REQUEST,
                    )
                    for _ in range(CONCURRENT_REQUESTS)
                ]

                results = await asyncio.gather(*tasks, return_exceptions=True)
                wall_elapsed = time.perf_counter() - wall_start

    # ── Analyse results ────────────────────────────────────────────────────
    successes  = [r for r in results if isinstance(r, httpx.Response) and r.status_code == 200]
    http_errs  = [r for r in results if isinstance(r, httpx.Response) and r.status_code != 200]
    exceptions = [r for r in results if isinstance(r, Exception)]

    print()
    print("=" * 56)
    print(f"  Stress Test  —  {CONCURRENT_REQUESTS} concurrent requests")
    print("=" * 56)
    print(f"  Successes          : {len(successes)} / {CONCURRENT_REQUESTS}")
    print(f"  HTTP errors        : {len(http_errs)}")
    print(f"  Exceptions         : {len(exceptions)}")
    print(f"  Peak concurrency   : {counter['peak']}  (limit = {PIPELINE_CONCURRENCY})")
    print(f"  Total wall time    : {wall_elapsed:.2f}s")
    if successes:
        print(f"  Throughput         : {len(successes) / wall_elapsed:.1f} req/s")
    print("=" * 56)

    if http_errs:
        print("\n  HTTP errors (first 3):")
        for r in http_errs[:3]:
            print(f"    {r.status_code}: {r.text[:120]}")

    if exceptions:
        print("\n  Exceptions (first 3):")
        for e in exceptions[:3]:
            print(f"    {type(e).__name__}: {e}")

    # ── Assertions ─────────────────────────────────────────────────────────
    passed = True

    def check(condition: bool, msg: str):
        nonlocal passed
        status = "PASS" if condition else "FAIL"
        print(f"  [{status}] {msg}")
        if not condition:
            passed = False

    print()
    print("  Assertions:")
    check(
        len(successes) == CONCURRENT_REQUESTS,
        f"All {CONCURRENT_REQUESTS} requests succeeded",
    )
    check(
        counter["peak"] <= PIPELINE_CONCURRENCY,
        f"Peak concurrency ({counter['peak']}) never exceeded semaphore limit ({PIPELINE_CONCURRENCY})",
    )
    check(
        len(exceptions) == 0,
        "No uncaught exceptions",
    )
    check(
        counter["completed"] == CONCURRENT_REQUESTS,
        f"All {CONCURRENT_REQUESTS} pipelines ran to completion",
    )

    print()
    return passed


if __name__ == "__main__":
    ok = asyncio.run(run())
    sys.exit(0 if ok else 1)
