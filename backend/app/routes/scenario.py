"""Named scenario presets: the 6 required Edge Case Lab scenarios plus the 5
chaos-mode buttons. Each is a thin wrapper around Phase 3/4 functions with
pre-set state -- no new algorithm logic lives here, only setup + a real
before/after payload for the frontend to render."""
from __future__ import annotations

import asyncio
import random
import time

from fastapi import APIRouter, Depends, HTTPException

from ..algorithms import haversine_km
from ..dispatch import block_road_and_reroute, compute_priority_key, run_dispatch_pass
from ..models import AmbulanceStatus, Emergency, EmergencyStatus, UrgencyLevel
from ..serializers import serialize_ambulance, serialize_emergency, serialize_hospital
from ..state import AppState, get_state
from ..ws import publish

router = APIRouter()


async def _create_emergency_direct(
    state: AppState,
    node_id: int,
    urgency: UrgencyLevel = UrgencyLevel.CRITICAL,
    specialist: str | None = None,
    medicine: str | None = None,
    sla_seconds: float = 1800.0,
    patient_name: str = "Scenario Patient",
    emergency_type: str = "scenario_test",
) -> Emergency:
    async with state.lock:
        eid = state.new_emergency_id()
        now = time.time()
        e = Emergency(
            id=eid,
            patient_name=patient_name,
            node_id=node_id,
            emergency_type=emergency_type,
            urgency=urgency,
            required_specialist=specialist,
            required_medicine=medicine,
            created_at=now,
            sla_seconds=sla_seconds,
            status=EmergencyStatus.QUEUED,
        )
        state.emergencies[eid] = e
        key = compute_priority_key(e, now)
        state.priority_queue.push(eid, key)
    await publish("emergency_created", serialize_emergency(e))
    return e


async def _scenario_no_direct_route(state: AppState) -> dict:
    """1. No Direct Road Route: disconnect a village's edges except one long
    detour, then create an emergency there."""
    async with state.lock:
        degree = {}
        for a, b in state.edges:
            degree[a] = degree.get(a, 0) + 1
            degree[b] = degree.get(b, 0) + 1
        candidates = [n for n in state.village_node_ids if degree.get(n, 0) >= 2]
        if not candidates:
            return {"success": False, "reason": "no village with 2+ roads found"}
        node_id = random.choice(candidates)
        incident = [(key, e) for key, e in state.edges.items() if key[0] == node_id or key[1] == node_id]
        incident.sort(key=lambda kv: kv[1].distance_km, reverse=True)
        keep_key = incident[0][0]
        blocked_keys = [k for k, _ in incident[1:]]

    for a, b in blocked_keys:
        await block_road_and_reroute(a, b, state)

    emergency = await _create_emergency_direct(state, node_id, urgency=UrgencyLevel.HIGH, emergency_type="isolated_village")
    asyncio.create_task(run_dispatch_pass(state))
    return {
        "success": True,
        "scenario": "no_direct_route",
        "village_node_id": node_id,
        "blocked_edges": blocked_keys,
        "detour_edge": list(keep_key),
        "emergency_id": emergency.id,
    }


async def _scenario_specialist_unavailable(state: AppState) -> dict:
    """2. Required Specialist Unavailable: zero a specialty at the two
    closest hospitals, then show rejection + the further hospital selected."""
    specialist = "cardiologist"
    async with state.lock:
        if not state.hospitals or not state.village_node_ids:
            return {"success": False, "reason": "no hospitals/villages available"}
        village = random.choice(state.village_node_ids)
        vlat, vlon = state.node_coords[village]
        hospitals_sorted = sorted(
            state.hospitals.values(),
            key=lambda h: haversine_km(vlat, vlon, *state.node_coords[h.node_id]),
        )
        affected = hospitals_sorted[:2]
        previous_counts = {h.id: h.specialists.get(specialist, 0) for h in affected}
        for h in affected:
            h.specialists[specialist] = 0
        affected_ids = [h.id for h in affected]

    emergency = await _create_emergency_direct(
        state, village, urgency=UrgencyLevel.CRITICAL, specialist=specialist, emergency_type="cardiac_arrest"
    )
    asyncio.create_task(run_dispatch_pass(state))
    return {
        "success": True,
        "scenario": "specialist_unavailable",
        "specialist": specialist,
        "affected_hospital_ids": affected_ids,
        "previous_counts": previous_counts,
        "emergency_id": emergency.id,
    }


