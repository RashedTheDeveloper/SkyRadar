import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Plane,
  Search,
  Compass,
  Radio,
  SlidersHorizontal,
  Play,
  Pause,
  Plus,
  RefreshCw,
  AlertTriangle,
  Globe,
  Activity,
  Clock,
  ArrowRightLeft,
  X,
  PlusCircle,
  HelpCircle,
  Heart,
  Terminal,
  Database,
  Cloud,
  Ruler,
  Layers,
  Sun,
  Moon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import FreeMapTracker from './components/FreeMapTracker';
import {
  AIRPORTS,
  INITIAL_FLIGHTS,
  AIRLINES,
  AIRCRAFTS,
  generateArcPath,
  getFlightPosition,
  type Flight,
  type Airport
} from './data/flights';

export const REAL_AIRPORT_COORDS: Record<string, { lat: number; lng: number }> = {
  JFK: { lat: 40.6413, lng: -73.7781 },
  LAX: { lat: 33.9416, lng: -118.4085 },
  LHR: { lat: 51.4700, lng: -0.4543 },
  CDG: { lat: 49.0097, lng: 2.5479 },
  DXB: { lat: 25.2532, lng: 55.3657 },
  HND: { lat: 35.5494, lng: 139.7798 },
  SIN: { lat: 1.3644, lng: 103.9915 },
  SYD: { lat: -33.9461, lng: 151.1772 },
  GRU: { lat: -23.4356, lng: -46.4731 },
  CPT: { lat: -33.9715, lng: 18.6021 },
};

export function getGeographicFlightPosition(flight: Flight): { lat: number; lng: number } {
  if (!flight) return { lat: 25.0, lng: -15.0 };
  const startGeo = (flight.origin && REAL_AIRPORT_COORDS[flight.origin]) || { lat: 34.0, lng: -118.0 };
  const endGeo = (flight.destination && REAL_AIRPORT_COORDS[flight.destination]) || { lat: 34.0, lng: -118.0 };
  
  let progress = flight.progress;
  if (typeof progress !== 'number' || isNaN(progress)) {
    progress = 0;
  }
  const t = Math.max(0, Math.min(1, progress / 100));
  
  // Calculate relative bezier interpolation in Lat/Lng space
  const midLat = (startGeo.lat + endGeo.lat) / 2;
  const midLng = (startGeo.lng + endGeo.lng) / 2;
  const dLat = endGeo.lat - startGeo.lat;
  const dLng = endGeo.lng - startGeo.lng;
  const dist = Math.sqrt(dLat * dLat + dLng * dLng);
  const offset = Math.min(dist * 0.12, 10);
  
  let cx = midLat;
  let cy = midLng;
  if (dist > 0 && !isNaN(dist) && isFinite(dist)) {
    cx = midLat - (dLng / dist) * offset;
    cy = midLng + (dLat / dist) * offset;
  }
  
  let lat = (1 - t) * (1 - t) * startGeo.lat + 2 * (1 - t) * t * cx + t * t * endGeo.lat;
  let lng = (1 - t) * (1 - t) * startGeo.lng + 2 * (1 - t) * t * cy + t * t * endGeo.lng;
  
  if (isNaN(lat) || !isFinite(lat)) lat = 25.0;
  if (isNaN(lng) || !isFinite(lng)) lng = -15.0;
  
  return { lat, lng };
}

export function getGeographicFlightPath(flight: Flight): { lat: number; lng: number }[] {
  if (!flight) return [];
  const startGeo = (flight.origin && REAL_AIRPORT_COORDS[flight.origin]) || { lat: 34.0, lng: -118.0 };
  const endGeo = (flight.destination && REAL_AIRPORT_COORDS[flight.destination]) || { lat: 34.0, lng: -118.0 };
  
  const midLat = (startGeo.lat + endGeo.lat) / 1.7;
  const midLng = (startGeo.lng + endGeo.lng) / 1.7;
  const dLat = endGeo.lat - startGeo.lat;
  const dLng = endGeo.lng - startGeo.lng;
  const dist = Math.sqrt(dLat * dLat + dLng * dLng);
  const offset = Math.min(dist * 0.12, 10);
  
  let cx = midLat;
  let cy = midLng;
  if (dist > 0 && !isNaN(dist) && isFinite(dist)) {
    cx = midLat - (dLng / dist) * offset;
    cy = midLng + (dLat / dist) * offset;
  }
  
  const steps = 18;
  const path: { lat: number; lng: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let lat = (1 - t) * (1 - t) * startGeo.lat + 2 * (1 - t) * t * cx + t * t * endGeo.lat;
    let lng = (1 - t) * (1 - t) * startGeo.lng + 2 * (1 - t) * t * cy + t * t * endGeo.lng;
    
    if (isNaN(lat) || !isFinite(lat)) lat = 25.0;
    if (isNaN(lng) || !isFinite(lng)) lng = -15.0;
    
    path.push({ lat, lng });
  }
  return path;
}

const WEATHER_SYSTEMS = [
  { id: 'w-1', name: 'Storm Cell Alice', x: 380, y: 130, r: 85, gradientId: 'weather-storm', text: 'CAT II TURBULENCE', windSpeed: '42 kts (ENE)', visibility: '1.2 NM', severity: 'SEVERE', trend: 'Expanding' },
  { id: 'w-2', name: 'Scattered Storm Cells', x: 220, y: 170, r: 55, gradientId: 'weather-rain', text: 'LIGHT RAIN', windSpeed: '18 kts (SW)', visibility: '4.5 NM', severity: 'MODERATE', trend: 'Dissipating' },
  { id: 'w-3', name: 'Typhoon Mawar', x: 840, y: 225, r: 110, gradientId: 'weather-typhoon', text: 'TYPHOON CELL', windSpeed: '88 kts (NW)', visibility: '0.1 NM', severity: 'EXTREME', trend: 'Intensifying' },
  { id: 'w-4', name: 'Frontal Rain Squall', x: 450, y: 390, r: 75, gradientId: 'weather-tstorm', text: 'THUNDERSTORM', windSpeed: '35 kts (S)', visibility: '2.0 NM', severity: 'NEARING HURRICANE', trend: 'Slow-Moving' }
];

/**
 * Hook to synth a short, soft, distinctive 'ping' sound using Web Audio API
 */
function useWeatherOverlayAudio() {
  const playPing = useCallback(() => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const audioCtx = new AudioContextClass();
      
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      oscillator.type = 'sine';
      // Distinctive bright high-pitched radar ping sweep
      oscillator.frequency.setValueAtTime(1200, audioCtx.currentTime); // 1200 Hz
      oscillator.frequency.exponentialRampToValueAtTime(450, audioCtx.currentTime + 0.3); // drop pitch sweep
      
      gainNode.gain.setValueAtTime(0.06, audioCtx.currentTime); // gentle warning volume
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.3); // rapid sound decay
      
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.3);
    } catch (e) {
      console.warn("Audio Context playback prevented or not initialized yet:", e);
    }
  }, []);

  return { playPing };
}

