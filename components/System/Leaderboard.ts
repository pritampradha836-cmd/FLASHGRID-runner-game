/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LeaderboardEntry } from '../../types';

const LEADERBOARD_STORAGE_KEY = 'flashgrid_runner_leaderboard_v1';
const PLAYER_NAME_STORAGE_KEY = 'flashgrid_runner_player_name_v1';
export const MAX_LEADERBOARD_ENTRIES = 5;
export const DEFAULT_PLAYER_NAME = 'RUNNER';

const sanitizeName = (raw: string): string => {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 14);
  return cleaned.length > 0 ? cleaned.toUpperCase() : DEFAULT_PLAYER_NAME;
};

const sortAndTrim = (entries: LeaderboardEntry[]): LeaderboardEntry[] => {
  return [...entries]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.distance !== a.distance) return b.distance - a.distance;
      return b.date.localeCompare(a.date);
    })
    .slice(0, MAX_LEADERBOARD_ENTRIES);
};

export const loadPlayerName = (): string => {
  try {
    const stored = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
    return stored ? sanitizeName(stored) : DEFAULT_PLAYER_NAME;
  } catch {
    return DEFAULT_PLAYER_NAME;
  }
};

export const savePlayerName = (name: string): string => {
  const normalized = sanitizeName(name);
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage unavailability (e.g. private browsing restrictions)
  }
  return normalized;
};

export const loadLeaderboard = (): LeaderboardEntry[] => {
  try {
    const raw = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const validEntries: LeaderboardEntry[] = parsed
      .filter(
        (item): item is LeaderboardEntry =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.score === 'number' &&
          Number.isFinite(item.score) &&
          typeof item.level === 'number' &&
          typeof item.distance === 'number' &&
          typeof item.date === 'string'
      )
      .map((item) => ({
        ...item,
        name: sanitizeName(item.name),
        score: Math.max(0, Math.floor(item.score)),
        level: Math.max(1, Math.floor(item.level)),
        distance: Math.max(0, Math.floor(item.distance)),
      }));

    return sortAndTrim(validEntries);
  } catch {
    return [];
  }
};

const persistLeaderboard = (entries: LeaderboardEntry[]): void => {
  try {
    window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota or privacy mode errors gracefully
  }
};

export const saveLeaderboardScore = (
  entry: LeaderboardEntry
): { entries: LeaderboardEntry[]; rank: number | null } => {
  const normalizedEntry: LeaderboardEntry = {
    ...entry,
    name: sanitizeName(entry.name),
    score: Math.max(0, Math.floor(entry.score)),
    level: Math.max(1, Math.floor(entry.level)),
    distance: Math.max(0, Math.floor(entry.distance)),
  };

  const existing = loadLeaderboard().filter((item) => item.id !== normalizedEntry.id);
  const updated = sortAndTrim([...existing, normalizedEntry]);
  persistLeaderboard(updated);

  const index = updated.findIndex((item) => item.id === normalizedEntry.id);
  return {
    entries: updated,
    rank: index >= 0 ? index + 1 : null,
  };
};

export const updateLeaderboardEntryName = (
  entryId: string,
  name: string
): LeaderboardEntry[] => {
  const normalizedName = savePlayerName(name);
  const existing = loadLeaderboard();
  const updated = existing.map((item) =>
    item.id === entryId ? { ...item, name: normalizedName } : item
  );
  persistLeaderboard(updated);
  return updated;
};

export const clearLeaderboard = (): LeaderboardEntry[] => {
  try {
    window.localStorage.removeItem(LEADERBOARD_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
};
