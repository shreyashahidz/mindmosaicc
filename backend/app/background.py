"""Background asyncio tasks started at app startup:
- priority re-scoring tick: keeps the queue ordering honest as wait time accrues
- ambulance movement tick: advances route_progress, drives pickup/arrival/return transitions
- auto-dispatch loop: re-attempts QUEUED/UNASSIGNED emergencies on a short tick
- road-closure chaos tick: honors the configured road_closure_frequency
All intervals scale with `state.config.simulation_speed` (Dynamic Configuration).
"""
from __future__ import annotations

import asyncio
import random
import time

from .dispatch import (
    block_road_and_reroute,
    compute_priority_key,
    current_route_node,
    handle_hospital_arrival,
    handle_patient_pickup,
    handle_return_to_base,
    run_dispatch_pass,
)
from .models import AmbulanceStatus
from .serializers import serialize_ambulance, serialize_emergency
from .state import AppState
from .ws import publish

PRIORITY_TICK_S = 4.0
MOVEMENT_TICK_S = 1.5
DISPATCH_TICK_S = 2.0
ROAD_CLOSURE_CHECK_INTERVAL_S = 12.0
SLA_RISK_WARNING_RATIO = 0.8


def start_background_tasks(state: AppState) -> None:
    asyncio.create_task(_priority_rescoring_loop(state))
    asyncio.create_task(_movement_loop(state))
    asyncio.create_task(_auto_dispatch_loop(state))
    asyncio.create_task(_road_closure_loop(state))


def _interval(base_s: float, state: AppState) -> float:
    return base_s / max(state.config.simulation_speed, 0.1)


async def _priority_rescoring_loop(state: AppState) -> None:
    while True:
        await asyncio.sleep(_interval(PRIORITY_TICK_S, state))
        if not state.simulation_running:
            continue
        now = time.time()
        risk_events = []
        async with state.lock:
            for eid in state.priority_queue.peek_all_ordered():
                e = state.emergencies.get(eid)
                if e is None:
                    state.priority_queue.remove(eid)
                    continue
                key = compute_priority_key(e, now)
                state.priority_queue.update_priority(eid, key)
                if e.sla_seconds > 0 and e.elapsed_wait_s / e.sla_seconds >= SLA_RISK_WARNING_RATIO:
                    risk_events.append(serialize_emergency(e))
        for ev in risk_events:
            await publish("sla_risk", ev)


async def _movement_loop(state: AppState) -> None:
    while True:
        interval = _interval(MOVEMENT_TICK_S, state)
        await asyncio.sleep(interval)
        if not state.simulation_running:
            continue

        pickups, arrivals, returns, moved = [], [], [], []
        async with state.lock:
            for amb in state.ambulances.values():
                if amb.status not in (AmbulanceStatus.EN_ROUTE, AmbulanceStatus.BUSY, AmbulanceStatus.RETURNING):
                    continue
                if not amb.route or not amb.route_leg_lengths_s:
                    continue

                total = sum(amb.route_leg_lengths_s)
                if total <= 0:
                    amb.route_progress = 1.0
                else:
                    elapsed_before = amb.route_progress * total
                    amb.route_progress = min(1.0, (elapsed_before + interval) / total)

                amb.node_id = current_route_node(amb)
                moved.append(amb)

                if amb.status == AmbulanceStatus.EN_ROUTE:
                    boundary = sum(amb.route_leg_lengths_s[: amb.pickup_leg_index])
                    if amb.route_progress * total >= boundary:
                        pickups.append(amb)
                elif amb.status == AmbulanceStatus.BUSY and amb.route_progress >= 1.0:
                    arrivals.append(amb)
                elif amb.status == AmbulanceStatus.RETURNING and amb.route_progress >= 1.0:
                    returns.append(amb)

        for amb in pickups:
            await handle_patient_pickup(amb, state)
        for amb in arrivals:
            await handle_hospital_arrival(amb, state)
        for amb in returns:
            await handle_return_to_base(amb, state)
        if moved:
            await publish("ambulance_positions", [serialize_ambulance(a) for a in moved])


async def _auto_dispatch_loop(state: AppState) -> None:
    """Re-evaluates QUEUED/UNASSIGNED emergencies whenever an ambulance
    frees up, a resource clears, or a new emergency arrives -- implemented
    as a short tick so any of those triggers gets picked up within
    DISPATCH_TICK_S seconds, without needing a bespoke event-bus."""
    while True:
        await asyncio.sleep(_interval(DISPATCH_TICK_S, state))
        if not state.simulation_running:
            continue
        if len(state.priority_queue) == 0:
            continue
        await run_dispatch_pass(state)


async def _road_closure_loop(state: AppState) -> None:
    while True:
        await asyncio.sleep(_interval(ROAD_CLOSURE_CHECK_INTERVAL_S, state))
        if not state.simulation_running:
            continue
        freq = state.config.road_closure_frequency
        if freq <= 0 or random.random() > freq:
            continue
        async with state.lock:
            unblocked = [key for key, e in state.edges.items() if not e.blocked]
        if not unblocked:
            continue
        a, b = random.choice(unblocked)
        await block_road_and_reroute(a, b, state)
