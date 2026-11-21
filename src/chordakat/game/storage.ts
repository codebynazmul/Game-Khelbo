import { BotDifficulty, GameMode, MatchState, Role, getLeaderboard } from './engine';
import { Language } from './i18n';

export interface AppSettings {
  language: Language;
  soundEnabled: boolean;
  musicEnabled: boolean;
  vibrationEnabled: boolean;
  botDifficulty: BotDifficulty;
  defaultRounds: 3 | 5 | 10;
  timerEnabled: boolean;
}

export interface MatchHistoryRecord {
  id: string;
  completedAt: number;
  mode: GameMode;
  difficulty: BotDifficulty;
  roundsPlayed: number;
  winnerName: string;
  winnerNameBn: string;
  winnerScore: number;
  humanPlayerScore: number;
  humanWon: boolean;
  humanRoleCounts: Record<Role, number>;
}

export interface AggregatedStats {
  totalGames: number;
  winRatePercent: number;
  bestScore: number;
  mostPlayedRole: Role | null;
  history: MatchHistoryRecord[];
}

const SETTINGS_KEY = 'gamekhelbo_cdpb_settings_v1';
const ACTIVE_MATCH_KEY = 'gamekhelbo_cdpb_active_match_v1';
const HISTORY_KEY = 'gamekhelbo_cdpb_history_v1';

const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  soundEnabled: true,
  musicEnabled: false,
  vibrationEnabled: true,
  botDifficulty: BotDifficulty.MEDIUM,
  defaultRounds: 5,
  timerEnabled: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveMatchState(): MatchState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MatchState;
  } catch {
    return null;
  }
}

export function saveActiveMatchState(state: MatchState): void {
  try {
    localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMatchHistory(): MatchHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordCompletedMatch(state: MatchState): void {
  try {
    const leaderboard = getLeaderboard(state);
    const winner = leaderboard[0];
    const humanScore = state.totalScores[0] ?? 0;

    const humanRoleCounts: Record<Role, number> = {
      [Role.BABU]: 0,
      [Role.POLICE]: 0,
      [Role.DAKAT]: 0,
      [Role.CHOR]: 0,
    };

    for (const r of state.roundHistory) {
      const role = r.rolesByPlayer[0];
      if (role) {
        humanRoleCounts[role] = (humanRoleCounts[role] ?? 0) + 1;
      }
    }

    const record: MatchHistoryRecord = {
      id: state.matchId,
      completedAt: Date.now(),
      mode: state.mode,
      difficulty: state.difficulty,
      roundsPlayed: state.totalRounds,
      winnerName: winner.player.name,
      winnerNameBn: winner.player.nameBn,
      winnerScore: winner.totalScore,
      humanPlayerScore: humanScore,
      humanWon: winner.player.id === 0,
      humanRoleCounts,
    };

    const existing = loadMatchHistory().filter((item) => item.id !== record.id);
    const updated = [record, ...existing].slice(0, 30);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function clearMatchHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function computeAggregatedStats(history: MatchHistoryRecord[]): AggregatedStats {
  if (history.length === 0) {
    return {
      totalGames: 0,
      winRatePercent: 0,
      bestScore: 0,
      mostPlayedRole: null,
      history: [],
    };
  }

  let wins = 0;
  let bestScore = 0;
  const roleTotals: Record<Role, number> = {
    [Role.BABU]: 0,
    [Role.POLICE]: 0,
    [Role.DAKAT]: 0,
    [Role.CHOR]: 0,
  };

  for (const item of history) {
    if (item.humanWon) wins++;
    if (item.humanPlayerScore > bestScore) bestScore = item.humanPlayerScore;
    if (item.humanRoleCounts) {
      for (const r of [Role.BABU, Role.POLICE, Role.DAKAT, Role.CHOR] as const) {
        roleTotals[r] += item.humanRoleCounts[r] ?? 0;
      }
    }
  }

  let mostPlayedRole: Role | null = Role.BABU;
  let maxCount = -1;
  for (const r of [Role.BABU, Role.POLICE, Role.DAKAT, Role.CHOR] as const) {
    if (roleTotals[r] > maxCount) {
      maxCount = roleTotals[r];
      mostPlayedRole = r;
    }
  }

  return {
    totalGames: history.length,
    winRatePercent: Math.round((wins / history.length) * 100),
    bestScore,
    mostPlayedRole: maxCount > 0 ? mostPlayedRole : null,
    history,
  };
}
