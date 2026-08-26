"""Unified node/hospital/ambulance/road inspection endpoint (playbook step
29B). Every response is read directly from live AppState at request time --
never a cached snapshot."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..dispatch import _route_uses_edge  # noqa: F401 -- intentional reuse of internal helper
from ..serializers import serialize_ambulance, serialize_edge, serialize_emergency, serialize_hospital, serialize_node
from ..state import AppState, get_state

router = APIRouter()


@router.get("/api/inspect/{entity_type}/{entity_id}")
async def inspect(entity_type: str, entity_id: str, state: AppState = Depends(get_state)):
    if entity_type == "village":
        try:
            node_id = int(entity_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="village id must be an integer node id")
        node = state.nodes.get(node_id)
        if node is None:
            raise HTTPException(status_code=404, detail="village no longer exists")
        edges = [serialize_edge(e) for (a, b), e in state.edges.items() if a == node_id or b == node_id]
        hospitals_here = [serialize_hospital(h) for h in state.hospitals.values() if h.node_id == node_id]
        ambulances_here = [serialize_ambulance(a) for a in state.ambulances.values() if a.node_id == node_id]
        emergencies_here = [serialize_emergency(e) for e in state.emergencies.values() if e.node_id == node_id]
        return {
            **serialize_node(node),
            "connected_roads": edges,
            "hospitals_here": hospitals_here,
            "ambulances_here": ambulances_here,
            "emergencies_here": emergencies_here,
        }

    if entity_type == "hospital":
        try:
            hid = int(entity_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="hospital id must be an integer")
        h = state.hospitals.get(hid)
        if h is None:
            raise HTTPException(status_code=404, detail="hospital no longer exists")
        assigned = [serialize_emergency(e) for e in state.emergencies.values() if e.assigned_hospital_id == hid]
        return {**serialize_hospital(h), "assigned_emergencies": assigned}

    if entity_type == "ambulance":
        try:
            aid = int(entity_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="ambulance id must be an integer")
        a = state.ambulances.get(aid)
        if a is None:
            raise HTTPException(status_code=404, detail="ambulance no longer exists")
        emergency = state.emergencies.get(a.assigned_emergency_id) if a.assigned_emergency_id else None
        return {**serialize_ambulance(a), "assigned_emergency": serialize_emergency(emergency) if emergency else None}

    if entity_type == "road":
        if "-" not in entity_id:
            raise HTTPException(status_code=400, detail="road id must be '{from_id}-{to_id}'")
        a_str, _, b_str = entity_id.partition("-")
        try:
            a_id, b_id = int(a_str), int(b_str)
        except ValueError:
            raise HTTPException(status_code=400, detail="road id must be '{from_id}-{to_id}' with integer node ids")
        key = (a_id, b_id) if a_id < b_id else (b_id, a_id)
        edge = state.edges.get(key)
        if edge is None:
            raise HTTPException(status_code=404, detail="road no longer exists")
        using = [a.id for a in state.ambulances.values() if a.route and _route_uses_edge(a.route, key)]
        return {**serialize_edge(edge), "ambulances_on_route": using}

    raise HTTPException(status_code=400, detail=f"unknown entity_type '{entity_type}'")
