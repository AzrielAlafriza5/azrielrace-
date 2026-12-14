import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ControllerInputPayload,
  GraphicsQuality,
  PlayerSlot,
  PowerUpType,
  RaceResultEntry,
} from '../../types/controller';
import { bakeTrack } from '../tracks/trackDefinitions';
import { TrackScene } from '../tracks/TrackScene';
import { KartMesh } from '../vehicles/KartMesh';
import {
  createInitialKarts,
  createItemBoxes,
  HazardObject,
  KartRuntimeState,
  stepRacePhysics,
} from '../physics/kartPhysics';
import { ItemWorldObjects } from '../items/ItemWorldObjects';

export interface PlayerHudSnapshot {
  slot: number;
  controllerId: string;
  name: string;
  colorHex: string;
  speedKmh: number;
  lap: number;
  rank: number;
  nitroFuel: number;
  isBoosting: boolean;
  isDrifting: boolean;
  itemHeld: PowerUpType | null;
  hasShield: boolean;
  finished: boolean;
}

export type RaceSoundEventType =
  | 'horn'
  | 'item'
  | 'item_use'
  | 'boost'
  | 'lap'
  | 'final_lap'
  | 'collision'
  | 'hazard';

interface SplitScreenEngineProps {
  players: PlayerSlot[];
  trackId: string;
  totalLaps: number;
  quality: GraphicsQuality;
  raceStarted: boolean;
  paused: boolean;
  inputsByPlayerRef: React.MutableRefObject<Record<string, ControllerInputPayload>>;
  onHudUpdate: (huds: PlayerHudSnapshot[], elapsedMs: number) => void;
  onRaceFinished: (results: RaceResultEntry[]) => void;
  onSoundEvent: (
    type: RaceSoundEventType,
    kart: KartRuntimeState,
    extra?: PowerUpType | number
  ) => void;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  scale: number;
}

const MAX_PARTICLES = 96;

