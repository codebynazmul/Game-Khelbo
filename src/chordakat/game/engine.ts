export enum Role {
  BABU = 'BABU',
  POLICE = 'POLICE',
  DAKAT = 'DAKAT',
  CHOR = 'CHOR',
}

export enum RoundPhase {
  PEEKING = 'PEEKING',
  BABU_COMMAND = 'BABU_COMMAND',
  POLICE_GUESS = 'POLICE_GUESS',
  ROUND_RESULT = 'ROUND_RESULT',
  SCOREBOARD = 'SCOREBOARD',
  MATCH_OVER = 'MATCH_OVER',
}

export enum GameMode {
  VS_BOTS = 'VS_BOTS',
  PASS_AND_PLAY = 'PASS_AND_PLAY',
  ONLINE_MULTIPLAYER = 'ONLINE_MULTIPLAYER',
}

export enum BotDifficulty {
  EASY = 'EASY',
  MEDIUM = 'MEDIUM',
  HARD = 'HARD',
}

export const AVATAR_IDS = ['zamindar', 'rahim', 'karim', 'jabbar'] as const;

export const PLAYER_AVATAR_URLS: Record<string, string> = {
  zamindar: '/assets/aistudio/image_23cf786e_23cf786e.png',
  rahim: '/assets/aistudio/image_53eda653_53eda653.png',
  karim: '/assets/aistudio/image_76a8d272_76a8d272.png',
  jabbar: '/assets/aistudio/image_381c9d2f_381c9d2f.png',
};

export interface PlayerConfig {
  id: number;
  name: string;
  nameBn: string;
  avatarId: string;
  isBot: boolean;
}

export interface RoundResultRecord {
  roundNumber: number;
  rolesByPlayer: Record<number, Role>;
  policePlayerId: number;
  babuPlayerId: number;
  dakatPlayerId: number;
  chorPlayerId: number;
  suspectChosenByPoliceId: number;
  policeGuessedCorrectly: boolean;
  pointsAwarded: Record<number, number>;
}

export interface MatchState {
  matchId: string;
  mode: GameMode;
  roomCode?: string;
  difficulty: BotDifficulty;
  totalRounds: 3 | 5 | 10;
  currentRound: number;
  timerEnabled: boolean;
  timerSecondsRemaining: number;
  players: PlayerConfig[];
  phase: RoundPhase;
  currentRoles: Record<number, Role>;
  peekedPlayers: number[];
  activePassPlayerIndex: number;
  babuPlayerId: number;
  policePlayerId: number;
  suspectPlayerIds: number[];
  behavioralTells: Record<number, number>;
  totalScores: Record<number, number>;
  lastRoundResult: RoundResultRecord | null;
  roundHistory: RoundResultRecord[];
}

export interface LeaderboardEntry {
  rank: number;
  player: PlayerConfig;
  totalScore: number;
  timesBabu: number;
  successfulDetections: number;
  successfulEscapes: number;
}

export const DEFAULT_PLAYERS_VS_BOTS: PlayerConfig[] = [
  {
    id: 0,
    name: 'Player 1',
    nameBn: 'খেলোয়াড় ১',
    avatarId: 'zamindar',
    isBot: false,
  },
  {
    id: 1,
    name: 'Rahim (AI)',
    nameBn: 'রহিম (AI)',
    avatarId: 'rahim',
    isBot: true,
  },
  {
    id: 2,
    name: 'Karim (AI)',
    nameBn: 'করিম (AI)',
    avatarId: 'karim',
    isBot: true,
  },
  {
    id: 3,
    name: 'Jabbar (AI)',
    nameBn: 'জব্বার (AI)',
    avatarId: 'jabbar',
    isBot: true,
  },
];

function shuffleRoles(): Record<number, Role> {
  const pool: Role[] = [Role.BABU, Role.POLICE, Role.DAKAT, Role.CHOR];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return {
    0: pool[0],
    1: pool[1],
    2: pool[2],
    3: pool[3],
  };
}

function generateBehavioralTells(roles: Record<number, Role>): Record<number, number> {
  const tells: Record<number, number> = {};
  for (let pid = 0; pid < 4; pid++) {
    const role = roles[pid];
    // Chor tends to have slightly higher nervousness tell (0.45..0.95) vs Dakat (0.20..0.75)
    tells[pid] =
      role === Role.CHOR
        ? 0.45 + Math.random() * 0.5
        : 0.2 + Math.random() * 0.55;
  }
  return tells;
}

function buildRoundSetup(roles: Record<number, Role>) {
  let babuPlayerId = 0;
  let policePlayerId = 1;
  const suspectPlayerIds: number[] = [];

  for (let pid = 0; pid < 4; pid++) {
    const r = roles[pid];
    if (r === Role.BABU) babuPlayerId = pid;
    else if (r === Role.POLICE) policePlayerId = pid;
    else suspectPlayerIds.push(pid);
  }

  return {
    babuPlayerId,
    policePlayerId,
    suspectPlayerIds,
    behavioralTells: generateBehavioralTells(roles),
  };
}

