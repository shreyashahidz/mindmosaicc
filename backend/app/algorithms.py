"""Hand-rolled shortest-path algorithms operating on an adjacency list.

Adjacency format: ``adjacency[node_id] -> list[(neighbor_id, weight_seconds)]``.

All weights and heuristic values are in SECONDS. This is the single shared
km/h -> km/s conversion utility referenced throughout the playbook so the
heuristic and edge weights can never silently drift into different units.
"""
from __future__ import annotations

import heapq
import math

INF = float("inf")


def kmh_to_kms(speed_kmh: float) -> float:
    """Convert km/h to km/s. The one and only place this conversion happens."""
    return speed_kmh / 3600.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two lat/lon points, in kilometers."""
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def dijkstra(adjacency: list[list[tuple[int, float]]], source: int) -> tuple[list[float], list[int]]:
    """Full single-source Dijkstra over the whole graph.

    Returns (dist, prev) arrays indexed by node id. Use this (not the
    early-exit target variant) whenever multiple destinations must be
    compared against each other for the same source.
    """
    n = len(adjacency)
    dist = [INF] * n
    prev = [-1] * n
    dist[source] = 0.0
    heap: list[tuple[float, int]] = [(0.0, source)]
    visited = [False] * n

    while heap:
        d, u = heapq.heappop(heap)
        if visited[u]:
            continue
        visited[u] = True
        if d > dist[u]:
            continue
        for v, w in adjacency[u]:
            nd = d + w
            if nd < dist[v]:
                dist[v] = nd
                prev[v] = u
                heapq.heappush(heap, (nd, v))
    return dist, prev


def dijkstra_target(
    adjacency: list[list[tuple[int, float]]], source: int, target: int
) -> tuple[float, list[int], int]:
    """Single-destination Dijkstra with early exit once target is popped.

    NEVER use this to compare multiple candidate destinations for the same
    emergency (e.g. hospital selection) -- early-exiting at the first
    qualifying node is a different operation from finding the minimum-cost
    candidate among several. Use full `dijkstra()` for that instead.

    Returns (total_weight, path_node_ids, nodes_expanded). total_weight is
    INF and path is [] if unreachable.
    """
    n = len(adjacency)
    dist = [INF] * n
    prev = [-1] * n
    dist[source] = 0.0
    heap: list[tuple[float, int]] = [(0.0, source)]
    visited = [False] * n
    nodes_expanded = 0

    while heap:
        d, u = heapq.heappop(heap)
        if visited[u]:
            continue
        visited[u] = True
        nodes_expanded += 1
        if u == target:
            return d, reconstruct_path(prev, target), nodes_expanded
        if d > dist[u]:
            continue
        for v, w in adjacency[u]:
            nd = d + w
            if nd < dist[v]:
                dist[v] = nd
                prev[v] = u
                heapq.heappush(heap, (nd, v))

    if dist[target] == INF:
        return INF, [], nodes_expanded
    return dist[target], reconstruct_path(prev, target), nodes_expanded


def reconstruct_path(prev: list[int], target: int) -> list[int]:
    path: list[int] = []
    node = target
    while node != -1:
        path.append(node)
        node = prev[node]
    path.reverse()
    return path


def a_star(
    adjacency: list[list[tuple[int, float]]],
    node_coords: list[tuple[float, float]],
    source: int,
    target: int,
    max_speed_kms: float,
) -> tuple[list[int], float, int]:
    """A* search using f = g + h.

    h(node) = haversine_km(node, target) / max_speed_kms, i.e. the fastest
    possible travel time (seconds) to target at the fastest edge speed
    anywhere in the graph -- this never overestimates true travel time, so
    the heuristic stays admissible and A* remains optimal.

    Returns (path_node_ids, total_weight_seconds, nodes_expanded).
    """
    n = len(adjacency)

    def h(u: int) -> float:
        lat1, lon1 = node_coords[u]
        lat2, lon2 = node_coords[target]
        return haversine_km(lat1, lon1, lat2, lon2) / max_speed_kms

    g = [INF] * n
    prev = [-1] * n
    g[source] = 0.0
    heap: list[tuple[float, int]] = [(h(source), source)]
    visited = [False] * n
    nodes_expanded = 0

    while heap:
        f, u = heapq.heappop(heap)
        if visited[u]:
            continue
        visited[u] = True
        nodes_expanded += 1
        if u == target:
            return reconstruct_path(prev, target), g[target], nodes_expanded
        for v, w in adjacency[u]:
            ng = g[u] + w
            if ng < g[v]:
                g[v] = ng
                prev[v] = u
                heapq.heappush(heap, (ng + h(v), v))

    return [], INF, nodes_expanded
