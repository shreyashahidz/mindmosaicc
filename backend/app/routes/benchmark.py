"""Phase 9 Benchmark Lab: real measured Dijkstra vs A* numbers on an isolated
large graph, run asynchronously so a 50k-node run never freezes the API.

Isolation: this endpoint generates into `state.benchmark_graph`, a
completely separate GeneratedState the live simulation never reads or
writes -- satisfies the required isolation between the demo graph and the
benchmark graph.
"""
from __future__ import annotations

import asyncio
import json
import random
import time
import tracemalloc
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..algorithms import a_star, dijkstra_target
from ..graph import GeneratedState, generate_graph
from ..state import AppState, get_state
from ..ws import publish

router = APIRouter()


class BenchmarkRequest(BaseModel):
    num_nodes: int = 50_000
    num_hospitals: int = 20
    num_ambulances: int = 50
    k: int = 4
    num_pairs: int = 200
    concurrency: int = 8
    seed: int = 123


def _latency_stats(latencies_s: list[float]) -> dict:
    arr = np.array(latencies_s) * 1000.0  # -> ms
    if arr.size == 0:
        return {"mean_ms": 0.0, "p95_ms": 0.0, "total_s": 0.0}
    return {"mean_ms": float(arr.mean()), "p95_ms": float(np.percentile(arr, 95)), "total_s": float(arr.sum() / 1000.0)}


def _run_benchmark_blocking(params: BenchmarkRequest, cached_graph: Optional[GeneratedState]) -> tuple[GeneratedState, dict]:
    """Pure, synchronous, thread-safe (no AppState access) -- runs inside a
    worker thread via run_in_executor so it never blocks the event loop."""
    tracemalloc.start()

    if cached_graph is not None:
        g = cached_graph
        gen_time_s = 0.0
        reused_cached_graph = True
    else:
        t0 = time.perf_counter()
        g = generate_graph(
            num_villages=params.num_nodes,
            num_hospitals=params.num_hospitals,
            num_ambulances=params.num_ambulances,
            seed=params.seed,
            k=params.k,
        )
        gen_time_s = time.perf_counter() - t0
        reused_cached_graph = False

    n = len(g.nodes)
    rng = random.Random(params.seed + 1)
    pairs = [(rng.randrange(n), rng.randrange(n)) for _ in range(params.num_pairs)]
    pairs = [(s, t) for s, t in pairs if s != t]

    dij_latencies: list[float] = []
    dij_expanded: list[int] = []
    for s, t in pairs:
        t0 = time.perf_counter()
        _dist, _path, expanded = dijkstra_target(g.adjacency, s, t)
        dij_latencies.append(time.perf_counter() - t0)
        dij_expanded.append(expanded)

    astar_latencies: list[float] = []
    astar_expanded: list[int] = []
    for s, t in pairs:
        t0 = time.perf_counter()
        _path, _weight, expanded = a_star(g.adjacency, g.node_coords, s, t, g.max_speed_kms)
        astar_latencies.append(time.perf_counter() - t0)
        astar_expanded.append(expanded)

    # Throughput/concurrency: genuine concurrent request handling via a
    # ThreadPoolExecutor, not a plain for-loop.
    def worker(pair: tuple[int, int]) -> None:
        dijkstra_target(g.adjacency, pair[0], pair[1])

    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=max(1, params.concurrency)) as ex:
        list(ex.map(worker, pairs))
    concurrent_duration_s = time.perf_counter() - t0
    throughput_rps = len(pairs) / concurrent_duration_s if concurrent_duration_s > 0 else 0.0

    _current, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    result = {
        "graph": {
            "nodes": n,
            "edges": len(g.edges),
            "generation_time_s": gen_time_s,
            "reused_cached_graph": reused_cached_graph,
        },
        "pairs_tested": len(pairs),
        "dijkstra": {
            **_latency_stats(dij_latencies),
            "nodes_expanded_mean": float(np.mean(dij_expanded)) if dij_expanded else 0.0,
            "big_o": "O((V+E) log V) with a binary heap",
        },
        "a_star": {
            **_latency_stats(astar_latencies),
            "nodes_expanded_mean": float(np.mean(astar_expanded)) if astar_expanded else 0.0,
            "big_o": "O((V+E) log V) worst case; empirically far fewer expansions with an admissible haversine/max-speed heuristic",
        },
        "throughput": {"requests_per_second": throughput_rps, "concurrency": params.concurrency, "duration_s": concurrent_duration_s},
        "memory_peak_mb": peak / 1_000_000.0,
    }
    return g, result


async def _run_benchmark(run_id: str, params: BenchmarkRequest, state: AppState) -> None:
    cache_key = json.dumps(params.model_dump(), sort_keys=True)
    async with state.lock:
        reuse = state.benchmark_params_key == cache_key and state.benchmark_graph is not None
        cached_graph = state.benchmark_graph if reuse else None

    loop = asyncio.get_event_loop()
    try:
        g, result = await loop.run_in_executor(None, _run_benchmark_blocking, params, cached_graph)
    except Exception as exc:  # pragma: no cover -- defensive, benchmark must never crash the app
        async with state.lock:
            state.benchmark_runs[run_id] = {"status": "error", "params": params.model_dump(), "error": str(exc)}
        await publish("benchmark_error", {"run_id": run_id, "error": str(exc)})
        return

    async with state.lock:
        state.benchmark_graph = g
        state.benchmark_params_key = cache_key
        state.benchmark_runs[run_id] = {"status": "done", "params": params.model_dump(), "result": result}

    await publish("benchmark_done", {"run_id": run_id, "result": result})


@router.post("/api/benchmark/run")
async def start_benchmark(payload: BenchmarkRequest, state: AppState = Depends(get_state)):
    run_id = str(uuid.uuid4())
    async with state.lock:
        state.benchmark_runs[run_id] = {"status": "running", "params": payload.model_dump()}
    asyncio.create_task(_run_benchmark(run_id, payload, state))
    return {"run_id": run_id, "status": "running"}


@router.get("/api/benchmark/status/{run_id}")
async def benchmark_status(run_id: str, state: AppState = Depends(get_state)):
    run = state.benchmark_runs.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="unknown run_id")
    return {"run_id": run_id, **run}


@router.get("/api/benchmark/runs")
async def list_benchmark_runs(state: AppState = Depends(get_state)):
    return [{"run_id": rid, **run} for rid, run in state.benchmark_runs.items()]
