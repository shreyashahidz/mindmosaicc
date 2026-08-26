from __future__ import annotations

from fastapi import APIRouter, Depends

from ..state import AppState, get_state

router = APIRouter()


@router.get("/api/stats")
async def get_stats(state: AppState = Depends(get_state)):
    summary = state.graph_summary()

    ambulance_status_counts: dict[str, int] = {}
    for a in state.ambulances.values():
        key = a.status.value if hasattr(a.status, "value") else a.status
        ambulance_status_counts[key] = ambulance_status_counts.get(key, 0) + 1

    emergency_status_counts: dict[str, int] = {}
    for e in state.emergencies.values():
        key = e.status.value if hasattr(e.status, "value") else e.status
        emergency_status_counts[key] = emergency_status_counts.get(key, 0) + 1

    sla_result_counts = {"MET": 0, "AT_RISK": 0, "BREACHED": 0}
    for d in state.decision_log:
        if d["result"] in sla_result_counts:
            sla_result_counts[d["result"]] += 1

    total_beds = sum(h.beds_total for h in state.hospitals.values())
    available_beds = sum(h.beds_available for h in state.hospitals.values())
    blocked_edges = sum(1 for e in state.edges.values() if e.blocked)

    return {
        **summary,
        "ambulance_status_counts": ambulance_status_counts,
        "emergency_status_counts": emergency_status_counts,
        "sla_result_counts": sla_result_counts,
        "beds_available_total": available_beds,
        "beds_total": total_beds,
        "blocked_edges": blocked_edges,
        "queue_length": len(state.priority_queue),
        "simulation_running": state.simulation_running,
    }


@router.get("/api/graph/summary")
async def graph_summary(state: AppState = Depends(get_state)):
    return state.graph_summary()
