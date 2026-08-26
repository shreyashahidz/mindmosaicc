"""The dispatch engine -- "fastest FEASIBLE response, not shortest route."

Pipeline: Priority Queue -> Feasibility Filter -> Candidate Generation
(ambulance x hospital combinations) -> Cost Evaluation -> Resource Lock
(asyncio.Lock) -> Dispatch.

Every rejection carries the hospital's own numbers, never a generic message.
Ambulance and hospital selection are evaluated JOINTLY (step 20): because
hospital cost depends on ambulance-to-emergency travel time, the choice of
ambulance changes which hospital is optimal, so we never pick an ambulance
in isolation and then find its hospital afterward.
"""
from __future__ import annotations

import time
from typing import TYPE_CHECKING, Optional

from .algorithms import a_star, haversine_km
from .graph import block_edge, unblock_all, unblock_edge
from .models import (
    Ambulance,
    AmbulanceStatus,
    Emergency,
    EmergencyStatus,
    Hospital,
    SEVERITY_RANK,
    SLA_RESULT_AT_RISK,
    SLA_RESULT_BREACHED,
    SLA_RESULT_MET,
)
from .ws import publish

if TYPE_CHECKING:
    from .state import AppState

# Named cost-function weights -- the one place "why these weights" points to.
W1_TRAVEL_TIME = 1.0
W2_WAITING_TIME = 0.6
W3_SLA_RISK = 3.0

# SLA classification thresholds
SLA_BREACH_RATIO = 1.25  # total_time > sla_seconds * this ratio => BREACHED, else AT_RISK
SLA_RISK_ONSET_RATIO = 0.7  # penalty starts growing once total_time crosses this fraction of the SLA window

SHORTLIST_SIZE = 5


# ---------------------------------------------------------------------------
# Priority
# ---------------------------------------------------------------------------

def compute_priority_key(emergency: Emergency, now: float) -> tuple:
    """(severity_rank, -elapsed_wait_seconds, sla_deadline_ts, emergency_id)."""
    elapsed = now - emergency.created_at
    emergency.elapsed_wait_s = elapsed
    sla_deadline_ts = emergency.created_at + emergency.sla_seconds
    return (SEVERITY_RANK[emergency.urgency], -elapsed, sla_deadline_ts, emergency.id)


# ---------------------------------------------------------------------------
# Feasibility filter (hospital-side)
# ---------------------------------------------------------------------------

def feasible_hospitals(emergency: Emergency, hospitals: dict[int, Hospital]) -> tuple[list[Hospital], list[dict]]:
    """Filter hospitals by specialist / beds / medicine. Every rejection
    carries a specific reason -- never a generic 'not feasible'."""
    feasible: list[Hospital] = []
    rejections: list[dict] = []

    for h in hospitals.values():
        if emergency.required_specialist and h.specialists.get(emergency.required_specialist, 0) <= 0:
            rejections.append(
                {"hospital_id": h.id, "hospital_name": h.name, "reason": f"no {emergency.required_specialist} available"}
            )
            continue
        if h.beds_available <= 0:
            rejections.append({"hospital_id": h.id, "hospital_name": h.name, "reason": "0 beds available"})
            continue
        if emergency.required_medicine:
            reserved = h.medicine_reserved.get(emergency.required_medicine, 0)
            available = h.medicine_stock.get(emergency.required_medicine, 0) - reserved
            if available <= 0:
                rejections.append(
                    {"hospital_id": h.id, "hospital_name": h.name, "reason": f"{emergency.required_medicine} out of stock"}
                )
                continue
        feasible.append(h)

    return feasible, rejections


# ---------------------------------------------------------------------------
# Cost function
# ---------------------------------------------------------------------------

def _sla_risk_penalty(total_time_s: float, sla_seconds: float) -> float:
    """Grows sharply as (travel + waiting) approaches or exceeds the SLA
    deadline. Zero while comfortably under the deadline."""
    if sla_seconds <= 0:
        return 0.0
    ratio = total_time_s / sla_seconds
    if ratio <= SLA_RISK_ONSET_RATIO:
        return 0.0
    overshoot = ratio - SLA_RISK_ONSET_RATIO
    return (overshoot ** 2) * sla_seconds


def classify_sla(total_time_s: float, sla_seconds: float) -> str:
    if sla_seconds <= 0 or total_time_s <= sla_seconds:
        return SLA_RESULT_MET
    if total_time_s <= sla_seconds * SLA_BREACH_RATIO:
        return SLA_RESULT_AT_RISK
    return SLA_RESULT_BREACHED


