"""Graph generation: places villages/hospitals on randomized coordinates, builds a
k-nearest-neighbor road network (SciPy cKDTree if available, otherwise a deterministic
grid-bucketed nearest-neighbor fallback so a missing dependency never blocks the build),
guarantees connectivity, and populates hospital/ambulance resources.

Used both for the small (150-400 node) live demo graph and the large (50k/200k)
Benchmark Lab graph -- same function, different size arguments.
"""
from __future__ import annotations

import random
from collections import deque
from dataclasses import dataclass, field

from .algorithms import haversine_km, kmh_to_kms
from .models import (
    MEDICINES,
    SPECIALTIES,
    Ambulance,
    AmbulanceStatus,
    Edge,
    Hospital,
    Node,
)

try:
    from scipy.spatial import cKDTree  # type: ignore

    _HAS_SCIPY = True
except Exception:  # pragma: no cover - exercised only when scipy is absent
    _HAS_SCIPY = False

# Bounding box roughly covering a rural district (lat/lon degrees). Kept
# small (~20km across) so demo travel times land in believable
# minutes-to-an-hour range instead of multi-hour cross-district trips.
LAT_RANGE = (20.00, 20.20)
LON_RANGE = (78.00, 78.20)

ROAD_CONDITIONS = [1.0, 0.85, 0.7, 0.55]  # 1.0 = excellent ... 0.55 = poor/unpaved
BASE_SPEED_CHOICES_KMH = [80.0, 60.0, 45.0, 30.0]


@dataclass
class GeneratedState:
    nodes: dict[int, Node] = field(default_factory=dict)
    adjacency: list[list[tuple[int, float]]] = field(default_factory=list)
    edges: dict[tuple[int, int], Edge] = field(default_factory=dict)
    hospitals: dict[int, Hospital] = field(default_factory=dict)
    ambulances: dict[int, Ambulance] = field(default_factory=dict)
    village_node_ids: list[int] = field(default_factory=list)
    max_speed_kms: float = kmh_to_kms(max(BASE_SPEED_CHOICES_KMH))
    node_coords: list[tuple[float, float]] = field(default_factory=list)


def _edge_key(a: int, b: int) -> tuple[int, int]:
    return (a, b) if a < b else (b, a)


def _knn_pairs_scipy(coords: list[tuple[float, float]], k: int) -> set[tuple[int, int]]:
    tree = cKDTree(coords)
    _, idxs = tree.query(coords, k=min(k + 1, len(coords)))
    pairs: set[tuple[int, int]] = set()
    for i, neighbors in enumerate(idxs):
        for j in neighbors:
            j = int(j)
            if j != i:
                pairs.add(_edge_key(i, j))
    return pairs


def _knn_pairs_grid_fallback(coords: list[tuple[float, float]], k: int) -> set[tuple[int, int]]:
    """Deterministic grid-bucketed nearest-neighbor pass, used only if SciPy
    is unavailable. Buckets points into a coarse grid so each point only
    needs to scan its own bucket and the 8 neighboring buckets."""
    n = len(coords)
    lat_span = max(LAT_RANGE[1] - LAT_RANGE[0], 1e-6)
    lon_span = max(LON_RANGE[1] - LON_RANGE[0], 1e-6)
    grid_dim = max(1, int(n ** 0.5))
    cell_h = lat_span / grid_dim
    cell_w = lon_span / grid_dim

    buckets: dict[tuple[int, int], list[int]] = {}
    for i, (lat, lon) in enumerate(coords):
        gy = min(grid_dim - 1, int((lat - LAT_RANGE[0]) / cell_h))
        gx = min(grid_dim - 1, int((lon - LON_RANGE[0]) / cell_w))
        buckets.setdefault((gx, gy), []).append(i)

    def cell_of(i: int) -> tuple[int, int]:
        lat, lon = coords[i]
        gy = min(grid_dim - 1, int((lat - LAT_RANGE[0]) / cell_h))
        gx = min(grid_dim - 1, int((lon - LON_RANGE[0]) / cell_w))
        return gx, gy

    pairs: set[tuple[int, int]] = set()
    for i in range(n):
        gx, gy = cell_of(i)
        candidates: list[int] = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                candidates.extend(buckets.get((gx + dx, gy + dy), []))
        candidates = [c for c in candidates if c != i]
        if len(candidates) < k:
            # sparse area: widen to full point set (still O(n) worst case,
            # only triggered for outlier points)
            candidates = [c for c in range(n) if c != i]
        candidates.sort(key=lambda c: haversine_km(coords[i][0], coords[i][1], coords[c][0], coords[c][1]))
        for c in candidates[:k]:
            pairs.add(_edge_key(i, c))
    return pairs


