import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BakedTrack } from './trackDefinitions';
import { GraphicsQuality } from '../../types/controller';

interface TrackSceneProps {
  baked: BakedTrack;
  quality: GraphicsQuality;
}

function createRoadTexture(roadColor: string, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = roadColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle asphalt speckle
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
    }

    // Side lane lines
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(10, 0, 6, 256);
    ctx.fillRect(240, 0, 6, 256);

    // Center dashed stripe
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(124, 20, 8, 92);
    ctx.fillRect(124, 148, 8, 92);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture(c1: string, c2: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = c2;
    ctx.fillRect(0, 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 96);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#FFFFFF' : '#0F172A';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(
  baked: BakedTrack,
  innerOffset: number,
  outerOffset: number,
  yOffset: number
): THREE.BufferGeometry {
  const { samples } = baked;
  const count = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= count; i++) {
    const s = samples[i % count];
    const pInner = s.point.clone().addScaledVector(s.right, innerOffset);
    const pOuter = s.point.clone().addScaledVector(s.right, outerOffset);

    positions.push(pInner.x, pInner.y + yOffset, pInner.z);
    positions.push(pOuter.x, pOuter.y + yOffset, pOuter.z);

    const v = i / count;
    uvs.push(0, v);
    uvs.push(1, v);
  }

  for (let i = 0; i < count; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function isInRanges(t: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([start, end]) => t >= start && t <= end);
}

