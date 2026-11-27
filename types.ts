/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


export enum GameStatus {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  SHOP = 'SHOP',
  GAME_OVER = 'GAME_OVER',
  VICTORY = 'VICTORY'
}

export enum ObjectType {
  OBSTACLE = 'OBSTACLE',
  GEM = 'GEM',
  LETTER = 'LETTER',
  SHOP_PORTAL = 'SHOP_PORTAL',
  ALIEN = 'ALIEN',
  MISSILE = 'MISSILE',
  POWERUP = 'POWERUP'
}

export enum PowerUpType {
  SPEED_BOOST = 'SPEED_BOOST',
  INVINCIBILITY = 'INVINCIBILITY'
}

export interface GameObject {
  id: string;
  type: ObjectType;
  position: [number, number, number]; // x, y, z
  active: boolean;
  value?: string; // For letters (G, E, M...)
  color?: string;
  targetIndex?: number; // Index in the FLASHGRID target word
  points?: number; // Score value for gems
  hasFired?: boolean; // For Aliens
  powerUpType?: PowerUpType; // For collectible power-up cubes
}

export const LANE_WIDTH = 2.2;
export const JUMP_HEIGHT = 2.5;
export const JUMP_DURATION = 0.6; // seconds
export const RUN_SPEED_BASE = 22.5;
export const SPAWN_DISTANCE = 120;
export const REMOVE_DISTANCE = 20; // Behind player
export const SPEED_BOOST_DURATION = 5.0; // seconds
export const SPEED_BOOST_MULTIPLIER = 1.55;
export const INVINCIBILITY_POWERUP_DURATION = 6.0; // seconds

export const TARGET_WORD = ['F', 'L', 'A', 'S', 'H', 'G', 'R', 'I', 'D'] as const;

// Neon Synthwave Colors for F-L-A-S-H-G-R-I-D
export const TARGET_LETTER_COLORS = [
    '#00f5ff', // F - Electric Cyan
    '#2979ff', // L - Neon Blue
    '#ff1744', // A - Laser Red
    '#ff9100', // S - Solar Orange
    '#ffea00', // H - Cyber Yellow
    '#00e676', // G - Neon Emerald
    '#ff00cc', // R - Hot Magenta
    '#00e5ff', // I - Ice Cyan
    '#a855f7', // D - Ultraviolet
];

export interface ShopItem {
    id: string;
    name: string;
    description: string;
    cost: number;
    icon: any; // Lucide icon component
    oneTime?: boolean; // If true, remove from pool after buying
}

export interface LeaderboardEntry {
    id: string;
    name: string;
    score: number;
    level: number;
    distance: number;
    date: string;
}