export function buildOnlineMultiplayerPlayers(
  joinedHumans: Array<{
    seatId: number;
    name: string;
    nameBn: string;
    avatarId: string;
  }>
): PlayerConfig[] {
  const fallbackBots: Array<{ name: string; nameBn: string; avatarId: string }> = [
    { name: 'Player 1', nameBn: 'খেলোয়াড় ১', avatarId: 'zamindar' },
    { name: 'Rahim (AI)', nameBn: 'রহিম (AI)', avatarId: 'rahim' },
    { name: 'Karim (AI)', nameBn: 'করিম (AI)', avatarId: 'karim' },
    { name: 'Jabbar (AI)', nameBn: 'জব্বার (AI)', avatarId: 'jabbar' },
  ];

  const bySeat = new Map(joinedHumans.map((h) => [h.seatId, h]));
  return [0, 1, 2, 3].map((seatId) => {
    const human = bySeat.get(seatId);
    if (human) {
      return {
        id: seatId,
        name: human.name,
        nameBn: human.nameBn || human.name,
        avatarId: human.avatarId || AVATAR_IDS[seatId],
        isBot: false,
      };
    }
    const bot = fallbackBots[seatId];
    return {
      id: seatId,
      name: bot.name,
      nameBn: bot.nameBn,
      avatarId: bot.avatarId,
      isBot: true,
    };
  });
}

