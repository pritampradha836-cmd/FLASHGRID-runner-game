/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


import React, { Suspense, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Environment } from './components/World/Environment';
import { Player } from './components/World/Player';
import { PlayerTrail } from './components/World/PlayerTrail';
import { LevelManager } from './components/World/LevelManager';
import { Effects } from './components/World/Effects';
import { HUD } from './components/UI/HUD';
import { audio } from './components/System/Audio';
import { useStore } from './store';
import { GameStatus, RUN_SPEED_BASE } from './types';

const _cameraTargetPos = new THREE.Vector3();

// Dynamic Camera Controller
const CameraController = () => {
  const { camera, size } = useThree();
  const laneCount = useStore(s => s.laneCount);
  
  useFrame((state, delta) => {
    const safeDelta = Math.min(delta, 0.1);
    const speedMultiplier = useStore.getState().speedMultiplier;
    const isBoosted = speedMultiplier > 1.05;

    // Determine if screen is narrow (mobile portrait)
    const aspect = size.width / size.height;
    const isMobile = aspect < 1.2; // Threshold for "mobile-like" narrowness or square-ish displays

    // Calculate expansion factors
    // Mobile requires backing up significantly more because vertical FOV is fixed in Three.js,
    // meaning horizontal view shrinks as aspect ratio drops.
    // We use more aggressive multipliers for mobile to keep outer lanes in frame.
    const heightFactor = isMobile ? 2.0 : 0.5;
    const distFactor = isMobile ? 4.5 : 1.0;

    // Base (3 lanes): y=5.5, z=8
    // Calculate target based on how many extra lanes we have relative to the start
    const extraLanes = Math.max(0, laneCount - 3);

    const targetY = 5.5 + (extraLanes * heightFactor);
    const targetZ = 8.0 + (extraLanes * distFactor) + (isBoosted ? 0.9 : 0);

    _cameraTargetPos.set(0, targetY, targetZ);
    
    // Smoothly interpolate camera position
    camera.position.lerp(_cameraTargetPos, 1 - Math.exp(-3.0 * safeDelta));

    // Smoothly widen FOV during speed boosts for heightened velocity sensation
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = isBoosted ? 73 : 60;
      const nextFov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, safeDelta);
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
    
    // Look further down the track to see the end of lanes
    camera.lookAt(0, 0, -30); 
  });
  
  return null;
};

// Continuous Synthwave Audio Modulator
const AudioSync = () => {
  useEffect(() => {
    return () => {
      audio.stopMusic();
    };
  }, []);

  useFrame(() => {
    const {
      status,
      speed,
      speedMultiplier,
      speedBoostTimeLeft,
      invincibilityTimeLeft,
      isImmortalityActive,
      level
    } = useStore.getState();

    const mode =
      status === GameStatus.PLAYING
        ? 'playing'
        : status === GameStatus.SHOP
          ? 'shop'
          : 'stopped';

    const effectiveSpeed = speed * speedMultiplier;
    const speedRatio = RUN_SPEED_BASE > 0 ? effectiveSpeed / RUN_SPEED_BASE : 1;

    audio.updateMusicParams({
      mode,
      speedRatio: Math.max(1, speedRatio),
      speedMultiplier,
      speedBoostActive: speedBoostTimeLeft > 0,
      invincibilityActive: invincibilityTimeLeft > 0 || isImmortalityActive,
      level
    });
  });

  return null;
};

function Scene() {
  return (
    <>
        <AudioSync />
        <Environment />
        <group>
            {/* Attach a userData to identify player group for LevelManager collision logic */}
            <group userData={{ isPlayer: true }} name="PlayerGroup">
                 <Player />
            </group>
            <PlayerTrail />
            <LevelManager />
        </group>
        <Effects />
    </>
  );
}

function App() {
  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none">
      <HUD />
      <Canvas
        shadows
        dpr={[1, 1.5]} 
        gl={{ antialias: false, stencil: false, depth: true, powerPreference: "high-performance" }}
        // Initial camera, matches the controller base
        camera={{ position: [0, 5.5, 8], fov: 60 }}
      >
        <CameraController />
        <Suspense fallback={null}>
            <Scene />
        </Suspense>
      </Canvas>
    </div>
  );
}

export default App;