const RaceWorld: React.FC<SplitScreenEngineProps> = ({
  players,
  trackId,
  totalLaps,
  quality,
  raceStarted,
  paused,
  inputsByPlayerRef,
  onHudUpdate,
  onRaceFinished,
  onSoundEvent,
}) => {
  const { gl, scene, size } = useThree();

  const bakedTrack = useMemo(() => bakeTrack(trackId, 240), [trackId]);
  const kartsRef = useRef<KartRuntimeState[]>(createInitialKarts(players, bakedTrack));
  const itemBoxesRef = useRef(createItemBoxes(bakedTrack));
  const hazardsRef = useRef<HazardObject[]>([]);
  const kartGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const raceElapsedMsRef = useRef(0);
  const hudThrottleRef = useRef(0);
  const finishedEmittedRef = useRef(false);

  // Studio Environment Map for metallic paint reflections
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  // Dedicated PerspectiveCamera per player
  const cameras = useMemo(() => {
    return players.map((_, idx) => {
      const cam = new THREE.PerspectiveCamera(62, 1, 0.2, 450);
      const k = kartsRef.current[idx];
      if (k) {
        cam.position.set(
          k.position.x + Math.sin(k.heading) * 7.5,
          k.position.y + 3.6,
          k.position.z + Math.cos(k.heading) * 7.5
        );
        cam.lookAt(k.position.x, k.position.y + 1.0, k.position.z);
      }
      return cam;
    });
  }, [players.length]);

  // Pooled particle system for dust, tire smoke, drift sparks, and nitro burst
  const particleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const particlesRef = useRef<ParticleSlot[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      life: 0,
      maxLife: 0.4,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      color: new THREE.Color('#E2E8F0'),
      scale: 0.3,
    }))
  );
  const particleCursorRef = useRef(0);
  const particleDummy = useMemo(() => new THREE.Object3D(), []);

  const spawnParticle = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hex: string,
    scale: number,
    maxLife = 0.4
  ) => {
    const idx = particleCursorRef.current % MAX_PARTICLES;
    particleCursorRef.current += 1;
    const p = particlesRef.current[idx];
    p.active = true;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.color.set(hex);
    p.scale = scale;
  };

  // Pre-allocated camera vectors
  const _camTarget = useMemo(() => new THREE.Vector3(), []);
  const _lookTarget = useMemo(() => new THREE.Vector3(), []);

  // Priority 1 takes over rendering for multi-camera split-screen!
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (!paused) {
      if (raceStarted) {
        raceElapsedMsRef.current += dt * 1000;
      }

      stepRacePhysics(
        kartsRef.current,
        inputsByPlayerRef.current,
        bakedTrack,
        itemBoxesRef.current,
        hazardsRef.current,
        totalLaps,
        raceElapsedMsRef.current,
        raceStarted,
        dt,
        {
          onHorn: (k) => onSoundEvent('horn', k),
          onItemPickup: (k) => onSoundEvent('item', k),
          onItemUse: (k, item) => onSoundEvent('item_use', k, item),
          onBoost: (k) => onSoundEvent('boost', k),
          onFinishLap: (k, isFinalLap) => onSoundEvent(isFinalLap ? 'final_lap' : 'lap', k),
          onCollision: (k, intensity) => onSoundEvent('collision', k, intensity),
          onHazardHit: (k) => onSoundEvent('hazard', k),
        }
      );
    }

    // Update 3D kart transforms & spawn dust/drift/nitro particles
    kartsRef.current.forEach((kart, idx) => {
      const grp = kartGroupRefs.current[idx];
      if (grp) {
        grp.position.copy(kart.position);
        grp.rotation.y = kart.heading;
      }

      if (!paused && raceStarted && Math.abs(kart.speed) > 10) {
        if (kart.boostTimer > 0) {
          spawnParticle(
            kart.position.x + Math.sin(kart.heading) * 1.4,
            kart.position.y + 0.4,
            kart.position.z + Math.cos(kart.heading) * 1.4,
            (Math.random() - 0.5) * 2,
            0.8 + Math.random(),
            (Math.random() - 0.5) * 2,
            '#00E5FF',
            0.42,
            0.3
          );
        } else if (kart.driftActive) {
          spawnParticle(
            kart.position.x + Math.sin(kart.heading) * 1.1,
            kart.position.y + 0.18,
            kart.position.z + Math.cos(kart.heading) * 1.1,
            (Math.random() - 0.5) * 3,
            1.4,
            (Math.random() - 0.5) * 3,
            kart.driftCharge > 1.2 ? '#A3FF12' : '#FACC15',
            0.32,
            0.35
          );
        } else if (quality !== 'LOW' && Math.random() < 0.35) {
          spawnParticle(
            kart.position.x + Math.sin(kart.heading) * 1.2,
            kart.position.y + 0.15,
            kart.position.z + Math.cos(kart.heading) * 1.2,
            (Math.random() - 0.5) * 1.2,
            0.5,
            (Math.random() - 0.5) * 1.2,
            '#CBD5E1',
            0.26,
            0.38
          );
        }
      }
    });

    // Update particle instanced mesh
    const pMesh = particleMeshRef.current;
    if (pMesh) {
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particlesRef.current[i];
        if (!p.active) {
          particleDummy.position.set(0, -999, 0);
          particleDummy.scale.set(0.001, 0.001, 0.001);
          particleDummy.updateMatrix();
          pMesh.setMatrixAt(i, particleDummy.matrix);
          continue;
        }

        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.pos.addScaledVector(p.vel, dt);
        const s = p.scale * (p.life / p.maxLife);
        particleDummy.position.copy(p.pos);
        particleDummy.scale.set(s, s, s);
        particleDummy.updateMatrix();
        pMesh.setMatrixAt(i, particleDummy.matrix);
        pMesh.setColorAt(i, p.color);
      }
      pMesh.instanceMatrix.needsUpdate = true;
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    }

    // Update HUD at ~15Hz to keep React ultra-light
    hudThrottleRef.current += dt;
    if (hudThrottleRef.current >= 0.066) {
      hudThrottleRef.current = 0;
      const huds: PlayerHudSnapshot[] = kartsRef.current.map((k) => ({
        slot: k.slot,
        controllerId: k.controllerId,
        name: k.name,
        colorHex: k.colorHex,
        speedKmh: Math.round(Math.abs(k.speed) * 3.6),
        lap: k.lap,
        rank: k.rank,
        nitroFuel: Math.round(k.nitroFuel),
        isBoosting: k.boostTimer > 0,
        isDrifting: k.driftActive,
        itemHeld: k.itemHeld,
        hasShield: k.shieldTimer > 0,
        finished: k.finished,
      }));
      onHudUpdate(huds, raceElapsedMsRef.current);

      if (!finishedEmittedRef.current && kartsRef.current.every((k) => k.finished)) {
        finishedEmittedRef.current = true;
        const results: RaceResultEntry[] = [...kartsRef.current]
          .sort((a, b) => a.rank - b.rank)
          .map((k) => ({
            slot: k.slot as 1 | 2 | 3 | 4,
            controllerId: k.controllerId,
            name: k.name,
            colorHex: k.colorHex,
            vehicleId: k.vehicleId,
            position: k.rank,
            totalTimeMs: k.finishTimeMs || raceElapsedMsRef.current,
            lapsCompleted: k.lap,
            bestLapMs: k.bestLapMs || raceElapsedMsRef.current,
            finished: k.finished,
          }));
        onRaceFinished(results);
      }
    }

    // Split-Screen Viewport Rendering
    const w = size.width;
    const h = size.height;
    const count = cameras.length;

    gl.setScissorTest(true);

    cameras.forEach((cam, idx) => {
      const kart = kartsRef.current[idx];
      if (!kart) return;

      // Update smooth chase camera
      const backDist = kart.boostTimer > 0 ? 8.2 : 7.2;
      _camTarget.set(
        kart.position.x + Math.sin(kart.heading) * backDist,
        kart.position.y + 3.4,
        kart.position.z + Math.cos(kart.heading) * backDist
      );
      cam.position.x = THREE.MathUtils.damp(cam.position.x, _camTarget.x, 8.5, dt);
      cam.position.y = THREE.MathUtils.damp(cam.position.y, _camTarget.y, 7.5, dt);
      cam.position.z = THREE.MathUtils.damp(cam.position.z, _camTarget.z, 8.5, dt);

      _lookTarget.set(
        kart.position.x - Math.sin(kart.heading) * 6,
        kart.position.y + 1.2,
        kart.position.z - Math.cos(kart.heading) * 6
      );
      cam.lookAt(_lookTarget);

      const targetFov = kart.boostTimer > 0 ? 74 : 60 + Math.min(8, Math.abs(kart.speed) * 0.15);
      if (Math.abs(cam.fov - targetFov) > 0.2) {
        cam.fov = THREE.MathUtils.damp(cam.fov, targetFov, 7, dt);
        cam.updateProjectionMatrix();
      }

      // Compute viewport rect (WebGL Y=0 is bottom!)
      let vx = 0;
      let vy = 0;
      let vw = w;
      let vh = h;

      if (count === 2) {
        // Vertical split: Left = P1, Right = P2
        vw = Math.floor(w / 2);
        vx = idx === 0 ? 0 : vw;
      } else if (count === 3) {
        if (idx === 0) {
          vx = 0;
          vy = Math.floor(h / 2);
          vw = Math.floor(w / 2);
          vh = Math.ceil(h / 2);
        } else if (idx === 1) {
          vx = Math.floor(w / 2);
          vy = Math.floor(h / 2);
          vw = Math.ceil(w / 2);
          vh = Math.ceil(h / 2);
        } else {
          vx = 0;
          vy = 0;
          vw = w;
          vh = Math.floor(h / 2);
        }
      } else if (count === 4) {
        vw = Math.floor(w / 2);
        vh = Math.floor(h / 2);
        vx = idx % 2 === 0 ? 0 : vw;
        vy = idx < 2 ? vh : 0;
      }

      const aspect = vw / Math.max(1, vh);
      if (Math.abs(cam.aspect - aspect) > 0.01) {
        cam.aspect = aspect;
        cam.updateProjectionMatrix();
      }

      gl.setViewport(vx, vy, vw, vh);
      gl.setScissor(vx, vy, vw, vh);
      gl.render(scene, cam);
    });
  }, 1);

  const def = bakedTrack.definition;

  return (
    <>
      <color attach="background" args={[def.skyColor]} />
      <fog attach="fog" args={[def.fogColor, 65, 240]} />
      <hemisphereLight args={['#E0F2FE', '#1E293B', 0.95]} />
      <directionalLight
        position={[60, 110, 50]}
        intensity={1.65}
        castShadow={quality === 'HIGH'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      <TrackScene baked={bakedTrack} quality={quality} />
      <ItemWorldObjects itemBoxes={itemBoxesRef.current} hazards={hazardsRef.current} />

      {/* Player Karts */}
      {kartsRef.current.map((kart, idx) => (
        <KartVisualWrapper
          key={kart.controllerId}
          kart={kart}
          groupRef={(el) => {
            kartGroupRefs.current[idx] = el;
          }}
        />
      ))}

      {/* Pooled Particle System */}
      <instancedMesh
        ref={particleMeshRef}
        args={[undefined, undefined, MAX_PARTICLES]}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshBasicMaterial transparent opacity={0.85} />
      </instancedMesh>
    </>
  );
};

const KartVisualWrapper: React.FC<{
  kart: KartRuntimeState;
  groupRef: (el: THREE.Group | null) => void;
}> = ({ kart, groupRef }) => {
  return (
    <group ref={groupRef} position={kart.position} rotation={[0, kart.heading, 0]}>
      <KartMesh
        vehicleId={kart.vehicleId}
        paintColor={kart.vehicleColor}
        runtimeState={kart}
      />
    </group>
  );
};

export const SplitScreenRenderer: React.FC<SplitScreenEngineProps> = (props) => {
  const dpr: [number, number] =
    props.quality === 'LOW' ? [1, 1] : props.quality === 'MEDIUM' ? [1, 1.25] : [1, 2];

  return (
    <Canvas
      dpr={dpr}
      shadows={props.quality === 'HIGH'}
      gl={{
        antialias: props.quality !== 'LOW',
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
      }}
      className="w-full h-full"
    >
      <RaceWorld {...props} />
    </Canvas>
  );
};
