import { useRef, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { AlertCircle } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface NetworkMapProps {
  onNodeSelect?: (node: { id: number; x: number; y: number; type: string; name: string; details?: any }) => void;
}

export default function NetworkMap({ onNodeSelect }: NetworkMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  // Zustand Store variables
  const { graphData, ambulances, activeEmergencies, blockedRoads, hospitals, isConnected, loadGraph } = useStore();

  // Layers refs
  const hospitalsLayerRef = useRef<L.LayerGroup | null>(null);
  const villagesLayerRef = useRef<L.LayerGroup | null>(null);
  const blockedLayerRef = useRef<L.LayerGroup | null>(null);
  const routesLayerRef = useRef<L.LayerGroup | null>(null);
  const ambulancesMarkersRef = useRef<{ [id: string]: L.Marker }>({});

  useEffect(() => {
    loadGraph();
  }, []);

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    // Pune coordinates: Latitude 18.52, Longitude 73.85
    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      attributionControl: true
    }).setView([18.525, 73.858], 13.5);

    // Free OpenStreetMap Tile Layer
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    mapRef.current = map;

    // Initialize Layer Groups
    hospitalsLayerRef.current = L.layerGroup().addTo(map);
    villagesLayerRef.current = L.layerGroup().addTo(map);
    blockedLayerRef.current = L.layerGroup().addTo(map);
    routesLayerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Draw static nodes (hospitals and villages) once graph data is loaded
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !graphData) return;

    const hospitalsGroup = hospitalsLayerRef.current;
    const villagesGroup = villagesLayerRef.current;

    if (hospitalsGroup) hospitalsGroup.clearLayers();
    if (villagesGroup) villagesGroup.clearLayers();

    const nodes = graphData.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const [id, lon, lat, type, name] = nodes[i];

      if (type === 1) { // Hospital
        const hospitalMarker = L.circleMarker([lat, lon], {
          radius: 9,
          color: '#ffffff',
          weight: 2,
          fillColor: '#ef4444',
          fillOpacity: 1.0
        });

        // Add popup
        const details = hospitals[id];
        const specialistsList = details?.specialists?.join(', ') || 'N/A';
        const beds = details ? `${details.beds_available}/${details.beds_total}` : 'N/A';

        hospitalMarker.bindPopup(`
          <div style="font-family: Outfit, sans-serif; min-width: 180px;">
            <h4 style="margin: 0 0 5px; color: #ef4444; font-weight: 700; font-size: 13px;">🏥 ${name}</h4>
            <p style="margin: 3px 0; font-size: 11px;"><strong>Beds Available:</strong> ${beds}</p>
            <p style="margin: 3px 0; font-size: 11px;"><strong>Specialists:</strong> ${specialistsList}</p>
            <button id="btn-hosp-${id}" style="margin-top: 8px; width: 100%; border: none; background: #0f766e; color: white; padding: 4px 8px; border-radius: 4px; font-size: 11px; cursor: pointer;">
              Inspect Hospital Resources
            </button>
          </div>
        `);

        hospitalMarker.on('popupopen', () => {
          const btn = document.getElementById(`btn-hosp-${id}`);
          if (btn && onNodeSelect) {
            btn.onclick = () => {
              onNodeSelect({ id, x: lon, y: lat, type: 'hospital', name, details });
            };
          }
        });

        if (hospitalsGroup) hospitalMarker.addTo(hospitalsGroup);

      } else if (type === 2) { // Village
        const villageMarker = L.circleMarker([lat, lon], {
          radius: 7,
          color: '#ffffff',
          weight: 1.5,
          fillColor: '#0f766e',
          fillOpacity: 1.0
        });

        villageMarker.bindPopup(`
          <div style="font-family: Outfit, sans-serif;">
            <h4 style="margin: 0 0 5px; color: #0f766e; font-weight: 700; font-size: 13px;">🏡 ${name}</h4>
            <p style="margin: 0; font-size: 11px; color: #64748b;">Village Node ID: ${id}</p>
            <button id="btn-vill-${id}" style="margin-top: 8px; width: 100%; border: none; background: #0f766e; color: white; padding: 4px 8px; border-radius: 4px; font-size: 11px; cursor: pointer;">
              Select Village
            </button>
          </div>
        `);

        villageMarker.on('popupopen', () => {
          const btn = document.getElementById(`btn-vill-${id}`);
          if (btn && onNodeSelect) {
            btn.onclick = () => {
              onNodeSelect({ id, x: lon, y: lat, type: 'village', name });
            };
          }
        });

        if (villagesGroup) villageMarker.addTo(villagesGroup);
      }
    }
  }, [graphData, hospitals]);

  // 3. Draw dynamic Blocked Roads and Route lines
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !graphData) return;

    const blockedGroup = blockedLayerRef.current;
    const routesGroup = routesLayerRef.current;

    if (blockedGroup) blockedGroup.clearLayers();
    if (routesGroup) routesGroup.clearLayers();

    const nodes = graphData.nodes;

    // Draw Blocked Roads
    blockedRoads.forEach(([u, v]) => {
      const nodeU = nodes[u];
      const nodeV = nodes[v];
      if (nodeU && nodeV) {
        L.polyline([[nodeU[2], nodeU[1]], [nodeV[2], nodeV[1]]], {
          color: '#ef4444',
          weight: 5,
          dashArray: '5, 10',
          opacity: 0.8
        }).addTo(blockedGroup!);
      }
    });

    // Draw active emergency paths
    Object.values(activeEmergencies).forEach((em) => {
      if (em.route_to_patient.length > 1 && (em.status === 'dispatched' || em.status === 'en_route_patient')) {
        const points = em.route_to_patient.map(nid => {
          const node = nodes[nid];
          return node ? [node[2], node[1]] as [number, number] : null;
        }).filter(p => p !== null) as [number, number][];

        L.polyline(points, {
          color: '#f97316',
          weight: 5,
          opacity: 0.95
        }).addTo(routesGroup!);
      }

      if (em.route_to_hospital.length > 1 && em.status === 'en_route_hospital') {
        const points = em.route_to_hospital.map(nid => {
          const node = nodes[nid];
          return node ? [node[2], node[1]] as [number, number] : null;
        }).filter(p => p !== null) as [number, number][];

        L.polyline(points, {
          color: '#10b981',
          weight: 5,
          opacity: 0.95
        }).addTo(routesGroup!);
      }
    });
  }, [graphData, blockedRoads, activeEmergencies]);

  // 4. Update and animate Ambulance markers in real time
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const markersMap = ambulancesMarkersRef.current;

    // Check for removed ambulances and delete markers
    Object.keys(markersMap).forEach((id) => {
      if (!ambulances[id]) {
        markersMap[id].remove();
        delete markersMap[id];
      }
    });

    // Update or create ambulance markers
    Object.values(ambulances).forEach((amb) => {
      const lat = amb.y;
      const lon = amb.x;

      let color = '#10b981'; // Available - Green
      if (amb.status === 'en_route_patient') color = '#f97316'; // Orange
      else if (amb.status === 'en_route_hospital') color = '#ef4444'; // Red
      else if (amb.status === 'returning') color = '#3b82f6'; // Blue

      const customIcon = L.divIcon({
        className: 'custom-ambulance-icon',
        html: `
          <div style="position: relative; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center;">
            <!-- Outer Pulsing Circle for active dispatch -->
            ${amb.status !== 'available' ? `
              <div style="position: absolute; width: 34px; height: 34px; border-radius: 50%; border: 2px solid ${color}; opacity: 0.7; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            ` : ''}
            <!-- Main Badge -->
            <div style="width: 22px; height: 22px; background: ${color}; border: 2px solid white; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1); color: white; font-weight: 800; font-size: 8px; font-family: monospace;">
              🚑
            </div>
            <!-- Tooltip label -->
            <div style="position: absolute; top: -14px; background: rgba(15, 118, 110, 0.9); color: white; padding: 1px 4px; border-radius: 3px; font-size: 7px; white-space: nowrap; font-weight: bold; pointer-events: none; box-shadow: 0 2px 4px rgb(0 0 0 / 0.2);">
              ${amb.id}
            </div>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      if (markersMap[amb.id]) {
        // Move marker smoothly to new coordinate
        markersMap[amb.id].setLatLng([lat, lon]);
        markersMap[amb.id].setIcon(customIcon);
      } else {
        // Create new marker
        const marker = L.marker([lat, lon], { icon: customIcon }).addTo(map);
        marker.bindPopup(`
          <div style="font-family: Outfit, sans-serif;">
            <h4 style="margin: 0 0 5px; color: ${color}; font-weight: 700;">🚨 ${amb.name}</h4>
            <p style="margin: 3px 0; font-size: 11px;"><strong>ID:</strong> ${amb.id}</p>
            <p style="margin: 3px 0; font-size: 11px;"><strong>Status:</strong> <span style="text-transform: capitalize; color: ${color}; font-weight: bold;">${amb.status.replace(/_/g, ' ')}</span></p>
          </div>
        `);
        markersMap[amb.id] = marker;
      }
    });
  }, [ambulances]);

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden glass-card shadow-inner border border-white/40" style={{ minHeight: '500px' }}>
      {!graphData ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-teal-50/50 backdrop-blur-md z-[1000]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          <p className="mt-4 text-teal-800 font-medium">Loading Real Pune OpenStreetMap Network...</p>
          <p className="text-xs text-teal-600/80 mt-1">This will display a fully interactive street map</p>
        </div>
      ) : null}

      {!isConnected && (
        <div className="absolute top-4 left-4 bg-red-50/90 text-red-700 border border-red-200/50 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-lg backdrop-blur-md z-[1000] animate-pulse">
          <AlertCircle className="w-3.5 h-3.5" />
          Connecting to Dispatch Engine...
        </div>
      )}

      {/* Leaflet Map Div */}
      <div ref={mapContainerRef} className="w-full h-full z-0" style={{ minHeight: '500px' }} />

      {/* Leaflet ping animation styles injection */}
      <style>{`
        @keyframes ping {
          75%, 100% {
            transform: scale(1.6);
            opacity: 0;
          }
        }
        .leaflet-popup-content-wrapper {
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.95);
          backdrop-filter: blur(8px);
          box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
          border: 1px solid rgba(15, 118, 110, 0.1);
        }
        .leaflet-popup-tip {
          background: rgba(255, 255, 255, 0.95);
        }
      `}</style>
    </div>
  );
}
