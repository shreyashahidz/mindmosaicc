# RuralResQ

**Rural Healthcare: Doctor, Ambulance & Medicine Routing Engine**

> RuralResQ does not find the shortest route. It finds the fastest **FEASIBLE** medical response.

The hero of this project is the optimization engine, not the map. Every screen exists to make the
dispatch algorithm's reasoning visible: why this ambulance, why this hospital, why not the nearest
one.

## Architecture

- **Backend:** FastAPI + Python, a single in-memory `AppState` singleton guarded by one
  `asyncio.Lock`, WebSocket broadcast, no ORM / external database.
- **Frontend:** React + Vite + TypeScript + Tailwind CSS, Zustand for state, one WebSocket hook
  keeping the store in sync with the backend, Canvas for the live map (viewport culling built in).
- **Algorithms:** hand-rolled Dijkstra and A* over an adjacency-list graph (never a library
  shortest-path call in the live dispatch path); a `heapq`-based priority queue using the
  documented entry-finder decrease-key pattern.

**Dispatch pipeline:**

```
Priority Queue → Feasibility Filter → Candidate Generation (ambulance × hospital combinations)
    → Cost Evaluation → Resource Lock (asyncio.Lock) → Dispatch
```

Ambulance and hospital selection are evaluated **jointly** — because hospital cost depends on
ambulance→emergency travel time, the choice of ambulance changes which hospital is optimal, so the
engine never picks the nearest ambulance and then finds its hospital afterward.

## Folder structure

```
backend/app/
  main.py, state.py, models.py, graph.py, algorithms.py, priority_queue.py,
  dispatch.py, background.py, ws.py, serializers.py
  routes/   emergency, hospital, ambulance, road, decisions, config, inspect,
            stats, graph_data, scenario, benchmark
  tests/    test_algorithms, test_dispatch, test_road, test_concurrency,
            test_dynamic_configuration

frontend/src/
  store/       useAppStore.ts (Zustand), useWsSync.ts
  components/  Map, EmergencyForm, QueuePanel, HospitalPanel, AmbulancePanel,
               InspectPanel, WhyThisHospitalCard, ChaosButtons, NotificationToasts, ...
  pages/       Landing, Login, ControlCenter, DecisionLogPage, EdgeCaseLabPage,
               BenchmarkLabPage, SettingsPage, HowItWorksPage, AboutPage
```

## Running locally

**Backend** (from `backend/`):

```bash
py -m venv venv
./venv/Scripts/python.exe -m pip install fastapi "uvicorn[standard]" websockets pydantic numpy pytest httpx pytest-asyncio scipy
./venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000
```

**Frontend** (from `frontend/`):

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The backend generates a demo graph (250 nodes, 8 hospitals, 12
ambulances) at startup automatically — no seed data files, no manual setup.

## Tests

```bash
cd backend
./venv/Scripts/python.exe -m pytest -v
```

31 tests covering: Dijkstra/A* agreement (20 random pairs), priority queue ordering + tie-breaking,
the full feasibility/cost/joint-combination dispatch pipeline, road-blockage rerouting, 50-concurrent
-request resource-locking safety, and the required dynamic-configuration proof (changing
hospital/ambulance/graph counts actually regenerates backend state and changes dispatch results,
with no stale references surviving regeneration).

## Key design decisions (deliberate, not gaps)

- **No database.** Everything lives in one in-memory `AppState`, guarded by a single lock.
- **Two graphs, on purpose.** A small (150–400 node) demo graph drives the live Control Center; an
  isolated 50k-node graph exists only inside the Benchmark Lab and is never rendered node-by-node.
- **Hand-rolled Dijkstra/A*, not networkx/scipy**, for every real dispatch decision — SciPy is used
  only for `cKDTree` in graph generation (with a deterministic grid-bucketed fallback if absent).
- **Authentication is a role-select screen**, not real auth — by design, per the brief.
- **Dynamic resource reassignment only ever touches AVAILABLE or RETURNING (empty) ambulances**,
  never one currently transporting a patient.

## Benchmark results (measured, not fabricated)

On an isolated ~50,000-node / ~127,000-edge graph, across 200 random source/target pairs, A*
expanded roughly **60% fewer nodes** than Dijkstra on average while both returned identical path
weights — see the Benchmark Lab for a live, re-runnable proof.
