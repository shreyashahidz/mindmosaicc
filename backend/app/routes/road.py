from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..dispatch import block_road_and_reroute, reset_all_road_blockages, unblock_road
from ..state import AppState, get_state

router = APIRouter()


class RoadEdge(BaseModel):
    node_a: int
    node_b: int


@router.post("/api/road/block")
async def block_road_endpoint(payload: RoadEdge, state: AppState = Depends(get_state)):
    result = await block_road_and_reroute(payload.node_a, payload.node_b, state)
    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("reason", "failed to block road"))
    return result


@router.post("/api/road/unblock")
async def unblock_road_endpoint(payload: RoadEdge, state: AppState = Depends(get_state)):
    result = await unblock_road(payload.node_a, payload.node_b, state)
    if not result["success"]:
        raise HTTPException(status_code=400, detail="edge not found")
    return result


@router.post("/api/road/reset")
async def reset_roads_endpoint(state: AppState = Depends(get_state)):
    return await reset_all_road_blockages(state)