def _ensure_connected(n: int, pairs: set[tuple[int, int]], coords: list[tuple[float, float]], rng: random.Random) -> set[tuple[int, int]]:
    adj: dict[int, list[int]] = {i: [] for i in range(n)}
    for a, b in pairs:
        adj[a].append(b)
        adj[b].append(a)

    visited = [False] * n
    visited[0] = True
    q = deque([0])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if not visited[v]:
                visited[v] = True
                q.append(v)

    unreached = [i for i in range(n) if not visited[i]]
    reached = [i for i in range(n) if visited[i]]
    for node in unreached:
        # connect to nearest currently-reached node, then mark it reached
        nearest = min(reached, key=lambda r: haversine_km(coords[node][0], coords[node][1], coords[r][0], coords[r][1]))
        pairs.add(_edge_key(node, nearest))
        reached.append(node)
    return pairs


def generate_graph(
    num_villages: int,
    num_hospitals: int,
    num_ambulances: int,
    seed: int = 42,
    k: int = 4,
    long_range_edge_fraction: float = 0.05,
    beds_range: tuple[int, int] = (10, 60),
    medicine_baseline: int | None = None,
    specialist_max: int = 4,
) -> GeneratedState:
    """Generate a connected, weighted road graph plus hospital/ambulance placement.

    Node ids 0..num_villages-1 include both plain villages and the nodes that
    hospitals sit on (hospitals occupy a subset of village nodes, matching the
    real-world fact that a hospital is itself located in some village/town).
    """
    rng = random.Random(seed)
    n = max(num_villages, num_hospitals + 1, 2)

    coords: list[tuple[float, float]] = [
        (rng.uniform(*LAT_RANGE), rng.uniform(*LON_RANGE)) for _ in range(n)
    ]

    if _HAS_SCIPY:
        pairs = _knn_pairs_scipy(coords, k)
    else:
        pairs = _knn_pairs_grid_fallback(coords, k)

    # 5% random long-range edges for realism (highways bypassing local clusters)
    num_long_range = max(1, int(len(pairs) * long_range_edge_fraction))
    for _ in range(num_long_range):
        a, b = rng.randrange(n), rng.randrange(n)
        if a != b:
            pairs.add(_edge_key(a, b))

    pairs = _ensure_connected(n, pairs, coords, rng)

    nodes: dict[int, Node] = {i: Node(id=i, lat=coords[i][0], lon=coords[i][1]) for i in range(n)}

    edges: dict[tuple[int, int], Edge] = {}
    adjacency: list[list[tuple[int, float]]] = [[] for _ in range(n)]
    max_speed_kms = kmh_to_kms(max(BASE_SPEED_CHOICES_KMH))

    for a, b in pairs:
        distance_km = max(0.1, haversine_km(coords[a][0], coords[a][1], coords[b][0], coords[b][1]))
        road_condition = rng.choice(ROAD_CONDITIONS)
        base_speed_kmh = rng.choice(BASE_SPEED_CHOICES_KMH)
        traffic_penalty_s = rng.uniform(0, 90)
        effective_speed_kms = kmh_to_kms(base_speed_kmh) * road_condition
        weight_s = (distance_km / max(effective_speed_kms, 1e-6)) + traffic_penalty_s

        edge = Edge(
            from_id=a,
            to_id=b,
            distance_km=distance_km,
            road_condition=road_condition,
            base_speed_kmh=base_speed_kmh,
            traffic_penalty=traffic_penalty_s,
            original_weight_s=weight_s,
        )
        edges[(a, b)] = edge
        adjacency[a].append((b, weight_s))
        adjacency[b].append((a, weight_s))

    # Hospital placement: pick num_hospitals distinct nodes
    hospital_node_ids = rng.sample(range(n), min(num_hospitals, n))
    hospitals: dict[int, Hospital] = {}
    for idx, node_id in enumerate(hospital_node_ids):
        nodes[node_id].kind = "hospital"
        nodes[node_id].name = f"Hospital {idx + 1}"
        beds_lo, beds_hi = beds_range
        beds_total = rng.randint(min(beds_lo, beds_hi), max(beds_lo, beds_hi))
        specialists = {s: rng.randint(0, specialist_max) for s in SPECIALTIES}
        if medicine_baseline is not None:
            spread = max(1, medicine_baseline // 4)
            medicine_stock = {m: max(0, medicine_baseline + rng.randint(-spread, spread)) for m in MEDICINES}
        else:
            medicine_stock = {m: rng.randint(5, 100) for m in MEDICINES}
        hospitals[idx] = Hospital(
            id=idx,
            node_id=node_id,
            name=f"Hospital {idx + 1}",
            specialists=specialists,
            beds_available=beds_total,
            beds_total=beds_total,
            medicine_stock=medicine_stock,
            medicine_reserved={m: 0 for m in MEDICINES},
            current_load=0,
        )

    # Deliberately start one hospital low on one medicine so the medicine
    # constraint has something real to show (playbook step 8).
    if hospitals:
        short_hospital = hospitals[0]
        short_medicine = rng.choice(MEDICINES)
        short_hospital.medicine_stock[short_medicine] = 0

    village_node_ids = [i for i in range(n) if nodes[i].kind == "village"]
    if not village_node_ids:
        village_node_ids = list(range(n))

    ambulances: dict[int, Ambulance] = {}
    for idx in range(num_ambulances):
        base_node = rng.choice(village_node_ids)
        ambulances[idx] = Ambulance(id=idx, node_id=base_node, base_node_id=base_node, status=AmbulanceStatus.AVAILABLE)

    return GeneratedState(
        nodes=nodes,
        adjacency=adjacency,
        edges=edges,
        hospitals=hospitals,
        ambulances=ambulances,
        village_node_ids=village_node_ids,
        max_speed_kms=max_speed_kms,
        node_coords=coords,
    )


def generate_graph_from_osm(
    osm_json_path: str,
    num_hospitals: int,
    num_ambulances: int,
    seed: int = 42,
    beds_range: tuple[int, int] = (10, 60),
    medicine_baseline: int | None = None,
    specialist_max: int = 4,
) -> GeneratedState:
    """Build a GeneratedState from a real road network extracted from OpenStreetMap
    (see backend/extract_osm.py, which uses pyosmium against a local .osm.pbf --
    no API key, no network call at request time). Same downstream contract as
    generate_graph(): weights in seconds, hospitals/ambulances placed on real
    village nodes, guaranteed connected.
    """
    import json as _json

    with open(osm_json_path, "r") as f:
        raw = _json.load(f)

    coords: list[tuple[float, float]] = [(n["lat"], n["lon"]) for n in raw["nodes"]]
    n = len(coords)
    rng = random.Random(seed)

    pairs: set[tuple[int, int]] = set()
    for a, b in raw["edges"]:
        if a != b:
            pairs.add(_edge_key(a, b))

    pairs = _ensure_connected(n, pairs, coords, rng)

    nodes: dict[int, Node] = {i: Node(id=i, lat=coords[i][0], lon=coords[i][1]) for i in range(n)}
    edges: dict[tuple[int, int], Edge] = {}
    adjacency: list[list[tuple[int, float]]] = [[] for _ in range(n)]
    max_speed_kms = kmh_to_kms(max(BASE_SPEED_CHOICES_KMH))

    for a, b in pairs:
        distance_km = max(0.05, haversine_km(coords[a][0], coords[a][1], coords[b][0], coords[b][1]))
        road_condition = rng.choice(ROAD_CONDITIONS)
        base_speed_kmh = rng.choice(BASE_SPEED_CHOICES_KMH)
        traffic_penalty_s = rng.uniform(0, 60)
        effective_speed_kms = kmh_to_kms(base_speed_kmh) * road_condition
        weight_s = (distance_km / max(effective_speed_kms, 1e-6)) + traffic_penalty_s

        edge = Edge(
            from_id=a, to_id=b, distance_km=distance_km, road_condition=road_condition,
            base_speed_kmh=base_speed_kmh, traffic_penalty=traffic_penalty_s, original_weight_s=weight_s,
        )
        edges[(a, b)] = edge
        adjacency[a].append((b, weight_s))
        adjacency[b].append((a, weight_s))

    hospital_node_ids = rng.sample(range(n), min(num_hospitals, n))
    hospitals: dict[int, Hospital] = {}
    for idx, node_id in enumerate(hospital_node_ids):
        nodes[node_id].kind = "hospital"
        nodes[node_id].name = f"Hospital {idx + 1}"
        beds_lo, beds_hi = beds_range
        beds_total = rng.randint(min(beds_lo, beds_hi), max(beds_lo, beds_hi))
        specialists = {s: rng.randint(0, specialist_max) for s in SPECIALTIES}
        if medicine_baseline is not None:
            spread = max(1, medicine_baseline // 4)
            medicine_stock = {m: max(0, medicine_baseline + rng.randint(-spread, spread)) for m in MEDICINES}
        else:
            medicine_stock = {m: rng.randint(5, 100) for m in MEDICINES}
        hospitals[idx] = Hospital(
            id=idx, node_id=node_id, name=f"Hospital {idx + 1}", specialists=specialists,
            beds_available=beds_total, beds_total=beds_total, medicine_stock=medicine_stock,
            medicine_reserved={m: 0 for m in MEDICINES}, current_load=0,
        )
    if hospitals:
        hospitals[0].medicine_stock[rng.choice(MEDICINES)] = 0

    village_node_ids = [i for i in range(n) if nodes[i].kind == "village"] or list(range(n))
    ambulances: dict[int, Ambulance] = {}
    for idx in range(num_ambulances):
        base_node = rng.choice(village_node_ids)
        ambulances[idx] = Ambulance(id=idx, node_id=base_node, base_node_id=base_node, status=AmbulanceStatus.AVAILABLE)

    return GeneratedState(
        nodes=nodes, adjacency=adjacency, edges=edges, hospitals=hospitals, ambulances=ambulances,
        village_node_ids=village_node_ids, max_speed_kms=max_speed_kms, node_coords=coords,
    )


def block_edge(edges: dict[tuple[int, int], Edge], adjacency: list[list[tuple[int, float]]], a: int, b: int) -> bool:
    """Set an edge to blocked (near-infinite weight) in both directions of the
    live adjacency structure, keeping the original weight for later reset."""
    key = _edge_key(a, b)
    edge = edges.get(key)
    if edge is None:
        return False
    edge.blocked = True
    _rebuild_adjacency_entry(adjacency, edges, key)
    return True


def unblock_edge(edges: dict[tuple[int, int], Edge], adjacency: list[list[tuple[int, float]]], a: int, b: int) -> bool:
    key = _edge_key(a, b)
    edge = edges.get(key)
    if edge is None:
        return False
    edge.blocked = False
    _rebuild_adjacency_entry(adjacency, edges, key)
    return True


def unblock_all(edges: dict[tuple[int, int], Edge], adjacency: list[list[tuple[int, float]]]) -> None:
    for key, edge in edges.items():
        if edge.blocked:
            edge.blocked = False
            _rebuild_adjacency_entry(adjacency, edges, key)


def _rebuild_adjacency_entry(adjacency: list[list[tuple[int, float]]], edges: dict[tuple[int, int], Edge], key: tuple[int, int]) -> None:
    """Rebuild only the two adjacency rows touched by this edge -- cheap,
    O(degree), never a full-graph rebuild."""
    a, b = key
    edge = edges[key]
    weight = float("inf") if edge.blocked else edge.original_weight_s

    adjacency[a] = [(n2, w) if n2 != b else (n2, weight) for n2, w in adjacency[a]]
    adjacency[b] = [(n2, w) if n2 != a else (n2, weight) for n2, w in adjacency[b]]
