import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Globe, ShieldAlert, Compass, Layers, Info, Sun, Moon } from 'lucide-react';
import { type Flight } from '../data/flights';
import { REAL_AIRPORT_COORDS, getGeographicFlightPosition, getGeographicFlightPath } from '../App';

// Leaflet default marker icons can fail occasionally in web bundlers without configured paths,
// but since we design custom HTML/SVG divIcons, we avoid any issues!

interface FreeMapTrackerProps {
  flights: Flight[];
  selectedFlightId: string | null;
  onSelectFlight: (id: string | null) => void;
  onAppendLog: (log: string) => void;
  showWeather: boolean;
}

// Coordinates mapping for local visual weather centers with trajectory coefficients
const STORM_CELLS = [
  { id: 'alice', lat: 42, lng: -35, r: 1200000, color: '#ef4444', name: 'Storm Alice', speedLat: 0.12, speedLng: 0.18, rangeLat: 2.2, rangeLng: 4.5 },
  { id: 'cells', lat: 34, lng: -78, r: 750000, color: '#f59e0b', name: 'Rain cells', speedLat: 0.25, speedLng: 0.14, rangeLat: 1.5, rangeLng: 3.2 },
  { id: 'mawar', lat: 24, lng: 128, r: 1500000, color: '#a855f7', name: 'Typhoon Mawar', speedLat: 0.06, speedLng: 0.09, rangeLat: 3.0, rangeLng: 5.0 },
  { id: 'squall', lat: -25, lng: -30, r: 1100000, color: '#3b82f6', name: 'Rain Squall', speedLat: 0.18, speedLng: 0.28, rangeLat: 2.8, rangeLng: 2.2 }
];

