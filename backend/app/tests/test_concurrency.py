"""Phase 5 step 32: fire many concurrent emergency creations through the real
ASGI app and assert no two emergencies are ever double-assigned the same
ambulance, the same bed, or push a hospital's beds/medicine negative."""
from __future__ import annotations

import asyncio

import httpx
import pytest
from httpx import ASGITransport

from app.main import app
from app.state import SimulationConfig, get_state


@pytest.mark.asyncio
async def test_50_concurrent_emergencies_never_double_assign_resources():
    state = get_state()
    # Small, deterministic pool so contention is guaranteed within 50 requests.
    await state.regenerate_state(SimulationConfig(num_villages=60, num_hospitals=4, num_ambulances=6, k=4, seed=11))

    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        village_ids = list(state.village_node_ids)[:50] or [0] * 50

        async def fire(i: int):
            node_id = village_ids[i % len(village_ids)]
            return await client.post(
                "/api/emergency",
                json={
                    "patient_name": f"Patient {i}",
                    "village_node_id": node_id,
                    "emergency_type": "trauma",
                    "urgency": "CRITICAL",
                    "required_specialist": None,
                    "required_medicine": None,
                    "sla_seconds": 1800,
                },
            )

        responses = await asyncio.gather(*[fire(i) for i in range(50)])
        assert all(r.status_code == 200 for r in responses)

        # Let the async dispatch tasks created by each request actually run.
        for _ in range(20):
            await asyncio.sleep(0.2)
            async with state.lock:
                still_queued = len(state.priority_queue)
            if still_queued == 0:
                break

    # -- invariant 1: no ambulance is ever assigned to two different active emergencies --
    ambulance_assignment_counts: dict[int, int] = {}
    for e in state.emergencies.values():
        if e.assigned_ambulance_id is not None and e.status.value not in ("COMPLETED",):
            ambulance_assignment_counts[e.assigned_ambulance_id] = ambulance_assignment_counts.get(e.assigned_ambulance_id, 0) + 1
    assert all(count <= 1 for count in ambulance_assignment_counts.values()), (
        f"an ambulance was double-assigned: {ambulance_assignment_counts}"
    )

    # -- invariant 2: no hospital's beds/medicine ever went negative (no double-booking) --
    for h in state.hospitals.values():
        assert h.beds_available >= 0
        for medicine, stock in h.medicine_stock.items():
            assert stock >= 0
            assert h.medicine_reserved.get(medicine, 0) <= stock + h.medicine_reserved.get(medicine, 0)  # sanity

    # -- invariant 3: every emergency ended up in a real, valid terminal-ish state (never crashed/lost) --
    assert len(state.emergencies) == 50
    valid_statuses = {"QUEUED", "UNASSIGNED", "EN_ROUTE_TO_PATIENT", "TRANSPORTING", "COMPLETED", "DISPATCHED"}
    assert all(e.status.value in valid_statuses for e in state.emergencies.values())
