import { BotDifficulty, GameMode, MatchState, Role, RoundPhase, getLeaderboard } from './engine';
import { Language, STRINGS } from './i18n';

export interface AppSettings {
  language: Language;
  soundEnabled: boolean;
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
  isDraw?: boolean; // missing on matches saved before draws were recorded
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
  vibrationEnabled: true,
  botDifficulty: BotDifficulty.MEDIUM,
  defaultRounds: 5,
  timerEnabled: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const settings: AppSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    // An unknown or prototype language key would crash every STRINGS[language] lookup.
    if (!Object.hasOwn(STRINGS, settings.language)) settings.language = DEFAULT_SETTINGS.language;
    if (!Object.values(BotDifficulty).includes(settings.botDifficulty)) {
      settings.botDifficulty = DEFAULT_SETTINGS.botDifficulty;
    }
    if (![3, 5, 10].includes(settings.defaultRounds)) {
      settings.defaultRounds = DEFAULT_SETTINGS.defaultRounds;
    }
    return settings;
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

// Saved data can be old or damaged, so check everything the game reads before using it.
export function isResumableMatch(value: unknown): value is MatchState {
  const m = value as MatchState | null;
  const isSeat = (id: unknown) => [0, 1, 2, 3].includes(id as number);
  return (
    typeof m === 'object' &&
    m !== null &&
    m.mode === GameMode.VS_BOTS &&
    m.phase !== RoundPhase.MATCH_OVER &&
    Object.values(RoundPhase).includes(m.phase) &&
    Object.values(BotDifficulty).includes(m.difficulty) &&
    [m.totalRounds, m.currentRound, m.timerSecondsRemaining].every(Number.isFinite) &&
    Array.isArray(m.players) &&
    m.players.length === 4 &&
    m.players.every(
      (p, i) =>
        p?.id === i &&
        p.isBot === i > 0 &&
        [p.name, p.nameBn, p.avatarId].every((text) => typeof text === 'string')
    ) &&
    Object.values(Role).every((role) =>
      [0, 1, 2, 3].some((id) => m.currentRoles?.[id] === role)
    ) &&
    m.currentRoles[m.babuPlayerId] === Role.BABU &&
    m.currentRoles[m.policePlayerId] === Role.POLICE &&
    Array.isArray(m.suspectPlayerIds) &&
    m.suspectPlayerIds.length === 2 &&
    m.suspectPlayerIds.every(
      (id) => isSeat(id) && id !== m.babuPlayerId && id !== m.policePlayerId
    ) &&
    m.suspectPlayerIds[0] !== m.suspectPlayerIds[1] &&
    [0, 1, 2, 3].every(
      (id) => Number.isFinite(m.totalScores?.[id]) && Number.isFinite(m.behavioralTells?.[id])
    ) &&
    Array.isArray(m.peekedPlayers) &&
    Array.isArray(m.roundHistory) &&
    m.roundHistory.every((r) => Boolean(r?.rolesByPlayer)) &&
    (m.phase !== RoundPhase.ROUND_RESULT || Boolean(m.lastRoundResult?.pointsAwarded))
  );
}

export function loadActiveMatchState(): MatchState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isResumableMatch(parsed) ? parsed : null;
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
    // Drop damaged items, which would crash the stats screen.
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') : [];
  } catch {
    return [];
  }
}

export function recordCompletedMatch(state: MatchState): void {
  try {
    const leaderboard = getLeaderboard(state);
    const winners = leaderboard.filter((entry) => entry.rank === 1);
    const isDraw = winners.length > 1;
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
      winnerName: winners.map((entry) => entry.player.name).join(' & '),
      winnerNameBn: winners.map((entry) => entry.player.nameBn).join(' & '),
      winnerScore: winners[0].totalScore,
      humanPlayerScore: humanScore,
      humanWon: !isDraw && winners[0].player.id === 0,
      isDraw,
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