export const TrackScene: React.FC<TrackSceneProps> = ({ baked, quality }) => {
  const { definition, samples } = baked;
  const halfW = definition.roadHalfWidth;

  const roadGeo = useMemo(
    () => buildRibbonGeometry(baked, -halfW, halfW, 0.02),
    [baked, halfW]
  );
  const leftCurbGeo = useMemo(
    () => buildRibbonGeometry(baked, -halfW - 1.2, -halfW, 0.05),
    [baked, halfW]
  );
  const rightCurbGeo = useMemo(
    () => buildRibbonGeometry(baked, halfW, halfW + 1.2, 0.05),
    [baked, halfW]
  );

  const roadTex = useMemo(
    () => createRoadTexture(definition.roadColor, definition.accentColor),
    [definition.roadColor, definition.accentColor]
  );
  const curbTex = useMemo(
    () => createCurbTexture(definition.curbPrimary, definition.curbSecondary),
    [definition.curbPrimary, definition.curbSecondary]
  );
  const checkerTex = useMemo(() => createCheckerTexture(), []);

  useEffect(() => {
    return () => {
      roadGeo.dispose();
      leftCurbGeo.dispose();
      rightCurbGeo.dispose();
      roadTex.dispose();
      curbTex.dispose();
      checkerTex.dispose();
    };
  }, [roadGeo, leftCurbGeo, rightCurbGeo, roadTex, curbTex, checkerTex]);

  // Start / finish arch transform at t = 0
  const startTransform = useMemo(() => {
    const s = samples[0];
    const angle = Math.atan2(s.tangent.x, s.tangent.z);
    return { pos: s.point, angle };
  }, [samples]);

  // Bridges, Tunnels, Lamps, and Scenery placement
  const { bridgeSegments, tunnelArches, lampPositions, sceneryInstances } = useMemo(() => {
    const bridges: Array<{ pos: [number, number, number]; rotY: number }> = [];
    const tunnels: Array<{ pos: [number, number, number]; rotY: number }> = [];
    const lamps: Array<{ pos: [number, number, number]; rotY: number }> = [];
    const scenery: Array<{ pos: [number, number, number]; scale: number; rotY: number }> = [];

    const propStep = quality === 'LOW' ? 8 : quality === 'MEDIUM' ? 5 : 3;

    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i];
      const rotY = Math.atan2(s.tangent.x, s.tangent.z);

      if (isInRanges(s.t, definition.bridgeRanges) && i % 4 === 0) {
        bridges.push({ pos: [s.point.x, s.point.y, s.point.z], rotY });
      }
      if (isInRanges(s.t, definition.tunnelRanges) && i % 6 === 0) {
        tunnels.push({ pos: [s.point.x, s.point.y, s.point.z], rotY });
      }
      if (i % 12 === 0) {
        const side = (i / 12) % 2 === 0 ? 1 : -1;
        const p = s.point.clone().addScaledVector(s.right, side * (halfW + 2.2));
        lamps.push({ pos: [p.x, p.y, p.z], rotY });
      }
    }

    for (let i = 0; i < samples.length; i += propStep) {
      const s = samples[i];
      if (isInRanges(s.t, definition.bridgeRanges)) continue;
      for (const side of [-1, 1]) {
        const dist = halfW + 5 + ((i * 17 + (side > 0 ? 7 : 3)) % 14);
        const p = s.point.clone().addScaledVector(s.right, side * dist);
        const groundY = definition.id === 'sky-circuit' ? p.y - 2 : Math.max(0, p.y - 0.5);
        scenery.push({
          pos: [p.x, groundY, p.z],
          scale: 0.75 + ((i * 13) % 10) * 0.08,
          rotY: ((i * 47) % 360) * (Math.PI / 180),
        });
      }
    }

    return {
      bridgeSegments: bridges,
      tunnelArches: tunnels,
      lampPositions: lamps,
      sceneryInstances: scenery,
    };
  }, [samples, definition, halfW, quality]);

  // Instanced scenery mesh refs
  const sceneryBaseRef = useRef<THREE.InstancedMesh | null>(null);
  const sceneryTopRef = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    const baseMesh = sceneryBaseRef.current;
    const topMesh = sceneryTopRef.current;
    if (!baseMesh) return;

    const dummy = new THREE.Object3D();
    const isCity = definition.id === 'neon-city';
    const isSky = definition.id === 'sky-circuit';
    const isDesert = definition.id === 'desert-rush';

    sceneryInstances.forEach((item, idx) => {
      dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
      dummy.rotation.set(0, item.rotY, 0);

      if (isCity) {
        const h = 10 + (idx % 6) * 5 * item.scale;
        dummy.position.y = h / 2 - 0.5;
        dummy.scale.set(4.5 * item.scale, h, 4.5 * item.scale);
      } else if (isSky) {
        dummy.scale.set(3.2 * item.scale, 1.3 * item.scale, 3.2 * item.scale);
      } else if (isDesert) {
        dummy.position.y = item.pos[1] + 2.2 * item.scale;
        dummy.scale.set(1.4 * item.scale, 4.4 * item.scale, 1.4 * item.scale);
      } else {
        // Tree trunk
        dummy.position.y = item.pos[1] + 1.2 * item.scale;
        dummy.scale.set(item.scale, item.scale, item.scale);
      }

      dummy.updateMatrix();
      baseMesh.setMatrixAt(idx, dummy.matrix);

      if (topMesh) {
        dummy.position.set(item.pos[0], item.pos[1] + 3.6 * item.scale, item.pos[2]);
        dummy.scale.set(item.scale * 1.15, item.scale * 1.15, item.scale * 1.15);
        dummy.updateMatrix();
        topMesh.setMatrixAt(idx, dummy.matrix);
      }
    });

    baseMesh.instanceMatrix.needsUpdate = true;
    baseMesh.computeBoundingSphere();
    if (topMesh) {
      topMesh.instanceMatrix.needsUpdate = true;
      topMesh.computeBoundingSphere();
    }
  }, [sceneryInstances, definition.id]);

  // Boost pad positions
  const boostPads = useMemo(() => {
    return definition.boostPadTs.map((t) => {
      const idx = Math.floor(t * samples.length) % samples.length;
      const s = samples[idx];
      return {
        pos: [s.point.x, s.point.y + 0.08, s.point.z] as [number, number, number],
        rotY: Math.atan2(s.tangent.x, s.tangent.z),
      };
    });
  }, [definition.boostPadTs, samples]);

  const groundY = definition.id === 'sky-circuit' ? -18 : -0.4;

  return (
    <group>
      {/* Vast Ground / Cloud Sea Plane */}
      <mesh position={[30, groundY, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color={definition.groundColor} roughness={0.95} metalness={0.05} />
      </mesh>

      {/* Track Road Surface + Curbs */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial map={roadTex} roughness={0.78} metalness={0.1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={leftCurbGeo} receiveShadow>
        <meshStandardMaterial map={curbTex} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={rightCurbGeo} receiveShadow>
        <meshStandardMaterial map={curbTex} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>

      {/* Start / Finish Banner Arch */}
      <group
        position={[startTransform.pos.x, startTransform.pos.y, startTransform.pos.z]}
        rotation={[0, startTransform.angle, 0]}
      >
        {/* Checkered Strip on Road */}
        <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[halfW * 2, 3.6]} />
          <meshStandardMaterial map={checkerTex} roughness={0.6} />
        </mesh>
        {/* Left & Right Pillars */}
        <mesh position={[-halfW - 0.8, 4.2, 0]} castShadow>
          <boxGeometry args={[1.1, 8.4, 1.1]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[halfW + 0.8, 4.2, 0]} castShadow>
          <boxGeometry args={[1.1, 8.4, 1.1]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.6} />
        </mesh>
        {/* Top Glowing Banner */}
        <mesh position={[0, 8.1, 0]}>
          <boxGeometry args={[halfW * 2 + 2.8, 1.6, 1.2]} />
          <meshStandardMaterial
            color="#0F172A"
            emissive={definition.accentColor}
            emissiveIntensity={0.45}
            roughness={0.3}
          />
        </mesh>
      </group>

      {/* Bridge Guardrails & Pillars */}
      {bridgeSegments.map((b, i) => (
        <group key={`bridge-${i}`} position={b.pos} rotation={[0, b.rotY, 0]}>
          <mesh position={[-halfW - 0.6, 0.75, 0]}>
            <boxGeometry args={[0.45, 1.4, 7.5]} />
            <meshStandardMaterial
              color={definition.accentColor}
              emissive={definition.accentColor}
              emissiveIntensity={0.35}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[halfW + 0.6, 0.75, 0]}>
            <boxGeometry args={[0.45, 1.4, 7.5]} />
            <meshStandardMaterial
              color={definition.accentColor}
              emissive={definition.accentColor}
              emissiveIntensity={0.35}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[-halfW + 1, -4.5, 0]}>
            <cylinderGeometry args={[0.6, 0.8, 9, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.7} />
          </mesh>
          <mesh position={[halfW - 1, -4.5, 0]}>
            <cylinderGeometry args={[0.6, 0.8, 9, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Tunnel Arches */}
      {tunnelArches.map((t, i) => (
        <group key={`tunnel-${i}`} position={t.pos} rotation={[0, t.rotY, 0]}>
          <mesh position={[0, 1.5, 0]}>
            <torusGeometry args={[halfW + 0.8, 0.75, 8, 18, Math.PI]} />
            <meshStandardMaterial
              color={definition.id === 'neon-city' ? '#1E293B' : '#475569'}
              emissive={definition.accentColor}
              emissiveIntensity={definition.id === 'neon-city' ? 0.6 : 0.15}
              roughness={0.5}
            />
          </mesh>
        </group>
      ))}

      {/* Track Lights */}
      {lampPositions.map((l, i) => (
        <group key={`lamp-${i}`} position={l.pos} rotation={[0, l.rotY, 0]}>
          <mesh position={[0, 3.0, 0]}>
            <cylinderGeometry args={[0.14, 0.2, 6, 6]} />
            <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[0, 6.1, 0]}>
            <sphereGeometry args={[0.42, 8, 8]} />
            <meshStandardMaterial
              color={definition.accentColor}
              emissive={definition.accentColor}
              emissiveIntensity={1.6}
            />
          </mesh>
        </group>
      ))}

      {/* Boost Pads */}
      {boostPads.map((bp, i) => (
        <mesh
          key={`boost-${i}`}
          position={bp.pos}
          rotation={[-Math.PI / 2, 0, bp.rotY]}
        >
          <planeGeometry args={[5.5, 4.5]} />
          <meshBasicMaterial color="#00E5FF" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Instanced Environment Props (Trees / Skyscrapers / Desert Spires / Clouds) */}
      {sceneryInstances.length > 0 && definition.id === 'green-valley' && (
        <>
          <instancedMesh
            ref={sceneryBaseRef}
            args={[undefined, undefined, sceneryInstances.length]}
          >
            <cylinderGeometry args={[0.45, 0.65, 2.8, 7]} />
            <meshStandardMaterial color="#78350F" roughness={0.9} />
          </instancedMesh>
          <instancedMesh
            ref={sceneryTopRef}
            args={[undefined, undefined, sceneryInstances.length]}
          >
            <coneGeometry args={[2.3, 4.8, 7]} />
            <meshStandardMaterial color="#22C55E" roughness={0.8} />
          </instancedMesh>
        </>
      )}

      {sceneryInstances.length > 0 && definition.id === 'neon-city' && (
        <instancedMesh
          ref={sceneryBaseRef}
          args={[undefined, undefined, sceneryInstances.length]}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color="#1E293B"
            emissive="#8B5CF6"
            emissiveIntensity={0.28}
            roughness={0.35}
            metalness={0.7}
          />
        </instancedMesh>
      )}

      {sceneryInstances.length > 0 && definition.id === 'desert-rush' && (
        <instancedMesh
          ref={sceneryBaseRef}
          args={[undefined, undefined, sceneryInstances.length]}
        >
          <coneGeometry args={[1.9, 2.2, 6]} />
          <meshStandardMaterial color="#9A3412" roughness={0.9} />
        </instancedMesh>
      )}

      {sceneryInstances.length > 0 && definition.id === 'sky-circuit' && (
        <instancedMesh
          ref={sceneryBaseRef}
          args={[undefined, undefined, sceneryInstances.length]}
        >
          <icosahedronGeometry args={[1.6, 1]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.85} />
        </instancedMesh>
      )}
    </group>
  );
};
