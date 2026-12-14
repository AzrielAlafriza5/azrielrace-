import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HazardObject, ItemBoxNode } from '../physics/kartPhysics';
import { PowerUpType } from '../../types/controller';

export const POWER_UP_META: Record<
  PowerUpType,
  { label: string; short: string; color: string; description: string }
> = {
  speed_boost: {
    label: 'Speed Boost',
    short: 'TURBO',
    color: '#00E5FF',
    description: 'Ledakan kecepatan instan',
  },
  shield: {
    label: 'Energy Shield',
    short: 'SHIELD',
    color: '#A3FF12',
    description: 'Pelindung dari roket & oli',
  },
  oil_trap: {
    label: 'Oil Trap',
    short: 'OIL',
    color: '#F97316',
    description: 'Menjebak lawan di belakang',
  },
  rocket: {
    label: 'Cyber Rocket',
    short: 'ROCKET',
    color: '#EF4444',
    description: 'Meluncur menghantam pembalap depan',
  },
  slow_down: {
    label: 'Slow Pulse',
    short: 'SLOW',
    color: '#8B5CF6',
    description: 'Memperlambat seluruh rival',
  },
};

export const ItemWorldObjects: React.FC<{
  itemBoxes: ItemBoxNode[];
  hazards: HazardObject[];
}> = ({ itemBoxes, hazards }) => {
  const boxesGroupRef = useRef<THREE.Group | null>(null);
  const hazardsGroupRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (boxesGroupRef.current) {
      boxesGroupRef.current.children.forEach((child, idx) => {
        const box = itemBoxes[idx];
        if (!box) return;
        child.visible = box.respawnTimer <= 0;
        child.rotation.y = t * 2.2 + idx;
        child.rotation.x = Math.sin(t * 2 + idx) * 0.25;
        child.position.y = box.position.y + Math.sin(t * 3 + idx) * 0.18;
      });
    }

    if (hazardsGroupRef.current) {
      // Sync pooled hazard visuals
      const children = hazardsGroupRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const h = hazards[i];
        const node = children[i];
        if (h) {
          node.visible = true;
          node.position.copy(h.position);
          node.rotation.y = h.heading;
          const isRocket = h.type === 'rocket';
          node.children[0].visible = !isRocket; // Oil puddle
          node.children[1].visible = isRocket;  // Rocket body
        } else {
          node.visible = false;
        }
      }
    }
  });

  // Pre-allocate up to 16 hazard visual slots for zero-GC updates
  const poolSlots = Array.from({ length: 16 });

  return (
    <group>
      <group ref={boxesGroupRef}>
        {itemBoxes.map((box) => (
          <mesh key={box.id} position={box.position}>
            <boxGeometry args={[1.3, 1.3, 1.3]} />
            <meshStandardMaterial
              color="#FACC15"
              emissive="#00E5FF"
              emissiveIntensity={0.7}
              roughness={0.2}
              metalness={0.5}
              transparent
              opacity={0.92}
            />
          </mesh>
        ))}
      </group>

      <group ref={hazardsGroupRef}>
        {poolSlots.map((_, idx) => (
          <group key={idx} visible={false}>
            {/* Oil Trap Pool */}
            <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[1.45, 14]} />
              <meshStandardMaterial color="#090D18" roughness={0.1} metalness={0.8} />
            </mesh>
            {/* Cyber Rocket */}
            <mesh position={[0, 0.7, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.45, 1.8, 10]} />
              <meshStandardMaterial
                color="#EF4444"
                emissive="#F97316"
                emissiveIntensity={1.3}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};
