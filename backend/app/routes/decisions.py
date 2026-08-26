from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..state import AppState, get_state

router = APIRouter()


@router.get("/api/decisions")
async def list_decisions(state: AppState = Depends(get_state)):
    return list(reversed(state.decision_log))


@router.get("/api/decisions/{decision_id}")
async def get_decision(decision_id: int, state: AppState = Depends(get_state)):
    for d in state.decision_log:
        if d["decision_id"] == decision_id:
            return d
    raise HTTPException(status_code=404, detail="decision not found")
