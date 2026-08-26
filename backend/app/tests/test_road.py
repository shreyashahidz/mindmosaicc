"""Phase 4 correctness tests: blocking an edge reroutes only affected
ambulances, from their current position, with real before/after ETA numbers."""
from __future__ import annotations

import time

import pytest

from app.dispatch import block_road_and_reroute, reset_all_road_blockages, unblock_road
from app.models import Ambulance, AmbulanceStatus, Emergency, UrgencyLevel
from app.state import AppState


def _graph_with_detour() -> AppState:
    """0 -- 1 -- 2 -- 3 (direct, 10s/edge) plus a detour 1 -- 4 -- 3 (15s/edge)."""
    state = AppState()
    state.node_coords = [(0.0, i * 0.01) for i in range(5)]
    state.adjacency = [
        [(1, 10.0)],
        [(0, 10.0), (2, 10.0), (4, 15.0)],
        [(1, 10.0), (3, 10.0)],
        [(2, 10.0), (4, 15.0)],
        [(1, 15.0), (3, 15.0)],
    ]
    from app.models import Edge

    state.edges = {
        (0, 1): Edge(0, 1, 1.0, 1.0, 100.0, 0.0, original_weight_s=10.0),
        (1, 2): Edge(1, 2, 1.0, 1.0, 100.0, 0.0, original_weight_s=10.0),
        (2, 3): Edge(2, 3, 1.0, 1.0, 100.0, 0.0, original_weight_s=10.0),
        (1, 4): Edge(1, 4, 1.5, 1.0, 100.0, 0.0, original_weight_s=15.0),
        (3, 4): Edge(3, 4, 1.5, 1.0, 100.0, 0.0, original_weight_s=15.0),
    }
    state.max_speed_kms = 999999.0
    state.hospitals = {}
    state.ambulances = {}
    state.emergencies = {}
    return state


@pytest.mark.asyncio
async def test_block_road_untouched_ambulance_is_left_alone():
    state = _graph_with_detour()
    amb = Ambulance(
        id=0, node_id=0, base_node_id=0, status=AmbulanceStatus.BUSY,
        route=[0, 1, 2, 3], route_leg_lengths_s=[10.0, 10.0, 10.0], route_progress=0.0,
        destination_node_id=3, eta_s=30.0,
    )
    state.ambulances = {0: amb}
    original_route = list(amb.route)

    # block an edge NOT in this ambulance's route
    result = await block_road_and_reroute(3, 4, state)

    assert result["success"] is True
    assert result["affected_ambulances"] == []
    assert amb.route == original_route  # untouched


@pytest.mark.asyncio
async def test_block_road_reroutes_affected_ambulance_via_detour():
    state = _graph_with_detour()
    amb = Ambulance(
        id=0, node_id=0, base_node_id=0, status=AmbulanceStatus.BUSY,
        route=[0, 1, 2, 3], route_leg_lengths_s=[10.0, 10.0, 10.0], route_progress=0.4,
        destination_node_id=3, eta_s=30.0,
    )
    state.ambulances = {0: amb}

    result = await block_road_and_reroute(1, 2, state)

    assert result["success"] is True
    assert len(result["affected_ambulances"]) == 1
    affected = result["affected_ambulances"][0]
    assert affected["ambulance_id"] == 0
    assert affected["blocked_edge"] == [1, 2]
    assert affected["new_route"] == [1, 4, 3]  # detour via node 4
    assert affected["new_eta_s"] == pytest.approx(30.0)  # 15+15
    assert affected["additional_delay_s"] is not None
    # ambulance state actually mutated
    assert amb.route == [1, 4, 3]
    assert amb.eta_s == pytest.approx(30.0)
    assert state.edges[(1, 2)].blocked is True


@pytest.mark.asyncio
async def test_unblock_and_reset_restore_original_weight():
    state = _graph_with_detour()
    await block_road_and_reroute(1, 2, state)
    assert state.edges[(1, 2)].blocked is True

    result = await unblock_road(1, 2, state)
    assert result["success"] is True
    assert state.edges[(1, 2)].blocked is False
    assert any(w == 10.0 for n, w in state.adjacency[1] if n == 2)

    await block_road_and_reroute(1, 2, state)
    reset_result = await reset_all_road_blockages(state)
    assert reset_result["success"] is True
    assert all(not e.blocked for e in state.edges.values())
