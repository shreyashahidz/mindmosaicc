# RuralResQ — Demo Script (~4 minutes)

Rehearse this once, out loud, with a timer, before judging. Both servers must already be running
and reachable (`backend` on :8000, `frontend` on :5173).

## Pre-flight (before judges arrive)

- [ ] Backend running: `curl http://localhost:8000/api/health` → `{"status":"ok"}`
- [ ] Frontend running: open `http://localhost:5173`
- [ ] Click **Reset Simulation** once for a clean starting state
- [ ] System Status shows all 3 lights green: Backend · WebSocket · Simulation

---

## 1. Correctness — 40% (≈90s)

1. Open the Control Center. Click **New Emergency**.
2. Create a **CRITICAL cardiac_arrest** emergency, `required_specialist = cardiologist`, at a
   village near two hospitals that (for this run) are weak on cardiologists.
3. Point at the toast: *"Dispatched — CRITICAL"* and the inline **"Why this hospital?"** card —
   read the ❌/✅ lines out loud: *"Hospital B rejected — no cardiologist. Hospital C selected —
   cardiologist + bed + medicine, total cost X min."*
4. Open **Decision Log** → expand the entry → point at the cost-breakdown table (travel / wait /
   SLA penalty / total cost) for the selected hospital **and** the rejected alternatives.
5. Say the line: *"Ambulance and hospital are chosen jointly — the ambulance's position changes
   which hospital is cheapest, so we never pick the nearest ambulance and then find its hospital
   after."*

## 2. Efficiency — 20% (≈60s)

6. Back in the Control Center, click **Block Road** (or use the Edge Case Lab's "Dynamic Road
   Closure" scenario) on an ambulance already en route.
7. Point at the toast + the affected ambulance's route/ETA changing live.
8. Open **Benchmark Lab** → run the **Small** preset live (fast) → point at the results table:
   *"A* expands ~60% fewer nodes than Dijkstra on this graph — that's the real proof it's an
   optimization, not a rename."* If time allows, mention the pre-run 50k-node numbers in the
   README/About page instead of waiting live.

## 3. Functional Implementation — 15% (≈40s)

9. Click **Disaster Mode**. Narrate: *"This fires 5 simultaneous CRITICAL emergencies, blocks a
   road, takes ambulances offline, fills hospitals, and depletes medicine — all through the same
   dispatch/rerouting code paths, no special-cased demo logic."*
10. Point at zero double-assignment (no two emergencies sharing an ambulance) and mention the
    50-concurrent-request pytest that proves this under real concurrent load.

## 4. Edge Cases & Testing — 10% (≈40s)

11. Open **Edge Case Lab**. Run **"All Ambulances Occupied"** — show the emergency enter `QUEUED`
    (not crash), then auto-dispatch ~8s later when an ambulance is released.
12. Run **"Hospital Bed/Medicine Depleted"** — show every hospital rejected with exact reasons,
    then auto-resolve.
13. Mention: *"All 31 backend pytest tests are green, including the concurrency test and the
    dynamic-configuration proof."*

## 5. UI Demonstration — 10% (≈30s)

14. Let the live map run a few seconds with ambulances animating along real routes.
15. Point at the System Status indicator and the click-to-inspect panels (click a hospital, an
    ambulance, a road — show it's live backend data, not placeholders).
16. Mention viewport culling as the same technique that scales to the Benchmark Lab's 50k-node
    graph, without ever rendering it node-by-node.

## 6. Code Quality — 5% (≈15s)

17. Show the repo structure open on a clean tab: `algorithms.py` / `dispatch.py` / `graph.py` /
    `state.py` / `routes/` separation, typed Pydantic/dataclass models, one README.

---

## Likely questions — one-sentence answers

- **"Why not just shortest path?"** → The feasibility filter (specialist/beds/medicine) and cost
  function come first; shortest path alone can send a patient to an unequipped hospital.
- **"Why these cost weights?"** → Named constants in `dispatch.py` (`W1_TRAVEL_TIME`,
  `W2_WAITING_TIME`, `W3_SLA_RISK`) — one file to point to, not a shrug.
- **"What happens under load?"** → The 50-concurrent-request pytest and the Benchmark Lab's
  throughput number (measured via a real `ThreadPoolExecutor`, not a for-loop).
- **"Why evaluate ambulance and hospital together?"** → Ambulance position changes the optimal
  hospital, so they're one joint decision, not two independent ones.
- **"Why did changing hospitals in Settings actually matter?"** → `POST /api/config/update` is the
  single entry point that calls `regenerate_state()` — it fully replaces the graph/hospital/
  ambulance pools under the lock and pushes `state_regenerated` over the socket; nothing merges old
  and new state. See `test_dynamic_configuration.py`.

## Final check before judging

- [ ] Fresh Reset Simulation click → all green → ready.