export function createNewMatch(options: {
  mode: GameMode;
  roomCode?: string;
  difficulty: BotDifficulty;
  totalRounds: 3 | 5 | 10;
  timerEnabled: boolean;
  players?: PlayerConfig[];
}): MatchState {
  const players = (options.players ?? DEFAULT_PLAYERS_VS_BOTS).map((p, idx) => ({
    ...p,
    id: idx,
  }));

  const currentRoles = shuffleRoles();
  const setup = buildRoundSetup(currentRoles);
  const botPeeked = players.filter((p) => p.isBot).map((p) => p.id);

  return {
    matchId: `match_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mode: options.mode,
    roomCode: options.roomCode,
    difficulty: options.difficulty,
    totalRounds: options.totalRounds,
    currentRound: 1,
    timerEnabled: options.timerEnabled,
    timerSecondsRemaining: 15,
    players,
    phase: RoundPhase.PEEKING,
    currentRoles,
    peekedPlayers: botPeeked,
    activePassPlayerIndex: 0,
    babuPlayerId: setup.babuPlayerId,
    policePlayerId: setup.policePlayerId,
    suspectPlayerIds: setup.suspectPlayerIds,
    behavioralTells: setup.behavioralTells,
    totalScores: { 0: 0, 1: 0, 2: 0, 3: 0 },
    lastRoundResult: null,
    roundHistory: [],
  };
}

export function renamePlayerInMatch(
  state: MatchState,
  playerId: number,
  newName: string,
  newAvatarId: string
): MatchState {
  const cleaned = newName.trim() || `Player ${playerId + 1}`;
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            name: cleaned,
            nameBn: cleaned,
            avatarId: newAvatarId || p.avatarId,
          }
        : p
    ),
  };
}

export function confirmPlayerPeeked(state: MatchState, playerId: number): MatchState {
  if (state.phase !== RoundPhase.PEEKING) return state;

  const nextPeeked = state.peekedPlayers.includes(playerId)
    ? state.peekedPlayers
    : [...state.peekedPlayers, playerId];

  const allHumanIds = state.players.filter((p) => !p.isBot).map((p) => p.id);
  const allHumansPeeked = allHumanIds.every((id) => nextPeeked.includes(id));

  if (allHumansPeeked) {
    return {
      ...state,
      peekedPlayers: [0, 1, 2, 3],
      phase: RoundPhase.BABU_COMMAND,
    };
  }

  return {
    ...state,
    peekedPlayers: nextPeeked,
    activePassPlayerIndex: Math.min(3, state.activePassPlayerIndex + 1),
  };
}

export function proceedToPoliceGuess(state: MatchState): MatchState {
  if (state.phase !== RoundPhase.BABU_COMMAND) return state;
  return {
    ...state,
    phase: RoundPhase.POLICE_GUESS,
    timerSecondsRemaining: 15,
  };
}

export function submitPoliceGuess(state: MatchState, suspectPlayerId: number): MatchState {
  if (state.phase !== RoundPhase.POLICE_GUESS) return state;
  if (!state.suspectPlayerIds.includes(suspectPlayerId)) return state;

  let babuId = 0;
  let policeId = 1;
  let dakatId = 2;
  let chorId = 3;

  for (let pid = 0; pid < 4; pid++) {
    const r = state.currentRoles[pid];
    if (r === Role.BABU) babuId = pid;
    else if (r === Role.POLICE) policeId = pid;
    else if (r === Role.DAKAT) dakatId = pid;
    else if (r === Role.CHOR) chorId = pid;
  }

  const policeGuessedCorrectly = suspectPlayerId === chorId;
  const pointsAwarded: Record<number, number> = {
    [babuId]: 1000,
    [dakatId]: 500,
    [policeId]: policeGuessedCorrectly ? 800 : 0,
    [chorId]: policeGuessedCorrectly ? 0 : 800,
  };

  const nextTotals: Record<number, number> = { ...state.totalScores };
  for (let pid = 0; pid < 4; pid++) {
    nextTotals[pid] = (nextTotals[pid] ?? 0) + (pointsAwarded[pid] ?? 0);
  }

  const roundRecord: RoundResultRecord = {
    roundNumber: state.currentRound,
    rolesByPlayer: { ...state.currentRoles },
    policePlayerId: policeId,
    babuPlayerId: babuId,
    dakatPlayerId: dakatId,
    chorPlayerId: chorId,
    suspectChosenByPoliceId: suspectPlayerId,
    policeGuessedCorrectly,
    pointsAwarded,
  };

  return {
    ...state,
    phase: RoundPhase.ROUND_RESULT,
    totalScores: nextTotals,
    lastRoundResult: roundRecord,
    roundHistory: [...state.roundHistory, roundRecord],
  };
}

export function advanceFromRoundResult(state: MatchState): MatchState {
  if (state.phase !== RoundPhase.ROUND_RESULT) return state;
  return {
    ...state,
    phase: RoundPhase.SCOREBOARD,
  };
}

export function advanceFromScoreboard(state: MatchState): MatchState {
  if (state.phase !== RoundPhase.SCOREBOARD) return state;

  if (state.currentRound >= state.totalRounds) {
    return {
      ...state,
      phase: RoundPhase.MATCH_OVER,
    };
  }

  const nextRoles = shuffleRoles();
  const setup = buildRoundSetup(nextRoles);
  const botPeeked = state.players.filter((p) => p.isBot).map((p) => p.id);

  return {
    ...state,
    currentRound: state.currentRound + 1,
    phase: RoundPhase.PEEKING,
    currentRoles: nextRoles,
    peekedPlayers: botPeeked,
    activePassPlayerIndex: 0,
    babuPlayerId: setup.babuPlayerId,
    policePlayerId: setup.policePlayerId,
    suspectPlayerIds: setup.suspectPlayerIds,
    behavioralTells: setup.behavioralTells,
    timerSecondsRemaining: 15,
    lastRoundResult: null,
  };
}

export function getBotStrategy(difficulty: BotDifficulty) {
  return {
    chooseSuspect(
      _policePlayerId: number,
      suspectPlayerIds: number[],
      currentRoles: Record<number, Role>,
      behavioralTells: Record<number, number>,
      _roundHistory: RoundResultRecord[]
    ): number {
      if (suspectPlayerIds.length === 0) return 0;
      if (suspectPlayerIds.length === 1) return suspectPlayerIds[0];

      const chorId = suspectPlayerIds.find((id) => currentRoles[id] === Role.CHOR);
      const dakatId = suspectPlayerIds.find((id) => currentRoles[id] !== Role.CHOR);

      if (difficulty === BotDifficulty.EASY) {
        return suspectPlayerIds[Math.floor(Math.random() * suspectPlayerIds.length)];
      }

      if (difficulty === BotDifficulty.MEDIUM) {
        // Uses behavioral tells ~62% accuracy
        const sortedByTell = [...suspectPlayerIds].sort(
          (a, b) => (behavioralTells[b] ?? 0.5) - (behavioralTells[a] ?? 0.5)
        );
        return Math.random() < 0.65 ? sortedByTell[0] : sortedByTell[1];
      }

      // HARD difficulty: ~75% chance of spotting the Chor's subtle tell
      if (typeof chorId === 'number' && typeof dakatId === 'number') {
        return Math.random() < 0.72 ? chorId : dakatId;
      }
      return suspectPlayerIds[0];
    },
  };
}

export function getLeaderboard(state: MatchState): LeaderboardEntry[] {
  const entries = state.players.map((player) => {
    let timesBabu = 0;
    let successfulDetections = 0;
    let successfulEscapes = 0;

    for (const r of state.roundHistory) {
      if (r.babuPlayerId === player.id) timesBabu++;
      if (r.policePlayerId === player.id && r.policeGuessedCorrectly) {
        successfulDetections++;
      }
      if (r.chorPlayerId === player.id && !r.policeGuessedCorrectly) {
        successfulEscapes++;
      }
    }

    return {
      rank: 1,
      player,
      totalScore: state.totalScores[player.id] ?? 0,
      timesBabu,
      successfulDetections,
      successfulEscapes,
    };
  });

  entries.sort((a, b) => b.totalScore - a.totalScore);
  return entries.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}
