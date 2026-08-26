from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .routes import ambulance, benchmark, config, decisions, emergency, graph_data, hospital, inspect, road, scenario, stats
from .state import SimulationConfig, get_state
from .ws import manager

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ruralresq")


@asynccontextmanager
async def lifespan(app: FastAPI):
    state = get_state()
    default_config = SimulationConfig(
        num_villages=250,
        num_hospitals=8,
        num_ambulances=12,
        k=4,
        seed=42,
        use_real_osm=True,  # real road network extracted from OSM (see extract_osm.py); falls back to synthetic if missing
    )
    await state.regenerate_state(default_config)
    logger.info(
        "Demo graph ready: %d nodes, %d hospitals, %d ambulances, %d edges",
        len(state.nodes),
        len(state.hospitals),
        len(state.ambulances),
        len(state.edges),
    )
    from .background import start_background_tasks

    start_background_tasks(state)
    yield


app = FastAPI(title="RuralResQ API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(emergency.router)
app.include_router(hospital.router)
app.include_router(ambulance.router)
app.include_router(road.router)
app.include_router(decisions.router)
app.include_router(config.router)
app.include_router(inspect.router)
app.include_router(stats.router)
app.include_router(graph_data.router)
app.include_router(scenario.router)
app.include_router(benchmark.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Frontend doesn't need to send anything; keep the socket alive.
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