def hospital_cost(emergency: Emergency, hospital: Hospital, leg1_time_s: float, state: "AppState") -> dict:
    """Two-leg cost: ambulance->emergency (leg1, passed in, shared/cached
    across every hospital candidate for this ambulance) plus
    emergency->hospital (leg2, computed here).

    `waiting_time` is a SIMULATION APPROXIMATION of hospital queue delay
    derived from current_load/beds_total -- explicitly not a real
    hospital wait-time prediction.
    """
    leg2_path, leg2_weight, leg2_expanded = a_star(
        state.adjacency, state.node_coords, emergency.node_id, hospital.node_id, state.max_speed_kms
    )
    if leg2_weight == float("inf"):
        return {
            "feasible_route": False,
            "hospital_id": hospital.id,
            "hospital_name": hospital.name,
            "total_cost": float("inf"),
            "reason": "no route from patient location to hospital",
        }

    travel_time_s = leg1_time_s + leg2_weight
    waiting_time_s = (hospital.current_load / hospital.beds_total) * 300.0 if hospital.beds_total else 0.0
    total_time_s = travel_time_s + waiting_time_s
    penalty = _sla_risk_penalty(total_time_s, emergency.sla_seconds)
    total_cost = W1_TRAVEL_TIME * travel_time_s + W2_WAITING_TIME * waiting_time_s + W3_SLA_RISK * penalty

    return {
        "feasible_route": True,
        "hospital_id": hospital.id,
        "hospital_name": hospital.name,
        "travel_time_s": travel_time_s,
        "waiting_time_s": waiting_time_s,
        "waiting_time_is_simulated_approximation": True,
        "sla_risk_penalty": penalty,
        "total_time_s": total_time_s,
        "total_cost": total_cost,
        "leg2_path": leg2_path,
        "leg2_weight_s": leg2_weight,
        "nodes_expanded": leg2_expanded,
    }


def select_hospital(emergency: Emergency, ambulance: Ambulance, state: "AppState") -> dict:
    """Filter -> evaluate EVERY feasible candidate's full cost (never
    early-terminate at the first qualifying hospital) -> pick the minimum.
    Keeps the full ranked list + every rejection for the decision trace.
    """
    feasible, rejections = feasible_hospitals(emergency, state.hospitals)

    leg1_path, leg1_time, leg1_expanded = a_star(
        state.adjacency, state.node_coords, ambulance.node_id, emergency.node_id, state.max_speed_kms
    )
    if leg1_time == float("inf"):
        return {
            "best_hospital": None,
            "best_cost": None,
            "ranked": [],
            "rejections": rejections + [{"reason": "no route from ambulance to patient location"}],
            "leg1_path": [],
            "leg1_time": float("inf"),
        }

    ranked: list[tuple[Hospital, dict]] = []
    for h in feasible:
        cost = hospital_cost(emergency, h, leg1_time, state)
        if not cost.get("feasible_route", False):
            rejections.append({"hospital_id": h.id, "hospital_name": h.name, "reason": cost.get("reason", "no route")})
            continue
        ranked.append((h, cost))

    ranked.sort(key=lambda pair: pair[1]["total_cost"])
    best_hospital, best_cost = (ranked[0] if ranked else (None, None))

    return {
        "best_hospital": best_hospital,
        "best_cost": best_cost,
        "ranked": ranked,
        "rejections": rejections,
        "leg1_path": leg1_path,
        "leg1_time": leg1_time,
        "leg1_expanded": leg1_expanded,
    }


# ---------------------------------------------------------------------------
# Ambulance shortlist / dynamic resource reassignment (returning ambulances only)
# ---------------------------------------------------------------------------

def build_ambulance_shortlist(emergency: Emergency, ambulances: dict[int, Ambulance], node_coords: list[tuple[float, float]], k: int = SHORTLIST_SIZE) -> list[Ambulance]:
    """Bounded shortlist of the k closest AVAILABLE or empty RETURNING
    ambulances by straight-line distance. Including RETURNING ambulances
    here is what implements "dynamic resource reassignment (returning
    ambulances only)" -- a returning ambulance is empty by definition, so
    reassigning it never interrupts an active transport."""
    candidates = [a for a in ambulances.values() if a.status in (AmbulanceStatus.AVAILABLE, AmbulanceStatus.RETURNING)]
    if not candidates:
        return []
    elat, elon = node_coords[emergency.node_id]
    candidates.sort(key=lambda a: haversine_km(node_coords[a.node_id][0], node_coords[a.node_id][1], elat, elon))
    return candidates[:k]


