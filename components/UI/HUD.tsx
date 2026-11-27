/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


import React, { useState, useEffect } from 'react';
import { Heart, Zap, Trophy, MapPin, Diamond, Rocket, ArrowUpCircle, Shield, Activity, PlusCircle, Play, Box, Volume2, VolumeX, Crown, Trash2, Check } from 'lucide-react';
import { useStore } from '../../store';
import { GameStatus, TARGET_WORD, TARGET_LETTER_COLORS, ShopItem, RUN_SPEED_BASE } from '../../types';
import { MAX_LEADERBOARD_ENTRIES } from '../System/Leaderboard';
import { audio } from '../System/Audio';
import coverArt from '../../src/assets/images/flashgrid_runner_cover_1795806637587.jpg';

// Available Shop Items
const SHOP_ITEMS: ShopItem[] = [
    {
        id: 'DOUBLE_JUMP',
        name: 'DOUBLE JUMP',
        description: 'Jump again in mid-air. Essential for high obstacles.',
        cost: 1000,
        icon: ArrowUpCircle,
        oneTime: true
    },
    {
        id: 'MAX_LIFE',
        name: 'MAX LIFE UP',
        description: 'Permanently adds a heart slot and heals you.',
        cost: 1500,
        icon: Activity
    },
    {
        id: 'HEAL',
        name: 'REPAIR KIT',
        description: 'Restores 1 Life point instantly.',
        cost: 1000,
        icon: PlusCircle
    },
    {
        id: 'IMMORTAL',
        name: 'IMMORTALITY',
        description: 'Unlock Ability: Press Space/Tap to be invincible for 5s.',
        cost: 3000,
        icon: Shield,
        oneTime: true
    }
];

const ShopScreen: React.FC = () => {
    const { score, buyItem, closeShop, hasDoubleJump, hasImmortality } = useStore();
    const [items, setItems] = useState<ShopItem[]>([]);

    useEffect(() => {
        // Select 3 random items, filtering out one-time items already bought
        let pool = SHOP_ITEMS.filter(item => {
            if (item.id === 'DOUBLE_JUMP' && hasDoubleJump) return false;
            if (item.id === 'IMMORTAL' && hasImmortality) return false;
            return true;
        });

        // Shuffle and pick 3
        pool = pool.sort(() => 0.5 - Math.random());
        setItems(pool.slice(0, 3));
    }, []);

    return (
        <div className="absolute inset-0 bg-black/90 z-[100] text-white pointer-events-auto backdrop-blur-md overflow-y-auto">
             <div className="flex flex-col items-center justify-center min-h-full py-8 px-4">
                 <h2 className="text-3xl md:text-4xl font-black text-cyan-400 mb-2 font-cyber tracking-widest text-center">CYBER SHOP</h2>
                 <div className="flex items-center text-yellow-400 mb-6 md:mb-8">
                     <span className="text-base md:text-lg mr-2">AVAILABLE CREDITS:</span>
                     <span className="text-xl md:text-2xl font-bold">{score.toLocaleString()}</span>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 max-w-4xl w-full mb-8">
                     {items.map(item => {
                         const Icon = item.icon;
                         const canAfford = score >= item.cost;
                         return (
                             <div key={item.id} className="bg-gray-900/80 border border-gray-700 p-4 md:p-6 rounded-xl flex flex-col items-center text-center hover:border-cyan-500 transition-colors">
                                 <div className="bg-gray-800 p-3 md:p-4 rounded-full mb-3 md:mb-4">
                                     <Icon className="w-6 h-6 md:w-8 md:h-8 text-cyan-400" />
                                 </div>
                                 <h3 className="text-lg md:text-xl font-bold mb-2">{item.name}</h3>
                                 <p className="text-gray-400 text-xs md:text-sm mb-4 h-10 md:h-12 flex items-center justify-center">{item.description}</p>
                                 <button 
                                    onClick={() => buyItem(item.id as any, item.cost)}
                                    disabled={!canAfford}
                                    className={`px-4 md:px-6 py-2 rounded font-bold w-full text-sm md:text-base ${canAfford ? 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110' : 'bg-gray-700 cursor-not-allowed opacity-50'}`}
                                 >
                                     {item.cost} GEMS
                                 </button>
                             </div>
                         );
                     })}
                 </div>

                 <button 
                    onClick={closeShop}
                    className="flex items-center px-8 md:px-10 py-3 md:py-4 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-lg md:text-xl rounded hover:scale-105 transition-all shadow-[0_0_20px_rgba(255,0,255,0.4)]"
                 >
                     RESUME MISSION <Play className="ml-2 w-5 h-5" fill="white" />
                 </button>
             </div>
        </div>
    );
};

