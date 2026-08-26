"""Plain-dict serializers shared by every route that reads AppState. Keeping
these in one place means the API responses, WebSocket payloads, and the
inspection endpoint can never silently drift apart."""
from __future__ import annotations

from typing import Any

from .models import Ambulance, Edge, Emergency, Hospital, Node


def serialize_node(node: Node) -> dict[str, Any]:
    return {"id": node.id, "lat": node.lat, "lon": node.lon, "kind": node.kind, "name": node.name}


def serialize_edge(edge: Edge) -> dict[str, Any]:
    return {
        "from_id": edge.from_id,
        "to_id": edge.to_id,
        "distance_km": edge.distance_km,
        "road_condition": edge.road_condition,
        "base_speed_kmh": edge.base_speed_kmh,
        "traffic_penalty": edge.traffic_penalty,
        "blocked": edge.blocked,
        "weight_s": float("inf") if edge.blocked else edge.original_weight_s,
    }


def serialize_hospital(h: Hospital) -> dict[str, Any]:
    queue_delay_s = (h.current_load / h.beds_total) * 300 if h.beds_total else 0.0
    medicine_available = {
        m: max(0, stock - h.medicine_reserved.get(m, 0)) for m, stock in h.medicine_stock.items()
    }
    return {
        "id": h.id,
        "node_id": h.node_id,
        "name": h.name,
        "specialists": h.specialists,
        "beds_available": h.beds_available,
        "beds_total": h.beds_total,
        "medicine_stock": h.medicine_stock,
        "medicine_reserved": h.medicine_reserved,
        "medicine_available": medicine_available,
        "current_load": h.current_load,
        "estimated_queue_delay_s": queue_delay_s,
    }


def serialize_ambulance(a: Ambulance) -> dict[str, Any]:
    return {
        "id": a.id,
        "node_id": a.node_id,
        "base_node_id": a.base_node_id,
        "status": a.status.value if hasattr(a.status, "value") else a.status,
        "assigned_emergency_id": a.assigned_emergency_id,
        "route": a.route,
        "route_progress": a.route_progress,
        "eta_s": a.eta_s,
        "destination_node_id": a.destination_node_id,
    }


def serialize_emergency(e: Emergency) -> dict[str, Any]:
    return {
        "id": e.id,
        "patient_name": e.patient_name,
        "node_id": e.node_id,
        "emergency_type": e.emergency_type,
        "urgency": e.urgency.value if hasattr(e.urgency, "value") else e.urgency,
        "required_specialist": e.required_specialist,
        "required_medicine": e.required_medicine,
        "created_at": e.created_at,
        "sla_seconds": e.sla_seconds,
        "status": e.status.value if hasattr(e.status, "value") else e.status,
        "assigned_hospital_id": e.assigned_hospital_id,
        "assigned_ambulance_id": e.assigned_ambulance_id,
        "elapsed_wait_s": e.elapsed_wait_s,
        "reason": e.reason,
    }
