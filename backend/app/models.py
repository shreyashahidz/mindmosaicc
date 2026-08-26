"""Domain models for RuralResQ.

All travel-time / edge-weight quantities are expressed in SECONDS everywhere in this
codebase. Any km/h speed value is converted to km/s at the single point of graph
construction (see graph.py: kmh_to_kms) so heuristic and edge-weight units never drift.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Optional


# ---------------------------------------------------------------------------
# Graph primitives
# ---------------------------------------------------------------------------

@dataclass
class Node:
    id: int
    lat: float
    lon: float
    kind: str = "village"  # "village" | "hospital" | "ambulance_base"
    name: Optional[str] = None


@dataclass
class Edge:
    from_id: int
    to_id: int
    distance_km: float
    road_condition: float  # multiplier in (0, 1], 1.0 = perfect road
    base_speed_kmh: float
    traffic_penalty: float  # seconds added on top of pure travel time
    blocked: bool = False
    # original weight (seconds) kept so blockages can be reversed for demo resets
    original_weight_s: float = 0.0


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class AmbulanceStatus(str, Enum):
    AVAILABLE = "AVAILABLE"
    EN_ROUTE = "EN_ROUTE"      # travelling to pick up patient
    BUSY = "BUSY"              # transporting patient to hospital
    RETURNING = "RETURNING"    # empty, heading back to base
    MAINTENANCE = "MAINTENANCE"


class EmergencyStatus(str, Enum):
    QUEUED = "QUEUED"
    UNASSIGNED = "UNASSIGNED"   # queued specifically because no feasible hospital exists
    DISPATCHED = "DISPATCHED"
    EN_ROUTE_TO_PATIENT = "EN_ROUTE_TO_PATIENT"
    TRANSPORTING = "TRANSPORTING"
    COMPLETED = "COMPLETED"


class UrgencyLevel(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


SEVERITY_RANK = {
    UrgencyLevel.CRITICAL: 0,
    UrgencyLevel.HIGH: 1,
    UrgencyLevel.MEDIUM: 2,
    UrgencyLevel.LOW: 3,
}

SLA_RESULT_MET = "MET"
SLA_RESULT_AT_RISK = "AT_RISK"
SLA_RESULT_BREACHED = "BREACHED"

SPECIALTIES = ["cardiologist", "neurologist", "general", "pediatrician", "orthopedic"]
MEDICINES = ["antivenom", "insulin", "blood_o_neg", "oxygen", "antibiotics"]


# ---------------------------------------------------------------------------
# Resources
# ---------------------------------------------------------------------------

@dataclass
class Hospital:
    id: int
    node_id: int
    name: str
    specialists: dict[str, int] = field(default_factory=dict)
    beds_available: int = 0
    beds_total: int = 0
    medicine_stock: dict[str, int] = field(default_factory=dict)
    medicine_reserved: dict[str, int] = field(default_factory=dict)  # reserved-not-yet-consumed, see dispatch.py
    current_load: int = 0  # number of emergencies currently assigned/incoming


@dataclass
class Ambulance:
    id: int
    node_id: int
    base_node_id: int
    status: AmbulanceStatus = AmbulanceStatus.AVAILABLE
    assigned_emergency_id: Optional[int] = None
    route: list[int] = field(default_factory=list)
    route_progress: float = 0.0  # 0..1 along the current route
    route_leg_lengths_s: list[float] = field(default_factory=list)  # per-edge seconds
    eta_s: float = 0.0
    destination_node_id: Optional[int] = None
    pickup_leg_index: int = 0  # index into `route` where patient pickup occurs (EN_ROUTE -> BUSY boundary)


@dataclass
class Emergency:
    id: int
    patient_name: str
    node_id: int
    emergency_type: str
    urgency: UrgencyLevel
    required_specialist: Optional[str]
    required_medicine: Optional[str]
    created_at: float  # epoch seconds
    sla_seconds: float
    status: EmergencyStatus = EmergencyStatus.QUEUED
    assigned_hospital_id: Optional[int] = None
    assigned_ambulance_id: Optional[int] = None
    elapsed_wait_s: float = 0.0
    reason: Optional[str] = None  # populated when QUEUED/UNASSIGNED
