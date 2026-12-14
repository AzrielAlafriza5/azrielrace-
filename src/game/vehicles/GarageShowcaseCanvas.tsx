import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { KartMesh } from './KartMesh';

interface GarageShowcaseCanvasProps {
  vehicleId: string;
  paintColor?: string;
  autoRotate?: boolean;
  interactive?: boolean;
  className?: string;
}

const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();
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
  return null;
};

const ShowcaseTurntable: React.FC<{
  vehicleId: string;
  paintColor?: string;
  autoRotate: boolean;
}> = ({ vehicleId, paintColor, autoRotate }) => {
  const groupRef = useRef<THREE.Group | null>(null);
  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.55;
    }
  });

  return (
    <group ref={groupRef}>
      <KartMesh vehicleId={vehicleId} paintColor={paintColor} speedRatio={0.35} />
      {/* Grounded Podium Ring */}
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <cylinderGeometry args={[2.15, 2.35, 0.08, 36]} />
        <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.95, 2.08, 40]} />
        <meshStandardMaterial
          color={paintColor || '#00E5FF'}
          emissive={paintColor || '#00E5FF'}
          emissiveIntensity={1.4}
        />
      </mesh>
    </group>
  );
};

export const GarageShowcaseCanvas: React.FC<GarageShowcaseCanvasProps> = ({
  vehicleId,
  paintColor,
  autoRotate = true,
  interactive = true,
  className = 'w-full h-full',
}) => {
  const [contextLost, setContextLost] = useState(false);

  if (contextLost) {
    return (
      <div className={`${className} flex items-center justify-center bg-[#080B14] rounded-2xl border border-slate-800 text-xs text-slate-400`}>
        Preview 3D sedang memulihkan konteks grafis...
      </div>
    );
  }

  return (
    <div className={className}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [3.2, 2.1, 3.6], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          gl.domElement.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <color attach="background" args={['#080B14']} />
        <fog attach="fog" args={['#080B14', 9, 24]} />
        <StudioEnvironment />
        <hemisphereLight args={['#BAE6FD', '#0F172A', 0.9]} />
        <directionalLight position={[5, 8, 5]} intensity={1.8} color="#FFF7ED" />
        <directionalLight position={[-5, 4, -5]} intensity={0.9} color="#00E5FF" />

        <ShowcaseTurntable
          vehicleId={vehicleId}
          paintColor={paintColor}
          autoRotate={autoRotate}
        />

        {interactive && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            minPolarAngle={Math.PI / 5}
            maxPolarAngle={Math.PI / 2.15}
          />
        )}
      </Canvas>
    </div>
  );
};