async def _free_one_ambulance_later(state: AppState, delay_s: float = 8.0) -> None:
    await asyncio.sleep(delay_s)
    freed_id = None
    async with state.lock:
        for a in state.ambulances.values():
            if a.status == AmbulanceStatus.MAINTENANCE:
                a.status = AmbulanceStatus.AVAILABLE
                freed_id = a.id
                break
    if freed_id is not None:
        await publish("ambulance_status_changed", serialize_ambulance(state.ambulances[freed_id]))
        await run_dispatch_pass(state)


async def _scenario_all_ambulances_occupied(state: AppState) -> dict:
    """3. All Ambulances Occupied: every ambulance unavailable, a CRITICAL
    emergency must queue rather than crash, then auto-dispatch the instant
    one frees up (simulated here by a delayed release)."""
    async with state.lock:
        taken_offline = []
        for a in state.ambulances.values():
            if a.status == AmbulanceStatus.AVAILABLE:
                a.status = AmbulanceStatus.MAINTENANCE
                taken_offline.append(a.id)
        village = random.choice(state.village_node_ids) if state.village_node_ids else 0

    emergency = await _create_emergency_direct(state, village, urgency=UrgencyLevel.CRITICAL, emergency_type="mass_casualty")
    asyncio.create_task(run_dispatch_pass(state))
    asyncio.create_task(_free_one_ambulance_later(state))
    return {
        "success": True,
        "scenario": "all_ambulances_occupied",
        "taken_offline_ambulance_ids": taken_offline,
        "emergency_id": emergency.id,
        "auto_release_in_s": 8.0,
    }


async def _free_hospital_resources_later(state: AppState, medicine: str, delay_s: float = 8.0) -> None:
    await asyncio.sleep(delay_s)
    freed_id = None
    async with state.lock:
        hospitals = list(state.hospitals.values())
        if hospitals:
            h = hospitals[0]
            h.beds_available = min(h.beds_total, h.beds_available + 3)
            h.medicine_stock[medicine] = h.medicine_stock.get(medicine, 0) + 10
            freed_id = h.id
    if freed_id is not None:
        await publish("hospital_updated", serialize_hospital(state.hospitals[freed_id]))
        await run_dispatch_pass(state)


async def _scenario_resources_depleted(state: AppState) -> dict:
    """4. Hospital Bed/Medicine Depleted: zero beds AND a medicine everywhere,
    show the feasibility filter reject all with exact reasons, then
    auto-resolve once a resource frees up."""
    medicine = "oxygen"
    async with state.lock:
        for h in state.hospitals.values():
            h.beds_available = 0
            h.medicine_stock[medicine] = 0
        village = random.choice(state.village_node_ids) if state.village_node_ids else 0

    emergency = await _create_emergency_direct(
        state, village, urgency=UrgencyLevel.CRITICAL, medicine=medicine, emergency_type="respiratory_failure"
    )
    asyncio.create_task(run_dispatch_pass(state))
    asyncio.create_task(_free_hospital_resources_later(state, medicine))
    return {"success": True, "scenario": "resources_depleted", "medicine": medicine, "emergency_id": emergency.id}


async def _scenario_simultaneous_critical(state: AppState) -> dict:
    """5. Simultaneous High-Priority Emergencies: fire 3-5 CRITICAL
    emergencies in the same tick; the concurrency-guarded dispatch loop must
    resolve them with no double-assignment."""
    n = 5
    villages = state.village_node_ids or [0]
    chosen = [random.choice(villages) for _ in range(n)]
    created = await asyncio.gather(
        *[_create_emergency_direct(state, v, urgency=UrgencyLevel.CRITICAL, emergency_type="mass_incident") for v in chosen]
    )
    asyncio.create_task(run_dispatch_pass(state))
    return {"success": True, "scenario": "simultaneous_critical", "emergency_ids": [e.id for e in created]}