export default function App() {
  // Flight and Interactive States
  const [flights, setFlights] = useState<Flight[]>(INITIAL_FLIGHTS);
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>('f-1');

  // Get current selected flight
  const selectedFlight = useMemo(() => {
    return flights.find(f => f.id === selectedFlightId) || null;
  }, [flights, selectedFlightId]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'watchlist' | 'active' | 'alerts'>('all');
  const [watchlist, setWatchlist] = useState<Set<string>>(new Set(['f-1', 'f-3']));
  const [carrierFilter, setCarrierFilter] = useState<string>('all');
  const [mobileTab, setMobileTab] = useState<'map' | 'targets' | 'telemetry'>('map');
  const [mapMode, setMapMode] = useState<'radar' | 'free'>('free');
  const [showWeather, setShowWeather] = useState(true);
  const [hoveredWeatherId, setHoveredWeatherId] = useState<string | null>(null);
  
  // Audio Feedback Hook for Severe weather system hovers
  const { playPing } = useWeatherOverlayAudio();

  // Zoom & Pan states for SVG viewBox
  const [zoom, setZoom] = useState(1.0);
  const [viewBoxCenter, setViewBoxCenter] = useState({ x: 500, y: 250 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0 });
  const panCenterStart = useRef({ x: 500, y: 250 });
  const svgRef = useRef<SVGSVGElement>(null);

  // Cinematic autofocus camera target
  const [cameraTarget, setCameraTarget] = useState<{ x: number; y: number; zoom: number } | null>(null);

  // Distance Tool states
  const [isDistanceToolActive, setIsDistanceToolActive] = useState(false);
  const [distanceStart, setDistanceStart] = useState<{ x: number; y: number } | null>(null);
  const [distanceCurrent, setDistanceCurrent] = useState<{ x: number; y: number } | null>(null);
  const [distanceEnd, setDistanceEnd] = useState<{ x: number; y: number } | null>(null);

  const getSvgCoords = useCallback((clientX: number, clientY: number) => {
    if (!svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = clientX - rect.left;
    const mouseY = clientY - rect.top;
    
    const currentWidth = 1000 / zoom;
    const currentHeight = 500 / zoom;
    const currentX = viewBoxCenter.x - currentWidth / 2;
    const currentY = viewBoxCenter.y - currentHeight / 2;
    
    const x = currentX + (mouseX / rect.width) * currentWidth;
    const y = currentY + (mouseY / rect.height) * currentHeight;
    return { x, y };
  }, [zoom, viewBoxCenter]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      setCameraTarget(null); // Cancel tracking target on manual zoom

      const zoomSpeed = 1.15;
      let newZoom = zoom;
      if (e.deltaY < 0) {
        // Zoom in
        newZoom = Math.min(newZoom * zoomSpeed, 5.0);
      } else {
        // Zoom out
        newZoom = Math.max(newZoom / zoomSpeed, 1.0);
      }

      if (newZoom === zoom) return;

      // Reset central offset if zoomed out to 1.0
      if (newZoom <= 1.001) {
        setZoom(1.0);
        setViewBoxCenter({ x: 500, y: 250 });
        return;
      }

      const rect = svgEl.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Current parameters
      const currentWidth = 1000 / zoom;
      const currentHeight = 500 / zoom;
      const currentX = viewBoxCenter.x - currentWidth / 2;
      const currentY = viewBoxCenter.y - currentHeight / 2;

      // Cursor in SVG user coordinates
      const svgMouseX = currentX + (mouseX / rect.width) * currentWidth;
      const svgMouseY = currentY + (mouseY / rect.height) * currentHeight;

      // New parameters
      const newWidth = 1000 / newZoom;
      const newHeight = 500 / newZoom;

      // Position new center so mouse stays under pointer
      const ratioX = mouseX / rect.width;
      const ratioY = mouseY / rect.height;

      let nextCenterX = svgMouseX + newWidth * (0.5 - ratioX);
      let nextCenterY = svgMouseY + newHeight * (0.5 - ratioY);

      // Keep within bounds
      const minX = newWidth / 2;
      const maxX = 1000 - newWidth / 2;
      const minY = newHeight / 2;
      const maxY = 500 - newHeight / 2;

      nextCenterX = Math.max(minX, Math.min(nextCenterX, maxX));
      nextCenterY = Math.max(minY, Math.min(nextCenterY, maxY));

      setZoom(newZoom);
      setViewBoxCenter({ x: nextCenterX, y: nextCenterY });
    };

    svgEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      svgEl.removeEventListener('wheel', handleWheel);
    };
  }, [zoom, viewBoxCenter]);

  // Handle selected flight changes to set up smooth lock-on
  useEffect(() => {
    if (selectedFlight) {
      const pos = getFlightPosition(selectedFlight);
      setCameraTarget(prev => {
        // Zoom closely to target level (at least 2.2x zoom for high-detail tracking)
        const nextZoom = prev ? prev.zoom : Math.max(zoom, 2.2);
        return { x: pos.x, y: pos.y, zoom: nextZoom };
      });
    }
  }, [selectedFlightId, selectedFlight?.progress]);

  // Smooth lerp camera viewpoint handler for cinema-style slides
  useEffect(() => {
    if (!cameraTarget) return;

    let active = true;
    const lerp = (start: number, end: number, amt: number) => {
      return (1 - amt) * start + amt * end;
    };

    const update = () => {
      if (!active) return;

      setViewBoxCenter(prev => {
        setZoom(z => {
          const dx = cameraTarget.x - prev.x;
          const dy = cameraTarget.y - prev.y;
          const dz = cameraTarget.zoom - z;

          if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05 && Math.abs(dz) < 0.005) {
            return cameraTarget.zoom;
          }

          const nextZ = lerp(z, cameraTarget.zoom, 0.08); // Dampen speed for cinematic feel
          return nextZ;
        });

        const dx = cameraTarget.x - prev.x;
        const dy = cameraTarget.y - prev.y;
        if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) {
          return { x: cameraTarget.x, y: cameraTarget.y };
        }
        return {
          x: lerp(prev.x, cameraTarget.x, 0.08),
          y: lerp(prev.y, cameraTarget.y, 0.08)
        };
      });

      requestAnimationFrame(update);
    };

    requestAnimationFrame(update);
    return () => {
      active = false;
    };
  }, [cameraTarget]);
  
  // Real-time Simulation Engine control
  const [isPlaying, setIsPlaying] = useState(true);
  const [updateSpeed, setUpdateSpeed] = useState<'slow' | 'normal' | 'warp'>('normal');
  const [isInjecting, setIsInjecting] = useState(false);
  
  // Live Simulated WebSocket Logs state
  const [telemetryLogs, setTelemetryLogs] = useState<string[]>([
    `[SYS] WebSocket established with stream endpoint. Ready...`,
    `[SYS] Subscribed to ADS-B 1090MHz transponder feed...`,
    `[SYS] Initialized tracking matrix: 7 aerial targets locked.`
  ]);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // New Flight Injector Form State
  const [newFlight, setNewFlight] = useState({
    callsign: 'UAL480',
    airline: 'United Airlines',
    airlineCode: 'UAL',
    aircraft: 'Boeing 787-10 Dreamliner',
    origin: 'LAX',
    destination: 'SIN',
    squawk: '4452',
    speed: 510,
    altitude: 35000,
  });



  // Compute speed interval in milliseconds
  const intervalTime = useMemo(() => {
    switch (updateSpeed) {
      case 'slow': return 2000;
      case 'warp': return 350;
      case 'normal':
      default: return 1000;
    }
  }, [updateSpeed]);

  // Telemetry real-time scrolling logger logic
  const appendLog = (msg: string) => {
    const timestamp = new Date().toISOString().split('T')[1].substring(0, 8);
    setTelemetryLogs(prev => {
      const updated = [...prev, `[${timestamp}] ${msg}`];
      if (updated.length > 30) {
        return updated.slice(updated.length - 30);
      }
      return updated;
    });
  };

  // Derived Zoom viewBox parameters
  const viewBoxWidth = 1000 / zoom;
  const viewBoxHeight = 500 / zoom;
  const viewBoxX = viewBoxCenter.x - viewBoxWidth / 2;
  const viewBoxY = viewBoxCenter.y - viewBoxHeight / 2;
  const viewBoxValue = `${viewBoxX} ${viewBoxY} ${viewBoxWidth} ${viewBoxHeight}`;

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    setCameraTarget(null); // Cancel automated target tracking when manually panning/dragging
    if (isDistanceToolActive) {
      const coords = getSvgCoords(e.clientX, e.clientY);
      if (!distanceStart || (distanceStart && distanceEnd)) {
        setDistanceStart(coords);
        setDistanceCurrent(coords);
        setDistanceEnd(null);
        appendLog(`📏 DISTANCE TOOL: Placed starting marker at Sector coordinate [X:${Math.round(coords.x)}, Y:${Math.round(coords.y)}]. Select next point on radar to measure.`);
      } else {
        setDistanceEnd(coords);
        setDistanceCurrent(coords);
        const dx = coords.x - distanceStart.x;
        const dy = coords.y - distanceStart.y;
        const distVal = Math.round(Math.sqrt(dx * dx + dy * dy));
        appendLog(`📏 DISTANCE MEASURE: ${distVal} NM from [X:${Math.round(distanceStart.x)}, Y:${Math.round(distanceStart.y)}] to [X:${Math.round(coords.x)}, Y:${Math.round(coords.y)}].`);
      }
      return;
    }

    if (zoom <= 1.0) return;
    setIsPanning(true);
    panStart.current = { x: e.clientX, y: e.clientY };
    panCenterStart.current = { ...viewBoxCenter };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDistanceToolActive) {
      if (distanceStart && !distanceEnd) {
        const coords = getSvgCoords(e.clientX, e.clientY);
        setDistanceCurrent(coords);
      }
      return;
    }

    if (!isPanning || zoom <= 1.0) return;
    const dx = e.clientX - panStart.current.x;
    const dy = e.clientY - panStart.current.y;
    
    if (svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const scaleX = 1000 / rect.width;
      const scaleY = 500 / rect.height;
      
      const svgDx = dx * scaleX;
      const svgDy = dy * scaleY;
      
      const newWidth = 1000 / zoom;
      const newHeight = 500 / zoom;
      
      let nextCenterX = panCenterStart.current.x - svgDx;
      let nextCenterY = panCenterStart.current.y - svgDy;
      
      const minX = newWidth / 2;
      const maxX = 1000 - newWidth / 2;
      const minY = newHeight / 2;
      const maxY = 500 - newHeight / 2;
      
      nextCenterX = Math.max(minX, Math.min(nextCenterX, maxX));
      nextCenterY = Math.max(minY, Math.min(nextCenterY, maxY));
      
      setViewBoxCenter({ x: nextCenterX, y: nextCenterY });
    }
  };

  const handleMouseUpOrLeave = () => {
    setIsPanning(false);
  };

  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      setCameraTarget(null); // Cancel automated target tracking when manually panning/dragging
      const touch = e.touches[0];
      if (isDistanceToolActive) {
        const coords = getSvgCoords(touch.clientX, touch.clientY);
        if (!distanceStart || (distanceStart && distanceEnd)) {
          setDistanceStart(coords);
          setDistanceCurrent(coords);
          setDistanceEnd(null);
          appendLog(`📏 DISTANCE TOOL: Placed starting marker at Sector coordinate [X:${Math.round(coords.x)}, Y:${Math.round(coords.y)}]. Select next point on radar to measure.`);
        } else {
          setDistanceEnd(coords);
          setDistanceCurrent(coords);
          const dx = coords.x - distanceStart.x;
          const dy = coords.y - distanceStart.y;
          const distVal = Math.round(Math.sqrt(dx * dx + dy * dy));
          appendLog(`📏 DISTANCE MEASURE: ${distVal} NM from [X:${Math.round(distanceStart.x)}, Y:${Math.round(distanceStart.y)}] to [X:${Math.round(coords.x)}, Y:${Math.round(coords.y)}].`);
        }
        return;
      }

      if (zoom <= 1.0) return;
      setIsPanning(true);
      panStart.current = { x: touch.clientX, y: touch.clientY };
      panCenterStart.current = { ...viewBoxCenter };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (isDistanceToolActive) {
        if (distanceStart && !distanceEnd) {
          const coords = getSvgCoords(touch.clientX, touch.clientY);
          setDistanceCurrent(coords);
        }
        return;
      }

      if (!isPanning || zoom <= 1.0) return;
      const dx = touch.clientX - panStart.current.x;
      const dy = touch.clientY - panStart.current.y;
      
      if (svgRef.current) {
        const rect = svgRef.current.getBoundingClientRect();
        const scaleX = 1000 / rect.width;
        const scaleY = 500 / rect.height;
        
        const svgDx = dx * scaleX;
        const svgDy = dy * scaleY;
        
        const newWidth = 1000 / zoom;
        const newHeight = 500 / zoom;
        
        let nextCenterX = panCenterStart.current.x - svgDx;
        let nextCenterY = panCenterStart.current.y - svgDy;
        
        const minX = newWidth / 2;
        const maxX = 1000 - newWidth / 2;
        const minY = newHeight / 2;
        const maxY = 500 - newHeight / 2;
        
        nextCenterX = Math.max(minX, Math.min(nextCenterX, maxX));
        nextCenterY = Math.max(minY, Math.min(nextCenterY, maxY));
        
        setViewBoxCenter({ x: nextCenterX, y: nextCenterY });
      }
    }
  };

  // Scroll live console logs on update
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [telemetryLogs]);

  // Simulation loop
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    
    if (isPlaying) {
      timer = setInterval(() => {
        setFlights(prevFlights => {
          // Progress speed modifier based on update scale setting
          const speedStep = updateSpeed === 'warp' ? 1.5 : updateSpeed === 'slow' ? 0.2 : 0.6;
          
          return prevFlights.map(flight => {
            // Update individual progress and loop safely
            let nextProgress = parseFloat((flight.progress + speedStep).toFixed(2));
            let origin = flight.origin;
            let destination = flight.destination;
            let originCity = flight.originCity;
            let destinationCity = flight.destinationCity;
            let routePoints = flight.routePoints;
            let status = flight.status;
            let altitude = flight.altitude;
            let speed = flight.speed;
            let heading = flight.heading;
            let squawk = flight.squawk;

            if (nextProgress >= 100) {
              // Swap direction to simulate return scheduled flights
              nextProgress = 0;
              origin = flight.destination;
              destination = flight.origin;
              originCity = flight.destinationCity;
              destinationCity = flight.originCity;
              
              const aFrom = AIRPORTS[origin];
              const aTo = AIRPORTS[destination];
              if (aFrom && aTo) {
                routePoints = generateArcPath(aFrom.x, aFrom.y, aTo.x, aTo.y);
              }
              // Generate fresh randomized transponder squawk for flight leg
              squawk = Math.floor(1000 + Math.random() * 8000).toString();
              
              // Log flight turnaround event
              appendLog(`🔄 TURNAROUND: ${flight.callsign} has arrived at ${flight.destination} and is returning as direct flight.`);
            }

            // Adjust flight status based on progress milestones
            if (flight.status !== 'emergency') {
              if (nextProgress < 12) {
                status = 'climbing';
                // Adjust climbing altitude
                altitude = Math.min(flight.altitude + Math.round(Math.random() * 1200 + 300), 39000);
                speed = Math.min(flight.speed + Math.round(Math.random() * 15 + 5), 520);
              } else if (nextProgress > 85) {
                status = 'descending';
                // Adjust descending values
                altitude = Math.max(flight.altitude - Math.round(Math.random() * 1400 + 400), 1800);
                speed = Math.max(flight.speed - Math.round(Math.random() * 20 + 5), 140);
              } else {
                status = 'en_route';
                // Cruising adjustments with slight normal turbulence variations
                altitude = Math.max(30000, Math.min(41000, flight.altitude + (Math.random() > 0.5 ? 50 : -50)));
                speed = Math.max(440, Math.min(560, flight.speed + (Math.random() > 0.5 ? 2 : -2)));
              }
            } else {
              // Emergency - maintain descend quickly
              altitude = Math.max(4500, flight.altitude - 800);
              speed = Math.max(280, flight.speed - 12);
            }

            // Get heading interpolation
            const { heading: interpolatedHeading } = getFlightPosition({
              ...flight,
              progress: nextProgress,
              routePoints
            });
            heading = interpolatedHeading;

            // Occasional streaming updates logged for selected flight or mock randomness
            if (selectedFlightId === flight.id && Math.random() > 0.6) {
              appendLog(`📡 BEACON: ${flight.callsign} at ${altitude} FT // ${speed} KT // GS Track ${heading}°`);
            }

            return {
              ...flight,
              progress: nextProgress,
              origin,
              destination,
              originCity,
              destinationCity,
              routePoints,
              status,
              altitude,
              speed,
              heading,
              squawk
            };
          });
        });
      }, intervalTime);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isPlaying, intervalTime, updateSpeed, selectedFlightId]);

  // Filter carrier calculations for dropdown listing
  const uniqueCarriers = useMemo(() => {
    const list = new Set<string>();
    flights.forEach(f => list.add(f.airline));
    return Array.from(list);
  }, [flights]);

  // Filter targets based on search query, types, carriers and sidebar states
  const filteredFlights = useMemo(() => {
    return flights.filter(flight => {
      const matchesSearch =
        flight.callsign.toLowerCase().includes(searchQuery.toLowerCase()) ||
        flight.origin.toLowerCase().includes(searchQuery.toLowerCase()) ||
        flight.destination.toLowerCase().includes(searchQuery.toLowerCase()) ||
        flight.originCity.toLowerCase().includes(searchQuery.toLowerCase()) ||
        flight.destinationCity.toLowerCase().includes(searchQuery.toLowerCase()) ||
        flight.airline.toLowerCase().includes(searchQuery.toLowerCase()) ||
        flight.aircraft.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'watchlist' && watchlist.has(flight.id)) ||
        (statusFilter === 'active' && (flight.status === 'en_route' || flight.status === 'climbing' || flight.status === 'descending')) ||
        (statusFilter === 'alerts' && (flight.status === 'emergency' || flight.status === 'delayed'));

      const matchesCarrier = carrierFilter === 'all' || flight.airline === carrierFilter;

      return matchesSearch && matchesStatus && matchesCarrier;
    });
  }, [flights, searchQuery, statusFilter, watchlist, carrierFilter]);

  // High Priority alerting indicators
  const activeEmergencies = useMemo(() => {
    return flights.filter(f => f.status === 'emergency').length;
  }, [flights]);

  // Multi-toggle watchlist status
  const toggleWatchlist = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextSet = new Set(watchlist);
    if (nextSet.has(id)) {
      nextSet.delete(id);
      appendLog(`⚠️ WATCHLIST: Removed tracking watch parameters on ID ${id}`);
    } else {
      nextSet.add(id);
      appendLog(`⭐ WATCHLIST: Added active telemetry priority filter to target ID ${id}`);
    }
    setWatchlist(nextSet);
  };

  // Squawk transponder manual emergency toggle
  const triggerEmergency = (id: string) => {
    setFlights(prev =>
      prev.map(f => {
        if (f.id === id) {
          const isEnStatus = f.status === 'emergency';
          const nextStatus = isEnStatus ? 'en_route' : 'emergency';
          const nextSquawk = isEnStatus ? '3312' : '7700'; // Standard aviation emergency transponder squawk code
          
          appendLog(
            isEnStatus
              ? `✅ RESOLVED: Emergency squawk reset on target flight ${f.callsign}. Squawk code fallback.`
              : `🚨 HAZARD RED ALERT: Emergency declared on flight ${f.callsign}! Radio Squawk 7700 transmitted.`
          );
          
          return {
            ...f,
            status: nextStatus as any,
            squawk: nextSquawk,
            altitude: isEnStatus ? f.altitude : Math.min(f.altitude, 15000), 
          };
        }
        return f;
      })
    );
  };

  // Add a newly structured interactive route to the stream React state
  const handleInjectFlight = (e: React.FormEvent) => {
    e.preventDefault();
    const fromAirport = AIRPORTS[newFlight.origin];
    const toAirport = AIRPORTS[newFlight.destination];

    if (!fromAirport || !toAirport) {
      alert("Invalid Airport code keys.");
      return;
    }

    if (fromAirport.id === toAirport.id) {
       alert("Origin and Destination airports must be different.");
       return;
    }

    const pathPoints = generateArcPath(fromAirport.x, fromAirport.y, toAirport.x, toAirport.y);
    const newId = `f-custom-${Date.now()}`;
    const generatedFlightObj: Flight = {
      id: newId,
      callsign: newFlight.callsign.toUpperCase().trim(),
      airline: newFlight.airline,
      airlineCode: newFlight.airlineCode,
      aircraft: newFlight.aircraft,
      origin: newFlight.origin,
      destination: newFlight.destination,
      originCity: fromAirport.city,
      destinationCity: toAirport.city,
      departureTime: '01:00 PM',
      arrivalTime: '08:30 PM',
      progress: 0,
      altitude: Number(newFlight.altitude),
      speed: Number(newFlight.speed),
      heading: 90,
      squawk: newFlight.squawk,
      status: 'climbing',
      routePoints: pathPoints
    };

    setFlights(prev => [...prev, generatedFlightObj]);
    setSelectedFlightId(newId);
    setIsInjecting(false);
    appendLog(`🚀 TARGET ACQUIRED: Custom injected target flight ${generatedFlightObj.callsign} (${fromAirport.city} ➔ ${toAirport.city}) initialized.`);
  };

  return (
    <div id="flight-dashboard-app" className="flex flex-col h-screen overflow-hidden bg-[#070a13] text-slate-100 font-sans selection:bg-cyan-500 selection:text-black">
      
      {/* 🚨 Emergency Top Banner Alert */}
      {activeEmergencies > 0 && (
        <motion.div
          animate={{ background: ["#991b1b", "#450a0a", "#991b1b"] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="flex items-center justify-between px-4 py-2 text-sm font-semibold text-white tracking-wider border-b border-rose-900 shadow-lg shadow-rose-950/20"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-100"></span>
            </span>
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>CRITICAL ADVISORY: ACTIVE TRANS-SQUAWK 7700 AIRSPACE ENCOUNTER DETECTED</span>
          </div>
          <button
            onClick={() => {
              // Resolve any live emergencies
              setFlights(prev => prev.map(f => f.status === 'emergency' ? { ...f, status: 'en_route', squawk: '1200' } : f));
              appendLog("🧹 SYS ALERT: Force cleared emergency target priorities from air console.");
            }}
            className="text-xs py-1 px-2.5 bg-white/10 hover:bg-white/20 rounded transition text-white border border-white/20 active:scale-95"
          >
            Clear Squawk
          </button>
        </motion.div>
      )}

      {/* 💻 Header */}
      <header id="header-bar" className="flex flex-col md:flex-row md:items-center justify-between px-6 py-4 bg-[#0c1222] border-b border-slate-800/80 shrink-0 gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-tr from-cyan-600 to-cyan-500 rounded-lg shadow-md shadow-cyan-900/30">
            <Plane className="h-6 w-6 text-black transform rotate-45" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white">SkyRadar</h1>
              <span className="text-[10px] font-mono tracking-widest px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800/60 uppercase font-semibold">LIVE RADAR v2.4</span>
            </div>
            <p className="text-xs text-slate-400">Streamed ADS-B Aeronautical Transponder Telemetry Grid</p>
          </div>
        </div>

        {/* 📟 Real-Time Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 lg:gap-4 shrink-0 font-mono text-xs">
          <div className="px-3 py-1.5 bg-[#080d19]/80 border border-slate-800/80 rounded flex flex-col justify-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">LOCK SEC STATUS</span>
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse inline-block"></span>
              <span className="text-emerald-400 font-bold">ONLINE (LIVE)</span>
            </div>
          </div>
          
          <div className="px-3 py-1.5 bg-[#080d19]/80 border border-slate-800/80 rounded flex flex-col justify-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">MONITORED LEGS</span>
            <span className="text-white font-bold pt-0.5 text-sm">{filteredFlights.length} / {flights.length} Target(s)</span>
          </div>

          <div className="px-3 py-1.5 bg-[#080d19]/80 border border-slate-800/80 rounded flex flex-col justify-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">FLOW RATE</span>
            <span className="text-cyan-400 font-bold pt-0.5">{(intervalTime === 350 ? 5.2 : intervalTime === 2000 ? 0.7 : 2.4).toFixed(1)} FPS / WT</span>
          </div>

          <div className="px-3 py-1.5 bg-[#080d19]/80 border border-slate-800/80 rounded flex flex-col justify-center">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">ACTIVE ALERTS</span>
            <span className={`font-bold pt-0.5 ${activeEmergencies > 0 ? 'text-rose-500 animate-pulse' : 'text-slate-400'}`}>
              {activeEmergencies > 0 ? `${activeEmergencies} RED ALERT` : '0 HEARTRATE'}
            </span>
          </div>
        </div>
      </header>

      {/* ⚙️ Simulation Speed & Trigger Controller Strip */}
      <div className="flex flex-wrap items-center justify-between px-6 py-2.5 bg-[#0a0f1d] border-b border-indigo-950/20 text-xs shrink-0 gap-3">
        <div className="flex items-center gap-4">
          
          {/* Play / Pause simulation toggle */}
          <div className="flex items-center gap-1 bg-[#0e1629] border border-slate-800 rounded-lg p-0.5">
            <button
              onClick={() => {
                setIsPlaying(true);
                appendLog("▶️ ENGINE: Resumed airspace simulation and delta metrics loop.");
              }}
              className={`p-1.5 rounded-md transition cursor-pointer ${isPlaying ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400 hover:text-white'}`}
              title="Resume update cycles"
            >
              <Play className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                setIsPlaying(false);
                appendLog("⏸️ ENGINE: Airspace coordinates updates paused. Telemetry frozen.");
              }}
              className={`p-1.5 rounded-md transition cursor-pointer ${!isPlaying ? 'bg-amber-500 text-black font-bold' : 'text-slate-400 hover:text-white'}`}
              title="Pause coordinates update"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          </div>
 
          {/* Rate dial frequency */}
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-mono">FLOW FREQ:</span>
            <div className="flex gap-1 bg-[#0e1629] p-0.5 rounded-lg border border-slate-800">
              {(['slow', 'normal', 'warp'] as const).map(speed => (
                <button
                  key={speed}
                  onClick={() => {
                    setUpdateSpeed(speed);
                    appendLog(`🎚️ SIM SETTING: Frequency stream adjusted to custom profile: ${speed.toUpperCase()}`);
                  }}
                  className={`px-2.5 py-1 rounded transition capitalize text-[10px] font-mono cursor-pointer ${updateSpeed === speed ? 'bg-slate-700 text-white font-semibold' : 'text-slate-500 hover:text-slate-300'}`}
                >
                  {speed === 'slow' ? '2.0s' : speed === 'warp' ? '0.3s' : '1.0s (Std)'}
                </button>
              ))}
            </div>
          </div>
        </div>
 
        {/* Action Widgets */}
        <div className="flex items-center gap-3 flex-wrap">

          {/* Map Engine View Toggle Selectors */}
          <div className="flex items-center gap-1 bg-[#0e1629] border border-slate-800 rounded-lg p-0.5" id="map-mode-toggle">
            <button
              type="button"
              onClick={() => {
                setMapMode('radar');
                appendLog("📟 DISPLAY: Switched to 2D tactical vector radar scanning grid.");
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition text-[10px] font-mono font-bold uppercase cursor-pointer ${
                mapMode === 'radar' 
                  ? 'bg-cyan-950/85 text-cyan-400 border border-cyan-800/30' 
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Tactical Radar</span>
              <span className="sm:hidden">Radar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMapMode('free');
                appendLog("🌍 DISPLAY: Switched to the 100% Free interactive global satellite map tracker.");
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition text-[10px] font-mono font-bold uppercase cursor-pointer ${
                mapMode === 'free' 
                  ? 'bg-cyan-950/85 text-cyan-400 border border-cyan-800/30' 
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden sm:inline font-mono">Real Map (Free)</span>
              <span className="sm:hidden">Free Map</span>
            </button>
          </div>

          <button
            onClick={() => {
              // Trigger random small deviation or custom log
              appendLog(`🌀 CONSOLE: Forcing instant radar sweep calibration across terminal nodes.`);
            }}
            className="flex items-center gap-1.5 py-1 px-3 bg-[#0e1629] hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg transition active:scale-95"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Radar Sweep</span>
          </button>
          
          <button
            onClick={() => setIsInjecting(true)}
            className="flex items-center gap-1.5 py-1 px-3 bg-cyan-600 hover:bg-cyan-500 text-black font-semibold rounded-lg transition active:scale-95 shadow-md shadow-cyan-950/20"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Inject Active Flight</span>
          </button>
        </div>
      </div>

      {/* 🚀 Main Core Segment (Map + Sidebar) */}
      <div className={`flex flex-col lg:flex-row flex-1 min-h-0 bg-[#06080e] ${mobileTab === 'telemetry' ? 'hidden lg:flex' : 'flex'}`}>
        
        {/* 🗺️ Map Container / Radar Stage */}
        <main id="radar-container" className={`flex-1 min-h-0 flex flex-col relative border-b lg:border-b-0 lg:border-r border-slate-900 bg-radial-[circle_at_center,_var(--tw-gradient-stops)] from-[#070b16] to-[#04060c] ${mobileTab === 'map' ? 'flex' : 'hidden lg:flex'}`}>
          
          {/* Subtle Radar HUD overlay telemetry markers */}
          <div className="absolute top-4 left-4 z-10 pointer-events-none p-3.5 bg-[#0a0f1d]/90 border border-slate-800/80 rounded-lg backdrop-blur-sm shadow-xl flex flex-col gap-1 font-mono text-[10px]">
            <div className="text-slate-500 uppercase tracking-widest font-semibold flex items-center gap-1.5">
              <div className="h-1.5 w-1.5 rounded-full bg-cyan-500 animate-ping"></div>
              <span>Grid Reference Point</span>
            </div>
            <div className="text-white font-mono text-xs">Sector Sector G-14 (E/W Range Grid)</div>
            <div className="text-slate-400 mt-1">Radar Lock: <span className="text-emerald-400">7 Connected Beacons</span></div>
            <div className="text-slate-500">Center: 35.8617° N / 104.1954° W</div>
          </div>

          <div className="absolute top-4 right-4 z-10 p-2 bg-[#0c1326]/60 rounded border border-slate-800/40 text-[10px] font-mono text-slate-400 pointer-events-none uppercase">
            <span>Projection: Mercator 1000 x 500 Tactical Vector Grid</span>
          </div>

          {/* Interactive Control Overlays Toggle */}
          <div className="absolute top-14 right-4 z-10 flex gap-2">
            <button
              id="weather-toggle-btn"
              onClick={() => {
                setShowWeather(!showWeather);
                appendLog(`🌧️ WEATHER: ${!showWeather ? 'Enabled' : 'Disabled'} live weather overlay visuals across radar sector.`);
              }}
              className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg border text-[11px] font-mono tracking-wide font-semibold shadow-md backdrop-blur-sm transition-all active:scale-95 cursor-pointer ${
                showWeather
                  ? 'bg-cyan-950/90 text-cyan-400 border-cyan-800/70 hover:bg-cyan-900/60'
                  : 'bg-[#0f172a]/95 text-slate-400 border-slate-800 hover:text-slate-300 hover:bg-[#111c33]'
              }`}
            >
              <Cloud className={`h-3.5 w-3.5 ${showWeather ? 'text-cyan-400 animate-pulse' : 'text-slate-500'}`} />
              <span>Weather Systems: {showWeather ? 'VISUALS ON' : 'DISABLED'}</span>
            </button>

            {mapMode === 'radar' && (
              <button
                id="distance-tool-btn"
                onClick={() => {
                  const nextState = !isDistanceToolActive;
                  setIsDistanceToolActive(nextState);
                  if (nextState) {
                    appendLog("📏 DISTANCE TOOL: Active. Click any two points on the radar grid to calculate path distance in Nautical Miles.");
                  } else {
                    setDistanceStart(null);
                    setDistanceCurrent(null);
                    setDistanceEnd(null);
                    appendLog("📏 DISTANCE TOOL: Deactivated. Cleared measurements and restored camera pan controls.");
                  }
                }}
                className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg border text-[11px] font-mono tracking-wide font-semibold shadow-md backdrop-blur-sm transition-all active:scale-95 cursor-pointer ${
                  isDistanceToolActive
                    ? 'bg-purple-950/90 text-purple-400 border-purple-800/70 hover:bg-purple-900/60'
                    : 'bg-[#0f172a]/95 text-slate-400 border-slate-800 hover:text-slate-300 hover:bg-[#111c33]'
                }`}
              >
                <Ruler className={`h-3.5 w-3.5 ${isDistanceToolActive ? 'text-purple-400 animate-pulse' : 'text-slate-500'}`} />
                <span>Ruler: {isDistanceToolActive ? 'ACTIVE' : 'OFF'}</span>
              </button>
            )}
          </div>

          {/* Interactive World Map Canvas inside generic responsive container */}
          <div className="flex-1 flex items-center justify-center p-4 relative overflow-hidden w-full h-full">
            {mapMode === 'free' ? (
              <FreeMapTracker
                flights={filteredFlights}
                selectedFlightId={selectedFlightId}
                onSelectFlight={setSelectedFlightId}
                onAppendLog={appendLog}
                showWeather={showWeather}
              />
            ) : (
              <>
                <svg
              ref={svgRef}
              id="aviation-radar-grid"
              viewBox={viewBoxValue}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleMouseUpOrLeave}
              className={`w-full h-auto max-h-full aspect-[2/1] text-slate-800 rounded bg-[#0b0e17] border border-cyan-950/20 select-none relative shadow-inner transition-colors duration-300 ${
                zoom > 1.0 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
              }`}
            >
              <defs>
                {/* Neon dynamic pulsing animations */}
                <pattern id="radar-grid-dots" width="40" height="40" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1.2" fill="#1e293b" fillOpacity="0.45" />
                  <line x1="0" y1="0" x2="40" y2="0" stroke="#111827" strokeWidth="0.5" strokeOpacity="0.5" />
                  <line x1="0" y1="0" x2="0" y2="40" stroke="#111827" strokeWidth="0.5" strokeOpacity="0.5" />
                </pattern>
                
                {/* Radial gradient rings Around selected flight targets */}
                <radialGradient id="selected-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                </radialGradient>

                {/* Weather radial gradient definitions */}
                <radialGradient id="weather-storm" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.35" />
                  <stop offset="60%" stopColor="#6366f1" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="weather-rain" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                  <stop offset="70%" stopColor="#10b981" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="weather-typhoon" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#a855f7" stopOpacity="0.18" />
                  <stop offset="85%" stopColor="#c084fc" stopOpacity="0.05" />
                  <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="weather-tstorm" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.3" />
                  <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Grid Background Patterns */}
              <rect width="1000" height="500" fill="url(#radar-grid-dots)" />

              {/* Tactical Radial sweeping overlays in background */}
              <circle cx="500" cy="250" r="150" fill="none" stroke="#1e293b" strokeWidth="0.5" strokeDasharray="3 6" strokeOpacity="0.5" />
              <circle cx="500" cy="250" r="300" fill="none" stroke="#1e293b" strokeWidth="0.5" strokeDasharray="4 8" strokeOpacity="0.3" />
              <line x1="500" y1="0" x2="500" y2="500" stroke="#1e293b" strokeWidth="0.5" strokeOpacity="0.2" strokeDasharray="2 4" />
              <line x1="0" y1="250" x2="1000" y2="250" stroke="#1e293b" strokeWidth="0.5" strokeOpacity="0.2" strokeDasharray="2 4" />

              {/* 🗺️ Continental Vector Boundaries (High-Tech minimalist outlines) */}
              <g id="world-map-continents" className="pointer-events-none">
                {/* North America */}
                <polygon points="50,110 100,55 180,55 240,110 300,105 320,170 230,250 170,250 130,190 70,165" fill="#11182f" fillOpacity="0.45" stroke="#1e294b" strokeWidth="1" strokeDasharray="3 3" />
                {/* Greenland */}
                <polygon points="320,40 370,30 400,60 360,80 310,70" fill="#11182f" fillOpacity="0.3" stroke="#1e294b" strokeWidth="1" strokeDasharray="3 3" />
                {/* South America */}
                <polygon points="260,285 340,325 390,385 360,465 310,485 270,385 250,335" fill="#11182f" fillOpacity="0.4" stroke="#1e294b" strokeWidth="1" strokeDasharray="3 3" />
                {/* Europe & Asia (Eurasia) */}
                <polygon points="430,120 540,80 640,60 840,65 910,120 920,185 860,265 760,265 720,205 600,185 500,205 450,185" fill="#11182f" fillOpacity="0.45" stroke="#1e294b" strokeWidth="1" strokeDasharray="3 3" />
                {/* Africa */}
                <polygon points="460,225 560,225 610,285 585,385 530,425 480,325 440,265" fill="#11182f" fillOpacity="0.45" stroke="#1e294b" strokeWidth="1" strokeDasharray="3 3" />
                {/* Australia & Maritime */}
                <polygon points="820,345 885,345 925,385 885,445 820,405" fill="#11182f" fillOpacity="0.4" stroke="#1e294b" strokeWidth="1" strokeDasharray="3 3" />
              </g>

              {/* 📡 Radar sweep radial rotating line */}
              {isPlaying && (
                <motion.line
                  x1="500"
                  y1="250"
                  x2="500"
                  y2="0"
                  stroke="#22d3ee"
                  strokeWidth="1.5"
                  strokeOpacity="0.15"
                  className="origin-[500px_250px]"
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 12, ease: 'linear' }}
                />
              )}

              {/* 🌧️ Weather Overlays (Semi-transparent cloud and turbulence systems) */}
              {showWeather && (
                <g id="weather-overlays" className="transition-all duration-500">
                  {WEATHER_SYSTEMS.map(sys => {
                    const isHovered = hoveredWeatherId === sys.id;
                    
                    // Determine breathing parameters based on cell trend
                    const trendLower = sys.trend.toLowerCase();
                    let scaleTarget = [0.98, 1.025, 0.98];
                    let breathingDuration = 4.5;
                    
                    if (trendLower.includes('intensify') || trendLower.includes('expand')) {
                      scaleTarget = [0.965, 1.04, 0.965];
                      breathingDuration = trendLower.includes('intensify') ? 2.6 : 3.4;
                    } else if (trendLower.includes('dissipat')) {
                      scaleTarget = [0.99, 1.015, 0.99];
                      breathingDuration = 6.2;
                    } else if (trendLower.includes('slow-moving')) {
                      scaleTarget = [0.985, 1.02, 0.985];
                      breathingDuration = 5.0;
                    }

                    return (
                      <g key={sys.id} className="opacity-95">
                        <motion.g
                          style={{ transformOrigin: `${sys.x}px ${sys.y}px` }}
                          animate={{ scale: scaleTarget }}
                          transition={{
                            duration: breathingDuration,
                            repeat: Infinity,
                            ease: "easeInOut"
                          }}
                        >
                          {/* Inner glowing weather core */}
                          <circle
                            cx={sys.x}
                            cy={sys.y}
                            r={sys.r}
                            fill={`url(#${sys.gradientId})`}
                            className="pointer-events-auto cursor-help transition-all duration-300 hover:fill-opacity-40"
                            onMouseEnter={() => {
                              setHoveredWeatherId(sys.id);
                              if (sys.severity === 'SEVERE' || sys.severity === 'EXTREME') {
                                playPing();
                                appendLog(`🔱 WEATHER WARNING: ${sys.name.toUpperCase()} is rated ${sys.severity}. Current Wind: ${sys.windSpeed} // Visibility: ${sys.visibility}. Path restricted zone!`);
                              }
                            }}
                            onMouseLeave={() => setHoveredWeatherId(null)}
                          />

                          {/* Active boundary indicator line / dotted perimeter */}
                          <circle
                            cx={sys.x}
                            cy={sys.y}
                            r={sys.r}
                            fill="none"
                            stroke={
                              sys.gradientId === 'weather-storm' ? '#6366f1' : 
                              sys.gradientId === 'weather-rain' ? '#10b981' : 
                              sys.gradientId === 'weather-typhoon' ? '#a855f7' : '#f59e0b'
                            }
                            strokeWidth={isHovered ? "1.5" : "0.75"}
                            strokeDasharray={isHovered ? "4 4" : "3 5"}
                            strokeOpacity={isHovered ? "0.9" : "0.5"}
                            className="pointer-events-none transition-all duration-300"
                          />
                        </motion.g>

                        {/* Tactical data telemetry labels for weather zones */}
                        <g transform={`translate(${sys.x}, ${sys.y - sys.r + 15})`} className="pointer-events-none">
                          <text
                            textAnchor="middle"
                            fontSize="7"
                            fontWeight="bold"
                            className="font-mono fill-slate-300 tracking-wider select-none"
                            fillOpacity="0.85"
                          >
                            {sys.name}
                          </text>
                          <text
                            y="9"
                            textAnchor="middle"
                            fontSize="6"
                            className="font-mono fill-cyan-400 font-bold tracking-wider select-none text-[6px]"
                            fillOpacity="0.8"
                          >
                            {sys.text}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* ✈️ Active Trails, Routes, and Paths */}
              <g id="flight-leg-paths">
                {flights.map(flight => {
                  const isSelected = flight.id === selectedFlightId;
                  
                  // Compute route coordinates string format for SVG Path
                  let pathD = '';
                  flight.routePoints.forEach((p, idx) => {
                    pathD += `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y} `;
                  });

                  // Progress percentage along flight array
                  const progressIndex = Math.floor((flight.progress / 100) * (flight.routePoints.length - 1));

                  // Determine color parameters based on flight state
                  let hue = 190;
                  let sat = 85;
                  let light = 53;

                  if (flight.status === 'emergency') {
                    hue = 0; sat = 84; light = 60;
                  } else if (flight.status === 'climbing') {
                    hue = 38; sat = 92; light = 50;
                  } else if (flight.status === 'descending') {
                    hue = 161; sat = 84; light = 39;
                  } else if (flight.status === 'landed') {
                    hue = 174; sat = 80; light = 40;
                  }

                  return (
                    <g key={`group-routes-${flight.id}`} className="transition-all duration-300">
                      {/* Faint base Scheduled flight plan track */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isSelected ? '#334155' : '#1e293b'}
                        strokeWidth={isSelected ? 1.5 : 0.8}
                        strokeDasharray={isSelected ? '5 5' : '3 3'}
                        strokeOpacity={isSelected ? 0.9 : 0.5}
                      />

                      {/* Active glowing fly trajectory trail with progressive density gradient */}
                      <g id={`trail-gradient-${flight.id}`}>
                        {Array.from({ length: progressIndex }).map((_, i) => {
                          const pPrev = flight.routePoints[i];
                          const pCurr = flight.routePoints[i + 1];
                          if (!pPrev || !pCurr) return null;

                          // The portion of progress: from 0 (at origin) to 1.0 (at active position)
                          const ratio = progressIndex > 0 ? (i + 1) / progressIndex : 1.0;

                          // Color brightness & transparency gradient fading further back
                          const segmentColor = `hsl(${hue}, ${sat}%, ${15 + (light - 15) * ratio}%)`;
                          const segmentOpacity = (0.08 + 0.92 * ratio) * (isSelected ? 0.95 : 0.45);
                          const segmentStrokeWidth = (isSelected ? 2 : 1) * (0.55 + 0.45 * ratio);

                          return (
                            <line
                              key={`trail-seg-${flight.id}-${i}`}
                              x1={pPrev.x}
                              y1={pPrev.y}
                              x2={pCurr.x}
                              y2={pCurr.y}
                              stroke={segmentColor}
                              strokeOpacity={segmentOpacity}
                              strokeWidth={segmentStrokeWidth}
                              strokeLinecap="round"
                            />
                          );
                        })}
                      </g>
                    </g>
                  );
                })}
              </g>

              {/* 🎯 Airport Hub Targets */}
              <motion.g
                id="airport-nodes"
                key={flights.length}
                initial={{ opacity: 0.5, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                style={{ transformOrigin: "center" }}
              >
                {Object.values(AIRPORTS).map(airport => {
                  // Check if this airport is selected flight's origin/destination for active highlight
                  const isOrigin = selectedFlight?.origin === airport.code;
                  const isDest = selectedFlight?.destination === airport.code;
                  const isSelectedHub = isOrigin || isDest;

                  return (
                    <g key={`airport-${airport.code}`} className="cursor-pointer group">
                      {/* Pulse beacon rings */}
                      {isSelectedHub && (
                        <>
                          <circle
                            cx={airport.x}
                            cy={airport.y}
                            r="12"
                            fill="none"
                            stroke={isOrigin ? '#22d3ee' : '#10b981'}
                            strokeWidth="1"
                            className="animate-ping origin-center"
                            style={{ transformOrigin: `${airport.x}px ${airport.y}px` }}
                          />
                          <circle
                            cx={airport.x}
                            cy={airport.y}
                            r="6"
                            fill="none"
                            stroke={isOrigin ? '#22d3ee' : '#10b981'}
                            strokeWidth="1.5"
                          />
                        </>
                      )}

                      {/* Airport Dot marker */}
                      <circle
                        cx={airport.x}
                        cy={airport.y}
                        r="3.5"
                        className={`transition-all duration-300 ${isSelectedHub ? 'fill-white' : 'fill-slate-600 group-hover:fill-cyan-400'}`}
                      />

                      {/* Label metadata */}
                      <text
                        x={airport.x}
                        y={airport.y - 7}
                        textAnchor="middle"
                        fontSize="8.5"
                        className={`font-mono transition-all font-semibold select-none ${isSelectedHub ? 'fill-slate-100 font-bold' : 'fill-slate-500 group-hover:fill-slate-300'}`}
                      >
                        {airport.code}
                      </text>
                    </g>
                  );
                })}
              </motion.g>

              {/* ✈️ Real-Time Moving Planes */}
              <g id="live-flying-aircrafts">
                {flights.map(flight => {
                  const isSelected = flight.id === selectedFlightId;
                  const { x, y, heading } = getFlightPosition(flight);
                  
                  // Dynamic HSL scaling based on current altitude (1,000 to 40,000 feet)
                  const minAlt = 1000;
                  const maxAlt = 40000;
                  const altFactor = Math.max(0, Math.min(1, (flight.altitude - minAlt) / (maxAlt - minAlt)));
                  
                  // Lighter/brighter for higher altitudes (higher lightness), darker/deeper for lower altitudes (lower lightness)
                  const lightness = Math.round(35 + altFactor * 47);
                  const saturation = Math.round(75 + altFactor * 25);
                  
                  let hue = 190; // Default cyan/blue for "en route" normal flight level
                  if (flight.status === 'emergency') {
                    hue = 0;   // Emergency red/rose
                  } else if (flight.status === 'climbing') {
                    hue = 38;  // Climbing Amber/orange
                  } else if (flight.status === 'descending') {
                    hue = 150; // Descending Emerald/green
                  } else if (flight.status === 'landed') {
                    hue = 174; // Landed Teal
                  }

                  const dynamicColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
                  const strokeGlow = `hsl(${hue}, ${saturation}%, ${Math.min(100, lightness + 10)}%)`;

                  return (
                    <g
                      key={`plane-g-${flight.id}`}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer"
                      onClick={() => {
                        setSelectedFlightId(flight.id);
                        appendLog(`🎯 SEL: Monitored focus locked on vector ${flight.callsign} [${flight.origin}➔${flight.destination}]`);
                      }}
                    >
                      {/* Selected air scope focus layout background ring */}
                      {isSelected && (
                        <>
                          <circle cx="0" cy="0" r="18" fill="url(#selected-glow)" className="animate-spin" />
                          <circle cx="0" cy="0" r="16" fill="none" stroke={strokeGlow} strokeWidth="0.8" strokeDasharray="3 3" />
                          {/* Radial lock coordinates ticker text */}
                          <line x1="0" y1="-26" x2="0" y2="26" stroke={strokeGlow} strokeWidth="0.5" strokeOpacity="0.4" />
                          <line x1="-26" y1="0" x2="26" y2="0" stroke={strokeGlow} strokeWidth="0.5" strokeOpacity="0.4" />
                        </>
                      )}

                      {/* Rotating plane model vector */}
                      <g transform={`rotate(${heading - 45})`}>
                        {/* Airplane Path Drawing */}
                        <path
                          d="M10.12 11.23L9 10.11L12.38 5H7.87L5.62 7.25H4.5L5.62 3.88L4.5.5H3.38L2.25 3.88L1.12 7.25H0L2.25 5H1.12L0 10.11L2.25 11.23L4.5 14.61L6.75 11.23H10.12Z"
                          fill={dynamicColor}
                          className="transition-shadow filter"
                          style={{ filter: `drop-shadow(0 0 4px ${strokeGlow})` }}
                          transform="translate(-6, -7.5) scale(1.1)"
                        />
                      </g>

                      {/* Mini floating label identifier (displays callsign over plane vector) */}
                      <text
                        x="10"
                        y="4"
                        fontSize="8.5"
                        style={{ fill: dynamicColor }}
                        className={`font-mono ${isSelected ? 'font-bold' : ''} drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]`}
                      >
                        {flight.callsign}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* 🌧️ Weather System Detailed Tactical Tooltip */}
              {showWeather && (() => {
                const hoverSys = WEATHER_SYSTEMS.find(w => w.id === hoveredWeatherId);
                if (!hoverSys) return null;

                // Relative Movement calculations from center (500, 250)
                const dx = hoverSys.x - 500;
                const dy = hoverSys.y - 250;
                const distance = Math.round(Math.sqrt(dx * dx + dy * dy));

                // Let's position the weather block near the system center
                const tooltipWidth = 180;
                const tooltipHeight = 92;
                const tooltipX = hoverSys.x + tooltipWidth > 980 ? hoverSys.x - tooltipWidth - 20 : hoverSys.x + 20;
                const tooltipY = hoverSys.y + tooltipHeight > 480 ? hoverSys.y - tooltipHeight : hoverSys.y - 40;

                return (
                  <g id="weather-tactical-tooltip" className="pointer-events-none transition-all duration-300">
                    {/* Background container panel */}
                    <rect
                      x={tooltipX}
                      y={tooltipY}
                      width={tooltipWidth}
                      height={tooltipHeight}
                      rx="6"
                      fill="#090e1a"
                      fillOpacity="0.95"
                      stroke={
                        hoverSys.gradientId === 'weather-storm' ? '#6366f1' : 
                        hoverSys.gradientId === 'weather-rain' ? '#10b981' : 
                        hoverSys.gradientId === 'weather-typhoon' ? '#a855f7' : '#f59e0b'
                      }
                      strokeWidth="1.5"
                      className="filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
                    />
                    
                    {/* Header bar divider */}
                    <line
                      x1={tooltipX}
                      y1={tooltipY + 20}
                      x2={tooltipX + tooltipWidth}
                      y2={tooltipY + 20}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />

                    {/* Header Title */}
                    <text
                      x={tooltipX + 8}
                      y={tooltipY + 14}
                      fontSize="8.5"
                      fontWeight="bold"
                      className="font-mono fill-white"
                    >
                      🛰️ {hoverSys.name.toUpperCase()}
                    </text>

                    {/* Stat details */}
                    <text x={tooltipX + 8} y={tooltipY + 31} fontSize="7" className="font-mono fill-slate-500">SEVERITY:</text>
                    <text
                      x={tooltipX + 70}
                      y={tooltipY + 31}
                      fontSize="7"
                      fontWeight="bold"
                      className="font-mono"
                      fill={
                        hoverSys.gradientId === 'weather-storm' ? '#818cf8' : 
                        hoverSys.gradientId === 'weather-rain' ? '#34d399' : 
                        hoverSys.gradientId === 'weather-typhoon' ? '#c084fc' : '#fbbf24'
                      }
                    >
                      {hoverSys.severity}
                    </text>

                    <text x={tooltipX + 8} y={tooltipY + 41} fontSize="7" className="font-mono fill-slate-500">WIND SPD:</text>
                    <text x={tooltipX + 70} y={tooltipY + 41} fontSize="7" fontWeight="bold" className="font-mono fill-amber-300">{hoverSys.windSpeed}</text>

                    <text x={tooltipX + 8} y={tooltipY + 51} fontSize="7" className="font-mono fill-slate-500">VISIBILITY:</text>
                    <text x={tooltipX + 70} y={tooltipY + 51} fontSize="7" fontWeight="bold" className="font-mono fill-slate-300">{hoverSys.visibility}</text>

                    <text x={tooltipX + 8} y={tooltipY + 61} fontSize="7" className="font-mono fill-slate-500">TREND:</text>
                    {(() => {
                      const trendLower = hoverSys.trend.toLowerCase();
                      let indicatorSymbol = '➔';
                      let indicatorColor = '#94a3b8'; // Slate/stable flat arrow
                      if (trendLower.includes('intensify') || trendLower.includes('expand')) {
                        indicatorSymbol = '▲';
                        indicatorColor = '#f87171'; // Red up arrow for intensifying
                      } else if (trendLower.includes('dissipat')) {
                        indicatorSymbol = '▼';
                        indicatorColor = '#34d399'; // Green down arrow for dissipating
                      }
                      return (
                        <g>
                          <text
                            x={tooltipX + 70}
                            y={tooltipY + 61}
                            fontSize="8"
                            fontWeight="bold"
                            className="font-mono"
                            fill={indicatorColor}
                          >
                            {indicatorSymbol}
                          </text>
                          <text
                            x={tooltipX + 80}
                            y={tooltipY + 61}
                            fontSize="7"
                            fontWeight="bold"
                            className="font-mono fill-cyan-400"
                          >
                            {hoverSys.trend}
                          </text>
                        </g>
                      );
                    })()}

                    <text x={tooltipX + 8} y={tooltipY + 71} fontSize="7" className="font-mono fill-slate-500">REL MVMT:</text>
                    <text x={tooltipX + 70} y={tooltipY + 71} fontSize="7" fontWeight="bold" className="font-mono fill-purple-300">
                      {distance} NM [Δx:{dx >= 0 ? '+' : ''}{dx}, Δy:{dy >= 0 ? '+' : ''}{dy}]
                    </text>

                    {/* Advisory status message */}
                    <text
                      x={tooltipX + 8}
                      y={tooltipY + 82}
                      fontSize="6.2"
                      className="font-mono fill-rose-400"
                      fontWeight="600"
                    >
                      ⚠️ FLIGHT PATH RESTRICTED ZONE
                    </text>
                  </g>
                );
              })()}

              {/* 📏 Distance Ruler Visual Overlay Layer */}
              {distanceStart && distanceCurrent && (
                <g id="radar-distance-ruler" className="pointer-events-none">
                  {/* Point A marker */}
                  <circle cx={distanceStart.x} cy={distanceStart.y} r="4" fill="#22d3ee" className="animate-pulse" />
                  <circle cx={distanceStart.x} cy={distanceStart.y} r="8" fill="none" stroke="#22d3ee" strokeWidth="0.75" strokeDasharray="2 2" />
                  <text
                    x={distanceStart.x + 8}
                    y={distanceStart.y - 6}
                    fontSize="7"
                    className="font-mono fill-cyan-400 font-bold"
                  >
                    PT-A [X:{Math.round(distanceStart.x)}, Y:{Math.round(distanceStart.y)}]
                  </text>

                  {/* Measuring connector vector line */}
                  <line
                    x1={distanceStart.x}
                    y1={distanceStart.y}
                    x2={distanceCurrent.x}
                    y2={distanceCurrent.y}
                    stroke="#22d3ee"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    className="drop-shadow-[0_0_3px_rgba(34,211,238,0.6)]"
                  />

                  {/* Point B or current live hover position */}
                  <circle cx={distanceCurrent.x} cy={distanceCurrent.y} r={distanceEnd ? "4" : "3"} fill={distanceEnd ? "#a855f7" : "#38bdf8"} />
                  <circle cx={distanceCurrent.x} cy={distanceCurrent.y} r={distanceEnd ? "8" : "6"} fill="none" stroke={distanceEnd ? "#a855f7" : "#38bdf8"} strokeWidth="1" className="animate-ping" style={{ animationDuration: '3s' }} />
                  <text
                    x={distanceCurrent.x + 8}
                    y={distanceCurrent.y + 12}
                    fontSize="7"
                    className={`font-mono font-bold ${distanceEnd ? 'fill-purple-300' : 'fill-sky-400'}`}
                  >
                    {distanceEnd ? 'PT-B' : 'CURSOR'} [X:{Math.round(distanceCurrent.x)}, Y:{Math.round(distanceCurrent.y)}]
                  </text>

                  {/* Midpoint Distance Badge */}
                  {(() => {
                    const dx = distanceCurrent.x - distanceStart.x;
                    const dy = distanceCurrent.y - distanceStart.y;
                    const distVal = Math.round(Math.sqrt(dx * dx + dy * dy));
                    const midX = (distanceStart.x + distanceCurrent.x) / 2;
                    const midY = (distanceStart.y + distanceCurrent.y) / 2;

                    return (
                      <g transform={`translate(${midX}, ${midY})`}>
                        {/* Background badge rect */}
                        <rect
                          x="-32"
                          y="-8"
                          width="64"
                          height="16"
                          rx="4"
                          fill="#090e1a"
                          stroke="#22d3ee"
                          strokeWidth="1"
                          strokeOpacity="0.8"
                          className="shadow-lg"
                        />
                        <text
                          x="0"
                          y="3"
                          fontSize="7"
                          fontWeight="bold"
                          textAnchor="middle"
                          className="font-mono fill-cyan-300"
                        >
                          {distVal} NM
                        </text>
                      </g>
                    );
                  })()}
                </g>
              )}
            </svg>

            {/* Zoom HUD & Interactive physical controls for all devices including touchscreens */}
            <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-2">
              {zoom > 1.0 && (
                <div className="flex items-center gap-2 bg-[#0a0f1d]/90 border border-cyan-500/20 px-3 py-1.5 rounded-lg text-[10px] font-mono text-cyan-400 shadow-xl backdrop-blur-sm">
                  <Search className="h-3 w-3 text-cyan-400 animate-pulse" />
                  <span>Zoom: {zoom.toFixed(1)}x</span>
                  <span className="text-slate-500">|</span>
                  <span className="text-slate-400 lg:inline hidden">Drag map to pan</span>
                  <span className="text-slate-400 lg:hidden">Drag touch to pan</span>
                  <span className="text-slate-500">|</span>
                  <button
                    onClick={() => {
                      setSelectedFlightId(null); // Deselect lock-on target
                      setCameraTarget({ x: 500, y: 250, zoom: 1.0 }); // Smoothly glide camera back home
                      appendLog("🔍 RADAR ZOOM: Reset view geometry to default Sector standard scale.");
                    }}
                    className="bg-cyan-950/80 hover:bg-cyan-900 text-cyan-400 border border-cyan-800/60 px-2 py-0.5 rounded cursor-pointer transition active:scale-95 text-[9px] font-bold font-mono"
                  >
                    RESET
                  </button>
                </div>
              )}
              {/* Manual Zoom Trigger buttons */}
              <div className="flex gap-1 bg-[#0a0f1d]/95 p-1 rounded-lg border border-slate-800/80 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setCameraTarget(null);
                    const nz = Math.min(6.0, zoom + 0.4);
                    setZoom(nz);
                    appendLog(`🔍 RADAR ZOOM: Incremental zoom scan. Magnification factor: ${nz.toFixed(1)}x`);
                  }}
                  className="h-7 w-7 flex items-center justify-center rounded bg-[#101726] hover:bg-slate-800 text-cyan-400 font-bold border border-slate-700/60 transition active:scale-90 text-sm cursor-pointer"
                  title="Zoom In"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraTarget(null);
                    const nz = Math.max(1.0, zoom - 0.4);
                    if (nz === 1.0) setViewBoxCenter({ x: 500, y: 250 });
                    setZoom(nz);
                    appendLog(`🔍 RADAR ZOOM: Decremental zoom scale. Magnification factor: ${nz.toFixed(1)}x`);
                  }}
                  className="h-7 w-7 flex items-center justify-center rounded bg-[#101726] hover:bg-slate-800 text-cyan-400 font-bold border border-slate-700/60 transition active:scale-90 text-sm cursor-pointer"
                  title="Zoom Out"
                >
                  −
                </button>
              </div>
            </div>
            </>
            )}
          </div>

          {/* 🧭 Map Key / Legend Panel in bottom margin */}
          <div className="absolute bottom-4 left-4 z-10 hidden sm:flex items-center gap-4 bg-[#0a0f1d]/85 border border-slate-800/80 px-4 py-2 rounded-lg text-[10px] font-mono text-slate-400 backdrop-blur-sm">
            <span className="font-semibold text-slate-500 mr-1 uppercase">Aviation Map Legend:</span>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-500"></span>
              <span>En Route (Cruising)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span>
              <span>Climbing / Climbing Plan</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
              <span>Descending</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse"></span>
              <span>Emergency (SQUAWK 7700)</span>
            </div>
            {showWeather && (
              <div className="flex items-center gap-1.5 border-l border-slate-700/60 pl-3">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500/40"></span>
                <span>Active Weather Systems</span>
              </div>
            )}
          </div>
        </main>

        {/* 📋 Sidebar - Flight List Controls */}
        <aside id="sidebar-flight-list" className={`w-full lg:w-[380px] shrink-0 border-t lg:border-t-0 border-slate-800 bg-[#0a0f1d] flex flex-col min-h-0 ${mobileTab === 'targets' ? 'flex flex-1' : 'hidden lg:flex'}`}>
          
          {/* Quick Search & Filters Header tab list */}
          <div className="p-4 bg-[#0e1629] border-b border-slate-800 flex flex-col gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search Call, Hub, Airline..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#080c16] text-slate-100 placeholder-slate-500 text-xs pl-9 pr-8 py-2 rounded-lg border border-slate-800 focus:outline-none focus:border-cyan-600 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Carrier dropdown selection */}
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <select
                value={carrierFilter}
                onChange={(e) => setCarrierFilter(e.target.value)}
                className="flex-1 bg-[#080d17] text-[11px] text-slate-300 py-1 px-2 rounded border border-slate-800 focus:outline-none focus:border-blue-900 font-mono"
              >
                <option value="all">All Carriers</option>
                {uniqueCarriers.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Tabs filters selector */}
          <div className="grid grid-cols-4 border-b border-slate-800 text-xs text-center font-semibold bg-[#0b1020]">
            {(['all', 'watchlist', 'active', 'alerts'] as const).map(tab => {
              const label = tab === 'watchlist' ? '★ Watch' : tab === 'active' ? 'Cruising' : tab === 'alerts' ? '⚠️ Alerts' : 'All Trks';
              const isSelected = statusFilter === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`py-2.5 border-b-2 transition uppercase text-[10px] tracking-wider ${isSelected ? 'border-cyan-400 text-cyan-400 bg-slate-900/40' : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/10'}`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Active Flight targets list container scroll */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 p-2 space-y-1 bg-[#080c16]/30">
            {filteredFlights.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <Globe className="h-8 w-8 mx-auto stroke-1 mb-2 text-slate-700" />
                <p className="text-xs">No flights found matching search matrix.</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setCarrierFilter('all');
                    setStatusFilter('all');
                  }}
                  className="mt-2.5 text-[10px] text-cyan-400 underline hover:text-cyan-300 uppercase tracking-widest font-mono"
                >
                  Reset Query Filter
                </button>
              </div>
            ) : (
              filteredFlights.map(flight => {
                const isSelected = flight.id === selectedFlightId;
                const isWatched = watchlist.has(flight.id);
                
                // Color badges
                let badgeStyle = 'bg-cyan-500/10 text-cyan-400 border-cyan-800/40';
                let statusLabel = 'Cruising';
                if (flight.status === 'emergency') {
                  badgeStyle = 'bg-rose-500/20 text-rose-400 border-rose-800/50 animate-pulse';
                  statusLabel = 'Squawk 7700';
                } else if (flight.status === 'climbing') {
                  badgeStyle = 'bg-amber-500/10 text-amber-400 border-amber-800/40';
                  statusLabel = 'Climbing';
                } else if (flight.status === 'descending') {
                  badgeStyle = 'bg-emerald-500/10 text-emerald-400 border-emerald-800/40';
                  statusLabel = 'Descending';
                } else if (flight.status === 'landed') {
                  badgeStyle = 'bg-teal-500/10 text-teal-400 border-teal-800/40';
                  statusLabel = 'Landed';
                }

                return (
                  <div
                    key={flight.id}
                    onClick={() => {
                      setSelectedFlightId(flight.id);
                      appendLog(`🎯 SEL: Monitored focus locked on vector ${flight.callsign} [${flight.origin}➔${flight.destination}]`);
                    }}
                    className={`p-3 rounded-lg flex flex-col gap-2 transition cursor-pointer select-none ${isSelected ? 'bg-cyan-950/20 shadow-sm border border-cyan-500/45' : 'bg-[#0b1020]/45 hover:bg-[#0c1429] border border-transparent'}`}
                  >
                    <div className="flex items-center justify-between">
                      {/* Left: flight callsign & airline badge */}
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-white tracking-tight">{flight.callsign}</span>
                        <span className="text-[9px] text-slate-400 font-mono bg-slate-900 px-1 py-0.5 rounded border border-slate-800">{flight.airlineCode}</span>
                      </div>

                      {/* Status Badging & alert icon */}
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded border ${badgeStyle} uppercase`}>
                          {statusLabel}
                        </span>

                        {/* Watchlist toggle trigger */}
                        <button
                          onClick={(e) => toggleWatchlist(flight.id, e)}
                          className="p-1 rounded text-slate-500 hover:text-yellow-400 transition"
                          title="Watchlist flight track"
                        >
                          <span className={`text-[13px] ${isWatched ? 'text-yellow-400 font-bold' : 'text-slate-600'}`}>{isWatched ? '★' : '☆'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Path Origins - Dest progress tracking */}
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <div className="text-left">
                        <div className="font-bold text-slate-300">{flight.origin}</div>
                        <div className="text-slate-500 text-[9px]">{flight.originCity}</div>
                      </div>

                      {/* Connecting Line Progress Graphic */}
                      <div className="flex-1 px-4 flex flex-col gap-0.5 justify-center">
                        <div className="flex justify-between text-[8px] text-slate-500">
                          <span>{flight.departureTime}</span>
                          <span>{flight.progress}%</span>
                        </div>
                        <div className="h-1 bg-slate-800 rounded-full overflow-hidden relative">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${flight.status === 'emergency' ? 'bg-rose-500' : 'bg-cyan-400'}`}
                            style={{ width: `${flight.progress}%` }}
                          />
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-bold text-slate-300">{flight.destination}</div>
                        <div className="text-slate-500 text-[9px]">{flight.destinationCity}</div>
                      </div>
                    </div>

                    {/* Numeric stats list info */}
                    <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-slate-800/40 text-[9px] font-mono text-slate-400">
                      <div>
                        <span className="text-[8px] text-slate-500 block uppercase">Altitude</span>
                        <span className="text-slate-300 font-bold">{(flight.altitude).toLocaleString()} FT</span>
                      </div>
                      <div>
                        <span className="text-[8px] text-slate-500 block uppercase">Gnd Speed</span>
                        <span className="text-slate-300 font-bold">{flight.speed} KTS</span>
                      </div>
                      <div>
                        <span className="text-[8px] text-slate-500 block uppercase">Transponder</span>
                        <span className={`font-bold ${flight.squawk === '7700' ? 'text-rose-500 animate-pulse' : 'text-slate-300'}`}>SQ {flight.squawk}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* 📊 Bottom Panel Section: Selected Flight Details & Core Systems Logs */}
      <footer id="dashboard-bottom-deck" className={`bg-[#090e1a] border-t border-slate-800/80 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-r divide-slate-100/10 shrink-0 ${mobileTab === 'telemetry' ? 'flex-1 overflow-y-auto w-full h-full min-h-0' : 'hidden lg:flex lg:h-[240px] lg:md:h-[220px] lg:min-h-0'}`}>
        
        {/* 1. Tactical Flight Detail Panel */}
        <div className="w-full lg:w-[35%] p-4 overflow-y-auto flex flex-col gap-3 min-h-[180px] lg:min-h-0 lg:flex-1 shrink-0">
          {selectedFlight ? (
            <div className="flex flex-col gap-2 min-h-0">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                    <span>{selectedFlight.callsign} Target Profile</span>
                    <span className="font-mono text-[9px] bg-cyan-950 text-cyan-400 px-1 py-0.5 rounded uppercase">{selectedFlight.aircraft.split(' ')[0]}</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono">{selectedFlight.airline} // {selectedFlight.aircraft}</p>
                </div>
                
                {/* Manual Transponder Alerts and Emergency Action Trigger */}
                <div className="flex gap-1">
                  <button
                    onClick={() => triggerEmergency(selectedFlight.id)}
                    className={`py-1 px-2.5 rounded text-[9px] font-mono transition-all font-bold tracking-wide uppercase active:scale-95 ${selectedFlight.status === 'emergency' ? 'bg-emerald-600 text-white' : 'bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-800'}`}
                    title="Transmit Squawk 7700 emergency code on this flight transponder"
                  >
                    {selectedFlight.status === 'emergency' ? 'Clear Squawk' : 'Manual SQ7700'}
                  </button>
                </div>
              </div>

              {/* Progress and core details block Grid layout */}
              <div className="grid grid-cols-4 gap-2 pt-2 text-center font-mono">
                <div className="bg-[#0b1020] p-1.5 rounded border border-slate-800/60 flex flex-col justify-center">
                  <span className="text-[8px] text-slate-500 uppercase block">Alt (Ft)</span>
                  <span className="text-cyan-300 font-bold text-xs">{(selectedFlight.altitude).toLocaleString()}</span>
                </div>
                <div className="bg-[#0b1020] p-1.5 rounded border border-slate-800/60 flex flex-col justify-center">
                  <span className="text-[8px] text-slate-500 uppercase block">GS (Kts)</span>
                  <span className="text-cyan-300 font-bold text-xs">{selectedFlight.speed}</span>
                </div>
                <div className="bg-[#0b1020] p-1.5 rounded border border-slate-800/60 flex flex-col justify-center">
                  <span className="text-[8px] text-slate-500 uppercase block">Compass</span>
                  <span className="text-slate-300 font-bold text-xs">{selectedFlight.heading}°</span>
                </div>
                <div className="bg-[#0b1020] p-1.5 rounded border border-slate-800/60 flex flex-col justify-center">
                  <span className="text-[8px] text-slate-500 uppercase block">Squawk</span>
                  <span className={`font-bold text-xs ${selectedFlight.status === 'emergency' ? 'text-red-400 animate-pulse' : 'text-slate-300'}`}>
                    {selectedFlight.squawk}
                  </span>
                </div>
              </div>

              {/* Route breakdown summary */}
              <div className="flex items-center justify-between text-[10px] font-mono border-t border-slate-800/50 pt-2 text-slate-400">
                <span className="flex items-center gap-1"><Compass className="h-3.5 w-3.5 text-slate-500" /> Track Angle: <strong className="text-slate-200">{selectedFlight.heading}° (NW)</strong></span>
                <span>Type: <strong className="text-slate-200">{selectedFlight.aircraft.replace('Dreamliner', '').trim()}</strong></span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs">
              <Compass className="h-8 w-8 mb-1.5 stroke-1 text-slate-600 animate-spin" style={{ animationDuration: '20s' }} />
              <p>No target currently highlighted.</p>
            </div>
          )}
        </div>

        {/* 2. Mini SVG Telemetry Chart Graph */}
        <div id="telemetry-chart" className="w-full lg:w-[35%] p-4 overflow-hidden flex flex-col gap-1 min-h-[185px] lg:min-h-0 lg:flex-1 shrink-0">
          <div className="flex justify-between items-center bg-[#070b13]/40 p-1.5 rounded-t font-mono text-[10px] text-slate-400 shrink-0">
            <span className="font-bold tracking-tight text-slate-300 flex items-center gap-1.5 uppercase">
              <Activity className="h-3.5 w-3.5 text-cyan-400" /> Terminal Telemetry Chart Profile
            </span>
            <span className="text-[9px] text-slate-500 font-bold font-mono">X: ROUTE % // Y: ALT-SPD</span>
          </div>

          <div className="flex-1 bg-[#060912] border border-slate-800/80 rounded p-2 relative flex items-center justify-center">
            {selectedFlight ? (
              <svg viewBox="0 0 300 100" className="w-full h-full text-slate-500">
                {/* Background grid line segments */}
                <line x1="0" y1="20" x2="300" y2="20" stroke="#101726" strokeWidth="0.8" />
                <line x1="0" y1="50" x2="300" y2="50" stroke="#101726" strokeWidth="0.8" />
                <line x1="0" y1="80" x2="300" y2="80" stroke="#101726" strokeWidth="0.8" />
                <line x1="75" y1="0" x2="75" y2="100" stroke="#101726" strokeWidth="0.8" />
                <line x1="150" y1="0" x2="150" y2="100" stroke="#101726" strokeWidth="0.8" />
                <line x1="225" y1="0" x2="225" y2="100" stroke="#101726" strokeWidth="0.8" />

                {/* Simulated altitude curve plotted with simple mathematical spline */}
                {/* Climbing up on left (0 to 12%), cruise in center, descending on right (85% to 100%) */}
                <path
                  d="M 0 90 Q 36 20 45 30 L 255 30 Q 275 30 300 95"
                  fill="none"
                  stroke="#0891b2"
                  strokeWidth="2"
                  strokeOpacity="0.8"
                />

                {/* Simulated Speed Curve (Faint dotted) */}
                <path
                  d="M 0 82 L 10 70 L 40 50 L 250 50 L 285 75 L 300 95"
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  strokeOpacity="0.6"
                />

                {/* Highlight current progress dot on altitude curve */}
                {(() => {
                  // Compute simple X, Y points modeling the altitude path logic
                  const progressVal = selectedFlight.progress;
                  const x = (progressVal / 100) * 300;
                  
                  let y = 30; // standard cruising limit
                  if (progressVal < 12) {
                    y = 90 - (progressVal / 12) * 60;
                  } else if (progressVal > 85) {
                    y = 30 + ((progressVal - 85) / 15) * 65;
                  }

                  return (
                    <>
                      {/* Vertical tracker cursor line */}
                      <line x1={x} y1="0" x2={x} y2="100" stroke="#22d3ee" strokeWidth="0.5" strokeOpacity="0.45" />
                      
                      {/* Live altitude indicator intersection point */}
                      <circle cx={x} cy={y} r="4" fill="#ffffff" stroke="#0891b2" strokeWidth="1.5" />
                      <circle cx={x} cy={y} r="8" fill="none" className="animate-ping origin-center" stroke="#22d3ee" strokeWidth="0.5" />
                    </>
                  );
                })()}

                {/* Text Labels annotations */}
                <text x="5" y="15" fontSize="7" fill="#64748b" className="font-mono">40K FT [Altitude Profile]</text>
                <text x="5" y="60" fontSize="7" fill="#d97706" className="font-mono">Gnd Spd: {selectedFlight.speed} KT</text>
                <text x="250" y="15" fontSize="7" fill="#64748b" className="font-mono uppercase text-right">Target Locked</text>
              </svg>
            ) : (
              <span className="text-slate-600 font-mono text-[9px]">Select a flight target to display telemetry tracks.</span>
            )}
          </div>
        </div>

        {/* 3. Raw WebSocket Data Logs Feed */}
        <div className="w-full lg:w-[30%] p-4 overflow-hidden flex flex-col gap-1.5 min-h-[185px] lg:min-h-0 lg:flex-1 shrink-0">
          <header className="flex justify-between items-center shrink-0">
            <h3 className="text-[10px] font-mono tracking-wider font-bold text-slate-300 flex items-center gap-1.5 uppercase">
              <Terminal className="h-4 w-4 text-emerald-400" /> ADS-B Transponder Stream Feed
            </h3>
            <span className="text-[8px] bg-slate-900 border border-slate-800 px-1 text-slate-500 font-mono">PORT 1090</span>
          </header>

          {/* Scrolling shell content block */}
          <div
            ref={logContainerRef}
            className="flex-1 bg-[#060a14] border border-slate-800/80 rounded-lg p-2.5 font-mono text-[9px] text-emerald-400 overflow-y-auto space-y-1.5 shadow-inner"
          >
            {telemetryLogs.map((log, index) => (
              <div key={index} className="leading-3 break-all flex gap-1.5 select-text">
                <span className="text-slate-600 select-none">❯</span>
                <span className={log.includes('RED ALERT') || log.includes('EMERGENCY') ? 'text-red-500 font-bold' : log.includes('✅') || log.includes('TURNAROUND') ? 'text-emerald-300' : 'text-slate-300'}>
                  {log}
                </span>
              </div>
            ))}
          </div>
        </div>

      </footer>

      {/* 🚀 Modal: Airspace Injector Form */}
      <AnimatePresence>
        {isInjecting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md bg-[#0d1324] border border-slate-800 rounded-xl shadow-2xl overflow-hidden"
            >
              {/* Modal Banner Header */}
              <div className="px-5 py-4 bg-[#0a0f1d] border-b border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-cyan-400" />
                  <h3 className="text-sm font-bold tracking-tight text-white uppercase">Inject Active Target Leg</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInjecting(false)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Form content */}
              <form onSubmit={handleInjectFlight} className="p-5 flex flex-col gap-4 text-xs">
                
                {/* Callsign & Airline Choice */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 font-mono tracking-wide uppercase font-semibold block mb-1">Target Callsign</label>
                    <input
                      type="text"
                      required
                      value={newFlight.callsign}
                      onChange={(e) => setNewFlight(p => ({ ...p, callsign: e.target.value }))}
                      placeholder="e.g. DAL830"
                      className="w-full bg-[#070b16] border border-slate-800 py-1.5 px-2.5 text-slate-100 rounded focus:outline-none focus:border-cyan-600 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-mono tracking-wide uppercase font-semibold block mb-1">Carrier Network</label>
                    <select
                      value={newFlight.airline}
                      onChange={(e) => {
                        const selCode = AIRLINES.find(al => al.name === e.target.value)?.code || 'GEN';
                        setNewFlight(p => ({ ...p, airline: e.target.value, airlineCode: selCode }));
                      }}
                      className="w-full bg-[#070b16] border border-slate-800 py-1.5 px-2 text-slate-100 rounded focus:outline-none focus:border-cyan-600 font-mono"
                    >
                      {AIRLINES.map(airline => (
                        <option key={airline.code} value={airline.name}>{airline.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Origins & Destinations */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 font-mono tracking-wide uppercase font-semibold block mb-1">Origin Air Hub</label>
                    <select
                      value={newFlight.origin}
                      onChange={(e) => setNewFlight(p => ({ ...p, origin: e.target.value }))}
                      className="w-full bg-[#070b16] border border-slate-800 py-1.5 px-2 text-slate-100 rounded focus:outline-none focus:border-cyan-600 font-mono"
                    >
                      {Object.keys(AIRPORTS).map(code => (
                        <option key={`orig-${code}`} value={code}>{code} - {AIRPORTS[code].city}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 font-mono tracking-wide uppercase font-semibold block mb-1">Destination Air Hub</label>
                    <select
                      value={newFlight.destination}
                      onChange={(e) => setNewFlight(p => ({ ...p, destination: e.target.value }))}
                      className="w-full bg-[#070b16] border border-slate-800 py-1.5 px-2 text-slate-100 rounded focus:outline-none focus:border-cyan-600 font-mono"
                    >
                      {Object.keys(AIRPORTS).map(code => (
                        <option key={`dest-${code}`} value={code}>{code} - {AIRPORTS[code].city}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Aircraft Type specifications */}
                <div>
                  <label className="text-slate-400 font-mono tracking-wide uppercase font-semibold block mb-1">Aircraft Frame</label>
                  <select
                    value={newFlight.aircraft}
                    onChange={(e) => setNewFlight(p => ({ ...p, aircraft: e.target.value }))}
                    className="w-full bg-[#070b16] border border-slate-800 py-1.5 px-2 text-slate-100 rounded focus:outline-none focus:border-cyan-600 font-mono"
                  >
                    {AIRCRAFTS.map(tp => (
                      <option key={tp} value={tp}>{tp}</option>
                    ))}
                  </select>
                </div>

                {/* Cruising limits parameters */}
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase block mb-0.5">Alt (Ft)</label>
                    <input
                      type="number"
                      required
                      min="3000"
                      max="41000"
                      value={newFlight.altitude}
                      onChange={(e) => setNewFlight(p => ({ ...p, altitude: Number(e.target.value) }))}
                      className="w-full bg-[#070b16] border border-slate-800 py-1 px-2 text-slate-100 rounded text-center focus:outline-none focus:border-cyan-600"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase block mb-0.5">Speed (Kt)</label>
                    <input
                      type="number"
                      required
                      min="150"
                      max="580"
                      value={newFlight.speed}
                      onChange={(e) => setNewFlight(p => ({ ...p, speed: Number(e.target.value) }))}
                      className="w-full bg-[#070b16] border border-slate-800 py-1 px-2 text-slate-100 rounded text-center focus:outline-none focus:border-cyan-600"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase block mb-0.5">Squawk</label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={newFlight.squawk}
                      onChange={(e) => setNewFlight(p => ({ ...p, squawk: e.target.value }))}
                      className="w-full bg-[#070b16] border border-slate-800 py-1 px-2 text-slate-100 rounded text-center focus:outline-none focus:border-cyan-600"
                    />
                  </div>
                </div>

                {/* Submits buttons */}
                <div className="flex gap-2.5 pt-3 border-t border-slate-800/40">
                  <button
                    type="button"
                    onClick={() => setIsInjecting(false)}
                    className="flex-1 py-2 px-3 bg-[#11182c] hover:bg-slate-800 text-slate-400 hover:text-white rounded font-semibold transition active:scale-95 text-center"
                  >
                    Cancel Action
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 px-3 bg-cyan-600 hover:bg-cyan-500 text-black font-semibold rounded transition active:scale-95 text-center shadow-lg shadow-cyan-950/20"
                  >
                    Deploy Target
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 📱 Mobile & Tablet Tab Navigation Bar with glassmorphic cyberpunk styling */}
      <nav id="mobile-tab-navigation" className="lg:hidden shrink-0 border-t border-slate-800/80 bg-[#070c17]/95 backdrop-blur-md px-6 py-2 flex items-center justify-around text-[10px] font-mono select-none h-[58px] z-40 shadow-2xl">
        <button
          type="button"
          onClick={() => {
            setMobileTab('map');
            appendLog("📱 VIEW SYS: Loaded interactive tactical Radar Map layer on mobile terminal.");
          }}
          className={`flex flex-col items-center gap-1 font-semibold transition cursor-pointer ${mobileTab === 'map' ? 'text-cyan-400' : 'text-slate-500 hover:text-slate-300'}`}
        >
          <Compass className={`h-4.5 w-4.5 ${mobileTab === 'map' ? 'stroke-[2px] scale-110 drop-shadow-[0_0_6px_rgba(34,211,238,0.4)]' : 'stroke-[1.5px]'}`} />
          <span>Radar Grid</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileTab('targets');
            appendLog("📱 VIEW SYS: Transmitted flight target database profile stream to mobile console.");
          }}
          className={`flex flex-col items-center gap-1 font-semibold transition cursor-pointer ${mobileTab === 'targets' ? 'text-cyan-400' : 'text-slate-500 hover:text-slate-300'}`}
        >
          <Radio className={`h-4.5 w-4.5 ${mobileTab === 'targets' ? 'stroke-[2px] scale-110 drop-shadow-[0_0_6px_rgba(34,211,238,0.4)]' : 'stroke-[1.5px]'}`} />
          <span>Targets</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileTab('telemetry');
            appendLog("📱 VIEW SYS: Triggering mobile visual display of active flight statistics and raw ADSB terminal telemetry feed.");
          }}
          className={`flex flex-col items-center gap-1 font-semibold transition cursor-pointer ${mobileTab === 'telemetry' ? 'text-[#38bdf8]' : 'text-slate-500 hover:text-slate-300'}`}
        >
          <Activity className={`h-4.5 w-4.5 ${mobileTab === 'telemetry' ? 'stroke-[2px] scale-110 drop-shadow-[0_0_6px_rgba(56,189,248,0.4)]' : 'stroke-[1.5px]'}`} />
          <span>Telemetry Docs</span>
        </button>
      </nav>
    </div>
  );
}
