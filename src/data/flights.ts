export interface Airport {
  id: string;
  code: string;
  city: string;
  country: string;
  x: number; // SVG X coordinate (0 - 1000)
  y: number; // SVG Y coordinate (0 - 500)
}

export interface Flight {
  id: string;
  callsign: string;
  airline: string;
  airlineCode: string;
  aircraft: string;
  origin: string;
  destination: string;
  originCity: string;
  destinationCity: string;
  departureTime: string;
  arrivalTime: string;
  progress: number; // 0 to 100
  altitude: number; // feet
  speed: number; // knots
  heading: number; // degrees
  squawk: string; // transponder code
  status: 'en_route' | 'climbing' | 'descending' | 'landed' | 'delayed' | 'emergency';
  routePoints: { x: number; y: number }[];
}

export const AIRPORTS: Record<string, Airport> = {
  JFK: { id: 'JFK', code: 'JFK', city: 'New York', country: 'United States', x: 260, y: 160 },
  LAX: { id: 'LAX', code: 'LAX', city: 'Los Angeles', country: 'United States', x: 120, y: 190 },
  LHR: { id: 'LHR', code: 'LHR', city: 'London', country: 'United Kingdom', x: 480, y: 120 },
  CDG: { id: 'CDG', code: 'CDG', city: 'Paris', country: 'France', x: 512, y: 135 },
  DXB: { id: 'DXB', code: 'DXB', city: 'Dubai', country: 'United Arab Emirates', x: 670, y: 210 },
  HND: { id: 'HND', code: 'HND', city: 'Tokyo', country: 'Japan', x: 860, y: 175 },
  SIN: { id: 'SIN', code: 'SIN', city: 'Singapore', country: 'Singapore', x: 800, y: 290 },
  SYD: { id: 'SYD', code: 'SYD', city: 'Sydney', country: 'Australia', x: 910, y: 420 },
  GRU: { id: 'GRU', code: 'GRU', city: 'São Paulo', country: 'Brazil', x: 380, y: 380 },
  CPT: { id: 'CPT', code: 'CPT', city: 'Cape Town', country: 'South Africa', x: 550, y: 410 },
};

// Generates an arc path (Bézier curve control points) between two airport coordinates
export function generateArcPath(fromX: number, fromY: number, toX: number, toY: number, numPoints = 100): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  
  // Calculate midpoints and vector
  const midX = (fromX + toX) / 2;
  const midY = (fromY + toY) / 2;
  
  // Perpendicular vector for height offset (produces the arc effect)
  const dx = toX - fromX;
  const dy = toY - fromY;
  const length = Math.sqrt(dx * dx + dy * dy);
  
  // Scale offset based on distance
  const arcHeight = Math.min(length * 0.18, 120); 
  
  // Normal vector pointing upwards-ish
  const nx = -dy / length;
  const ny = dx / length;
  
  // Control point for quadratic Bézier
  const cx = midX + nx * arcHeight;
  const cy = midY + ny * arcHeight;
  
  for (let i = 0; i <= numPoints; i++) {
    const t = i / numPoints;
    // Quadratic Bézier curve equation: B(t) = (1-t)^2 * P0 + 2*(1-t)*t * P1 + t^2 * P2
    const x = Math.round((1 - t) * (1 - t) * fromX + 2 * (1 - t) * t * cx + t * t * toX);
    const y = Math.round((1 - t) * (1 - t) * fromY + 2 * (1 - t) * t * cy + t * t * toY);
    points.push({ x, y });
  }
  
  return points;
}

