/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../../store';

export interface SkyboxPalette {
  name: string;
  zenith: THREE.Color;
  horizon: THREE.Color;
  gridPrimary: THREE.Color;
  gridSecondary: THREE.Color;
  floorGrid: THREE.Color;
}

export const SKYBOX_SCORE_STEP = 1500;

export const SKYBOX_PALETTES: SkyboxPalette[] = [
  // 0: Midnight Outrun (Level 1 start)
  {
    name: 'Midnight Outrun',
    zenith: new THREE.Color('#040014'),
    horizon: new THREE.Color('#240046'),
    gridPrimary: new THREE.Color('#ff0099'),
    gridSecondary: new THREE.Color('#00e5ff'),
    floorGrid: new THREE.Color('#8800ff'),
  },
  // 1: Laser Sunset (Score >= 1,500)
  {
    name: 'Laser Sunset',
    zenith: new THREE.Color('#120022'),
    horizon: new THREE.Color('#4a0b2c'),
    gridPrimary: new THREE.Color('#ff5e00'),
    gridSecondary: new THREE.Color('#ff0088'),
    floorGrid: new THREE.Color('#ff2a6d'),
  },
  // 2: Hyperion Emerald (Level 2 or Score >= 3,000)
  {
    name: 'Hyperion Emerald',
    zenith: new THREE.Color('#010e16'),
    horizon: new THREE.Color('#003538'),
    gridPrimary: new THREE.Color('#00f5d4'),
    gridSecondary: new THREE.Color('#00ff88'),
    floorGrid: new THREE.Color('#00c49a'),
  },
  // 3: Solar Overdrive (Score >= 4,500 or Level 2 mid)
  {
    name: 'Solar Overdrive',
    zenith: new THREE.Color('#14040a'),
    horizon: new THREE.Color('#461326'),
    gridPrimary: new THREE.Color('#ffb703'),
    gridSecondary: new THREE.Color('#ff2a6d'),
    floorGrid: new THREE.Color('#ff7b00'),
  },
  // 4: Ultraviolet Singularity (Level 3 or Score >= 6,000)
  {
    name: 'Ultraviolet Singularity',
    zenith: new THREE.Color('#03041c'),
    horizon: new THREE.Color('#1a1460'),
    gridPrimary: new THREE.Color('#3a86ff'),
    gridSecondary: new THREE.Color('#d900ff'),
    floorGrid: new THREE.Color('#7209b7'),
  },
];

/**
 * Selects the active synthwave color palette from the player's current level
 * and score threshold milestones.
 */
export const getActiveSkyboxPalette = (level: number, score: number): SkyboxPalette => {
  const scoreTier = Math.floor(Math.max(0, score) / SKYBOX_SCORE_STEP);
  const levelOffset = Math.max(0, level - 1) * 2;
  const index = (scoreTier + levelOffset) % SKYBOX_PALETTES.length;
  return SKYBOX_PALETTES[index];
};

