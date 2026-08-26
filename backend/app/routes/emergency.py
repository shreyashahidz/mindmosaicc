from __future__ import annotations

import asyncio
import time

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..dispatch import compute_priority_key, run_dispatch_pass
from ..models import Emergency, EmergencyStatus, UrgencyLevel
from ..serializers import serialize_emergency
from ..state import AppState, get_state
from ..ws import publish

router = APIRouter()


class EmergencyCreate(BaseModel):
    patient_name: str
    village_node_id: int
    emergency_type: str
    urgency: UrgencyLevel
    required_specialist: str | None = None
    required_medicine: str | None = None
    sla_seconds: float = 1800.0


@router.post("/api/emergency")
async def create_emergency(payload: EmergencyCreate, state: AppState = Depends(get_state)):
    if payload.village_node_id not in state.nodes:
        raise HTTPException(status_code=400, detail="unknown village_node_id")

    async with state.lock:
        eid = state.new_emergency_id()
        now = time.time()
        emergency = Emergency(
            id=eid,
            patient_name=payload.patient_name,
            node_id=payload.village_node_id,
            emergency_type=payload.emergency_type,
            urgency=payload.urgency,
            required_specialist=payload.required_specialist,
            required_medicine=payload.required_medicine,
            created_at=now,
            sla_seconds=payload.sla_seconds,
            status=EmergencyStatus.QUEUED,
        )
        state.emergencies[eid] = emergency
        key = compute_priority_key(emergency, now)
        state.priority_queue.push(eid, key)
        snapshot = serialize_emergency(emergency)

    await publish("emergency_created", snapshot)
    # Returns immediately; dispatch runs async so the caller never blocks on it.
    asyncio.create_task(run_dispatch_pass(state))
    return snapshot


@router.get("/api/emergencies")
async def list_emergencies(state: AppState = Depends(get_state)):
    return [serialize_emergency(e) for e in state.emergencies.values()]