export default function FreeMapTracker({
  flights,
  selectedFlightId,
  onSelectFlight,
  onAppendLog,
  showWeather
}: FreeMapTrackerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const airportMarkersRef = useRef<Record<string, L.Marker>>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const backgroundPolylinesRef = useRef<L.Polyline[]>([]);
  const weatherLayersRef = useRef<L.Circle[]>([]);
  const gridLayerRef = useRef<L.LayerGroup | null>(null);
  
  // Free Map View modes: 'dark' (CartoDB Dark Matter) or 'satellite' (Esri World Imagery)
  const [tileMode, setTileMode] = useState<'dark' | 'satellite'>('satellite');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);

  // Re-initialize map on component mount
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Create Map instance
    const map = L.map(mapContainerRef.current, {
      center: [25, -15],
      zoom: 2,
      zoomControl: true,
      attributionControl: true,
      minZoom: 1.5,
      maxZoom: 14,
    });

    mapRef.current = map;

    // Apply primary sub-tile layer
    updateTileLayer(map, tileMode);

    // Redraw static Airports
    drawAirports(map);

    // Initial weather draw
    drawWeather(map, showWeather);

    // Draw initial auto-scaling coordinate grid lines
    drawGrid(map);

    // Bind map movement and zoom events to automatically recompute auto-scaled coordinate grid lines
    map.on('moveend zoomend', () => {
      drawGrid(map);
    });

    // Attach click listener on the base map to clear locks and smoothly pan-to-center
    map.on('click', (e) => {
      const latlng = e.latlng;
      map.panTo(latlng, { animate: true, duration: 1.0 });

      const originalEvent = e.originalEvent as MouseEvent;
      const target = originalEvent.target as HTMLElement;
      if (target && (target.classList.contains('leaflet-container') || target.classList.contains('leaflet-zoom-animated'))) {
        onSelectFlight(null);
        onAppendLog(`📍 CLICK-TO-CENTER: Re-anchored radar focal plane at coordinate [Lat: ${latlng.lat.toFixed(4)}, Lng: ${latlng.lng.toFixed(4)}].`);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      labelLayerRef.current = null;
      markersRef.current = {};
      airportMarkersRef.current = {};
      polylineRef.current = null;
      weatherLayersRef.current = [];
      if (gridLayerRef.current) {
        gridLayerRef.current.remove();
        gridLayerRef.current = null;
      }
    };
  }, []);

  // Update tile helper
  const updateTileLayer = (map: L.Map, mode: 'dark' | 'satellite') => {
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    if (labelLayerRef.current) {
      labelLayerRef.current.remove();
      labelLayerRef.current = null;
    }

    let urlTemplate = '';
    let attribution = '';

    if (mode === 'satellite') {
      urlTemplate = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      attribution = 'Map: Esri Satellite World Imagery &copy; OpenStreetMap';
    } else {
      urlTemplate = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
      attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';
    }

    const layer = L.tileLayer(urlTemplate, { attribution });
    layer.addTo(map);
    tileLayerRef.current = layer;

    // Overlay transparent place names and boundaries label layer for satellite view
    if (mode === 'satellite') {
      const labelsUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
      const labelsLayer = L.tileLayer(labelsUrl, {
        attribution: 'Labels &copy; Esri World Boundaries and Places'
      });
      labelsLayer.addTo(map);
      labelLayerRef.current = labelsLayer;
    }
  };

  // Switch Tile layers handler
  useEffect(() => {
    if (mapRef.current) {
      updateTileLayer(mapRef.current, tileMode);
      // Redraw grid to adjust font contrast to match the cartography layer
      drawGrid(mapRef.current);
    }
  }, [tileMode]);

  // Handle weather overlay visibility updates
  useEffect(() => {
    if (mapRef.current) {
      drawWeather(mapRef.current, showWeather);
    }
  }, [showWeather]);

  // Weather plotting helper
  const drawWeather = (map: L.Map, visible: boolean) => {
    // Clear old circles
    weatherLayersRef.current.forEach(c => c.remove());
    weatherLayersRef.current = [];

    if (!visible) return;

    STORM_CELLS.forEach(cell => {
      const circle = L.circle([cell.lat, cell.lng], {
        radius: cell.r,
        color: cell.color,
        weight: 1.5,
        fillColor: cell.color,
        fillOpacity: 0.12,
        interactive: false
      });
      circle.addTo(map);
      weatherLayersRef.current.push(circle);
    });
  };

  // Draw auto-scaled global lat/lng grid and concentric circular cockpit radar range rings
  const drawGrid = (map: L.Map) => {
    if (gridLayerRef.current) {
      gridLayerRef.current.remove();
    }
    
    if (!showGrid) {
      gridLayerRef.current = null;
      return;
    }

    const gridGroup = L.layerGroup();
    const zoom = map.getZoom();
    const bounds = map.getBounds();
    
    const west = Math.max(-180, bounds.getWest() - 3);
    const east = Math.min(180, bounds.getEast() + 3);
    const south = Math.max(-80, bounds.getSouth() - 3);
    const north = Math.min(80, bounds.getNorth() + 3);

    // 1. Calculate auto-scaled latitude/longitude cell segment intervals based on zoom
    let interval = 20;
    if (zoom >= 8) {
      interval = 1;
    } else if (zoom >= 6) {
      interval = 2;
    } else if (zoom >= 4) {
      interval = 5;
    } else if (zoom >= 3) {
      interval = 10;
    }

    // Colors adapt dynamically based on background tile dark/light contrast
    const isDarkBg = tileMode === 'dark' || tileMode === 'satellite';
    const gridStyle = {
      color: isDarkBg ? 'rgba(34, 211, 238, 0.15)' : 'rgba(15, 23, 42, 0.12)',
      weight: 1,
      dashArray: '3, 6'
    };
    const textHexColor = isDarkBg ? '#22d3ee' : '#0f172a';

    // Draw Parallels (Latitudes)
    const latStart = Math.ceil(south / interval) * interval;
    const latEnd = Math.floor(north / interval) * interval;
    for (let lat = latStart; lat <= latEnd; lat += interval) {
      const line = L.polyline([[lat, west], [lat, east]], gridStyle);
      line.addTo(gridGroup);

      // Coordinate edge labels
      const labelDiv = document.createElement('div');
      labelDiv.className = 'font-mono text-[8px] font-bold tracking-tight opacity-50 select-none';
      labelDiv.style.color = textHexColor;
      labelDiv.style.whiteSpace = 'nowrap';
      labelDiv.innerText = `${lat >= 0 ? lat.toFixed(0) + '°N' : Math.abs(lat).toFixed(0) + '°S'}`;
      
      const labelIcon = L.divIcon({
        html: labelDiv,
        className: 'grid-lat-label',
        iconSize: [40, 12],
        iconAnchor: [0, 6]
      });
      const lbl = L.marker([lat, west + (east - west) * 0.04], { icon: labelIcon, interactive: false });
      lbl.addTo(gridGroup);
    }

    // Draw Meridians (Longitudes)
    const lngStart = Math.ceil(west / interval) * interval;
    const lngEnd = Math.floor(east / interval) * interval;
    for (let lng = lngStart; lng <= lngEnd; lng += interval) {
      const line = L.polyline([[south, lng], [north, lng]], gridStyle);
      line.addTo(gridGroup);

      // Coordinate edge labels
      const labelDiv = document.createElement('div');
      labelDiv.className = 'font-mono text-[8px] font-bold tracking-tight opacity-50 select-none';
      labelDiv.style.color = textHexColor;
      labelDiv.style.whiteSpace = 'nowrap';
      labelDiv.innerText = `${lng >= 0 ? lng.toFixed(0) + '°E' : Math.abs(lng).toFixed(0) + '°W'}`;
      
      const labelIcon = L.divIcon({
        html: labelDiv,
        className: 'grid-lng-label',
        iconSize: [40, 12],
        iconAnchor: [20, 0]
      });
      const lbl = L.marker([south + (north - south) * 0.04, lng], { icon: labelIcon, interactive: false });
      lbl.addTo(gridGroup);
    }

    // 2. Draw Concentric Radar Rings around the viewport center OR selected flight marker to emulate tactical aeronautical overlays
    const radarCenter = map.getCenter();
    const selectedFlight = flights.find(f => f.id === selectedFlightId);
    let centerLatLng = [radarCenter ? radarCenter.lat : 25.0, radarCenter ? radarCenter.lng : -15.0] as [number, number];
    let ringLabelPrefix = 'RADAR CENTER';

    if (selectedFlight) {
      const gPos = getGeographicFlightPosition(selectedFlight);
      centerLatLng = [gPos.lat, gPos.lng];
      ringLabelPrefix = selectedFlight.callsign;
    }

    // Safety checks for coordinates to prevent NaN
    if (isNaN(centerLatLng[0]) || isNaN(centerLatLng[1]) || !isFinite(centerLatLng[0]) || !isFinite(centerLatLng[1])) {
      centerLatLng = [25.0, -15.0];
    }

    // Define 3 radar circles of varying ranges (scales on map zoom!)
    const baseDistance = zoom < 3 ? 1200000 : zoom < 5 ? 600000 : 250000; // in meters
    const ranges = [baseDistance * 1, baseDistance * 2, baseDistance * 3];
    const ringColors = isDarkBg ? 'rgba(34, 211, 238, 0.25)' : 'rgba(2, 132, 199, 0.25)';

    ranges.forEach((rangeRadius, idx) => {
      const ring = L.circle(centerLatLng, {
        radius: rangeRadius,
        color: ringColors,
        weight: 0.8,
        dashArray: '4, 4',
        fill: false,
        interactive: false
      });
      ring.addTo(gridGroup);

      // Add simple radar ring identifier text
      const nmLabel = `${(rangeRadius / 1852).toFixed(0)} NM`;
      const labelDiv = document.createElement('div');
      labelDiv.className = 'font-mono text-[7px] font-extrabold tracking-widest uppercase select-none whitespace-nowrap opacity-65 px-1 bg-[#090e1a]/85 border border-slate-800/40 rounded';
      labelDiv.style.color = '#22d3ee';
      labelDiv.innerText = `🟢 ${ringLabelPrefix} +${nmLabel}`;

      const labelIcon = L.divIcon({
        html: labelDiv,
        className: 'radar-ring-label',
        iconSize: [120, 12],
        iconAnchor: [60, 6]
      });
      
      let offsetLat = centerLatLng[0] + (rangeRadius / 111300) * 0.707;
      const cosVal = Math.cos(centerLatLng[0] * Math.PI / 180);
      let offsetLng = centerLatLng[1] + (rangeRadius / (111300 * (Math.abs(cosVal) < 0.0001 ? 0.0001 : cosVal))) * 0.707;
      
      if (isNaN(offsetLat) || !isFinite(offsetLat)) offsetLat = centerLatLng[0] + 0.1;
      if (isNaN(offsetLng) || !isFinite(offsetLng)) offsetLng = centerLatLng[1] + 0.1;
      
      const lbl = L.marker([offsetLat, offsetLng], { icon: labelIcon, interactive: false });
      lbl.addTo(gridGroup);
    });

    gridGroup.addTo(map);
    gridLayerRef.current = gridGroup;
  };

  // Handle grid option and flight context updates
  useEffect(() => {
    if (mapRef.current) {
      drawGrid(mapRef.current);
    }
  }, [selectedFlightId, showGrid, flights]);

  // Run dynamic weather move animation and pulsing radius effects
  useEffect(() => {
    if (!showWeather || !mapRef.current) return;

    let animId: number;
    const updatePositions = () => {
      const elapsed = Date.now() / 1000; // seconds

      weatherLayersRef.current.forEach((circle, i) => {
        const cell = STORM_CELLS[i];
        if (cell && circle) {
          // Slow dynamic movement paths (orbits or Lissajous-style waveforms)
          const currLat = cell.lat + Math.sin(elapsed * cell.speedLat) * cell.rangeLat;
          const currLng = cell.lng + Math.cos(elapsed * cell.speedLng) * cell.rangeLng;
          circle.setLatLng([currLat, currLng]);

          // Pulsating storm cores radar emission intensity simulation
          const pulseRadius = cell.r * (1 + 0.04 * Math.sin(elapsed * 2.5 + i));
          circle.setRadius(pulseRadius);
        }
      });

      animId = requestAnimationFrame(updatePositions);
    };

    animId = requestAnimationFrame(updatePositions);

    return () => {
      if (animId) {
        cancelAnimationFrame(animId);
      }
    };
  }, [showWeather]);

  // Dynamic draw airports with reactive hub statuses
  const drawAirports = (map: L.Map) => {
    // Clear old airport markers first to prevent stacking
    (Object.values(airportMarkersRef.current) as L.Marker[]).forEach(m => m.remove());
    airportMarkersRef.current = {};

    Object.entries(REAL_AIRPORT_COORDS).forEach(([code, coord]) => {
      const divElement = document.createElement('div');
      divElement.className = 'flex items-center justify-center select-none';
      divElement.style.width = '32px';
      divElement.style.height = '32px';

      // Calculate real-time hub status from current flights
      const associated = flights.filter(f => f.origin === code || f.destination === code);
      let statusColor = 'bg-slate-500'; // idle (no associated active flights)
      let statusPing = '';
      let statusLabel = 'IDLE';

      if (associated.length > 0) {
        const hasEmergency = associated.some(f => f.status === 'emergency');
        const hasDelayed = associated.some(f => f.status === 'delayed');
        if (hasEmergency) {
          statusColor = 'bg-rose-500 shadow-[0_0_8px_#f43f5e]';
          statusLabel = 'CRITICAL';
          statusPing = '<span class="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-rose-500 animate-ping opacity-75"></span>';
        } else if (hasDelayed || associated.length >= 3) {
          statusColor = 'bg-amber-500 shadow-[0_0_8px_#f59e0b]';
          statusLabel = 'CONGESTED';
          statusPing = '<span class="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse"></span>';
        } else {
          statusColor = 'bg-emerald-500 shadow-[0_0_8px_#10b981]';
          statusLabel = 'ACTIVE';
          statusPing = '<span class="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-500 animate-pulse opacity-50"></span>';
        }
      }

      const themeClasses = tileMode === 'light'
        ? 'bg-white border text-xs border-slate-300 text-slate-800'
        : 'bg-[#0c1830] border border-cyan-500/60 text-cyan-300';

      divElement.innerHTML = `
        <div class="h-6.5 w-6.5 rounded-md font-mono text-[9px] font-extrabold flex items-center justify-center shadow-lg transition hover:scale-110 active:scale-95 cursor-pointer relative ${themeClasses}" title="${code} Hub Status: ${statusLabel} (${associated.length} live tracks)">
          ${code}
          ${statusPing}
          <span class="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#070b13] ${statusColor}"></span>
        </div>
      `;

      const customIcon = L.divIcon({
        html: divElement,
        className: 'custom-leaflet-airport-icon',
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      const mk = L.marker([coord.lat, coord.lng], { icon: customIcon });
      
      // Select flight or log on airport hub interaction
      mk.on('click', () => {
        onAppendLog(`🎯 HUB INTERCEPT: Querying traffic status at ${code} Airport Hub... Current Status: ${statusLabel} with ${associated.length} flight tracks mapped.`);
        // Find first flight associated with this hub and select it
        if (associated.length > 0) {
          const firstFlight = associated[0];
          onSelectFlight(firstFlight.id);
        }
      });

      mk.addTo(map);
      airportMarkersRef.current[code] = mk;
    });
  };

  // Synchronize Airport Hub markers status when flights or style mode changes
  useEffect(() => {
    const map = mapRef.current;
    if (map) {
      drawAirports(map);
    }
  }, [flights, tileMode]);

  // Sync Moving Flights dynamics & active styling
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Track active flight IDs to clean up stale flights (departed flights, etc.)
    const currentFlightIds = new Set(flights.map(f => f.id));

    // Clear stale flight markers
    Object.keys(markersRef.current).forEach(id => {
      if (!currentFlightIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });

    // Plot/update active flight markers
    flights.forEach(flight => {
      const gPos = getGeographicFlightPosition(flight);
      const isSelected = flight.id === selectedFlightId;
      const isEmergency = flight.status === 'emergency';
      const heading = flight.heading || 0;

      // Define visual indicator elements with direct HTML
      const divWrapper = document.createElement('div');
      divWrapper.className = 'flex items-center justify-center relative select-none';
      divWrapper.style.width = '42px';
      divWrapper.style.height = '42px';

      const labelThemeClasses = tileMode === 'light'
        ? 'bg-white border-slate-300 text-slate-800'
        : 'bg-[#090d16]/95 border-slate-800 text-slate-300';

      // HTML custom plane shape
      divWrapper.innerHTML = `
        ${isSelected ? '<span class="absolute animate-ping h-8 w-8 rounded-full bg-cyan-400 opacity-25"></span>' : ''}
        <div class="h-8 w-8 rounded-full flex items-center justify-center shadow-md border backdrop-blur-xs transition duration-200 ${
          isSelected
            ? 'bg-cyan-500 text-black font-extrabold border-cyan-300'
            : isEmergency
            ? 'bg-red-950 border-red-500 text-red-400 animate-pulse'
            : tileMode === 'light'
            ? 'bg-white border-slate-300 text-emerald-600 hover:border-emerald-500'
            : 'bg-[#0b1328]/90 border-emerald-600 text-emerald-400 hover:border-cyan-400'
        }">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="transition-transform duration-200" style="transform: rotate(${heading - 45}deg)">
            <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3.5c-.5-.5-2.5 0-4 1.5L13.5 8.5 5.3 6.7c-.9-.2-1.6.1-2 .5-.3.4-.4 1.1-.3 1.7l3 4.4L2 17.5V19l5.1-1.5 5.1 5.1h1.5l-1.5-4.1 4.4 3c.6.1 1.3 0 1.7-.3.4-.4.7-1.1.5-2z"/>
          </svg>
        </div>
        <div class="absolute -bottom-2 border rounded px-1.5 text-[8.5px] font-mono font-bold tracking-tight whitespace-nowrap shadow ${labelThemeClasses}">
          ${flight.callsign}
        </div>
      `;

      const customIcon = L.divIcon({
        html: divWrapper,
        className: 'custom-leaflet-flight-icon',
        iconSize: [42, 42],
        iconAnchor: [21, 21]
      });

      if (markersRef.current[flight.id]) {
        // Update existing marker
        const mk = markersRef.current[flight.id];
        mk.setLatLng([gPos.lat, gPos.lng]);
        mk.setIcon(customIcon);
      } else {
        // Create new marker
        const mk = L.marker([gPos.lat, gPos.lng], { icon: customIcon });
        
        // Marker events
        mk.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectFlight(flight.id);
          onAppendLog(`🎯 TARGET ACQUISITION: Locked tracker telemetry on flight ${flight.callsign} at coordinate [Lat: ${gPos.lat.toFixed(4)}, Lng: ${gPos.lng.toFixed(4)}].`);
        });

        mk.addTo(map);
        markersRef.current[flight.id] = mk;
      }
    });

  }, [flights, selectedFlightId, tileMode]);

  // Sync Geodesic Flight Paths for selected flight
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Reset previous trail polylines
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    const selectedFlight = flights.find(f => f.id === selectedFlightId);
    if (!selectedFlight) return;

    const geoPath = getGeographicFlightPath(selectedFlight);
    const coordinates = geoPath
      .map(c => [c.lat, c.lng] as [number, number])
      .filter(c => !isNaN(c[0]) && !isNaN(c[1]) && isFinite(c[0]) && isFinite(c[1]));

    const isEmergency = selectedFlight.status === 'emergency';

    const defaultColor = isEmergency ? '#ef4444' : '#22d3ee';
    const hoverColor = isEmergency ? '#f87171' : '#67e8f9';

    const pl = L.polyline(coordinates, {
      color: defaultColor,
      weight: 3.0,
      opacity: 0.85,
      dashArray: isEmergency ? '5, 5' : undefined,
      interactive: true,
    });

    // Configure clean Leaflet custom-bound tooltip with dynamic positioning and styles
    pl.bindTooltip("", {
      sticky: true,
      direction: 'top',
      className: 'custom-trajectory-tooltip',
      opacity: 1.0,
    });

    pl.on('mouseover', () => {
      pl.setStyle({
        weight: 5.5,
        color: hoverColor,
        opacity: 0.95
      });
      onAppendLog(`🛰️ TRAJECTORY RADAR: Intercepted active radar hover vector for flight ${selectedFlight.callsign}. Computing waypoint projections...`);
    });

    pl.on('mouseout', () => {
      pl.setStyle({
        weight: 3.0,
        color: defaultColor,
        opacity: 0.85
      });
    });

    pl.on('mousemove', (e: L.LeafletMouseEvent) => {
      const latlng = e.latlng;
      if (!latlng) return;

      // Find shortest distance point along the geographic curve
      let minIndex = 0;
      let minDistance = Infinity;
      for (let i = 0; i < coordinates.length; i++) {
        const coord = coordinates[i];
        const dist = Math.sqrt(
          Math.pow(coord[0] - latlng.lat, 2) + Math.pow(coord[1] - latlng.lng, 2)
        );
        if (dist < minDistance) {
          minDistance = dist;
          minIndex = i;
        }
      }

      const t = minIndex / (coordinates.length - 1);

      // Model progressive climb/descent profile
      let pointAlt = selectedFlight.altitude;
      if (t < 0.20) {
        pointAlt = Math.round(selectedFlight.altitude * (t / 0.20));
      } else if (t > 0.80) {
        pointAlt = Math.round(selectedFlight.altitude * ((1 - t) / 0.20));
      } else {
        const altFluctuation = Math.sin(minIndex * 1.5) * 120;
        pointAlt = Math.round(selectedFlight.altitude + altFluctuation);
      }
      pointAlt = Math.max(1200, pointAlt);
      if (t === 0 || t === 1) pointAlt = 0;

      // Model responsive speed progression
      let pointSpeed = selectedFlight.speed;
      if (t < 0.15) {
        pointSpeed = Math.round(150 + (selectedFlight.speed - 150) * (t / 0.15));
      } else if (t > 0.85) {
        pointSpeed = Math.round(140 + (selectedFlight.speed - 140) * ((1 - t) / 0.15));
      } else {
        const speedFluctuation = Math.cos(minIndex * 1.2) * 8;
        pointSpeed = Math.round(selectedFlight.speed + speedFluctuation);
      }

      // Convert departure/arrival formats ("HH:MM" -> minutes) and calculate ETA at point
      const toMinutes = (timeStr: string) => {
        if (!timeStr) return 0;
        const s = timeStr.split(':');
        const h = parseInt(s[0], 10) || 0;
        const m = parseInt(s[1], 10) || 0;
        return h * 60 + m;
      };

      const fromMinutes = (totalMins: number) => {
        const norm = (totalMins + 1440) % 1440;
        const h = Math.floor(norm / 60);
        const m = Math.floor(norm % 60);
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      };

      const depMins = toMinutes(selectedFlight.departureTime);
      const arrMins = toMinutes(selectedFlight.arrivalTime);
      let duration = arrMins - depMins;
      if (duration <= 0) {
        duration += 1440; // overnight flights helper
      }

      const waypointMins = depMins + duration * t;
      const remainingMins = duration * (1 - t);

      const waypointFormatted = fromMinutes(waypointMins);
      const remHours = Math.floor(remainingMins / 60);
      const remMinsStr = Math.round(remainingMins % 60);
      const remainingLabelStr = remHours > 0
        ? `${remHours}h ${remMinsStr}m`
        : `${remMinsStr}m`;

      const tooltipContent = `
        <div style="font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace; font-size: 10px; width: 230px; background-color: rgba(9, 14, 26, 0.96); border: 1px solid ${isEmergency ? 'rgba(239, 68, 68, 0.8)' : 'rgba(34, 211, 238, 0.7)'}; border-radius: 6px; padding: 10px; color: #f8fafc; box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.55); line-height: 1.5; pointer-events: none; z-index: 10000;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(34, 211, 238, 0.25); padding-bottom: 6px; margin-bottom: 6px;">
            <div style="font-weight: 800; color: ${isEmergency ? '#ef4444' : '#22d3ee'}; letter-spacing: 0.05em; font-size: 11px;">
              ✈️ ${selectedFlight.callsign} TRAJECTORY
            </div>
            <div style="font-size: 9px; color: #94a3b8; font-weight: 700; text-align: right; margin-left: auto;">
              WAYPOINT ${(t * 100).toFixed(0)}%
            </div>
          </div>
          
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="color: #94a3b8; text-align: left; padding: 2px 0;">ALTITUDE</td>
              <td style="color: #10b981; font-weight: 800; text-align: right; padding: 2px 0;">${pointAlt.toLocaleString()} FT</td>
            </tr>
            <tr>
              <td style="color: #94a3b8; text-align: left; padding: 2px 0;">GROUND SPEED</td>
              <td style="color: #f59e0b; font-weight: 800; text-align: right; padding: 2px 0;">${pointSpeed} KTS</td>
            </tr>
            <tr>
              <td style="color: #94a3b8; text-align: left; padding: 2px 0;">WAYPOINT ETA</td>
              <td style="color: #06b6d4; font-weight: 800; text-align: right; padding: 2px 0;">${waypointFormatted} UTC</td>
            </tr>
            <tr>
              <td style="color: #94a3b8; text-align: left; padding: 2px 0;">TIME TO DEST</td>
              <td style="color: #f43f5e; font-weight: 800; text-align: right; padding: 2px 0;">${remainingLabelStr}</td>
            </tr>
          </table>

          <div style="border-top: 1px solid rgba(51, 65, 85, 0.5); margin-top: 8px; padding-top: 4px; font-size: 8px; color: #64748b; text-align: center; font-style: italic;">
            ✦ Trajectory Vector Scan Projections
          </div>
        </div>
      `;

      pl.setTooltipContent(tooltipContent);
    });

    pl.addTo(map);
    polylineRef.current = pl;

    // Fly camera view gracefully to focus on selected flight position
    const curPos = getGeographicFlightPosition(selectedFlight);
    map.flyTo([curPos.lat, curPos.lng], Math.max(map.getZoom(), 4.5), {
      animate: true,
      duration: 1.2
    });

  }, [selectedFlightId]);

  return (
    <div className="w-full h-full relative" style={{ minHeight: '350px' }}>
      {/* Real-world Leaflet DOM render node */}
      <div 
        ref={mapContainerRef} 
        className="w-full h-full rounded border relative z-10 bg-[#070b13] border-cyan-950/40"
        style={{ width: '100%', height: '100%', outline: 'none' }}
      />

      {/* Styled Floating Custom Layout Controller inside map */}
      <div className="absolute top-2.5 right-2.5 pointer-events-auto flex items-center gap-1.5 z-[1000] border p-1.5 rounded-lg shadow-2xl backdrop-blur-md bg-[#090e1a]/95 border-slate-800/90 text-slate-300">
        {/* Toggle coordinate grid lines */}
        <button
          type="button"
          onClick={() => {
            setShowGrid(!showGrid);
            onAppendLog(`🛰️ DISPLAY: Auto-scaling geographical radar grid overlaps toggled ${!showGrid ? 'H-SCALE ACTIVE' : 'MUTED'}.`);
          }}
          className={`flex items-center gap-1 px-2.5 py-1 rounded transition text-[9px] font-mono font-bold uppercase cursor-pointer ${
            showGrid
              ? 'bg-cyan-950/80 text-cyan-400 border border-cyan-800/40'
              : 'text-slate-500 hover:text-slate-300'
          }`}
          title="Toggle responsive latitude/longitude grid and concentric circles"
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Grid: {showGrid ? 'ON' : 'OFF'}</span>
        </button>

        <div className="h-4 w-[1px] bg-slate-700/50" />

        <button
          type="button"
          onClick={() => {
            setTileMode('satellite');
            onAppendLog("🗺️ TILE SYS: Loaded high-definition Earth satellite imagery layer.");
          }}
          className={`flex items-center gap-1 px-2.5 py-1 rounded transition text-[9px] font-mono font-bold uppercase cursor-pointer ${
            tileMode === 'satellite'
              ? 'bg-cyan-950/80 text-cyan-400 border border-cyan-800/40'
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          <Globe className="h-3.5 w-3.5 text-blue-400" />
          <span>Satellite</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTileMode('dark');
            onAppendLog("🗺️ TILE SYS: Loaded Vector Dark Matter background cartography layer.");
          }}
          className={`flex items-center gap-1 px-2.5 py-1 rounded transition text-[9px] font-mono font-bold uppercase cursor-pointer ${
            tileMode === 'dark'
              ? 'bg-cyan-950/80 text-cyan-400 border border-cyan-800/40'
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          <Layers className="h-3.5 w-3.5 text-indigo-400" />
          <span>Dark Sci-Fi</span>
        </button>
      </div>

      {/* Map Interactive Overlay HUD indicators */}
      <div className="absolute top-2.5 left-2.5 pointer-events-none flex flex-col gap-1.5 border p-2.5 rounded-lg font-mono text-[9px] text-slate-400 shadow-xl backdrop-blur-sm z-[1000] bg-[#090e1a]/95 border-slate-800/80">
        <span className="font-extrabold text-cyan-500 uppercase tracking-widest flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 animate-pulse"></span>
          Geographical Tracker (FREE)
        </span>
        <span className="text-[8px] text-emerald-600 flex items-center gap-1">
          <Info className="h-3 w-3" />
          Active: 100% Free Open-Source Map Engine
        </span>
        <span>Overlays: {showWeather ? 'WEATHER CIRCLES ACTIVE' : 'NONE'}</span>
      </div>

      {/* 🧭 FLOATING COMPASS ROSE OVERLAY */}
      <div className="absolute bottom-4 right-4 pointer-events-auto flex flex-col items-center gap-1.5 border p-2.5 rounded-lg shadow-2xl backdrop-blur-md z-[1000] w-24 bg-[#090e1a]/95 border-slate-800/80 text-slate-300">
        <span className="text-[7.5px] font-mono tracking-widest text-slate-500 font-bold uppercase">Compass HUD</span>
        
        <div className="relative h-14 w-14 flex items-center justify-center">
          {/* Compass rose outer dial ticks */}
          <svg className="absolute h-full w-full animate-[spin_40s_linear_infinite]" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1" className="text-slate-400/30" />
            <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2, 4" className="text-cyan-500/20" />
            
            {/* Cardinals text */}
            <text x="50" y="15" textAnchor="middle" fontSize="10" className="fill-red-500 font-mono font-black">N</text>
            <text x="85" y="54" textAnchor="middle" fontSize="9" className="fill-slate-400 font-mono font-bold" transform="rotate(90, 50, 50)">E</text>
            <text x="50" y="91" textAnchor="middle" fontSize="9" className="fill-slate-400 font-mono font-bold" transform="rotate(180, 50, 50)">S</text>
            <text x="15" y="54" textAnchor="middle" fontSize="9" className="fill-slate-400 font-mono font-bold" transform="rotate(270, 50, 50)">W</text>
          </svg>

          {/* Compass needle pointer */}
          <div 
            className="absolute transition-transform duration-500 ease-out"
            style={{ 
              transform: `rotate(${selectedFlightId ? (flights.find(f => f.id === selectedFlightId)?.heading || 0) : (Date.now() / 80) % 360}deg)` 
            }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L16 12L12 9L8 12L12 2Z" fill="#ef4444" />
              <path d="M12 22L16 12L12 15L8 12L12 22Z" fill="#64748b" />
              <circle cx="12" cy="12" r="1.5" fill="#f8fafc" />
            </svg>
          </div>
        </div>

        {/* Dynamic headings data display */}
        <div className="flex flex-col items-center">
          <span className="text-[9px] font-mono font-black text-cyan-600">
            {selectedFlightId ? `${(flights.find(f => f.id === selectedFlightId)?.heading || 0).toFixed(0)}°` : 'SCANNING'}
          </span>
          <span className="text-[7.5px] font-mono text-slate-500 uppercase tracking-tight font-bold">
            {selectedFlightId ? (flights.find(f => f.id === selectedFlightId)?.callsign) : 'AUTO-VECTOR'}
          </span>
        </div>
      </div>

      {/* ⚠️ FLASHING WEATHER ALERT HUD PANEL */}
      {showWeather && (
        <div className="absolute bottom-20 left-2.5 pointer-events-auto flex items-start gap-2 bg-red-950/90 border border-red-500/80 p-2.5 rounded-md font-mono text-[9px] text-slate-300 shadow-2xl backdrop-blur-md z-[1000] max-w-[280px] sm:max-w-xs animate-pulse">
          <div className="flex items-center justify-center h-4 w-4 rounded bg-red-600 text-black animate-ping absolute -top-1 -right-1 shrink-0 opacity-75" />
          <div className="flex items-center justify-center h-4 w-4 rounded bg-red-600 text-black shrink-0 font-bold">
            ⚠️
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-extrabold text-red-400 uppercase tracking-wider">
              METEOROLOGICAL STROBE WARNING
            </span>
            <p className="text-[8.5px] leading-tight text-slate-300">
              Active cyclonic cells of <span className="text-amber-400 font-bold">Storm Alice</span> and <span className="text-purple-400 font-bold">Typhoon Mawar</span> are currently drifting eastward. Wind speed peak outputs reach <span className="text-red-400 font-bold">88 KTS</span>.
            </p>
            <div className="flex items-center gap-1.5 mt-0.5 text-[8px] text-red-300/90">
              <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
              <span>Status: Active Drift Vector Tracking</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