const VERTEX_SHADER = `
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vLocalPos;

  uniform float uTime;
  uniform float uSpeedFactor;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGridPrimary;
  uniform vec3 uGridSecondary;

  const float PI = 3.14159265359;

  void main() {
    vec3 dir = normalize(vLocalPos);
    float absY = abs(dir.y);

    // 1. Rich synthwave sky dome gradient from deep zenith to glowing horizon band
    float horizonBand = pow(1.0 - absY, 2.8);
    vec3 skyColor = mix(uZenithColor, uHorizonColor, horizonBand);

    // Subtle atmospheric ribbon right along the celestial equator
    float equatorGlow = exp(-absY * 9.0);
    skyColor += uGridSecondary * equatorGlow * 0.22;

    // 2. Spherical latitude / longitude synthwave grid
    float phi = atan(dir.z, dir.x); // -PI..PI
    float theta = asin(clamp(dir.y, -1.0, 1.0)); // -PI/2..PI/2

    float meridianFreq = 24.0;
    float parallelFreq = 14.0;

    float uCoord = (phi / (2.0 * PI) + 0.5) * meridianFreq;
    float vCoord = (theta / PI + 0.5) * parallelFreq + uTime * (0.14 + uSpeedFactor * 0.12);

    float meridianDist = abs(fract(uCoord) - 0.5);
    float parallelDist = abs(fract(vCoord) - 0.5);

    // Anti-aliased neon line cores + soft atmospheric glow halos
    float meridianCore = 1.0 - smoothstep(0.012, 0.032, meridianDist);
    float parallelCore = 1.0 - smoothstep(0.014, 0.036, parallelDist);

    float meridianGlow = 1.0 - smoothstep(0.02, 0.14, meridianDist);
    float parallelGlow = 1.0 - smoothstep(0.02, 0.15, parallelDist);

    // Fade grid gracefully near the poles to prevent pinching artifacts
    float poleFade = smoothstep(0.95, 0.62, absY);

    // Emphasize grid visibility in the upper sky dome and horizon
    float skyMask = smoothstep(-0.25, 0.08, dir.y) * 0.85 + 0.15;

    float lineCore = max(meridianCore, parallelCore) * poleFade * skyMask;
    float lineHalo = max(meridianGlow, parallelGlow) * poleFade * skyMask;
    float nodeSpark = (meridianCore * parallelCore) * poleFade * skyMask;

    // Traveling harmonic pulse wave wrapping around the dome
    float wave = 0.5 + 0.5 * sin(phi * 3.0 - uTime * 0.9 + dir.y * 6.0);
    vec3 gridColor = mix(uGridPrimary, uGridSecondary, wave * 0.65);

    // Combine base sky, soft grid halo, razor neon lines, and glowing intersections
    vec3 finalColor = skyColor;
    finalColor += gridColor * lineHalo * 0.22;
    finalColor += gridColor * lineCore * 0.95;
    finalColor += mix(uGridSecondary, vec3(1.0), 0.35) * nodeSpark * 0.9;

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export const SynthwaveSkybox: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => new THREE.SphereGeometry(480, 48, 32), []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSpeedFactor: { value: 0 },
      uZenithColor: { value: SKYBOX_PALETTES[0].zenith.clone() },
      uHorizonColor: { value: SKYBOX_PALETTES[0].horizon.clone() },
      uGridPrimary: { value: SKYBOX_PALETTES[0].gridPrimary.clone() },
      uGridSecondary: { value: SKYBOX_PALETTES[0].gridSecondary.clone() },
    }),
    []
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useFrame((state, delta) => {
    const safeDelta = Math.min(delta, 0.1);
    const { level, score, speedMultiplier } = useStore.getState();
    const targetPalette = getActiveSkyboxPalette(level, score);
    const speedFactor = Math.max(0, speedMultiplier - 1);

    // Smoothly rotate the celestial synthwave grid skybox
    if (meshRef.current) {
      const rotSpeed = 0.045 + speedFactor * 0.095;
      meshRef.current.rotation.y += safeDelta * rotSpeed;
      meshRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.11) * 0.14;
      meshRef.current.rotation.x = Math.cos(state.clock.elapsedTime * 0.08) * 0.07;
    }

    // Smoothly interpolate skybox palette colors & shader time uniforms
    if (materialRef.current) {
      const lerpAlpha = 1 - Math.exp(-1.8 * safeDelta);
      materialRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      materialRef.current.uniforms.uSpeedFactor.value = THREE.MathUtils.damp(
        materialRef.current.uniforms.uSpeedFactor.value,
        speedFactor,
        3.5,
        safeDelta
      );
      materialRef.current.uniforms.uZenithColor.value.lerp(targetPalette.zenith, lerpAlpha);
      materialRef.current.uniforms.uHorizonColor.value.lerp(targetPalette.horizon, lerpAlpha);
      materialRef.current.uniforms.uGridPrimary.value.lerp(targetPalette.gridPrimary, lerpAlpha);
      materialRef.current.uniforms.uGridSecondary.value.lerp(targetPalette.gridSecondary, lerpAlpha);
    }
  });

  return (
    <mesh ref={meshRef} geometry={geometry} renderOrder={-10} frustumCulled={false}>
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
};