async def _scenario_dynamic_road_closure(state: AppState) -> dict:
    """6. Dynamic Road Closure: block an edge under an ambulance already en
    route; show the before/after/delay panel from Phase 4."""
    active = [a for a in state.ambulances.values() if a.status in (AmbulanceStatus.EN_ROUTE, AmbulanceStatus.BUSY) and len(a.route) >= 2]

    if not active:
        village = random.choice(state.village_node_ids) if state.village_node_ids else 0
        await _create_emergency_direct(state, village, urgency=UrgencyLevel.HIGH, emergency_type="road_closure_test")
        await run_dispatch_pass(state)
        active = [a for a in state.ambulances.values() if a.status in (AmbulanceStatus.EN_ROUTE, AmbulanceStatus.BUSY) and len(a.route) >= 2]

    if not active:
        return {"success": False, "reason": "no active ambulance route available to block"}

    amb = active[0]
    edge_index = max(0, min(len(amb.route) - 2, 1))
    a_node, b_node = amb.route[edge_index], amb.route[edge_index + 1]
    result = await block_road_and_reroute(a_node, b_node, state)
    return {"success": True, "scenario": "dynamic_road_closure", "ambulance_id": amb.id, **result}


async def _scenario_fill_hospital(state: AppState) -> dict:
    async with state.lock:
        ids = []
        for h in state.hospitals.values():
            h.beds_available = 0
            h.current_load = h.beds_total
            ids.append(h.id)
    for hid in ids:
        await publish("hospital_updated", serialize_hospital(state.hospitals[hid]))
    return {"success": True, "scenario": "fill_hospital", "hospital_ids": ids}


async def _scenario_disaster_mode(state: AppState) -> dict:
    """Fire all 5 chaos-mode scenarios together."""
    results = {
        "mass_emergency": await _scenario_simultaneous_critical(state),
        "block_road": await _scenario_dynamic_road_closure(state),
        "occupy_ambulances": await _scenario_all_ambulances_occupied(state),
        "fill_hospital": await _scenario_fill_hospital(state),
        "deplete_medicine": await _scenario_resources_depleted(state),
    }
    return {"success": True, "scenario": "disaster_mode", "results": results}


SCENARIOS = {
    "no_direct_route": _scenario_no_direct_route,
    "specialist_unavailable": _scenario_specialist_unavailable,
    "all_ambulances_occupied": _scenario_all_ambulances_occupied,
    "resources_depleted": _scenario_resources_depleted,
    "simultaneous_critical": _scenario_simultaneous_critical,
    "dynamic_road_closure": _scenario_dynamic_road_closure,
    # chaos-mode button aliases
    "mass_emergency": _scenario_simultaneous_critical,
    "block_road": _scenario_dynamic_road_closure,
    "occupy_all_ambulances": _scenario_all_ambulances_occupied,
    "fill_hospital": _scenario_fill_hospital,
    "deplete_medicine": _scenario_resources_depleted,
    "disaster_mode": _scenario_disaster_mode,
}


@router.post("/api/scenario/{name}")
async def run_scenario(name: str, state: AppState = Depends(get_state)):
    handler = SCENARIOS.get(name)
    if handler is None:
        raise HTTPException(status_code=404, detail=f"unknown scenario '{name}'. known: {list(SCENARIOS)}")
    return await handler(state)


@router.post("/api/scenario/reset/demo")
async def reset_demo(state: AppState = Depends(get_state)):
    """Global Reset Simulation: restores a clean demo state without a
    backend restart (playbook step 41)."""
    summary = await state.regenerate_state(state.config)
    return {"success": True, **summary}
