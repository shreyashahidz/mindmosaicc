from __future__ import annotations

from fastapi import APIRouter, Depends

from ..serializers import serialize_ambulance
from ..state import AppState, get_state

router = APIRouter()


@router.get("/api/ambulances")
async def list_ambulances(state: AppState = Depends(get_state)):
    return [serialize_ambulance(a) for a in state.ambulances.values()]
