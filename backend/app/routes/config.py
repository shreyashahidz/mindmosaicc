"""Dynamic Configuration API (playbook step 29A). The ONLY way any client
mutates node/hospital/ambulance/edge counts -- everything here funnels
through AppState.regenerate_state(), never touches AppState fields directly.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ..state import AppState, SimulationConfig, get_state

router = APIRouter()


class ConfigUpdate(BaseModel):
    num_nodes: Optional[int] = None  # alias for num_villages (total village/town node count)
    num_villages: Optional[int] = None
    num_hospitals: Optional[int] = None
    num_ambulances: Optional[int] = None
    num_edges_k: Optional[int] = None  # k-nearest-neighbor fan-out per node
    seed: Optional[int] = None
    concurrent_emergency_request_count: Optional[int] = None
    road_closure_frequency: Optional[float] = None
    beds_min: Optional[int] = None
    beds_max: Optional[int] = None
    medicine_baseline: Optional[int] = None
    simulation_speed: Optional[float] = None
    use_real_osm: Optional[bool] = None


def _merge(payload: ConfigUpdate, current: SimulationConfig) -> SimulationConfig:
    villages = payload.num_villages if payload.num_villages is not None else payload.num_nodes
    return SimulationConfig(
        num_villages=villages if villages is not None else current.num_villages,
        num_hospitals=payload.num_hospitals if payload.num_hospitals is not None else current.num_hospitals,
        num_ambulances=payload.num_ambulances if payload.num_ambulances is not None else current.num_ambulances,
        k=payload.num_edges_k if payload.num_edges_k is not None else current.k,
        seed=payload.seed if payload.seed is not None else current.seed,
        concurrent_emergency_request_count=(
            payload.concurrent_emergency_request_count
            if payload.concurrent_emergency_request_count is not None
            else current.concurrent_emergency_request_count
        ),
        road_closure_frequency=(
            payload.road_closure_frequency if payload.road_closure_frequency is not None else current.road_closure_frequency
        ),
        beds_min=payload.beds_min if payload.beds_min is not None else current.beds_min,
        beds_max=payload.beds_max if payload.beds_max is not None else current.beds_max,
        medicine_baseline=payload.medicine_baseline if payload.medicine_baseline is not None else current.medicine_baseline,
        simulation_speed=payload.simulation_speed if payload.simulation_speed is not None else current.simulation_speed,
        use_real_osm=payload.use_real_osm if payload.use_real_osm is not None else current.use_real_osm,
    )


@router.post("/api/config/update")
async def update_config(payload: ConfigUpdate, state: AppState = Depends(get_state)):
    new_config = _merge(payload, state.config)
    summary = await state.regenerate_state(new_config)
    return summary


@router.post("/api/graph/generate")
async def generate_graph_endpoint(payload: ConfigUpdate, state: AppState = Depends(get_state)):
    """Thin wrapper around /api/config/update so there's only one
    regeneration code path (playbook step 29A)."""
    return await update_config(payload, state)


@router.get("/api/config")
async def get_config(state: AppState = Depends(get_state)):
    return state.config.to_dict()