const LeaderboardPanel: React.FC = () => {
    const { leaderboard, runId, lastRunRank, playerName, setPlayerName, clearHighScores, score } = useStore();
    const [draftName, setDraftName] = useState(playerName);
    const [savedFeedback, setSavedFeedback] = useState(false);
    const [confirmClear, setConfirmClear] = useState(false);

    useEffect(() => {
        setDraftName(playerName);
        setConfirmClear(false);
    }, [playerName, runId]);

    const handleSaveName = (e: React.FormEvent) => {
        e.preventDefault();
        setPlayerName(draftName);
        setSavedFeedback(true);
        window.setTimeout(() => setSavedFeedback(false), 1400);
    };

    const handleClear = () => {
        if (!confirmClear) {
            setConfirmClear(true);
            return;
        }
        clearHighScores();
        setConfirmClear(false);
    };

    const slots = Array.from({ length: MAX_LEADERBOARD_ENTRIES }, (_, idx) => leaderboard[idx] ?? null);
    const fifthScore = leaderboard.length === MAX_LEADERBOARD_ENTRIES ? leaderboard[MAX_LEADERBOARD_ENTRIES - 1].score : null;

    return (
        <div className="bg-slate-950/65 border border-cyan-400/25 rounded-xl p-5 flex flex-col justify-between text-left shadow-[0_0_32px_rgba(0,245,255,0.12)]">
            <div>
                <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-white/10">
                    <div className="flex items-center gap-2">
                        <Crown className="w-5 h-5 text-amber-400 shrink-0" />
                        <h2 className="font-cyber font-bold text-base md:text-lg tracking-wider text-white whitespace-nowrap">
                            TOP 5 HIGH SCORES
                        </h2>
                    </div>

                    {leaderboard.length > 0 && (
                        <button
                            type="button"
                            onClick={handleClear}
                            className={`text-xs font-mono px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                                confirmClear
                                    ? 'bg-red-500/25 text-red-300 border border-red-400/50 hover:bg-red-500/35'
                                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                            }`}
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            {confirmClear ? 'Confirm Clear' : 'Clear'}
                        </button>
                    )}
                </div>

                {/* Callsign editor when player places in Top 5 */}
                {lastRunRank !== null && (
                    <form onSubmit={handleSaveName} className="mb-4 flex items-center gap-2">
                        <label htmlFor="leaderboard-callsign" className="sr-only">
                            Pilot callsign
                        </label>
                        <input
                            id="leaderboard-callsign"
                            type="text"
                            maxLength={14}
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            placeholder="YOUR CALLSIGN"
                            className="flex-1 min-w-0 bg-black/55 border border-cyan-400/35 rounded-lg px-3 py-2 text-xs md:text-sm font-mono uppercase tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-300"
                        />
                        <button
                            type="submit"
                            className="px-3.5 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
                        >
                            {savedFeedback ? <Check className="w-3.5 h-3.5" /> : null}
                            {savedFeedback ? 'Saved' : 'Save Name'}
                        </button>
                    </form>
                )}

                {/* Top 5 Ranked Rows */}
                <ol className="space-y-2">
                    {slots.map((entry, idx) => {
                        const rank = idx + 1;
                        const isCurrentRun = entry !== null && entry.id === runId;
                        const rankColor =
                            rank === 1
                                ? 'text-amber-300'
                                : rank === 2
                                    ? 'text-slate-200'
                                    : rank === 3
                                        ? 'text-amber-500'
                                        : 'text-slate-400';

                        if (!entry) {
                            return (
                                <li
                                    key={`empty-${rank}`}
                                    className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-black/30 border border-white/5 text-slate-600 font-mono text-xs md:text-sm"
                                >
                                    <span className="tabular-nums">#{rank}</span>
                                    <span>—</span>
                                </li>
                            );
                        }

                        return (
                            <li
                                key={entry.id}
                                className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border transition-colors ${
                                    isCurrentRun
                                        ? 'bg-cyan-500/15 border-cyan-400/45'
                                        : 'bg-black/40 border-white/10'
                                }`}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className={`font-cyber font-bold text-sm md:text-base w-7 shrink-0 tabular-nums ${rankColor}`}>
                                        #{rank}
                                    </span>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono font-bold text-sm text-white truncate">
                                                {entry.name}
                                            </span>
                                            {isCurrentRun && (
                                                <span className="text-[11px] font-mono text-cyan-300 whitespace-nowrap shrink-0">
                                                    · New Record
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5 tabular-nums">
                                            <span>LVL {entry.level}</span>
                                            <span aria-hidden="true">·</span>
                                            <span>{entry.distance} LY</span>
                                        </div>
                                    </div>
                                </div>

                                <div className={`font-cyber font-bold text-base md:text-lg tabular-nums shrink-0 ${rank === 1 ? 'text-amber-300' : 'text-cyan-300'}`}>
                                    {entry.score.toLocaleString()}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </div>

            {lastRunRank === null && fifthScore !== null && (
                <p className="mt-3 pt-2.5 border-t border-white/10 text-xs font-mono text-slate-400 tabular-nums">
                    This run: {score.toLocaleString()} pts · Beat {fifthScore.toLocaleString()} pts to enter Top 5
                </p>
            )}
        </div>
    );
};

export const HUD: React.FC = () => {
  const {
    score,
    lives,
    maxLives,
    collectedLetters,
    status,
    level,
    restartGame,
    startGame,
    gemsCollected,
    powerUpsCollected,
    distance,
    isImmortalityActive,
    speed,
    speedMultiplier,
    speedBoostTimeLeft,
    speedBoostDuration,
    invincibilityTimeLeft,
    invincibilityDuration,
    isMuted,
    toggleMute
  } = useStore();
  const [coverError, setCoverError] = useState(false);
  const effectiveSpeed = speed * speedMultiplier;
  const speedPct = Math.round((effectiveSpeed / RUN_SPEED_BASE) * 100);
  const speedBoostRatio = speedBoostDuration > 0 ? Math.min(1, Math.max(0, speedBoostTimeLeft / speedBoostDuration)) : 0;
  const invincibilityRatio = invincibilityDuration > 0 ? Math.min(1, Math.max(0, invincibilityTimeLeft / invincibilityDuration)) : 0;

  // Common container style
  const containerClass = "absolute inset-0 pointer-events-none flex flex-col justify-between p-4 md:p-8 z-50";

  if (status === GameStatus.SHOP) {
      return <ShopScreen />;
  }

  if (status === GameStatus.MENU) {
      return (
          <div className="absolute inset-0 flex items-center justify-center z-[100] bg-black/80 backdrop-blur-sm p-4 pointer-events-auto">
              {/* Card Container */}
              <div className="relative w-full max-w-lg rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(0,255,255,0.2)] border border-white/10 animate-in zoom-in-95 duration-500">
                
                {/* Cover Artwork Container */}
                <div className="relative w-full aspect-[4/3] bg-gradient-to-b from-[#12002b] via-[#070019] to-[#050011]">
                     {!coverError && (
                       <img 
                        src={coverArt} 
                        alt="FLASHGRID RUNNER synthwave runner cover artwork" 
                        referrerPolicy="no-referrer"
                        onError={() => setCoverError(true)}
                        className="w-full h-full object-cover block"
                       />
                     )}
                     
                     {/* Measured Contrast Scrims for Title & CTA Readability */}
                     <div className="absolute inset-0 bg-gradient-to-b from-[#050011]/85 via-black/20 to-[#050011]/95"></div>
                     
                     {/* Top Title Lockup & Bottom CTA */}
                     <div className="absolute inset-0 flex flex-col justify-between items-center p-6 pb-7 text-center z-10">
                        <div className="pt-1">
                            <h1 className="font-cyber font-black text-3xl sm:text-4xl tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-white to-amber-300 drop-shadow-[0_0_18px_rgba(0,245,255,0.55)] leading-tight">
                                FLASHGRID RUNNER
                            </h1>
                        </div>

                        <div className="w-full flex flex-col items-center">
                          <button 
                            onClick={() => { audio.init(); audio.startMusic(); startGame(); }}
                            className="w-full group relative px-6 py-4 bg-white/10 backdrop-blur-md border border-white/20 text-white font-black text-xl rounded-xl hover:bg-white/20 transition-all shadow-[0_0_20px_rgba(0,255,255,0.2)] hover:shadow-[0_0_30px_rgba(0,255,255,0.4)] hover:border-cyan-400 overflow-hidden"
                          >
                              <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/40 via-purple-500/40 to-pink-500/40 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700"></div>
                              <span className="relative z-10 tracking-widest flex items-center justify-center">
                                  START RUN <Play className="ml-2 w-5 h-5 fill-white" />
                              </span>
                          </button>

                          <p className="text-cyan-400/75 text-[10px] md:text-xs font-mono mt-3 tracking-wider">
                              ARROWS / SWIPE TO MOVE
                          </p>
                          <div className="flex items-center justify-center gap-2 text-[10px] md:text-xs font-mono mt-1.5 text-slate-300">
                              <span className="text-amber-400">Orange Cube: Speed Boost</span>
                              <span aria-hidden="true" className="text-slate-500">·</span>
                              <span className="text-emerald-400">Green Cube: Invincibility</span>
                          </div>
                        </div>
                     </div>
                </div>
              </div>
          </div>
      );
  }

  if (status === GameStatus.GAME_OVER) {
      return (
          <div className="absolute inset-0 bg-black/75 z-[100] text-white pointer-events-auto overflow-y-auto">
              <div className="flex flex-col items-center justify-center min-h-full py-8 px-4">
                <h1 className="text-4xl md:text-6xl font-black text-white mb-6 drop-shadow-[0_0_12px_rgba(255,0,84,0.8)] font-cyber text-center">
                    GAME OVER
                </h1>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl items-stretch mb-8">
                    {/* Run Summary Stats */}
                    <div className="bg-slate-950/65 border border-white/15 rounded-xl p-5 flex flex-col justify-between gap-3">
                        <div className="space-y-3">
                            <div className="bg-black/45 p-3 md:p-4 rounded-lg border border-white/10 flex items-center justify-between">
                                <div className="flex items-center text-yellow-400 text-sm md:text-base"><Trophy className="mr-2 w-4 h-4 md:w-5 md:h-5"/> LEVEL</div>
                                <div className="text-xl md:text-2xl font-bold font-mono tabular-nums">{level} / 3</div>
                            </div>
                            <div className="bg-black/45 p-3 md:p-4 rounded-lg border border-white/10 flex items-center justify-between">
                                <div className="flex items-center text-cyan-400 text-sm md:text-base"><Diamond className="mr-2 w-4 h-4 md:w-5 md:h-5"/> GEMS COLLECTED</div>
                                <div className="text-xl md:text-2xl font-bold font-mono tabular-nums">{gemsCollected}</div>
                            </div>
                            <div className="bg-black/45 p-3 md:p-4 rounded-lg border border-white/10 flex items-center justify-between">
                                <div className="flex items-center text-emerald-400 text-sm md:text-base"><Box className="mr-2 w-4 h-4 md:w-5 md:h-5"/> POWER-UP CUBES</div>
                                <div className="text-xl md:text-2xl font-bold font-mono tabular-nums">{powerUpsCollected}</div>
                            </div>
                            <div className="bg-black/45 p-3 md:p-4 rounded-lg border border-white/10 flex items-center justify-between">
                                <div className="flex items-center text-purple-400 text-sm md:text-base"><MapPin className="mr-2 w-4 h-4 md:w-5 md:h-5"/> DISTANCE</div>
                                <div className="text-xl md:text-2xl font-bold font-mono tabular-nums">{Math.floor(distance)} LY</div>
                            </div>
                        </div>

                        <div className="bg-black/55 p-4 rounded-lg border border-amber-400/25 flex items-center justify-between mt-1">
                            <div className="text-white text-sm md:text-base font-bold tracking-wider">TOTAL SCORE</div>
                            <div className="text-2xl md:text-3xl font-bold font-cyber tabular-nums text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500">
                                {score.toLocaleString()}
                            </div>
                        </div>
                    </div>

                    {/* Persistent Top 5 Leaderboard Semi-Transparent Panel */}
                    <LeaderboardPanel />
                </div>

                <button 
                  onClick={() => { audio.init(); audio.startMusic(); restartGame(); }}
                  className="px-8 md:px-10 py-3 md:py-4 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold text-lg md:text-xl rounded-lg hover:scale-105 transition-all shadow-[0_0_20px_rgba(0,255,255,0.4)] whitespace-nowrap"
                >
                    RUN AGAIN
                </button>
              </div>
          </div>
      );
  }

  if (status === GameStatus.VICTORY) {
    return (
        <div className="absolute inset-0 bg-gradient-to-b from-purple-900/90 to-black/95 z-[100] text-white pointer-events-auto backdrop-blur-md overflow-y-auto">
            <div className="flex flex-col items-center justify-center min-h-full py-8 px-4">
                <Rocket className="w-16 h-16 md:w-24 md:h-24 text-yellow-400 mb-4 animate-bounce drop-shadow-[0_0_15px_rgba(255,215,0,0.6)]" />
                <h1 className="text-3xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-orange-500 to-pink-500 mb-2 drop-shadow-[0_0_20px_rgba(255,165,0,0.6)] font-cyber text-center leading-tight">
                    MISSION COMPLETE
                </h1>
                <p className="text-cyan-300 text-sm md:text-2xl font-mono mb-8 tracking-widest text-center">
                    THE ANSWER TO THE UNIVERSE HAS BEEN FOUND
                </p>
                
                <div className="grid grid-cols-1 gap-4 text-center mb-8 w-full max-w-md">
                    <div className="bg-black/60 p-6 rounded-xl border border-yellow-500/30 shadow-[0_0_15px_rgba(255,215,0,0.1)]">
                        <div className="text-xs md:text-sm text-gray-400 mb-1 tracking-wider">FINAL SCORE</div>
                        <div className="text-3xl md:text-4xl font-bold font-cyber text-yellow-400">{score.toLocaleString()}</div>
                    </div>
                     <div className="grid grid-cols-3 gap-3">
                        <div className="bg-black/60 p-4 rounded-lg border border-white/10">
                            <div className="text-xs text-gray-400">GEMS</div>
                            <div className="text-xl md:text-2xl font-bold text-cyan-400 tabular-nums">{gemsCollected}</div>
                        </div>
                        <div className="bg-black/60 p-4 rounded-lg border border-white/10">
                            <div className="text-xs text-gray-400">POWER-UPS</div>
                            <div className="text-xl md:text-2xl font-bold text-emerald-400 tabular-nums">{powerUpsCollected}</div>
                        </div>
                        <div className="bg-black/60 p-4 rounded-lg border border-white/10">
                             <div className="text-xs text-gray-400">DISTANCE</div>
                            <div className="text-xl md:text-2xl font-bold text-purple-400 tabular-nums">{Math.floor(distance)} LY</div>
                        </div>
                     </div>
                </div>

                <button 
                  onClick={() => { audio.init(); audio.startMusic(); restartGame(); }}
                  className="px-8 md:px-12 py-4 md:py-5 bg-white text-black font-black text-lg md:text-xl rounded hover:scale-105 transition-all shadow-[0_0_40px_rgba(255,255,255,0.3)] tracking-widest"
                >
                    RESTART MISSION
                </button>
            </div>
        </div>
    );
  }

  return (
    <div className={containerClass}>
        {/* Top Bar */}
        <div className="flex justify-between items-start w-full">
            <div className="flex flex-col">
                <div className="text-3xl md:text-5xl font-bold text-cyan-400 drop-shadow-[0_0_10px_#00ffff] font-cyber">
                    {score.toLocaleString()}
                </div>
            </div>
            
            <div className="flex space-x-1 md:space-x-2">
                {[...Array(maxLives)].map((_, i) => (
                    <Heart 
                        key={i} 
                        className={`w-6 h-6 md:w-8 md:h-8 ${i < lives ? 'text-pink-500 fill-pink-500' : 'text-gray-800 fill-gray-800'} drop-shadow-[0_0_5px_#ff0054]`} 
                    />
                ))}
            </div>
        </div>
        
        {/* Level Indicator - Moved to Top Center aligned with Score/Hearts */}
        <div className="absolute top-5 left-1/2 transform -translate-x-1/2 text-sm md:text-lg text-purple-300 font-bold tracking-wider font-mono bg-black/50 px-3 py-1 rounded-full border border-purple-500/30 backdrop-blur-sm z-50">
            LEVEL {level} <span className="text-gray-500 text-xs md:text-sm">/ 3</span>
        </div>

        {/* Active Skill Indicator */}
        {isImmortalityActive && (
             <div className="absolute top-24 left-1/2 transform -translate-x-1/2 text-yellow-400 font-bold text-xl md:text-2xl animate-pulse flex items-center drop-shadow-[0_0_10px_gold]">
                 <Shield className="mr-2 fill-yellow-400" /> IMMORTAL
             </div>
        )}

        {/* FLASHGRID Collection Status - Just below Top Bar */}
        <div className="absolute top-16 md:top-24 left-1/2 transform -translate-x-1/2 flex space-x-1 sm:space-x-1.5 md:space-x-2">
            {TARGET_WORD.map((char, idx) => {
                const isCollected = collectedLetters.includes(idx);
                const color = TARGET_LETTER_COLORS[idx];

                return (
                    <div 
                        key={idx}
                        style={{
                            borderColor: isCollected ? color : 'rgba(55, 65, 81, 1)',
                            color: isCollected ? 'rgba(0, 0, 0, 0.85)' : 'rgba(55, 65, 81, 1)',
                            boxShadow: isCollected ? `0 0 20px ${color}` : 'none',
                            backgroundColor: isCollected ? color : 'rgba(0, 0, 0, 0.9)'
                        }}
                        className="w-7 h-9 sm:w-8 sm:h-10 md:w-9 md:h-11 flex items-center justify-center border-2 font-black text-sm sm:text-base md:text-lg font-cyber rounded-lg transform transition-all duration-300"
                    >
                        {char}
                    </div>
                );
            })}
        </div>

        {/* Bottom Overlay */}
        <div className="w-full flex justify-between items-end gap-4">
             {/* Active Collectible Power-Up Gauges (Bottom-Left) */}
             <div className="flex flex-col gap-2 min-w-[180px] md:min-w-[220px]">
                 {speedBoostTimeLeft > 0 && (
                     <div className="bg-black/75 border border-amber-400/50 rounded-lg px-3 py-2 shadow-[0_0_16px_rgba(255,123,0,0.28)]">
                         <div className="flex items-center justify-between gap-3 text-amber-300 font-cyber text-xs md:text-sm tracking-wider mb-1.5">
                             <span className="flex items-center gap-1.5 whitespace-nowrap">
                                 <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                                 SPEED BOOST
                             </span>
                             <span className="font-mono font-bold tabular-nums text-amber-200">
                                 {speedBoostTimeLeft.toFixed(1)}s
                             </span>
                         </div>
                         <div className="h-1.5 w-full bg-amber-950/90 rounded-full overflow-hidden">
                             <div
                                 className="h-full w-full bg-gradient-to-r from-amber-500 to-yellow-300 origin-left"
                                 style={{ transform: `scaleX(${speedBoostRatio})` }}
                             />
                         </div>
                     </div>
                 )}

                 {invincibilityTimeLeft > 0 && (
                     <div className="bg-black/75 border border-emerald-400/50 rounded-lg px-3 py-2 shadow-[0_0_16px_rgba(0,255,136,0.28)]">
                         <div className="flex items-center justify-between gap-3 text-emerald-300 font-cyber text-xs md:text-sm tracking-wider mb-1.5">
                             <span className="flex items-center gap-1.5 whitespace-nowrap">
                                 <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                                 INVINCIBLE
                             </span>
                             <span className="font-mono font-bold tabular-nums text-emerald-200">
                                 {invincibilityTimeLeft.toFixed(1)}s
                             </span>
                         </div>
                         <div className="h-1.5 w-full bg-emerald-950/90 rounded-full overflow-hidden">
                             <div
                                 className="h-full w-full bg-gradient-to-r from-emerald-500 to-teal-200 origin-left"
                                 style={{ transform: `scaleX(${invincibilityRatio})` }}
                             />
                         </div>
                     </div>
                 )}
             </div>

             {/* Speed Readout & Audio Toggle (Bottom-Right) */}
             <div className="flex items-center gap-3">
                 <div className={`flex items-center space-x-2 transition-colors ${speedBoostTimeLeft > 0 ? 'text-amber-400 drop-shadow-[0_0_10px_rgba(255,145,0,0.75)]' : 'text-cyan-400 opacity-80'}`}>
                     <Zap className="w-4 h-4 md:w-6 md:h-6 shrink-0" />
                     <span className="font-mono text-base md:text-xl tabular-nums whitespace-nowrap">
                         SPEED {speedPct}%
                     </span>
                 </div>

                 <button
                     type="button"
                     onClick={() => { audio.init(); toggleMute(); }}
                     aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                     title={isMuted ? 'Unmute audio' : 'Mute audio'}
                     className="pointer-events-auto w-10 h-10 flex items-center justify-center rounded-lg bg-black/75 border border-white/15 text-slate-200 hover:text-cyan-300 hover:border-cyan-400/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 shrink-0"
                 >
                     {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                 </button>
             </div>
        </div>
    </div>
  );
};
