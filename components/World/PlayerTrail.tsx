/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../../store';
import { GameStatus, RUN_SPEED_BASE } from '../../types';

const TRAIL_PARTICLE_COUNT = 220;

interface TrailParticle {
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  baseWidth: number;
  baseLength: number;
  startColor: THREE.Color;
  endColor: THREE.Color;
  intensity: number;
}

// Reusable module-scoped math helpers (zero per-frame GC)
const _playerWorldPos = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

// Neon palette presets
const COLOR_CYAN = new THREE.Color('#00f5ff');
const COLOR_MAGENTA = new THREE.Color('#ff00cc');
const COLOR_BOOST_CORE = new THREE.Color('#ffe066');
const COLOR_BOOST_TAIL = new THREE.Color('#ff5500');
const COLOR_SHIELD_CORE = new THREE.Color('#80ffdb');
const COLOR_SHIELD_TAIL = new THREE.Color('#00e676');
const COLOR_IMMORTAL_CORE = new THREE.Color('#fff5b8');
const COLOR_IMMORTAL_TAIL = new THREE.Color('#ffaa00');

export const PlayerTrail: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const playerObjRef = useRef<THREE.Object3D | null>(null);
  const emitAccumulator = useRef(0);
  const cursorRef = useRef(0);
  const emitterSideRef = useRef(1);
  const prevStatusRef = useRef<GameStatus>(GameStatus.MENU);

  // Elongated hexagonal light-streak aligned along the Z axis
  const geometry = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.045, 0.025, 1.0, 6);
    geo.rotateX(Math.PI / 2);
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        toneMapped: false,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  );

  const particles = useMemo<TrailParticle[]>(
    () =>
      Array.from({ length: TRAIL_PARTICLE_COUNT }, () => ({
        life: 0,
        maxLife: 0.4,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        baseWidth: 1,
        baseLength: 1,
        startColor: new THREE.Color('#00f5ff'),
        endColor: new THREE.Color('#ff00cc'),
        intensity: 1,
      })),
    []
  );

  // Clean GPU resource disposal on unmount
  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Initialize all instances to zero scale so nothing flashes on mount
  useEffect(() => {
    if (!meshRef.current) return;
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < TRAIL_PARTICLE_COUNT; i++) {
      meshRef.current.setMatrixAt(i, _dummy.matrix);
      meshRef.current.setColorAt(i, _tempColor.setRGB(0, 0, 0));
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  }, []);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    // Locate the live player mesh inside PlayerGroup
    if (!playerObjRef.current) {
      const group = state.scene.getObjectByName('PlayerGroup');
      if (group && group.children.length > 0) {
        playerObjRef.current = group.children[0];
      }
    }

    const safeDelta = Math.min(delta, 0.05);
    const {
      status,
      speed,
      speedMultiplier,
      speedBoostTimeLeft,
      invincibilityTimeLeft,
      isImmortalityActive,
    } = useStore.getState();

    // Hard clear trails when entering MENU or restarting
    if (
      status === GameStatus.MENU ||
      (status === GameStatus.PLAYING &&
        (prevStatusRef.current === GameStatus.GAME_OVER ||
          prevStatusRef.current === GameStatus.VICTORY ||
          prevStatusRef.current === GameStatus.MENU))
    ) {
      for (let i = 0; i < TRAIL_PARTICLE_COUNT; i++) {
        particles[i].life = 0;
      }
      emitAccumulator.current = 0;
    }
    prevStatusRef.current = status;

    const effectiveSpeed = speed > 0 ? speed * speedMultiplier : RUN_SPEED_BASE * 0.5;
    const multDelta = Math.max(0, speedMultiplier - 1);
    const isBoosted = speedBoostTimeLeft > 0 || speedMultiplier > 1.05;
    const isCubeShield = invincibilityTimeLeft > 0;

    // 1. Emit new light-trail particles following the player's world position
    if (status === GameStatus.PLAYING && playerObjRef.current) {
      playerObjRef.current.getWorldPosition(_playerWorldPos);

      // Emission rate scales dynamically with the player's current speed multiplier
      const emitRate = 68 + multDelta * 190 + (isCubeShield || isImmortalityActive ? 24 : 0);
      emitAccumulator.current += emitRate * safeDelta;

      const toEmit = Math.min(Math.floor(emitAccumulator.current), 14);
      emitAccumulator.current -= toEmit;

      for (let n = 0; n < toEmit; n++) {
        const p = particles[cursorRef.current];
        cursorRef.current = (cursorRef.current + 1) % TRAIL_PARTICLE_COUNT;

        // Alternate left/right thruster & occasional lower boot streak
        emitterSideRef.current *= -1;
        const isLowerStreak = Math.random() < 0.32;
        const spreadX = isLowerStreak ? 0.2 : 0.14;
        const offsetX = emitterSideRef.current * spreadX + (Math.random() - 0.5) * 0.08;
        const offsetY = isLowerStreak
          ? 0.28 + Math.random() * 0.22
          : 0.96 + Math.random() * 0.26;
        const offsetZ = 0.24 + Math.random() * 0.14;

        p.pos.set(
          _playerWorldPos.x + offsetX,
          _playerWorldPos.y + offsetY,
          _playerWorldPos.z + offsetZ
        );

        // Stream backward along +Z at the runner's effective speed with subtle neon drift
        p.vel.set(
          (Math.random() - 0.5) * (0.45 + multDelta * 0.7),
          (Math.random() - 0.35) * (0.35 + multDelta * 0.45),
          effectiveSpeed * (0.88 + Math.random() * 0.22)
        );

        // Lifetime, length, thickness, and glow intensity scale directly with speedMultiplier
        p.maxLife = 0.28 + multDelta * 0.34 + Math.random() * 0.12;
        p.life = p.maxLife;
        p.baseWidth = (0.75 + Math.random() * 0.45) * (1.0 + multDelta * 0.65);
        p.baseLength = (0.55 + Math.random() * 0.45) * (1.0 + multDelta * 2.4);
        p.intensity = 1.05 + multDelta * 1.45 + (isCubeShield || isImmortalityActive ? 0.35 : 0);

        // Select neon start/tail colors based on active power-ups & speed multiplier
        if (isImmortalityActive) {
          p.startColor.copy(COLOR_IMMORTAL_CORE);
          p.endColor.copy(COLOR_IMMORTAL_TAIL);
        } else if (isBoosted && isCubeShield) {
          if (Math.random() < 0.5) {
            p.startColor.copy(COLOR_BOOST_CORE);
            p.endColor.copy(COLOR_BOOST_TAIL);
          } else {
            p.startColor.copy(COLOR_SHIELD_CORE);
            p.endColor.copy(COLOR_SHIELD_TAIL);
          }
        } else if (isBoosted) {
          p.startColor.copy(COLOR_BOOST_CORE);
          p.endColor.copy(COLOR_BOOST_TAIL);
        } else if (isCubeShield) {
          p.startColor.copy(COLOR_SHIELD_CORE);
          p.endColor.copy(COLOR_SHIELD_TAIL);
        } else {
          p.startColor.copy(COLOR_CYAN);
          p.endColor.copy(COLOR_MAGENTA);
        }
      }
    }

    // 2. Integrate active trail particles, scaling and fading each streak cleanly
    const decayMultiplier = status === GameStatus.PLAYING ? 1.0 : 2.5;
    for (let i = 0; i < TRAIL_PARTICLE_COUNT; i++) {
      const p = particles[i];
      if (p.life > 0) {
        p.life -= safeDelta * decayMultiplier;

        if (p.life > 0 && p.pos.z < 7.5) {
          const lifeRatio = p.life / p.maxLife; // 1 -> 0

          p.pos.addScaledVector(p.vel, safeDelta);
          // Slight upward thermal drift as trails dissipate
          p.vel.y += safeDelta * 0.2;

          // Smooth scale-out: streaks stay sleek and stretch longer at higher speedMultiplier
          const widthScale = p.baseWidth * Math.pow(lifeRatio, 0.55);
          const lengthScale = p.baseLength * (0.35 + 0.65 * lifeRatio);

          _dummy.position.copy(p.pos);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(widthScale, widthScale, lengthScale);
          _dummy.updateMatrix();
          mesh.setMatrixAt(i, _dummy.matrix);

          // Color transition from bright core to neon tail + smooth additive fade
          const cameraFade = p.pos.z > 5.0 ? Math.max(0, (7.5 - p.pos.z) / 2.5) : 1.0;
          const fade = Math.pow(lifeRatio, 1.35) * p.intensity * cameraFade;
          _tempColor.copy(p.endColor).lerp(p.startColor, lifeRatio).multiplyScalar(fade);
          mesh.setColorAt(i, _tempColor);
        } else {
          p.life = 0;
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          mesh.setMatrixAt(i, _dummy.matrix);
        }
      } else {
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, TRAIL_PARTICLE_COUNT]}
      frustumCulled={false}
      renderOrder={1}
    />
  );
};
