import * as THREE from 'three';

export interface TrackDefinition {
  id: string;
  name: string;
  subtitle: string;
  difficulty: 'Mudah' | 'Menengah' | 'Tantangan';
  skyColor: string;
  fogColor: string;
  groundColor: string;
  roadColor: string;
  curbPrimary: string;
  curbSecondary: string;
  accentColor: string;
  roadHalfWidth: number;
  controlPoints: Array<[number, number, number]>;
  bridgeRanges: Array<[number, number]>; // curve t ranges
  tunnelRanges: Array<[number, number]>; // curve t ranges
  boostPadTs: number[];
  itemBoxTs: number[];
}

export const TRACK_DEFINITIONS: TrackDefinition[] = [
  {
    id: 'green-valley',
    name: 'GREEN VALLEY',
    subtitle: 'Lintasan lembah hijau dengan bukit, jembatan kayu, dan terowongan batu',
    difficulty: 'Mudah',
    skyColor: '#38BDF8',
    fogColor: '#7DD3FC',
    groundColor: '#15803D',
    roadColor: '#334155',
    curbPrimary: '#EF4444',
    curbSecondary: '#F8FAFC',
    accentColor: '#A3FF12',
    roadHalfWidth: 8.5,
    controlPoints: [
      [0, 0, 0],
      [0, 0, -52],
      [28, 3.5, -96],
      [78, 6.0, -92],
      [112, 2.0, -52],
      [96, 0, -4],
      [62, 0, 28],
      [88, 5.5, 72],
      [48, 8.0, 108],
      [-8, 3.5, 96],
      [-32, 0, 56],
      [-14, 0, 24],
    ],
    bridgeRanges: [[0.56, 0.68]],
    tunnelRanges: [[0.18, 0.28]],
    boostPadTs: [0.12, 0.45, 0.78],
    itemBoxTs: [0.08, 0.34, 0.62, 0.86],
  },
  {
    id: 'neon-city',
    name: 'NEON CITY',
    subtitle: 'Sirkuit metropolis malam dengan gedung neon, jembatan layang, dan terowongan laser',
    difficulty: 'Menengah',
    skyColor: '#090D1F',
    fogColor: '#131B3A',
    groundColor: '#0B1120',
    roadColor: '#1E293B',
    curbPrimary: '#00E5FF',
    curbSecondary: '#EC4899',
    accentColor: '#00E5FF',
    roadHalfWidth: 8.2,
    controlPoints: [
      [0, 0, 0],
      [0, 0, -64],
      [46, 0, -104],
      [104, 6.5, -86],
      [120, 6.5, -24],
      [78, 0, 14],
      [106, 0, 68],
      [62, 4.0, 114],
      [-14, 4.0, 106],
      [-58, 0, 66],
      [-46, 0, 18],
      [-16, 0, 22],
    ],
    bridgeRanges: [[0.24, 0.38]],
    tunnelRanges: [[0.64, 0.76]],
    boostPadTs: [0.16, 0.5, 0.84],
    itemBoxTs: [0.1, 0.38, 0.58, 0.88],
  },
  {
    id: 'desert-rush',
    name: 'DESERT RUSH',
    subtitle: 'Ngarai gurun matahari terbenam dengan tikungan tajam dan jembatan tebing',
    difficulty: 'Tantangan',
    skyColor: '#EA580C',
    fogColor: '#FB923C',
    groundColor: '#C2410C',
    roadColor: '#44403C',
    curbPrimary: '#FACC15',
    curbSecondary: '#78350F',
    accentColor: '#F97316',
    roadHalfWidth: 7.8,
    controlPoints: [
      [0, 0, 0],
      [0, 0, -56],
      [54, 4.0, -92],
      [96, 7.0, -48],
      [44, 2.0, -18],
      [104, 0, 24],
      [94, 0, 86],
      [34, 6.0, 112],
      [-24, 9.0, 74],
      [-68, 4.0, 88],
      [-74, 0, 32],
      [-22, 0, 20],
    ],
    bridgeRanges: [[0.62, 0.74]],
    tunnelRanges: [[0.14, 0.25]],
    boostPadTs: [0.09, 0.42, 0.78],
    itemBoxTs: [0.12, 0.35, 0.65, 0.9],
  },
  {
    id: 'sky-circuit',
    name: 'SKY CIRCUIT',
    subtitle: 'Lintasan futuristik melayang di atas awan dengan jembatan energi dan loop langit',
    difficulty: 'Tantangan',
    skyColor: '#1D4ED8',
    fogColor: '#60A5FA',
    groundColor: '#1E3A8A',
    roadColor: '#1E293B',
    curbPrimary: '#A3FF12',
    curbSecondary: '#00E5FF',
    accentColor: '#8B5CF6',
    roadHalfWidth: 8.4,
    controlPoints: [
      [0, 8, 0],
      [0, 8, -62],
      [42, 13, -106],
      [98, 16, -78],
      [112, 11, -14],
      [66, 8, 22],
      [92, 14, 78],
      [38, 17, 118],
      [-32, 12, 98],
      [-64, 9, 44],
      [-36, 8, 14],
    ],
    bridgeRanges: [[0.2, 0.36], [0.58, 0.74]],
    tunnelRanges: [[0.42, 0.52]],
    boostPadTs: [0.12, 0.46, 0.8],
    itemBoxTs: [0.08, 0.32, 0.6, 0.86],
  },
];

export function getTrackDefinition(trackId: string): TrackDefinition {
  return TRACK_DEFINITIONS.find((t) => t.id === trackId) || TRACK_DEFINITIONS[0];
}

export interface TrackSample {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
}

export interface BakedTrack {
  definition: TrackDefinition;
  curve: THREE.CatmullRomCurve3;
  samples: TrackSample[];
  totalLength: number;
}

const UP = new THREE.Vector3(0, 1, 0);

export function bakeTrack(trackId: string, sampleCount = 240): BakedTrack {
  const definition = getTrackDefinition(trackId);
  const vectors = definition.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vectors, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const samples: TrackSample[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleCount;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    samples.push({ t, point, tangent, right });
  }

  return {
    definition,
    curve,
    samples,
    totalLength,
  };
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  closestPoint: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  lateralOffset: number;
}

export function projectOntoTrack(
  baked: BakedTrack,
  pos: THREE.Vector3,
  outPoint: THREE.Vector3,
  outTangent: THREE.Vector3,
  outRight: THREE.Vector3
): TrackProjection {
  const { samples } = baked;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i].point;
    const dx = pos.x - s.x;
    const dz = pos.z - s.z;
    const dy = (pos.y - s.y) * 0.35;
    const dSq = dx * dx + dz * dz + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  const chosen = samples[bestIdx];
  outPoint.copy(chosen.point);
  outTangent.copy(chosen.tangent);
  outRight.copy(chosen.right);

  const lateralOffset =
    (pos.x - chosen.point.x) * chosen.right.x + (pos.z - chosen.point.z) * chosen.right.z;

  return {
    sampleIndex: bestIdx,
    t: chosen.t,
    closestPoint: outPoint,
    tangent: outTangent,
    right: outRight,
    lateralOffset,
  };
}