def compute_leg_lengths_from_path(path: list[int], adjacency: list[list[tuple[int, float]]]) -> list[float]:
    lengths: list[float] = []
    for i in range(len(path) - 1):
        u, v = path[i], path[i + 1]
        w = next((weight for n, weight in adjacency[u] if n == v), 0.0)
        lengths.append(w)
    return lengths


# ---------------------------------------------------------------------------
# Joint ambulance x hospital combination selection
# ---------------------------------------------------------------------------

def select_dispatch_combination(emergency: Emergency, state: "AppState") -> dict:
    """Evaluate every (candidate ambulance, its best feasible hospital)
    combination and choose the minimum-cost one across the whole shortlist.
    Never picks the nearest ambulance paired with whatever hospital it
    happens to be closest to."""
    shortlist = build_ambulance_shortlist(emergency, state.ambulances, state.node_coords)
    per_ambulance: list[tuple[Ambulance, dict]] = [(amb, select_hospital(emergency, amb, state)) for amb in shortlist]

    feasible_combos = [(amb, sh) for amb, sh in per_ambulance if sh["best_hospital"] is not None]
    feasible_combos.sort(key=lambda pair: pair[1]["best_cost"]["total_cost"])

    return {
        "shortlist": shortlist,
        "per_ambulance": per_ambulance,
        "best": feasible_combos[0] if feasible_combos else None,
    }


# ---------------------------------------------------------------------------
# Dispatch orchestration
# ---------------------------------------------------------------------------

async def run_dispatch_pass(state: "AppState") -> list[dict]:
    """Pop every currently queued emergency in priority order and attempt to
    dispatch each. Emergencies that still have no feasible combination are
    requeued so a temporarily-blocked high-priority case never starves
    lower-priority ones with different (satisfiable) requirements."""
    pending_ids: list[int] = []
    async with state.lock:
        while len(state.priority_queue):
            eid = state.priority_queue.pop_highest_priority()
            if eid is not None:
                pending_ids.append(eid)

    entries: list[dict] = []
    for eid in pending_ids:
        entry = await dispatch_one(eid, state)
        if entry is not None:
            entries.append(entry)
    return entries