// Initial flight data
export const INITIAL_FLIGHTS: Flight[] = [
  {
    id: 'f-1',
    callsign: 'BAW227',
    airline: 'British Airways',
    airlineCode: 'BAW',
    aircraft: 'Boeing 777-300ER',
    origin: 'LHR',
    destination: 'JFK',
    originCity: 'London',
    destinationCity: 'New York',
    departureTime: '11:15 AM',
    arrivalTime: '02:35 PM',
    progress: 62,
    altitude: 36000,
    speed: 495,
    heading: 265,
    squawk: '3312',
    status: 'en_route',
    routePoints: generateArcPath(AIRPORTS.LHR.x, AIRPORTS.LHR.y, AIRPORTS.JFK.x, AIRPORTS.JFK.y),
  },
  {
    id: 'f-2',
    callsign: 'SIA12',
    airline: 'Singapore Airlines',
    airlineCode: 'SIA',
    aircraft: 'Airbus A350-900',
    origin: 'SIN',
    destination: 'HND',
    originCity: 'Singapore',
    destinationCity: 'Tokyo',
    departureTime: '08:45 AM',
    arrivalTime: '04:10 PM',
    progress: 42,
    altitude: 39000,
    speed: 512,
    heading: 32,
    squawk: '4702',
    status: 'en_route',
    routePoints: generateArcPath(AIRPORTS.SIN.x, AIRPORTS.SIN.y, AIRPORTS.HND.x, AIRPORTS.HND.y),
  },
  {
    id: 'f-3',
    callsign: 'UAE201',
    airline: 'Emirates',
    airlineCode: 'UAE',
    aircraft: 'Airbus A380-800',
    origin: 'DXB',
    destination: 'LHR',
    originCity: 'Dubai',
    destinationCity: 'London',
    departureTime: '07:45 AM',
    arrivalTime: '12:15 PM',
    progress: 88,
    altitude: 12500,
    speed: 280,
    heading: 305,
    squawk: '2105',
    status: 'descending',
    routePoints: generateArcPath(AIRPORTS.DXB.x, AIRPORTS.DXB.y, AIRPORTS.LHR.x, AIRPORTS.LHR.y),
  },
  {
    id: 'f-4',
    callsign: 'DAL83',
    airline: 'Delta Air Lines',
    airlineCode: 'DAL',
    aircraft: 'Airbus A330-900neo',
    origin: 'CDG',
    destination: 'LAX',
    originCity: 'Paris',
    destinationCity: 'Los Angeles',
    departureTime: '01:20 PM',
    arrivalTime: '04:15 PM',
    progress: 25,
    altitude: 31000,
    speed: 460,
    heading: 310,
    squawk: '5561',
    status: 'climbing',
    routePoints: generateArcPath(AIRPORTS.CDG.x, AIRPORTS.CDG.y, AIRPORTS.LAX.x, AIRPORTS.LAX.y),
  },
  {
    id: 'f-5',
    callsign: 'QFA64',
    airline: 'Qantas',
    airlineCode: 'QFA',
    aircraft: 'Boeing 787-9 Dreamliner',
    origin: 'SYD',
    destination: 'LAX',
    originCity: 'Sydney',
    destinationCity: 'Los Angeles',
    departureTime: '09:00 PM',
    arrivalTime: '05:30 PM',
    progress: 14,
    altitude: 34000,
    speed: 535,
    heading: 45,
    squawk: '1207',
    status: 'en_route',
    routePoints: generateArcPath(AIRPORTS.SYD.x, AIRPORTS.SYD.y, AIRPORTS.LAX.x, AIRPORTS.LAX.y),
  },
  {
    id: 'f-6',
    callsign: 'TAM8064',
    airline: 'LATAM Airlines',
    airlineCode: 'TAM',
    aircraft: 'Boeing 767-300',
    origin: 'GRU',
    destination: 'CPT',
    originCity: 'São Paulo',
    destinationCity: 'Cape Town',
    departureTime: '11:40 AM',
    arrivalTime: '09:50 PM',
    progress: 49,
    altitude: 37000,
    speed: 485,
    heading: 105,
    squawk: '7114',
    status: 'en_route',
    routePoints: generateArcPath(AIRPORTS.GRU.x, AIRPORTS.GRU.y, AIRPORTS.CPT.x, AIRPORTS.CPT.y),
  },
  {
    id: 'f-7',
    callsign: 'JAL41',
    airline: 'Japan Airlines',
    airlineCode: 'JAL',
    aircraft: 'Boeing 787-9',
    origin: 'HND',
    destination: 'LHR',
    originCity: 'Tokyo',
    destinationCity: 'London',
    departureTime: '12:05 AM',
    arrivalTime: '06:20 AM',
    progress: 95,
    altitude: 3200,
    speed: 155,
    heading: 260,
    squawk: '4221',
    status: 'descending',
    routePoints: generateArcPath(AIRPORTS.HND.x, AIRPORTS.HND.y, AIRPORTS.LHR.x, AIRPORTS.LHR.y),
  }
];

// List of random flight prefixes, callsigns, airports and airlines for injecting new live flights
export const AIRLINES = [
  { name: 'Lufthansa', code: 'DLH' },
  { name: 'Air France', code: 'AFR' },
  { name: 'Qatar Airways', code: 'QTR' },
  { name: 'United Airlines', code: 'UAL' },
  { name: 'KLM Royal Dutch Airlines', code: 'KLM' },
  { name: 'Cathay Pacific', code: 'CPA' },
  { name: 'Turkish Airlines', code: 'THY' },
  { name: 'Korean Air', code: 'KAL' },
];

export const AIRCRAFTS = [
  'Airbus A320neo',
  'Airbus A350-1000',
  'Airbus A380-800',
  'Boeing 737 MAX 9',
  'Boeing 777F',
  'Boeing 787-10 Dreamliner',
  'Bombardier CRJ-900',
  'Embraer E195-E2'
];

/**
 * Calculates a point on the arc given progress (0 to 100)
 */
export function getFlightPosition(flight: Flight): { x: number; y: number; heading: number } {
  const points = flight.routePoints;
  if (!points || points.length === 0) {
    return { x: 0, y: 0, heading: 0 };
  }
  
  // Map progress (0-100) to index array (e.g. 0-100)
  const indexFloat = (flight.progress / 100) * (points.length - 1);
  const index = Math.floor(indexFloat);
  const fract = indexFloat - index;
  
  const currentPoint = points[index];
  const nextPoint = points[index + 1] || currentPoint;
  
  // Linear interpolation for smooth sub-point coordinate
  const x = currentPoint.x + (nextPoint.x - currentPoint.x) * fract;
  const y = currentPoint.y + (nextPoint.y - currentPoint.y) * fract;
  
  // Calculate relative heading angle from the delta coordinates
  let heading = flight.heading;
  if (nextPoint.x !== currentPoint.x || nextPoint.y !== currentPoint.y) {
    const angleRad = Math.atan2(nextPoint.y - currentPoint.y, nextPoint.x - currentPoint.x);
    heading = (angleRad * 180) / Math.PI;
    if (heading < 0) heading += 360;
  }
  
  return { x: Math.round(x), y: Math.round(y), heading: Math.round(heading) };
}
