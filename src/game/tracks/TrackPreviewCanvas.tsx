import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { bakeTrack } from './trackDefinitions';

interface TrackPreviewCanvasProps {
  trackId: string;
  className?: string;
}

const RotatingTrackMini: React.FC<{ trackId: string }> = ({ trackId }) => {
  const baked = useMemo(() => bakeTrack(trackId, 120), [trackId]);
  const groupRef = useRef<THREE.Group | null>(null);

  const tubeGeo = useMemo(() => {
    return new THREE.TubeGeometry(baked.curve, 110, 2.2, 6, true);
  }, [baked]);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.35;
    }
  });

  return (
    <group ref={groupRef} scale={0.022} position={[-0.6, -0.1, 0]}>
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial
          color={baked.definition.accentColor}
          emissive={baked.definition.accentColor}
          emissiveIntensity={0.45}
          roughness={0.3}
          metalness={0.6}
        />
      </mesh>
    </group>
  );
};

export const TrackPreviewCanvas: React.FC<TrackPreviewCanvasProps> = ({
  trackId,
  className = 'w-full h-full',
}) => {
  return (
    <div className={className}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 3.2, 4.4], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#080B14']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 8, 4]} intensity={1.4} color="#FFFFFF" />
        <RotatingTrackMini trackId={trackId} />
      </Canvas>
    </div>
  );
};
