/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


import { create } from 'zustand';
import {
  GameStatus,
  LeaderboardEntry,
  PowerUpType,
  RUN_SPEED_BASE,
  SPEED_BOOST_DURATION,
  SPEED_BOOST_MULTIPLIER,
  INVINCIBILITY_POWERUP_DURATION,
  TARGET_WORD
} from './types';
import { audio } from './components/System/Audio';
import {
  loadLeaderboard,
  loadPlayerName,
  saveLeaderboardScore,
  savePlayerName,
  updateLeaderboardEntryName,
  clearLeaderboard
} from './components/System/Leaderboard';

const createRunId = () => `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

interface GameState {
  status: GameStatus;
  score: number;
  lives: number;
  maxLives: number;
  speed: number;
  speedMultiplier: number;
  collectedLetters: number[]; 
  level: number;
  laneCount: number;
  gemsCollected: number;
  powerUpsCollected: number;
  distance: number;
  
  // Inventory / Abilities
  hasDoubleJump: boolean;
  hasImmortality: boolean;
  isImmortalityActive: boolean;

  // Collectible Power-Up Timers (in seconds)
  speedBoostTimeLeft: number;
  speedBoostDuration: number;
  invincibilityTimeLeft: number;
  invincibilityDuration: number;
  isMuted: boolean;

  // Persistent Top 5 Leaderboard
  runId: string;
  leaderboard: LeaderboardEntry[];
  lastRunRank: number | null;
  playerName: string;

  // Actions
  startGame: () => void;
  restartGame: () => void;
  toggleMute: () => void;
  takeDamage: () => void;
  addScore: (amount: number) => void;
  collectGem: (value: number) => void;
  collectLetter: (index: number) => void;
  collectPowerUp: (type: PowerUpType) => void;
  tickPowerUps: (delta: number) => void;
  setStatus: (status: GameStatus) => void;
  setDistance: (dist: number) => void;
  finalizeRun: (finalDistance: number) => void;
  setPlayerName: (name: string) => void;
  clearHighScores: () => void;
  
  // Shop / Abilities
  buyItem: (type: 'DOUBLE_JUMP' | 'MAX_LIFE' | 'HEAL' | 'IMMORTAL', cost: number) => boolean;
  advanceLevel: () => void;
  openShop: () => void;
  closeShop: () => void;
  activateImmortality: () => void;
}

const MAX_LEVEL = 3;

export const useStore = create<GameState>((set, get) => ({
  status: GameStatus.MENU,
  score: 0,
  lives: 3,
  maxLives: 3,
  speed: 0,
  speedMultiplier: 1,
  collectedLetters: [],
  level: 1,
  laneCount: 3,
  gemsCollected: 0,
  powerUpsCollected: 0,
  distance: 0,
  
  hasDoubleJump: false,
  hasImmortality: false,
  isImmortalityActive: false,

  speedBoostTimeLeft: 0,
  speedBoostDuration: SPEED_BOOST_DURATION,
  invincibilityTimeLeft: 0,
  invincibilityDuration: INVINCIBILITY_POWERUP_DURATION,
  isMuted: false,

  runId: createRunId(),
  leaderboard: loadLeaderboard(),
  lastRunRank: null,
  playerName: loadPlayerName(),

  toggleMute: () => {
    const nextMuted = !get().isMuted;
    audio.setMuted(nextMuted);
    set({ isMuted: nextMuted });
  },

  startGame: () => set({ 
    status: GameStatus.PLAYING, 
    runId: createRunId(),
    lastRunRank: null,
    score: 0, 
    lives: 3, 
    maxLives: 3,
    speed: RUN_SPEED_BASE,
    speedMultiplier: 1,
    collectedLetters: [],
    level: 1,
    laneCount: 3,
    gemsCollected: 0,
    powerUpsCollected: 0,
    distance: 0,
    hasDoubleJump: false,
    hasImmortality: false,
    isImmortalityActive: false,
    speedBoostTimeLeft: 0,
    speedBoostDuration: SPEED_BOOST_DURATION,
    invincibilityTimeLeft: 0,
    invincibilityDuration: INVINCIBILITY_POWERUP_DURATION
  }),

  restartGame: () => set({ 
    status: GameStatus.PLAYING, 
    runId: createRunId(),
    lastRunRank: null,
    score: 0, 
    lives: 3, 
    maxLives: 3,
    speed: RUN_SPEED_BASE,
    speedMultiplier: 1,
    collectedLetters: [],
    level: 1,
    laneCount: 3,
    gemsCollected: 0,
    powerUpsCollected: 0,
    distance: 0,
    hasDoubleJump: false,
    hasImmortality: false,
    isImmortalityActive: false,
    speedBoostTimeLeft: 0,
    speedBoostDuration: SPEED_BOOST_DURATION,
    invincibilityTimeLeft: 0,
    invincibilityDuration: INVINCIBILITY_POWERUP_DURATION
  }),

  takeDamage: () => {
    const { lives, isImmortalityActive, invincibilityTimeLeft } = get();
    if (isImmortalityActive || invincibilityTimeLeft > 0) return; // Protected by invincibility or immortality

    if (lives > 1) {
      set({ lives: lives - 1 });
    } else {
      set({
        lives: 0,
        status: GameStatus.GAME_OVER,
        speed: 0,
        speedMultiplier: 1,
        speedBoostTimeLeft: 0,
        invincibilityTimeLeft: 0
      });
    }
  },

  addScore: (amount) => set((state) => ({ score: state.score + amount })),
  
  collectGem: (value) => set((state) => ({ 
    score: state.score + value, 
    gemsCollected: state.gemsCollected + 1 
  })),

  collectPowerUp: (type) => set((state) => {
    if (type === PowerUpType.SPEED_BOOST) {
      return {
        score: state.score + 150,
        powerUpsCollected: state.powerUpsCollected + 1,
        speedBoostTimeLeft: SPEED_BOOST_DURATION,
        speedBoostDuration: SPEED_BOOST_DURATION,
        speedMultiplier: SPEED_BOOST_MULTIPLIER
      };
    }

    return {
      score: state.score + 150,
      powerUpsCollected: state.powerUpsCollected + 1,
      invincibilityTimeLeft: INVINCIBILITY_POWERUP_DURATION,
      invincibilityDuration: INVINCIBILITY_POWERUP_DURATION
    };
  }),

  tickPowerUps: (delta) => {
    const { speedBoostTimeLeft, invincibilityTimeLeft } = get();
    if (speedBoostTimeLeft <= 0 && invincibilityTimeLeft <= 0) return;

    const nextSpeedBoost = Math.max(0, speedBoostTimeLeft - delta);
    const nextInvincibility = Math.max(0, invincibilityTimeLeft - delta);

    set({
      speedBoostTimeLeft: nextSpeedBoost,
      speedMultiplier: nextSpeedBoost > 0 ? SPEED_BOOST_MULTIPLIER : 1,
      invincibilityTimeLeft: nextInvincibility
    });
  },

  setDistance: (dist) => set({ distance: dist }),

  finalizeRun: (finalDistance) => {
    const { runId, score, level, playerName } = get();
    const cleanDist = Math.max(0, Math.floor(finalDistance));
    const { entries, rank } = saveLeaderboardScore({
      id: runId,
      name: playerName,
      score,
      level,
      distance: cleanDist,
      date: new Date().toISOString()
    });
    set({
      distance: cleanDist,
      leaderboard: entries,
      lastRunRank: rank
    });
  },

  setPlayerName: (name) => {
    const normalized = savePlayerName(name);
    const { runId, lastRunRank } = get();
    const updatedLeaderboard = lastRunRank !== null
      ? updateLeaderboardEntryName(runId, normalized)
      : loadLeaderboard();
    set({
      playerName: normalized,
      leaderboard: updatedLeaderboard
    });
  },

  clearHighScores: () => {
    const empty = clearLeaderboard();
    set({
      leaderboard: empty,
      lastRunRank: null
    });
  },

  collectLetter: (index) => {
    const { collectedLetters, level, speed } = get();
    
    if (!collectedLetters.includes(index)) {
      const newLetters = [...collectedLetters, index];
      
      // LINEAR SPEED INCREASE: Distribute +60% of BASE speed evenly across all letters
      const speedIncrease = RUN_SPEED_BASE * (0.60 / TARGET_WORD.length);
      const nextSpeed = speed + speedIncrease;

      set({ 
        collectedLetters: newLetters,
        speed: nextSpeed
      });

      // Check if full word collected
      if (newLetters.length === TARGET_WORD.length) {
        if (level < MAX_LEVEL) {
            // Immediately advance level
            // The Shop Portal will be spawned by LevelManager at the start of the new level
            get().advanceLevel();
        } else {
            // Victory Condition
            set({
                status: GameStatus.VICTORY,
                score: get().score + 5000,
                speedMultiplier: 1,
                speedBoostTimeLeft: 0,
                invincibilityTimeLeft: 0
            });
        }
      }
    }
  },

  advanceLevel: () => {
      const { level, laneCount, speed } = get();
      const nextLevel = level + 1;
      
      // LINEAR LEVEL INCREASE: Add 40% of BASE speed per level
      // Combined with the 6 letters (60%), this totals +100% speed per full level cycle
      const speedIncrease = RUN_SPEED_BASE * 0.40;
      const newSpeed = speed + speedIncrease;

      set({
          level: nextLevel,
          laneCount: Math.min(laneCount + 2, 9), // Expand lanes
          status: GameStatus.PLAYING, // Keep playing, user runs into shop
          speed: newSpeed,
          collectedLetters: [] // Reset letters
      });
  },

  openShop: () => set({ status: GameStatus.SHOP }),
  
  closeShop: () => set({ status: GameStatus.PLAYING }),

  buyItem: (type, cost) => {
      const { score, maxLives, lives } = get();
      
      if (score >= cost) {
          set({ score: score - cost });
          
          switch (type) {
              case 'DOUBLE_JUMP':
                  set({ hasDoubleJump: true });
                  break;
              case 'MAX_LIFE':
                  set({ maxLives: maxLives + 1, lives: lives + 1 });
                  break;
              case 'HEAL':
                  set({ lives: Math.min(lives + 1, maxLives) });
                  break;
              case 'IMMORTAL':
                  set({ hasImmortality: true });
                  break;
          }
          return true;
      }
      return false;
  },

  activateImmortality: () => {
      const { hasImmortality, isImmortalityActive } = get();
      if (hasImmortality && !isImmortalityActive) {
          set({ isImmortalityActive: true });
          
          // Lasts 5 seconds
          setTimeout(() => {
              set({ isImmortalityActive: false });
          }, 5000);
      }
  },

  setStatus: (status) => set({ status })
}));
