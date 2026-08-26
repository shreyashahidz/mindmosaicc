from __future__ import annotations

from fastapi import APIRouter, Depends

from ..serializers import serialize_hospital
from ..state import AppState, get_state

router = APIRouter()


@router.get("/api/hospitals")
async def list_hospitals(state: AppState = Depends(get_state)):
    return [serialize_hospital(h) for h in state.hospitals.values()]
