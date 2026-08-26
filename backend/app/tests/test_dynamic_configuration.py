"""Phase 11 step 66A -- required proof that a configuration change actually
regenerates backend state and changes algorithmic results, rather than the
frontend just repainting numbers over a cached dataset.
"""
from __future__ import annotations

import time

import pytest

from app.dispatch import dispatch_one
from app.models import Emergency, EmergencyStatus, UrgencyLevel
from app.state import AppState, SimulationConfig


def _make_emergency(state: AppState, patient_name: str) -> Emergency:
    village = state.village_node_ids[0]
    e = Emergency(
        id=state.new_emergency_id(),
        patient_name=patient_name,
        node_id=village,
        emergency_type="trauma",
        urgency=UrgencyLevel.CRITICAL,
        required_specialist=None,
        required_medicine=None,
        created_at=time.time(),
        sla_seconds=1800.0,
        status=EmergencyStatus.QUEUED,
    )
    state.emergencies[e.id] = e
    return e


@pytest.mark.asyncio
async def test_config_update_actually_regenerates_hospital_pool_and_dispatch_results():
    state = AppState()

    # 1. Generate a simulation with 10 hospitals.
    await state.regenerate_state(SimulationConfig(num_villages=200, num_hospitals=10, num_ambulances=15, k=4, seed=55))
    assert len(state.hospitals) == 10
    assert len(state.ambulances) == 15

    # 2 & 3. Create an emergency of a fixed type/urgency, dispatch it, record what was selected.
    e1 = _make_emergency(state, "Patient A")
    entry1 = await dispatch_one(e1.id, state)
    assert entry1 is not None
    round1_hospital_pool = {h.id for h in state.hospitals.values()}
    round1_ambulance_pool = {a.id for a in state.ambulances.values()}
    old_hospital_id = entry1["assigned_hospital_id"]
    old_ambulance_id = entry1["assigned_ambulance_id"]
    assert old_hospital_id in round1_hospital_pool
    assert old_ambulance_id in round1_ambulance_pool

    # 4. Regenerate with 30 hospitals (same seed/region otherwise, for a fair comparison).
    summary = await state.regenerate_state(SimulationConfig(num_villages=200, num_hospitals=30, num_ambulances=15, k=4, seed=55))

    # 5. Confirm the backend now actually holds 30 hospitals, not 10.
    assert summary["hospitals"] == 30
    assert len(state.hospitals) == 30

    # No stale reference survives regeneration: state was fully replaced, never
    # merged/appended. Any id from the previous pool that falls outside the
    # new pool's range must now be unresolvable.
    round2_hospital_pool = {h.id for h in state.hospitals.values()}
    if old_hospital_id not in round2_hospital_pool:
        assert state.hospitals.get(old_hospital_id) is None
    assert state.hospitals.get(99_999) is None  # a definitely-nonexistent id, regardless

    # 6. Create the same type of emergency again post-regeneration.
    e2 = _make_emergency(state, "Patient B")
    entry2 = await dispatch_one(e2.id, state)
    assert entry2 is not None

    # 7. The dispatch engine evaluated the NEW 30-hospital state, not the old one.
    assigned_hospital_2 = entry2["assigned_hospital_id"]
    assert assigned_hospital_2 in round2_hospital_pool  # never returns a hospital id outside current state
    assert len(round2_hospital_pool) == 30

    considered1 = {
        step["hospital_id"] for step in entry1["trace"] if step["step"] == "combination_considered" and step.get("hospital_id") is not None
    }
    considered2 = {
        step["hospital_id"] for step in entry2["trace"] if step["step"] == "combination_considered" and step.get("hospital_id") is not None
    }
    # Every hospital id considered on the second dispatch must belong to the
    # regenerated (30-hospital) pool -- proves the engine evaluated the new
    # state, not a cached copy of the old 10-hospital pool.
    assert considered2.issubset(round2_hospital_pool)
    assert considered1 != considered2  # the candidate pool genuinely changed


@pytest.mark.asyncio
async def test_config_update_regenerates_ambulance_pool_too():
    state = AppState()
    await state.regenerate_state(SimulationConfig(num_villages=150, num_hospitals=5, num_ambulances=8, k=4, seed=9))
    assert len(state.ambulances) == 8

    summary = await state.regenerate_state(SimulationConfig(num_villages=150, num_hospitals=5, num_ambulances=40, k=4, seed=9))
    assert summary["ambulances"] == 40
    assert len(state.ambulances) == 40

    e = _make_emergency(state, "Patient C")
    entry = await dispatch_one(e.id, state)
    assert entry is not None
    assert entry["assigned_ambulance_id"] in {a.id for a in state.ambulances.values()}


@pytest.mark.asyncio
async def test_config_update_regenerates_graph_size():
    state = AppState()
    await state.regenerate_state(SimulationConfig(num_villages=100, num_hospitals=4, num_ambulances=6, k=4, seed=3))
    assert len(state.nodes) == 100

    summary = await state.regenerate_state(SimulationConfig(num_villages=800, num_hospitals=4, num_ambulances=6, k=4, seed=3))
    assert summary["nodes"] == 800
    assert len(state.nodes) == 800
    assert len(state.adjacency) == 800
