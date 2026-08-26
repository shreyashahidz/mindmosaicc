"""One-off script: extract a real road network from the western-zone .osm.pbf
into a small JSON file the backend can load at startup, using pyosmium
(no GDAL/compiler deps needed, unlike pyrosm/osmnx).

Usage: run once, writes app/osm_data/demo_roads.json and benchmark_roads.json
"""
from __future__ import annotations

import json
import math
import os
import sys
import time

import osmium

PBF_PATH = r"C:\Users\Tiya Rai\Downloads\western-zone-260824.osm.pbf"
OUT_DIR = os.path.join(os.path.dirname(__file__), "app", "osm_data")
os.makedirs(OUT_DIR, exist_ok=True)

HIGHWAY_OK = {
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "unclassified", "residential", "motorway_link", "trunk_link",
    "primary_link", "secondary_link", "tertiary_link", "living_street",
    "service",
}


class BBoxFinder(osmium.SimpleHandler):
    """Fast pass: find the file's overall extent from a sample of nodes."""

    def __init__(self, limit=200_000):
        super().__init__()
        self.min_lat = 90.0
        self.max_lat = -90.0
        self.min_lon = 180.0
        self.max_lon = -180.0
        self.count = 0
        self.limit = limit

    def node(self, n):
        if self.count >= self.limit:
            raise StopIteration
        if n.location.valid():
            lat, lon = n.location.lat, n.location.lon
            self.min_lat = min(self.min_lat, lat)
            self.max_lat = max(self.max_lat, lat)
            self.min_lon = min(self.min_lon, lon)
            self.max_lon = max(self.max_lon, lon)
            self.count += 1


class RoadExtractor(osmium.SimpleHandler):
    """Extract highway ways + node coords within a bounding box."""

    def __init__(self, bbox, max_ways=6000):
        super().__init__()
        self.min_lat, self.min_lon, self.max_lat, self.max_lon = bbox
        self.max_ways = max_ways
        self.nodes: dict[int, tuple[float, float]] = {}
        self.ways: list[list[int]] = []

    def _in_bbox(self, lat, lon):
        return self.min_lat <= lat <= self.max_lat and self.min_lon <= lon <= self.max_lon

    def way(self, w):
        if len(self.ways) >= self.max_ways:
            raise StopIteration
        highway = w.tags.get("highway")
        if highway not in HIGHWAY_OK:
            return
        node_ids = []
        ok_any = False
        pts = []
        try:
            for n in w.nodes:
                if not n.location.valid():
                    return
                lat, lon = n.location.lat, n.location.lon
                pts.append((n.ref, lat, lon))
                if self._in_bbox(lat, lon):
                    ok_any = True
        except Exception:
            return
        if not ok_any or len(pts) < 2:
            return
        for ref, lat, lon in pts:
            self.nodes[ref] = (lat, lon)
            node_ids.append(ref)
        self.ways.append(node_ids)


def extract(bbox, max_ways, out_path):
    t0 = time.perf_counter()
    handler = RoadExtractor(bbox, max_ways=max_ways)
    try:
        handler.apply_file(PBF_PATH, locations=True)
    except (StopIteration, RuntimeError):
        pass
    elapsed = time.perf_counter() - t0

    # remap to compact 0..n-1 ids
    id_map = {old: i for i, old in enumerate(handler.nodes.keys())}
    nodes_out = [{"id": id_map[old], "lat": lat, "lon": lon} for old, (lat, lon) in handler.nodes.items()]
    edges_out = []
    for way_nodes in handler.ways:
        for a, b in zip(way_nodes, way_nodes[1:]):
            if a in id_map and b in id_map and a != b:
                edges_out.append([id_map[a], id_map[b]])

    data = {"nodes": nodes_out, "edges": edges_out, "bbox": bbox}
    with open(out_path, "w") as f:
        json.dump(data, f)

    print(f"{out_path}: {len(nodes_out)} nodes, {len(edges_out)} edges, {len(handler.ways)} ways, {elapsed:.1f}s")
    return data


if __name__ == "__main__":
    print("Finding file bounding box (sampling first 200k nodes)...")
    t0 = time.perf_counter()
    bf = BBoxFinder()
    try:
        bf.apply_file(PBF_PATH, locations=True)
    except (StopIteration, RuntimeError):
        pass
    print(f"Sampled bbox: lat[{bf.min_lat:.3f},{bf.max_lat:.3f}] lon[{bf.min_lon:.3f},{bf.max_lon:.3f}] in {time.perf_counter()-t0:.1f}s")

    clat = (bf.min_lat + bf.max_lat) / 2
    clon = (bf.min_lon + bf.max_lon) / 2

    # Small demo area (~6km across)
    demo_bbox = (clat - 0.03, clon - 0.03, clat + 0.03, clon + 0.03)
    extract(demo_bbox, max_ways=4000, out_path=os.path.join(OUT_DIR, "demo_roads.json"))

    # Larger benchmark area (~40km across)
    bench_bbox = (clat - 0.2, clon - 0.2, clat + 0.2, clon + 0.2)
    extract(bench_bbox, max_ways=60000, out_path=os.path.join(OUT_DIR, "benchmark_roads.json"))