async def dispatch_one(emergency_id: int, state: "AppState") -> Optional[dict]:
    """Attempt to dispatch a single emergency. Runs the whole
    feasibility -> cost -> combination-selection -> reservation sequence
    atomically under AppState's lock. Never raises on "no combination
    available" -- it requeues gracefully instead."""
    entry: Optional[dict] = None
    event_type: Optional[str] = None
    dispatched_ambulance: Optional[Ambulance] = None
    dispatched_hospital: Optional[Hospital] = None

    async with state.lock:
        emergency = state.emergencies.get(emergency_id)
        if emergency is None or emergency.status not in (EmergencyStatus.QUEUED, EmergencyStatus.UNASSIGNED):
            return None

        now = time.time()
        priority_key = compute_priority_key(emergency, now)
        trace: list[dict] = [
            {"step": "emergency_received", "emergency_id": emergency.id, "timestamp": now},
            {"step": "priority_assigned", "priority_key": list(priority_key)},
        ]

        combo = select_dispatch_combination(emergency, state)
        trace.append(
            {"step": "ambulance_shortlist_generated", "ambulance_ids": [a.id for a in combo["shortlist"]]}
        )

        if not combo["shortlist"]:
            emergency.status = EmergencyStatus.QUEUED
            emergency.reason = "no ambulance available"
            state.priority_queue.push(emergency.id, priority_key)
            trace.append({"step": "queued_unassigned", "reason": emergency.reason})
            entry = _finalize_trace(state, emergency, trace, result="QUEUED")
            event_type = "emergency_queued"
        else:
            for amb, sh in combo["per_ambulance"]:
                for h, cost in sh["ranked"]:
                    trace.append(
                        {
                            "step": "combination_considered",
                            "ambulance_id": amb.id,
                            "hospital_id": h.id,
                            "hospital_name": h.name,
                            "feasible": True,
                            **{k: v for k, v in cost.items() if k not in ("leg2_path",)},
                        }
                    )
                for rej in sh["rejections"]:
                    trace.append(
                        {
                            "step": "combination_considered",
                            "ambulance_id": amb.id,
                            "hospital_id": rej.get("hospital_id"),
                            "hospital_name": rej.get("hospital_name"),
                            "feasible": False,
                            "reason": rej["reason"],
                        }
                    )

            if combo["best"] is None:
                emergency.status = EmergencyStatus.UNASSIGNED
                emergency.reason = "no feasible hospital for any candidate ambulance"
                state.priority_queue.push(emergency.id, priority_key)
                trace.append({"step": "queued_unassigned", "reason": emergency.reason})
                entry = _finalize_trace(state, emergency, trace, result="UNASSIGNED")
                event_type = "emergency_queued"
            else:
                best_amb, best_sh = combo["best"]
                best_hospital = best_sh["best_hospital"]
                best_cost = best_sh["best_cost"]
                is_dynamic_reassignment = best_amb.status == AmbulanceStatus.RETURNING

                trace.append(
                    {
                        "step": "combination_selected",
                        "ambulance_id": best_amb.id,
                        "hospital_id": best_hospital.id,
                        "hospital_name": best_hospital.name,
                        "total_cost": best_cost["total_cost"],
                        "dynamic_resource_reassignment": is_dynamic_reassignment,
                        "label": "dynamic resource reassignment (returning ambulances only)" if is_dynamic_reassignment else "standard dispatch",
                    }
                )

                full_path = best_sh["leg1_path"] + best_cost["leg2_path"][1:]
                trace.append(
                    {
                        "step": "route_calculated",
                        "algorithm": "a_star",
                        "travel_time_s": best_cost["travel_time_s"],
                        "path": full_path,
                        "path_length_nodes": len(full_path),
                    }
                )

                # -- reserve resources atomically --
                best_hospital.beds_available -= 1
                best_hospital.current_load += 1
                if emergency.required_medicine:
                    med = emergency.required_medicine
                    best_hospital.medicine_reserved[med] = best_hospital.medicine_reserved.get(med, 0) + 1

                best_amb.status = AmbulanceStatus.EN_ROUTE
                best_amb.assigned_emergency_id = emergency.id
                best_amb.route = full_path
                best_amb.route_progress = 0.0
                best_amb.pickup_leg_index = max(0, len(best_sh["leg1_path"]) - 1)
                best_amb.route_leg_lengths_s = compute_leg_lengths_from_path(full_path, state.adjacency)
                best_amb.eta_s = best_cost["travel_time_s"]
                best_amb.destination_node_id = best_hospital.node_id

                emergency.status = EmergencyStatus.EN_ROUTE_TO_PATIENT
                emergency.assigned_hospital_id = best_hospital.id
                emergency.assigned_ambulance_id = best_amb.id
                emergency.reason = None

                sla_result = classify_sla(best_cost["total_time_s"], emergency.sla_seconds)
                trace.append(
                    {
                        "step": "cost_breakdown",
                        "travel_time_s": best_cost["travel_time_s"],
                        "waiting_time_s": best_cost["waiting_time_s"],
                        "sla_risk_penalty": best_cost["sla_risk_penalty"],
                        "total_cost": best_cost["total_cost"],
                        "weights": {"w1_travel": W1_TRAVEL_TIME, "w2_waiting": W2_WAITING_TIME, "w3_sla_risk": W3_SLA_RISK},
                    }
                )
                trace.append({"step": "sla_result", "result": sla_result})

                entry = _finalize_trace(
                    state,
                    emergency,
                    trace,
                    result=sla_result,
                    ambulance_id=best_amb.id,
                    hospital_id=best_hospital.id,
                )
                event_type = "emergency_dispatched"
                dispatched_ambulance = best_amb
                dispatched_hospital = best_hospital

    if entry is not None and event_type is not None:
        await publish(event_type, entry)
    if dispatched_ambulance is not None:
        from .serializers import serialize_ambulance

        await publish("ambulance_status_changed", serialize_ambulance(dispatched_ambulance))
    if dispatched_hospital is not None:
        from .serializers import serialize_hospital

        await publish("hospital_updated", serialize_hospital(dispatched_hospital))
    return entry


def _finalize_trace(state: "AppState", emergency: Emergency, trace: list[dict], result: str, ambulance_id: Optional[int] = None, hospital_id: Optional[int] = None) -> dict:
    decision_id = len(state.decision_log) + 1
    entry = {
        "decision_id": decision_id,
        "emergency_id": emergency.id,
        "patient_name": emergency.patient_name,
        "emergency_type": emergency.emergency_type,
        "urgency": emergency.urgency.value if hasattr(emergency.urgency, "value") else emergency.urgency,
        "timestamp": time.time(),
        "result": result,
        "assigned_ambulance_id": ambulance_id,
        "assigned_hospital_id": hospital_id,
        "trace": trace,
    }
    state.decision_log.append(entry)
    return entry


