"""AppState singleton: the single in-memory source of truth for the whole
simulation, guarded by one asyncio.Lock. No database, no ORM -- deliberate
per the playbook's scope decisions (persistence isn't judged).

`regenerate_state()` is the single entry point every configuration change
must go through (Dynamic Configuration Requirement). No other code path may
mutate node/hospital/ambulance counts directly.

Regeneration policy (documented, as required): on regeneration we fully
REPLACE the graph/hospitals/ambulances/adjacency (never merge/patch), and we
clear all in-flight emergencies and the decision log. We do not try to remap
old emergencies onto new nodes -- their assigned hospital/ambulance ids may
no longer exist in the new pool, so carrying them over would silently create
stale references. This also means completed history is intentionally not
preserved across a regeneration; that trade-off is stated here once instead
of being a silent surprise.
"""
from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass, field
from typing import Optional

from .graph import GeneratedState, generate_graph, generate_graph_from_osm
from .models import Ambulance, Edge, Emergency, EmergencyStatus, Hospital, Node
from .priority_queue import EmergencyPriorityQueue
from .ws import publish

OSM_DATA_DIR = os.path.join(os.path.dirname(__file__), "osm_data")
OSM_DEMO_PATH = os.path.join(OSM_DATA_DIR, "demo_roads.json")


@dataclass
class SimulationConfig:
    num_villages: int = 250
    num_hospitals: int = 8
    num_ambulances: int = 12
    k: int = 4
    seed: int = 42
    concurrent_emergency_request_count: int = 5
    road_closure_frequency: float = 0.0  # probability per background tick of a random blockage
    beds_min: int = 10
    beds_max: int = 60
    medicine_baseline: Optional[int] = None
    simulation_speed: float = 1.0  # >1 = faster background ticks / faster ambulance movement
    use_real_osm: bool = False  # if True and osm_data/demo_roads.json exists, use real extracted roads

    def to_dict(self) -> dict:
        return {
            "num_villages": self.num_villages,
            "num_hospitals": self.num_hospitals,
            "num_ambulances": self.num_ambulances,
            "k": self.k,
            "seed": self.seed,
            "concurrent_emergency_request_count": self.concurrent_emergency_request_count,
            "road_closure_frequency": self.road_closure_frequency,
            "beds_min": self.beds_min,
            "beds_max": self.beds_max,
            "medicine_baseline": self.medicine_baseline,
            "simulation_speed": self.simulation_speed,
            "use_real_osm": self.use_real_osm,
        }


class AppState:
    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.config = SimulationConfig()

        self.nodes: dict[int, Node] = {}
        self.adjacency: list[list[tuple[int, float]]] = []
        self.edges: dict[tuple[int, int], Edge] = {}
        self.hospitals: dict[int, Hospital] = {}
        self.ambulances: dict[int, Ambulance] = {}
        self.village_node_ids: list[int] = []
        self.node_coords: list[tuple[float, float]] = []
        self.max_speed_kms: float = 0.0

        self.emergencies: dict[int, Emergency] = {}
        self.decision_log: list[dict] = []
        self.priority_queue = EmergencyPriorityQueue()

        self._next_emergency_id = 1
        self.simulation_running = True
        self.regeneration_count = 0
        self.started_at = time.time()

        # isolated benchmark-only state (Phase 9) -- never touched by the
        # live simulation, and vice versa.
        self.benchmark_graph: Optional[GeneratedState] = None
        self.benchmark_params_key: Optional[str] = None
        self.benchmark_runs: dict[str, dict] = {}

    # -- ids -----------------------------------------------------------
    def new_emergency_id(self) -> int:
        eid = self._next_emergency_id
        self._next_emergency_id += 1
        return eid

    # -- bootstrap -------------------------------------------------------
    def load_generated(self, generated: GeneratedState) -> None:
        self.nodes = generated.nodes
        self.adjacency = generated.adjacency
        self.edges = generated.edges
        self.hospitals = generated.hospitals
        self.ambulances = generated.ambulances
        self.village_node_ids = generated.village_node_ids
        self.node_coords = generated.node_coords
        self.max_speed_kms = generated.max_speed_kms

    # -- Dynamic Configuration entry point --------------------------------
    async def regenerate_state(self, config: SimulationConfig) -> dict:
        """The ONLY function allowed to change node/hospital/ambulance counts.
        Called by Settings UI, scenario presets, and POST /api/config/update.
        """
        if config.use_real_osm and os.path.exists(OSM_DEMO_PATH):
            generated = generate_graph_from_osm(
                OSM_DEMO_PATH,
                num_hospitals=config.num_hospitals,
                num_ambulances=config.num_ambulances,
                seed=config.seed,
                beds_range=(config.beds_min, config.beds_max),
                medicine_baseline=config.medicine_baseline,
            )
        else:
            generated = generate_graph(
                num_villages=config.num_villages,
                num_hospitals=config.num_hospitals,
                num_ambulances=config.num_ambulances,
                seed=config.seed,
                k=config.k,
                beds_range=(config.beds_min, config.beds_max),
                medicine_baseline=config.medicine_baseline,
            )

        async with self.lock:
            self.config = config
            self.load_generated(generated)
            self.emergencies.clear()
            self.decision_log.clear()
            self.priority_queue = EmergencyPriorityQueue()
            self._next_emergency_id = 1
            self.regeneration_count += 1

            summary = {
                "nodes": len(self.nodes),
                "villages": len(self.village_node_ids),
                "hospitals": len(self.hospitals),
                "ambulances": len(self.ambulances),
                "edges": len(self.edges),
                "regeneration_count": self.regeneration_count,
                "config": self.config.to_dict(),
            }

        await publish("state_regenerated", summary)
        return summary

    # -- misc --------------------------------------------------------------
    def graph_summary(self) -> dict:
        active = sum(
            1
            for e in self.emergencies.values()
            if e.status not in (EmergencyStatus.COMPLETED,)
        )
        return {
            "nodes": len(self.nodes),
            "villages": len(self.village_node_ids),
            "hospitals": len(self.hospitals),
            "ambulances": len(self.ambulances),
            "edges": len(self.edges),
            "active_emergencies": active,
            "total_emergencies_handled": len(self.emergencies),
            "decisions_logged": len(self.decision_log),
            "uptime_s": time.time() - self.started_at,
        }


_state = AppState()


def get_state() -> AppState:
    return _state
