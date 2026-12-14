import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getVehicleSpec } from './vehicleCatalog';

import type { KartRuntimeState } from '../physics/kartPhysics';

interface KartMeshProps {
  vehicleId: string;
  paintColor?: string;
  steerAngle?: number;
  speedRatio?: number;
  isDrifting?: boolean;
  isBoosting?: boolean;
  hasShield?: boolean;
  isSlowed?: boolean;
  hornPulse?: number;
  spinOutAngle?: number;
  runtimeState?: KartRuntimeState;
}

export const KartMesh: React.FC<KartMeshProps> = ({
  vehicleId,
  paintColor,
  steerAngle = 0,
  speedRatio = 0,
  isDrifting = false,
  isBoosting = false,
  hasShield = false,
  isSlowed = false,
  hornPulse = 0,
  spinOutAngle = 0,
  runtimeState,
}) => {
  const spec = useMemo(() => getVehicleSpec(vehicleId), [vehicleId]);
  const primaryColor = paintColor || spec.defaultColor;
  const accentColor = spec.accentColor;

  const bodyGroupRef = useRef<THREE.Group | null>(null);
  const wheelFLRef = useRef<THREE.Group | null>(null);
  const wheelFRRef = useRef<THREE.Group | null>(null);
  const wheelRLRef = useRef<THREE.Mesh | null>(null);
  const wheelRRRef = useRef<THREE.Mesh | null>(null);
  const flameLRef = useRef<THREE.Mesh | null>(null);
  const flameRRef = useRef<THREE.Mesh | null>(null);
  const shieldRef = useRef<THREE.Mesh | null>(null);
  const hornRingRef = useRef<THREE.Mesh | null>(null);
  const bodyShellMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const isMonster = spec.silhouette === 'monster';
  const isFormula = spec.silhouette === 'formula' || spec.silhouette === 'dart';
  const isStealth = spec.silhouette === 'stealth' || spec.silhouette === 'cyber';
  const isBeast = spec.silhouette === 'beast';

  const wheelRadius = isMonster ? 0.44 : 0.34;
  const wheelWidth = isMonster ? 0.34 : 0.26;
  const chassisY = isMonster ? 0.48 : 0.36;

  useFrame((state, delta) => {
    const liveSteer = runtimeState ? runtimeState.steerAngle : steerAngle;
    const liveSpeedRatio = runtimeState ? runtimeState.speed / 45 : speedRatio;
    const liveDrifting = runtimeState ? runtimeState.driftActive : isDrifting;
    const liveBoosting = runtimeState ? runtimeState.boostTimer > 0 : isBoosting;
    const liveShield = runtimeState ? runtimeState.shieldTimer > 0 : hasShield;
    const liveSlowed = runtimeState ? runtimeState.slowTimer > 0 : isSlowed;
    const liveHorn = runtimeState ? runtimeState.hornPulse : hornPulse;
    const liveSpin = runtimeState
      ? runtimeState.spinOutTimer > 0
        ? runtimeState.spinOutTimer * 12
        : 0
      : spinOutAngle;

    const spinSpeed = liveSpeedRatio * 18 * delta;

    // Spin rear wheels directly & front wheels
    if (wheelRLRef.current) wheelRLRef.current.rotation.x += spinSpeed;
    if (wheelRRRef.current) wheelRRRef.current.rotation.x += spinSpeed;
    if (wheelFLRef.current) {
      wheelFLRef.current.rotation.y = THREE.MathUtils.lerp(
        wheelFLRef.current.rotation.y,
        -liveSteer * 0.45,
        Math.min(1, delta * 14)
      );
      const tire = wheelFLRef.current.children[0];
      if (tire) tire.rotation.x += spinSpeed;
    }
    if (wheelFRRef.current) {
      wheelFRRef.current.rotation.y = THREE.MathUtils.lerp(
        wheelFRRef.current.rotation.y,
        -liveSteer * 0.45,
        Math.min(1, delta * 14)
      );
      const tire = wheelFRRef.current.children[0];
      if (tire) tire.rotation.x += spinSpeed;
    }

    // Chassis dynamic tilt (roll & pitch + spinout)
    if (bodyGroupRef.current) {
      const targetRoll =
        -liveSteer * (liveDrifting ? 0.22 : 0.1) * Math.min(1, Math.abs(liveSpeedRatio) + 0.2);
      const targetPitch = liveBoosting ? -0.06 : 0;
      bodyGroupRef.current.rotation.z = THREE.MathUtils.lerp(
        bodyGroupRef.current.rotation.z,
        targetRoll,
        Math.min(1, delta * 10)
      );
      bodyGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        bodyGroupRef.current.rotation.x,
        targetPitch,
        Math.min(1, delta * 10)
      );
      bodyGroupRef.current.rotation.y = liveSpin;
    }

    if (bodyShellMatRef.current) {
      bodyShellMatRef.current.color.set(liveSlowed ? '#7E22CE' : primaryColor);
    }

    // Nitro exhaust flame pulse
    const pulse = 0.85 + Math.sin(state.clock.elapsedTime * 35) * 0.25;
    if (flameLRef.current && flameRRef.current) {
      const scaleZ = liveBoosting ? 1.8 * pulse : liveSpeedRatio > 0.2 ? 0.45 * pulse : 0.01;
      flameLRef.current.scale.set(1, 1, scaleZ);
      flameRRef.current.scale.set(1, 1, scaleZ);
      flameLRef.current.visible = liveBoosting || liveSpeedRatio > 0.25;
      flameRRef.current.visible = liveBoosting || liveSpeedRatio > 0.25;
    }

    if (shieldRef.current) {
      shieldRef.current.visible = liveShield;
      if (liveShield) {
        shieldRef.current.rotation.y += delta * 1.6;
      }
    }

    if (hornRingRef.current) {
      hornRingRef.current.visible = liveHorn > 0;
      if (liveHorn > 0) {
        const s = 1 + (1 - liveHorn) * 3.2;
        hornRingRef.current.scale.set(s, s, s);
      }
    }
  });

  const tireMatProps = { color: '#111827', roughness: 0.9, metalness: 0.1 };
  const rimMatProps = {
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.75,
  };

  return (
    <group>
      <group ref={bodyGroupRef}>
        {/* Grounded Under-Floor Chassis Plate */}
        <mesh position={[0, chassisY - 0.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.45, 0.14, 2.55]} />
          <meshStandardMaterial color="#0F172A" roughness={0.75} metalness={0.35} />
        </mesh>

        {/* Neon Underglow Trim */}
        <mesh position={[0, chassisY - 0.18, 0]}>
          <boxGeometry args={[1.5, 0.05, 2.3]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={isBoosting ? 2.2 : 1.1}
            roughness={0.2}
          />
        </mesh>

        {/* Main Painted Body Shell */}
        <mesh position={[0, chassisY + 0.12, 0.05]} castShadow receiveShadow>
          <boxGeometry args={[isFormula ? 1.05 : 1.32, 0.36, 2.15]} />
          <meshStandardMaterial
            ref={bodyShellMatRef}
            color={isSlowed ? '#7E22CE' : primaryColor}
            roughness={0.25}
            metalness={0.65}
          />
        </mesh>

        {/* Aerodynamic Front Nosecone */}
        <mesh
          position={[0, chassisY + 0.06, -1.25]}
          rotation={[isStealth ? 0.22 : 0.12, 0, 0]}
          castShadow
        >
          <boxGeometry args={[isFormula ? 0.72 : 1.05, 0.24, 0.75]} />
          <meshStandardMaterial color={primaryColor} roughness={0.22} metalness={0.7} />
        </mesh>

        {/* Front Wing / Bumper */}
        <mesh position={[0, chassisY - 0.02, -1.52]} castShadow>
          <boxGeometry args={[1.58, 0.1, 0.28]} />
          <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.5} />
        </mesh>

        {/* Twin Sidepods */}
        <mesh position={[-0.74, chassisY + 0.06, 0.1]} castShadow>
          <boxGeometry args={[0.24, 0.24, 1.35]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0.74, chassisY + 0.06, 0.1]} castShadow>
          <boxGeometry args={[0.24, 0.24, 1.35]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.5} />
        </mesh>

        {/* Cockpit Bucket & Steering Rim */}
        <mesh position={[0, chassisY + 0.34, 0.18]} castShadow>
          <boxGeometry args={[0.72, 0.24, 0.85]} />
          <meshStandardMaterial color="#090D18" roughness={0.85} metalness={0.1} />
        </mesh>

        {/* Driver Helmet + Glowing Visor */}
        <group position={[0, chassisY + 0.62, 0.18]}>
          <mesh castShadow>
            <sphereGeometry args={[0.27, 14, 12]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.2} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.02, -0.17]}>
            <boxGeometry args={[0.34, 0.12, 0.18]} />
            <meshStandardMaterial
              color={accentColor}
              emissive={accentColor}
              emissiveIntensity={0.8}
              roughness={0.1}
              metalness={0.9}
            />
          </mesh>
        </group>

        {/* Rear Engine Cowling & Spoiler Wing */}
        <mesh position={[0, chassisY + 0.32, 0.92]} castShadow>
          <boxGeometry args={[isBeast ? 1.15 : 0.85, 0.28, 0.58]} />
          <meshStandardMaterial color="#1E293B" roughness={0.35} metalness={0.65} />
        </mesh>
        <group position={[0, chassisY + 0.66, 1.12]}>
          <mesh position={[-0.45, -0.16, 0]}>
            <boxGeometry args={[0.08, 0.3, 0.22]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
          </mesh>
          <mesh position={[0.45, -0.16, 0]}>
            <boxGeometry args={[0.08, 0.3, 0.22]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[1.56, 0.08, 0.36]} />
            <meshStandardMaterial color={primaryColor} roughness={0.25} metalness={0.65} />
          </mesh>
        </group>

        {/* Twin Exhaust Pipes + Nitro Flames */}
        {[-0.32, 0.32].map((xPos, idx) => (
          <group key={idx} position={[xPos, chassisY + 0.18, 1.24]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.1, 0.12, 0.28, 10]} />
              <meshStandardMaterial color="#94A3B8" roughness={0.2} metalness={0.9} />
            </mesh>
            <mesh
              ref={idx === 0 ? flameLRef : flameRRef}
              position={[0, 0, 0.32]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <coneGeometry args={[0.11, 0.55, 8]} />
              <meshBasicMaterial color={isBoosting ? '#00E5FF' : '#F97316'} transparent opacity={0.9} />
            </mesh>
          </group>
        ))}

        {/* Headlights */}
        {[-0.42, 0.42].map((xPos, i) => (
          <mesh key={i} position={[xPos, chassisY + 0.08, -1.56]}>
            <boxGeometry args={[0.2, 0.08, 0.06]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#E0F2FE" emissiveIntensity={1.6} />
          </mesh>
        ))}

        {/* 4 Wheels: Front Steerable + Rear Driven */}
        <group ref={wheelFLRef} position={[-0.88, wheelRadius, -0.88]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 14]} />
            <meshStandardMaterial {...tireMatProps} />
            <mesh>
              <cylinderGeometry args={[wheelRadius * 0.56, wheelRadius * 0.56, wheelWidth + 0.02, 10]} />
              <meshStandardMaterial {...rimMatProps} />
            </mesh>
          </mesh>
        </group>

        <group ref={wheelFRRef} position={[0.88, wheelRadius, -0.88]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 14]} />
            <meshStandardMaterial {...tireMatProps} />
            <mesh>
              <cylinderGeometry args={[wheelRadius * 0.56, wheelRadius * 0.56, wheelWidth + 0.02, 10]} />
              <meshStandardMaterial {...rimMatProps} />
            </mesh>
          </mesh>
        </group>

        <mesh
          ref={wheelRLRef}
          position={[-0.92, wheelRadius * 1.05, 0.88]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[wheelRadius * 1.08, wheelRadius * 1.08, wheelWidth * 1.15, 14]} />
          <meshStandardMaterial {...tireMatProps} />
          <mesh>
            <cylinderGeometry args={[wheelRadius * 0.6, wheelRadius * 0.6, wheelWidth * 1.18, 10]} />
            <meshStandardMaterial {...rimMatProps} />
          </mesh>
        </mesh>

        <mesh
          ref={wheelRRRef}
          position={[0.92, wheelRadius * 1.05, 0.88]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[wheelRadius * 1.08, wheelRadius * 1.08, wheelWidth * 1.15, 14]} />
          <meshStandardMaterial {...tireMatProps} />
          <mesh>
            <cylinderGeometry args={[wheelRadius * 0.6, wheelRadius * 0.6, wheelWidth * 1.18, 10]} />
            <meshStandardMaterial {...rimMatProps} />
          </mesh>
        </mesh>
      </group>

      {/* Active Power-Up Shield Dome */}
      <mesh ref={shieldRef} visible={hasShield} position={[0, 0.8, 0]}>
        <sphereGeometry args={[1.65, 18, 14]} />
        <meshStandardMaterial
          color="#00E5FF"
          emissive="#00E5FF"
          emissiveIntensity={0.6}
          transparent
          opacity={0.28}
          wireframe
        />
      </mesh>

      {/* Active Horn Sonic Pulse Ring */}
      <mesh
        ref={hornRingRef}
        visible={hornPulse > 0}
        position={[0, 1.1, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.9, 1.15, 24]} />
        <meshBasicMaterial color="#FACC15" transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};
