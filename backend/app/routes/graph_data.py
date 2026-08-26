"""Raw graph data (nodes + edges) for the Control Center map. Kept separate
from /api/graph/summary (aggregate counts only, used by the landing page)."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from ..serializers import serialize_edge, serialize_node
from ..state import AppState, get_state

router = APIRouter()


@router.get("/api/graph")
async def get_graph(state: AppState = Depends(get_state)):
    return {
        "nodes": [serialize_node(n) for n in state.nodes.values()],
        "edges": [serialize_edge(e) for e in state.edges.values()],
    }