# ---------------------------------------------------------------------------
# Resource release on arrival (step 24)
# ---------------------------------------------------------------------------

async def handle_patient_pickup(ambulance: Ambulance, state: "AppState") -> None:
    """Called by the movement tick when route_progress crosses the pickup
    boundary (leg1 complete). Ambulance transitions EN_ROUTE -> BUSY,
    emergency transitions to TRANSPORTING."""
    async with state.lock:
        if ambulance.assigned_emergency_id is None:
            return
        emergency = state.emergencies.get(ambulance.assigned_emergency_id)
        ambulance.status = AmbulanceStatus.BUSY
        if emergency is not None:
            emergency.status = EmergencyStatus.TRANSPORTING
    from .serializers import serialize_ambulance, serialize_emergency

    await publish("ambulance_status_changed", serialize_ambulance(ambulance))
    if emergency is not None:
        await publish("emergency_updated", serialize_emergency(emergency))


async def handle_hospital_arrival(ambulance: Ambulance, state: "AppState") -> None:
    """Route_progress reaches 1.0 on the hospital leg (step 24).

    Documented policy: the bed reservation is freed and the reserved
    medicine is consumed IMMEDIATELY on arrival (we do not simulate an
    ongoing treatment/discharge timeline) -- this is one of the two
    policies the playbook explicitly allows ("free or hold ... pick one and
    document it"). The ambulance then heads back to base as RETURNING.
    """
    async with state.lock:
        emergency = state.emergencies.get(ambulance.assigned_emergency_id) if ambulance.assigned_emergency_id else None
        hospital = state.hospitals.get(emergency.assigned_hospital_id) if emergency is not None else None

        if hospital is not None:
            hospital.beds_available = min(hospital.beds_total, hospital.beds_available + 1)
            hospital.current_load = max(0, hospital.current_load - 1)
            if emergency is not None and emergency.required_medicine:
                med = emergency.required_medicine
                reserved = hospital.medicine_reserved.get(med, 0)
                if reserved > 0:
                    hospital.medicine_reserved[med] = reserved - 1
                    hospital.medicine_stock[med] = max(0, hospital.medicine_stock.get(med, 0) - 1)

        if emergency is not None:
            emergency.status = EmergencyStatus.COMPLETED

        ambulance.assigned_emergency_id = None
        ambulance.status = AmbulanceStatus.RETURNING
        path, weight, _exp = a_star(state.adjacency, state.node_coords, ambulance.node_id, ambulance.base_node_id, state.max_speed_kms)
        ambulance.route = path if path else [ambulance.node_id]
        ambulance.route_progress = 0.0
        ambulance.pickup_leg_index = 0
        ambulance.route_leg_lengths_s = compute_leg_lengths_from_path(ambulance.route, state.adjacency)
        ambulance.eta_s = weight if weight != float("inf") else 0.0
        ambulance.destination_node_id = ambulance.base_node_id

    from .serializers import serialize_ambulance, serialize_emergency, serialize_hospital

    await publish("ambulance_status_changed", serialize_ambulance(ambulance))
    if emergency is not None:
        await publish("emergency_updated", serialize_emergency(emergency))
    if hospital is not None:
        await publish("hospital_updated", serialize_hospital(hospital))


# ---------------------------------------------------------------------------
# Phase 4: road blockage + rerouting
# ---------------------------------------------------------------------------

def _edge_key(a: int, b: int) -> tuple[int, int]:
    return (a, b) if a < b else (b, a)


def _route_uses_edge(route: list[int], edge_key: tuple[int, int]) -> bool:
    for i in range(len(route) - 1):
        if _edge_key(route[i], route[i + 1]) == edge_key:
            return True
    return False


def _remaining_time_s(ambulance: Ambulance) -> float:
    total = sum(ambulance.route_leg_lengths_s) if ambulance.route_leg_lengths_s else ambulance.eta_s
    elapsed = ambulance.route_progress * total
    return max(0.0, total - elapsed)


