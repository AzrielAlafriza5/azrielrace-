export interface VehicleSpec {
  id: string;
  name: string;
  tagline: string;
  silhouette: 'formula' | 'gt' | 'drift' | 'cyber' | 'monster' | 'dart' | 'stealth' | 'beast';
  defaultColor: string;
  accentColor: string;
  stats: {
    maxSpeed: number;     // 1-100
    acceleration: number; // 1-100
    handling: number;     // 1-100
    drift: number;        // 1-100
    nitro: number;        // 1-100
  };
}

export const VEHICLE_CATALOG: VehicleSpec[] = [
  {
    id: 'speedster',
    name: 'Speedster',
    tagline: 'Formula aero untuk top speed maksimal di trek lurus',
    silhouette: 'formula',
    defaultColor: '#00E5FF',
    accentColor: '#A3FF12',
    stats: { maxSpeed: 94, acceleration: 80, handling: 78, drift: 74, nitro: 84 },
  },
  {
    id: 'thunder-gt',
    name: 'Thunder GT',
    tagline: 'Supercar arcade seimbang dengan akselerasi turbo stabil',
    silhouette: 'gt',
    defaultColor: '#EC4899',
    accentColor: '#00E5FF',
    stats: { maxSpeed: 88, acceleration: 86, handling: 82, drift: 80, nitro: 86 },
  },
  {
    id: 'neon-drift',
    name: 'Neon Drift',
    tagline: 'Chassis lincah spesialis tikungan tajam & drift beruntun',
    silhouette: 'drift',
    defaultColor: '#A3FF12',
    accentColor: '#8B5CF6',
    stats: { maxSpeed: 82, acceleration: 84, handling: 94, drift: 98, nitro: 80 },
  },
  {
    id: 'cyber-kart',
    name: 'Cyber Kart',
    tagline: 'Desain wedge futuristik dengan tarikan awal kilat',
    silhouette: 'cyber',
    defaultColor: '#8B5CF6',
    accentColor: '#00E5FF',
    stats: { maxSpeed: 84, acceleration: 95, handling: 88, drift: 85, nitro: 82 },
  },
  {
    id: 'monster-kart',
    name: 'Monster Kart',
    tagline: 'Ban besar kokoh, stabil saat tabrakan & tanjakan bukit',
    silhouette: 'monster',
    defaultColor: '#F97316',
    accentColor: '#FACC15',
    stats: { maxSpeed: 86, acceleration: 78, handling: 76, drift: 72, nitro: 88 },
  },
  {
    id: 'turbo-racer',
    name: 'Turbo Racer',
    tagline: 'Sirip ganda aerodinamis dengan efisiensi nitro tinggi',
    silhouette: 'dart',
    defaultColor: '#38BDF8',
    accentColor: '#FACC15',
    stats: { maxSpeed: 90, acceleration: 85, handling: 84, drift: 82, nitro: 92 },
  },
  {
    id: 'shadow-x',
    name: 'Shadow X',
    tagline: 'Sayap delta presisi untuk cornering agresif berkecepatan tinggi',
    silhouette: 'stealth',
    defaultColor: '#6366F1',
    accentColor: '#EC4899',
    stats: { maxSpeed: 87, acceleration: 88, handling: 92, drift: 90, nitro: 85 },
  },
  {
    id: 'nitro-beast',
    name: 'Nitro Beast',
    tagline: 'Mesin turbin ganda dengan ledakan nitro paling brutal',
    silhouette: 'beast',
    defaultColor: '#EF4444',
    accentColor: '#A3FF12',
    stats: { maxSpeed: 92, acceleration: 82, handling: 75, drift: 78, nitro: 98 },
  },
];

export function getVehicleSpec(vehicleId: string): VehicleSpec {
  return VEHICLE_CATALOG.find((v) => v.id === vehicleId) || VEHICLE_CATALOG[0];
}