def current_route_node(ambulance: Ambulance) -> int:
    """Best-effort current position: the last node the ambulance fully
    passed. Rerouting can only take effect from the next reachable node, not
    mid-edge."""
    if not ambulance.route or len(ambulance.route) < 2 or not ambulance.route_leg_lengths_s:
        return ambulance.node_id
    total = sum(ambulance.route_leg_lengths_s) or 1.0
    elapsed = ambulance.route_progress * total
    cumulative = 0.0
    for i, leg in enumerate(ambulance.route_leg_lengths_s):
        if elapsed < cumulative + leg:
            return ambulance.route[i]
        cumulative += leg
    return ambulance.route[-1]


def _current_leg_destination(ambulance: Ambulance, state: "AppState") -> Optional[int]:
    """Ambulances travel in two phases (pickup leg, then hospital leg).
    Rerouting must target whichever leg is currently active, not always the
    final hospital."""
    if ambulance.status == AmbulanceStatus.EN_ROUTE:
        emergency = state.emergencies.get(ambulance.assigned_emergency_id) if ambulance.assigned_emergency_id else None
        return emergency.node_id if emergency is not None else None
    if ambulance.status == AmbulanceStatus.BUSY:
        return ambulance.destination_node_id
    return None


async def block_road_and_reroute(node_a: int, node_b: int, state: "AppState") -> dict:
    """Block one edge, then recompute (only) the routes of ambulances whose
    ACTIVE route uses that edge, from their current position -- never a
    full-graph re-simulation. Unaffected ambulances are left untouched."""
    async with state.lock:
        ok = block_edge(state.edges, state.adjacency, node_a, node_b)
        if not ok:
            return {"success": False, "reason": "edge not found"}

        edge_key = _edge_key(node_a, node_b)
        affected: list[dict] = []

        for amb in state.ambulances.values():
            if amb.status not in (AmbulanceStatus.EN_ROUTE, AmbulanceStatus.BUSY):
                continue
            if not amb.route or not _route_uses_edge(amb.route, edge_key):
                continue

            destination = _current_leg_destination(amb, state)
            if destination is None:
                continue

            current_node = current_route_node(amb)
            previous_route = list(amb.route)
            previous_eta_s = _remaining_time_s(amb)

            new_path, new_weight, _exp = a_star(state.adjacency, state.node_coords, current_node, destination, state.max_speed_kms)
            if not new_path or new_weight == float("inf"):
                # No detour exists -- leave the ambulance's route as-is (it
                # will simply wait at the blocked edge); still report it so
                # the operator sees the problem instead of it going silent.
                affected.append(
                    {
                        "ambulance_id": amb.id,
                        "previous_route": previous_route,
                        "blocked_edge": [node_a, node_b],
                        "new_route": None,
                        "previous_eta_s": previous_eta_s,
                        "new_eta_s": None,
                        "additional_delay_s": None,
                        "reason": "no alternate route exists",
                    }
                )
                continue

            amb.route = new_path
            amb.route_leg_lengths_s = compute_leg_lengths_from_path(new_path, state.adjacency)
            amb.route_progress = 0.0
            amb.node_id = current_node
            amb.eta_s = new_weight
            if amb.status == AmbulanceStatus.EN_ROUTE:
                amb.pickup_leg_index = len(new_path) - 1

            affected.append(
                {
                    "ambulance_id": amb.id,
                    "previous_route": previous_route,
                    "blocked_edge": [node_a, node_b],
                    "new_route": new_path,
                    "previous_eta_s": previous_eta_s,
                    "new_eta_s": new_weight,
                    "additional_delay_s": new_weight - previous_eta_s,
                }
            )

        event = {"edge": [node_a, node_b], "affected_ambulances": affected}

    await publish("road_blocked", event)
    return {"success": True, **event}


async def unblock_road(node_a: int, node_b: int, state: "AppState") -> dict:
    async with state.lock:
        ok = unblock_edge(state.edges, state.adjacency, node_a, node_b)
        result = {"success": ok, "edge": [node_a, node_b]}
    if ok:
        await publish("road_unblocked", result)
    return result


async def reset_all_road_blockages(state: "AppState") -> dict:
    async with state.lock:
        unblock_all(state.edges, state.adjacency)
        result = {"success": True}
    await publish("roads_reset", result)
    return result


async def handle_return_to_base(ambulance: Ambulance, state: "AppState") -> None:
    async with state.lock:
        ambulance.status = AmbulanceStatus.AVAILABLE
        ambulance.route = []
        ambulance.route_progress = 0.0
        ambulance.eta_s = 0.0
        ambulance.destination_node_id = None

    from .serializers import serialize_ambulance

    await publish("ambulance_status_changed", serialize_ambulance(ambulance))
