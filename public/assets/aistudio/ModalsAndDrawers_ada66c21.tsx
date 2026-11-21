import React, { useState } from 'react';
import {
  AVATAR_IDS,
  BotDifficulty,
  GameMode,
  MatchState,
  PlayerConfig,
  Role,
  getLeaderboard,
} from '../game/engine';
import {
  Language,
  ROLE_METADATA,
  STRINGS,
  formatDifficulty,
  formatMode,
  formatRoleName,
} from '../game/i18n';
import { AggregatedStats, AppSettings } from '../game/storage';
import { ANDROID_KOTLIN_FILES } from '../android/kotlinProjectFiles';
import { AvatarIconSvg, RoleIconSvg } from './RoleIcons';

export type ActiveModalType =
  | 'none'
  | 'onlineLobby'
  | 'renameInGame'
  | 'setup'
  | 'howToPlay'
  | 'stats'
  | 'settings'
  | 'androidCode';

export interface OnlineSeatInfo {
  seatId: number;
  clientId: string | null;
  name: string;
  nameBn: string;
  avatarId: string;
  isBot: boolean;
  connected: boolean;
}

export interface OnlineRoomInfo {
  roomCode: string;
  hostClientId: string;
  status: 'LOBBY' | 'PLAYING';
  difficulty: BotDifficulty;
  totalRounds: 3 | 5 | 10;
  timerEnabled: boolean;
  seats: OnlineSeatInfo[];
  matchState: MatchState | null;
}

const AVATAR_OPTIONS = [...AVATAR_IDS];

/**
 * Online Multiplayer Modal with 6-Digit Room Code:
 * - 1st player automatically receives a 6-digit room code from the WebSocket server.
 * - Other players enter the same 6-digit code to join seats 1..3.
 * - Unjoined seats are automatically filled by AI Bots (2 players -> 2 AI, 3 players -> 1 AI).
 */
export const OnlineMultiplayerModal: React.FC<{
  lang: Language;
  wsConnected: boolean;
  room: OnlineRoomInfo | null;
  mySeatId: number;
  errorMessage: string | null;
  playerName: string;
  playerAvatarId: string;
  onUpdateMyProfile: (name: string, avatarId: string) => void;
  onCreateNewRoom: () => void;
  onJoinRoomByCode: (code: string) => void;
  onUpdateRoomConfig: (cfg: {
    difficulty?: BotDifficulty;
    totalRounds?: 3 | 5 | 10;
    timerEnabled?: boolean;
  }) => void;
  onStartOnlineMatch: () => void;
  onClose: () => void;
}> = ({
  lang,
  wsConnected,
  room,
  mySeatId,
  errorMessage,
  playerName,
  playerAvatarId,
  onUpdateMyProfile,
  onCreateNewRoom,
  onJoinRoomByCode,
  onUpdateRoomConfig,
  onStartOnlineMatch,
  onClose,
}) => {
  const s = STRINGS[lang];
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [localName, setLocalName] = useState(playerName);
  const [localAvatar, setLocalAvatar] = useState(playerAvatarId);
  const [copiedCode, setCopiedCode] = useState(false);

  const realHumanCount = room ? room.seats.filter((st) => !st.isBot).length : 1;
  const aiBotCount = 4 - realHumanCount;

  const handleCopyCode = () => {
    if (!room?.roomCode) return;
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleNameInputChange = (val: string) => {
    setLocalName(val);
    if (val.trim()) {
      onUpdateMyProfile(val.trim(), localAvatar);
    }
  };

  const handleSelectAvatar = (av: string) => {
    setLocalAvatar(av);
    onUpdateMyProfile(localName.trim() || 'Player 1', av);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.onlineLobbyTitle}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#23140D] border-2 border-[#F59E0B] shadow-2xl p-4 sm:p-6 text-[#FAF3E8] max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F59E0B]/25">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-[#FDE68A]">
              {s.onlineLobbyTitle}
            </h2>
            <p className="text-xs text-[#D6C7B2] mt-0.5">{s.onlineLobbySub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Online Multiplayer Lobby"
            className="px-3 py-1.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-xs font-semibold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
          >
            ✕ Close
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* 1. Player Profile: Editable Name & 4 Character Icon Picker + Locked Role Notice */}
          <div className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/30">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#FCD34D] mb-1">
                  Your Player Name (Editable Anytime)
                </label>
                <input
                  type="text"
                  aria-label="Your Player Name"
                  value={localName}
                  maxLength={22}
                  onChange={(e) => handleNameInputChange(e.target.value)}
                  placeholder="Enter your name..."
                  className="w-full px-3 py-2 rounded-lg bg-[#23140D] border border-[#F59E0B]/40 text-sm font-bold text-[#FEF3C7] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#FCD34D] mb-1">
                  Choose Your Character Icon
                </span>
                <div className="flex items-center gap-2">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => handleSelectAvatar(av)}
                      aria-label={`Select character icon ${av}`}
                      className={`p-0.5 rounded-full transition-transform ${
                        localAvatar === av
                          ? 'ring-2 ring-[#F59E0B] scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <AvatarIconSvg avatarId={av} className="w-10 h-10" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-[#F59E0B]/15 flex items-center justify-between text-xs text-[#A89984]">
              <span>🔒 {s.roleLockedNotice}</span>
              <span className="font-mono-num text-[#34D399]">
                {wsConnected ? 'Live Server Connected' : 'Connecting...'}
              </span>
            </div>
          </div>

          {/* 2. 6-Digit Room Code Share & Join Split */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Left Card: 1st Player's 6-Digit Room Code */}
            <div className="p-3.5 rounded-xl bg-[#1A0E08] border-2 border-[#F59E0B]/60 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#FCD34D]">
                  {s.your6DigitCode} (Seat #{mySeatId + 1})
                </div>
                <div
                  data-testid="room-code-display"
                  className="mt-1.5 text-3xl font-bold font-mono-num tracking-[0.22em] text-[#FEF3C7] bg-[#2B170D] px-3 py-2 rounded-lg border border-[#F59E0B]/40 text-center"
                >
                  {room?.roomCode ?? '------'}
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] text-xs font-bold transition-colors whitespace-nowrap"
                >
                  {copiedCode ? '✓ Code Copied!' : 'Copy 6-Digit Code'}
                </button>
                <button
                  type="button"
                  onClick={onCreateNewRoom}
                  className="py-2 px-2.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-[#FDE68A] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  New Code
                </button>
              </div>
            </div>

            {/* Right Card: Enter Friend's 6-Digit Code to Join */}
            <div className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/30 flex flex-col justify-between">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#FCD34D]">
                  {s.joinWithCodeLabel}
                </label>
                <p className="text-[11px] text-[#A89984] mt-0.5">
                  Enter the 1st player’s 6-digit code to join their table:
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  aria-label="Enter 6-Digit Room Code"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder="e.g. 482915"
                  className="mt-1.5 w-full px-3 py-2 rounded-lg bg-[#23140D] border border-[#F59E0B]/40 text-lg font-bold font-mono-num tracking-[0.2em] text-[#FEF3C7] text-center focus:outline-none focus:border-[#F59E0B]"
                />
              </div>

              <button
                type="button"
                disabled={joinCodeInput.length !== 6}
                onClick={() => onJoinRoomByCode(joinCodeInput)}
                className="mt-2.5 w-full py-2 px-3 rounded-lg bg-[#38BDF8] hover:bg-[#0284C7] disabled:opacity-40 text-[#082F49] text-xs font-bold transition-colors whitespace-nowrap"
              >
                {s.joinRoomBtn} →
              </button>
            </div>
          </div>

          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-[#451A1A] border border-[#EF4444] text-xs font-semibold text-[#FCA5A5] text-center">
              {errorMessage}
            </div>
          )}

          {/* 3. Live 4-Seat Table Roster (Shows Joined Real Players + AI Bot Auto-Fill) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FCD34D]">
                Table Seats ({realHumanCount} Real Player{realHumanCount > 1 ? 's' : ''} +{' '}
                {aiBotCount} AI Bot{aiBotCount !== 1 ? 's' : ''})
              </span>
              <span className="text-xs text-[#34D399] font-semibold">
                {aiBotCount > 0
                  ? `${aiBotCount} empty seat${aiBotCount > 1 ? 's' : ''} auto-filled by AI`
                  : 'Full 4-Human Table!'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(room?.seats ?? [
                {
                  seatId: 0,
                  clientId: 'me',
                  name: localName || 'Player 1',
                  nameBn: localName || 'খেলোয়াড় ১',
                  avatarId: localAvatar,
                  isBot: false,
                  connected: true,
                },
                {
                  seatId: 1,
                  clientId: null,
                  name: 'Player 2',
                  nameBn: 'খেলোয়াড় ২',
                  avatarId: 'rahim',
                  isBot: true,
                  connected: false,
                },
                {
                  seatId: 2,
                  clientId: null,
                  name: 'Player 3',
                  nameBn: 'খেলোয়াড় ৩',
                  avatarId: 'karim',
                  isBot: true,
                  connected: false,
                },
                {
                  seatId: 3,
                  clientId: null,
                  name: 'Player 4',
                  nameBn: 'খেলোয়াড় ৪',
                  avatarId: 'jabbar',
                  isBot: true,
                  connected: false,
                },
              ]).map((seat) => {
                const isMe = seat.seatId === mySeatId;
                return (
                  <div
                    key={seat.seatId}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border ${
                      isMe
                        ? 'bg-[#2E190E] border-[#F59E0B]'
                        : !seat.isBot
                        ? 'bg-[#17281F] border-[#10B981]/50'
                        : 'bg-[#160C07] border-[#F59E0B]/20'
                    }`}
                  >
                    <AvatarIconSvg avatarId={seat.avatarId} className="w-11 h-11" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-[#FEF3C7] truncate">
                          {seat.name}
                        </span>
                        {isMe && (
                          <span className="text-[11px] font-bold text-[#F59E0B] shrink-0">
                            · You
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#A89984] truncate">
                        {seat.isBot
                          ? 'AI Bot Standby · Joins if no human enters code'
                          : seat.seatId === 0
                          ? 'Room Host · Human Player'
                          : 'Joined via 6-Digit Code · Human Player'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Room Match Length & AI Difficulty */}
          {room && (
            <div className="grid grid-cols-2 gap-3">
              <div className="p-2.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
                <span className="block text-[11px] font-bold uppercase text-[#FCD34D] mb-1.5">
                  {s.roundsCount}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([3, 5, 10] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => onUpdateRoomConfig({ totalRounds: r })}
                      className={`py-1.5 rounded-lg text-xs font-bold font-mono-num transition-colors ${
                        room.totalRounds === r
                          ? 'bg-[#F59E0B] text-[#1C0D06]'
                          : 'bg-[#23140D] text-[#D6C7B2]'
                      }`}
                    >
                      {r}R
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
                <span className="block text-[11px] font-bold uppercase text-[#FCD34D] mb-1.5">
                  AI Bot Difficulty
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([BotDifficulty.EASY, BotDifficulty.MEDIUM, BotDifficulty.HARD] as const).map(
                    (d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onUpdateRoomConfig({ difficulty: d })}
                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          room.difficulty === d
                            ? 'bg-[#F59E0B] text-[#1C0D06]'
                            : 'bg-[#23140D] text-[#D6C7B2]'
                        }`}
                      >
                        {d}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Start Match CTA */}
        <div className="mt-5 pt-3 border-t border-[#F59E0B]/25 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-[#3B2114] hover:bg-[#4E2C1B] text-xs font-semibold text-[#D6C7B2] transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onStartOnlineMatch}
            className="flex-1 sm:flex-none px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] text-sm font-bold shadow-xl transition-colors whitespace-nowrap"
          >
            {s.startOnlineMatchBtn} ({realHumanCount} Human + {aiBotCount} AI) →
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * In-Game Player Name & Character Icon Editor Modal:
 * Allows changing the player's name and icon during active gameplay while
 * explicitly showing that the player's Role is locked and not changeable.
 */
export const InGameRenameModal: React.FC<{
  lang: Language;
  currentPlayer: PlayerConfig;
  currentRole: Role;
  isRoleRevealedOrPeeked: boolean;
  onSaveNameAndAvatar: (newName: string, newAvatarId: string) => void;
  onClose: () => void;
}> = ({
  lang,
  currentPlayer,
  currentRole,
  isRoleRevealedOrPeeked,
  onSaveNameAndAvatar,
  onClose,
}) => {
  const s = STRINGS[lang];
  const [nameInput, setNameInput] = useState(currentPlayer.name);
  const [avatarInput, setAvatarInput] = useState(currentPlayer.avatarId);

  const roleDisplay = isRoleRevealedOrPeeked
    ? `${ROLE_METADATA[currentRole].nameBn} · ${ROLE_METADATA[currentRole].nameEn}`
    : 'Hidden Paper Chit (Hold Chit to Peek)';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Edit Player Name in Game"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#23140D] border-2 border-[#F59E0B] shadow-2xl p-5 text-[#FAF3E8]">
        <div className="flex items-center justify-between pb-3 border-b border-[#F59E0B]/25">
          <h2 className="text-xl font-bold font-display text-[#FDE68A]">
            {s.editNameBtn}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-xs font-semibold text-[#FDE68A]"
          >
            ✕ Close
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Editable Player Name */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#FCD34D] mb-1.5">
              Your Display Name
            </label>
            <input
              type="text"
              aria-label="In-Game Player Name"
              value={nameInput}
              maxLength={22}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/50 text-base font-bold text-[#FEF3C7] focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          {/* 4 Character Icon Picker */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#FCD34D] mb-1.5">
              Character Icon
            </label>
            <div className="flex items-center gap-3">
              {AVATAR_OPTIONS.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setAvatarInput(av)}
                  className={`p-1 rounded-full transition-transform ${
                    avatarInput === av
                      ? 'ring-2 ring-[#F59E0B] scale-110 bg-[#3B2110]'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <AvatarIconSvg avatarId={av} className="w-12 h-12" />
                </button>
              ))}
            </div>
          </div>

          {/* Read-only Locked Role Field */}
          <div className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#A89984]">
                Current Round Role (Locked)
              </span>
              <span className="text-[11px] font-semibold text-[#F87171]">
                🔒 Not Changeable
              </span>
            </div>
            <div className="mt-1 text-sm font-bold text-[#FEF3C7]">{roleDisplay}</div>
            <div className="mt-0.5 text-[11px] text-[#A89984]">{s.roleLockedNotice}</div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 pt-3 border-t border-[#F59E0B]/20">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#3B2114] text-xs font-semibold text-[#D6C7B2]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const cleaned = nameInput.trim() || currentPlayer.name;
              onSaveNameAndAvatar(cleaned, avatarInput);
              onClose();
            }}
            className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] text-xs font-bold shadow-lg"
          >
            Save Name
          </button>
        </div>
      </div>
    </div>
  );
};

export const SetupModal: React.FC<{
  lang: Language;
  initialMode: GameMode;
  settings: AppSettings;
  players: PlayerConfig[];
  onClose: () => void;
  onOpenOnlineLobby: () => void;
  onStartConfiguredMatch: (config: {
    mode: GameMode;
    difficulty: BotDifficulty;
    totalRounds: 3 | 5 | 10;
    timerEnabled: boolean;
    players: PlayerConfig[];
  }) => void;
}> = ({
  lang,
  settings,
  players,
  onClose,
  onOpenOnlineLobby,
  onStartConfiguredMatch,
}) => {
  const s = STRINGS[lang];
  const [difficulty, setDifficulty] = useState<BotDifficulty>(settings.botDifficulty);
  const [rounds, setRounds] = useState<3 | 5 | 10>(settings.defaultRounds);
  const [timerEnabled, setTimerEnabled] = useState<boolean>(settings.timerEnabled);
  const [editablePlayers, setEditablePlayers] = useState<PlayerConfig[]>(() =>
    players.map((p, idx) => ({
      ...p,
      isBot: idx > 0,
    }))
  );

  const handleNameChange = (id: number, value: string) => {
    setEditablePlayers((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name: value, nameBn: value } : p))
    );
  };

  const handleCycleAvatar = (id: number) => {
    setEditablePlayers((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextIdx = (AVATAR_OPTIONS.indexOf(p.avatarId as typeof AVATAR_OPTIONS[number]) + 1) % AVATAR_OPTIONS.length;
        return { ...p, avatarId: AVATAR_OPTIONS[nextIdx] };
      })
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.setupMatch}
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#23140D] border-2 border-[#B45309] shadow-2xl p-6 text-[#FAF3E8] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#F59E0B]/25">
          <h2 className="text-2xl font-bold font-display text-[#FDE68A]">{s.setupMatch}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match Setup"
            className="px-3 py-1.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-sm font-semibold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
          >
            ✕ Close
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Mode Selector: Single Player vs AI OR Online Multiplayer (6-Digit Code) */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#FCD34D] mb-2">
              {s.modeLabel}
            </label>
            <div className="grid grid-cols-2 gap-2.5 p-1 bg-[#160C07] rounded-xl border border-[#F59E0B]/20">
              <button
                type="button"
                className="py-2.5 px-3 rounded-lg text-sm font-semibold bg-[#D97706] text-white shadow transition-colors whitespace-nowrap shrink-0"
              >
                {s.playVsBots}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOnlineLobby();
                }}
                className="py-2.5 px-3 rounded-lg text-sm font-semibold text-[#FDE68A] hover:bg-[#2E190E] transition-colors whitespace-nowrap shrink-0"
              >
                {s.onlineMultiplayer}
              </button>
            </div>
          </div>

          {/* Rounds & Difficulty Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#FCD34D] mb-2">
                {s.roundsCount}
              </label>
              <div className="grid grid-cols-3 gap-2 p-1 bg-[#160C07] rounded-xl border border-[#F59E0B]/20">
                {([3, 5, 10] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRounds(r)}
                    className={`py-2 rounded-lg text-sm font-bold tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      rounds === r
                        ? 'bg-[#F59E0B] text-[#1C0D06]'
                        : 'text-[#D6C7B2] hover:text-white'
                    }`}
                  >
                    {r} Rounds
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#FCD34D] mb-2">
                Bot AI Difficulty
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#160C07] rounded-xl border border-[#F59E0B]/20">
                {([BotDifficulty.EASY, BotDifficulty.MEDIUM, BotDifficulty.HARD] as const).map(
                  (d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        difficulty === d
                          ? 'bg-[#F59E0B] text-[#1C0D06]'
                          : 'text-[#D6C7B2] hover:text-white'
                      }`}
                    >
                      {d}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Players & Custom Character Icons */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#FCD34D]">
                Players & Character Icons (Click Icon to Cycle)
              </label>
              <span className="text-[11px] text-[#A89984]">🔒 {s.roleLockedNotice}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {editablePlayers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20"
                >
                  <button
                    type="button"
                    onClick={() => handleCycleAvatar(p.id)}
                    aria-label={`Change Avatar for Player ${p.id + 1}`}
                    className="shrink-0 hover:scale-105 transition-transform"
                  >
                    <AvatarIconSvg avatarId={p.avatarId} className="w-11 h-11" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      aria-label={`Player ${p.id + 1} Name`}
                      value={p.name}
                      onChange={(e) => handleNameChange(p.id, e.target.value)}
                      className="w-full bg-transparent text-sm font-semibold text-[#FAF3E8] focus:outline-none border-b border-[#F59E0B]/30 focus:border-[#F59E0B]"
                    />
                    <span className="text-[11px] text-[#A89984]">
                      {p.isBot ? 'AI Bot · Role Dealt Randomly' : 'You · Role Dealt Randomly'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 15s Timer Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-medium text-[#FAF3E8]">{s.timerToggle}</span>
            <button
              type="button"
              onClick={() => setTimerEnabled((v) => !v)}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                timerEnabled ? 'bg-[#10B981] text-[#052E16]' : 'bg-[#3B2114] text-[#D6C7B2]'
              }`}
            >
              {timerEnabled ? 'ON (15s)' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-[#F59E0B]/20">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-[#3B2114] hover:bg-[#4E2C1B] text-sm font-semibold text-[#D6C7B2] transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const sanitized = editablePlayers.map((p, idx) => ({
                ...p,
                name: p.name.trim() || `Player ${idx + 1}`,
                nameBn: p.nameBn.trim() || `খেলোয়াড় ${idx + 1}`,
              }));
              onStartConfiguredMatch({
                mode: GameMode.VS_BOTS,
                difficulty,
                totalRounds: rounds,
                timerEnabled,
                players: sanitized,
              });
            }}
            className="px-6 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] text-sm font-bold shadow-lg transition-colors whitespace-nowrap shrink-0"
          >
            {s.startConfiguredMatch}
          </button>
        </div>
      </div>
    </div>
  );
};

export const HowToPlayModal: React.FC<{
  lang: Language;
  onClose: () => void;
}> = ({ lang, onClose }) => {
  const s = STRINGS[lang];
  const steps = [
    {
      num: '01',
      titleEn: 'Deal 4 Folded Paper Chits (চিরকুট) — Roles Are Locked',
      titleBn: '৪টি ভাঁজ করা কাগজের চিরকুট',
      descEn:
        'Each round, 4 paper chits (Babu, Police, Dakat, Chor) are shuffled randomly and dealt face-down. Players can change their name anytime, but roles cannot be changed.',
      descBn:
        'প্রতি রাউন্ডে ৪টি চিরকুট (বাবু, পুলিশ, ডাকাত, চোর) শাফল করে উপুড় করে দেওয়া হয়। খেলোয়াড়ের নাম পরিবর্তন করা গেলেও চরিত্র পরিবর্তন করা যায় না।',
    },
    {
      num: '02',
      titleEn: 'Online Multiplayer with 6-Digit Code & AI Bot Fill',
      titleBn: '৬ সংখ্যার কোড দিয়ে অনলাইন মাল্টিপ্লেয়ার ও এআই বট',
      descEn:
        'In Online Multiplayer, the 1st player gets a 6-digit room code. Friends enter the same code to join. If 2 humans play, 2 AI bots fill the table; if 3 humans play, 1 AI bot joins!',
      descBn:
        'অনলাইন মাল্টিপ্লেয়ারে ১ম খেলোয়াড় ৬ সংখ্যার কোড পান। ২ জন মানুষ খেললে ২ জন এআই বট এবং ৩ জন মানুষ খেললে ১ জন এআই বট স্বয়ংক্রিয়ভাবে যোগ দেয়!',
    },
    {
      num: '03',
      titleEn: 'Babu Announces & Police Investigates',
      titleBn: 'বাবুর ঘোষণা ও পুলিশের তদন্ত',
      descEn:
        'Babu reveals himself publicly (+1000 pts) and orders the Police: "Find the Chor!" The Police player inspects the two remaining unrevealed suspects (Dakat and Chor).',
      descBn:
        'বাবু নিজের পরিচয় প্রকাশ করেন (+১০০০ পয়েন্ট) এবং পুলিশকে চোর ধরার আদেশ দেন। পুলিশ বাকি দুই সন্দেহভাজনের (ডাকাত ও চোর) মধ্যে চোরকে বেছে নেন।',
    },
    {
      num: '04',
      titleEn: 'Points & Chor-Police Point Swap',
      titleBn: 'পয়েন্ট হিসাব ও চোর-পুলিশ পয়েন্ট অদলবদল',
      descEn:
        'Dakat always gets 500 pts. If Police guesses right: Police gets 800, Chor gets 0. If Police guesses wrong: Chor escapes with 800 pts and Police gets 0!',
      descBn:
        'ডাকাত সর্বদা ৫০০ পয়েন্ট পায়। পুলিশ সঠিক ধরলে ৮০০ পায় ও চোর ০ পায়। কিন্তু পুলিশ ভুল করলে চোর ৮০০ পয়েন্ট নিয়ে পালিয়ে যায় এবং পুলিশ পায় ০!',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.howToPlay}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#23140D] border-2 border-[#B45309] shadow-2xl p-6 text-[#FAF3E8] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#F59E0B]/25">
          <h2 className="text-2xl font-bold font-display text-[#FDE68A]">{s.howToPlay}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How to Play"
            className="px-3 py-1.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-sm font-semibold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
          >
            ✕ Close
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          {([Role.BABU, Role.POLICE, Role.DAKAT, Role.CHOR] as const).map((r) => {
            const meta = ROLE_METADATA[r];
            return (
              <div
                key={r}
                className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/25 flex flex-col items-center text-center"
              >
                <RoleIconSvg role={r} className="w-14 h-14 mb-2" />
                <div className="text-base font-bold text-[#FEF3C7]">{meta.nameBn}</div>
                <div className="text-xs font-semibold text-[#F59E0B]">{meta.nameEn}</div>
                <div className="mt-1.5 text-sm font-bold font-mono-num text-[#34D399]">
                  {meta.pointsLabel} PTS
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          {steps.map((st) => (
            <div
              key={st.num}
              className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/15 flex gap-3.5 items-start"
            >
              <span className="font-mono-num text-lg font-bold text-[#F59E0B] shrink-0">
                {st.num}.
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#FDE68A]">
                  {lang === 'bn' ? st.titleBn : st.titleEn}
                </h3>
                <p className="text-xs text-[#D6C7B2] mt-1 leading-relaxed">
                  {lang === 'bn' ? st.descBn : st.descEn}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const StatsHistoryModal: React.FC<{
  lang: Language;
  stats: AggregatedStats;
  onClearHistory: () => void;
  onClose: () => void;
}> = ({ lang, stats, onClearHistory, onClose }) => {
  const s = STRINGS[lang];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.statsAndHistory}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#23140D] border-2 border-[#B45309] shadow-2xl p-6 text-[#FAF3E8] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#F59E0B]/25">
          <h2 className="text-2xl font-bold font-display text-[#FDE68A]">{s.statsAndHistory}</h2>
          <div className="flex items-center gap-2">
            {stats.history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="px-3 py-1.5 rounded-lg bg-[#451A1A] hover:bg-[#5E2121] text-xs font-semibold text-[#FCA5A5] transition-colors whitespace-nowrap shrink-0"
              >
                {s.clearHistory}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Stats and History"
              className="px-3 py-1.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-sm font-semibold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
            >
              ✕ Close
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          <div className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="text-[11px] uppercase tracking-wider text-[#A89984]">{s.totalGames}</div>
            <div className="text-2xl font-bold font-mono-num text-[#FEF3C7] mt-1">
              {stats.totalGames}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="text-[11px] uppercase tracking-wider text-[#A89984]">{s.winRate}</div>
            <div className="text-2xl font-bold font-mono-num text-[#34D399] mt-1">
              {stats.winRatePercent}%
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="text-[11px] uppercase tracking-wider text-[#A89984]">{s.bestScore}</div>
            <div className="text-2xl font-bold font-mono-num text-[#F59E0B] mt-1">
              {stats.bestScore}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="text-[11px] uppercase tracking-wider text-[#A89984]">
              {s.mostPlayedRole}
            </div>
            <div className="text-lg font-bold text-[#FDE68A] mt-1 truncate">
              {stats.mostPlayedRole ? formatRoleName(stats.mostPlayedRole, lang) : '—'}
            </div>
          </div>
        </div>

        <h3 className="text-sm font-bold uppercase tracking-wider text-[#FCD34D] mb-2.5">
          Recent Matches (Room Database Log)
        </h3>
        {stats.history.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#160C07] border border-[#F59E0B]/15 text-center text-sm text-[#A89984]">
            {s.noHistoryYet}
          </div>
        ) : (
          <div className="space-y-2.5">
            {stats.history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-[#160C07] border border-[#F59E0B]/20 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="text-sm font-bold text-[#FEF3C7]">
                    Winner: {lang === 'bn' ? item.winnerNameBn : item.winnerName} ·{' '}
                    <span className="font-mono-num text-[#F59E0B]">{item.winnerScore} pts</span>
                  </div>
                  <div className="text-xs text-[#A89984] mt-0.5">
                    {formatMode(item.mode, lang)} · {item.difficulty} · {item.roundsPlayed} Rounds
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono-num text-[#34D399]">
                    You: {item.humanPlayerScore} pts
                  </div>
                  <div className="text-xs text-[#D6C7B2]">
                    {item.humanWon ? 'Victory Crown' : 'Runner-up'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onClose: () => void;
}> = ({ settings, onUpdateSettings, onClose }) => {
  const s = STRINGS[settings.language];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.settings}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#23140D] border-2 border-[#B45309] shadow-2xl p-6 text-[#FAF3E8]">
        <div className="flex items-center justify-between pb-4 border-b border-[#F59E0B]/25">
          <h2 className="text-2xl font-bold font-display text-[#FDE68A]">{s.settings}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="px-3 py-1.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-sm font-semibold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
          >
            ✕ Close
          </button>
        </div>

        <div className="mt-5 space-y-3.5">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-semibold">{s.languageLabel}</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'bn' })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  settings.language === 'bn'
                    ? 'bg-[#F59E0B] text-[#1C0D06]'
                    : 'bg-[#3B2114] text-[#D6C7B2]'
                }`}
              >
                বাংলা (Bangla)
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'en' })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  settings.language === 'en'
                    ? 'bg-[#F59E0B] text-[#1C0D06]'
                    : 'bg-[#3B2114] text-[#D6C7B2]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-semibold">{s.soundToggle}</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                settings.soundEnabled
                  ? 'bg-[#10B981] text-[#052E16]'
                  : 'bg-[#3B2114] text-[#D6C7B2]'
              }`}
            >
              {settings.soundEnabled ? 'ENABLED' : 'MUTED'}
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-semibold">{s.musicToggle}</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ musicEnabled: !settings.musicEnabled })}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                settings.musicEnabled
                  ? 'bg-[#10B981] text-[#052E16]'
                  : 'bg-[#3B2114] text-[#D6C7B2]'
              }`}
            >
              {settings.musicEnabled ? 'PLAYING' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-semibold">{s.vibrationToggle}</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ vibrationEnabled: !settings.vibrationEnabled })}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                settings.vibrationEnabled
                  ? 'bg-[#10B981] text-[#052E16]'
                  : 'bg-[#3B2114] text-[#D6C7B2]'
              }`}
            >
              {settings.vibrationEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-semibold">Bot Difficulty</span>
            <div className="flex gap-1.5">
              {([BotDifficulty.EASY, BotDifficulty.MEDIUM, BotDifficulty.HARD] as const).map(
                (d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdateSettings({ botDifficulty: d })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      settings.botDifficulty === d
                        ? 'bg-[#F59E0B] text-[#1C0D06]'
                        : 'bg-[#3B2114] text-[#D6C7B2]'
                    }`}
                  >
                    {d}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <span className="text-sm font-semibold">{s.timerToggle}</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ timerEnabled: !settings.timerEnabled })}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                settings.timerEnabled
                  ? 'bg-[#10B981] text-[#052E16]'
                  : 'bg-[#3B2114] text-[#D6C7B2]'
              }`}
            >
              {settings.timerEnabled ? 'ON (15s)' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PauseModal: React.FC<{
  lang: Language;
  matchState: MatchState;
  myPlayerId: number;
  onResume: () => void;
  onRestart: () => void;
  onTitleScreen: () => void;
}> = ({ lang, matchState, myPlayerId, onResume, onRestart, onTitleScreen }) => {
  const s = STRINGS[lang];
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.pauseTitle}
    >
      <div className="w-full max-w-md rounded-2xl bg-[#23140D] border-2 border-[#B45309] shadow-2xl p-6 text-center text-[#FAF3E8]">
        <h2 className="text-2xl font-bold font-display text-[#FDE68A]">{s.pauseTitle}</h2>
        <p className="text-xs text-[#D6C7B2] mt-1">
          {formatMode(matchState.mode, lang)}
          {matchState.roomCode ? ` · Code: ${matchState.roomCode}` : ''} ·{' '}
          {formatDifficulty(matchState.difficulty, lang)}
        </p>

        <div className="grid grid-cols-2 gap-3 my-5">
          <div className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="text-[11px] uppercase tracking-wider text-[#A89984]">{s.roundLabel}</div>
            <div className="text-2xl font-bold font-mono-num text-[#FEF3C7] mt-1">
              {matchState.currentRound} / {matchState.totalRounds}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/20">
            <div className="text-[11px] uppercase tracking-wider text-[#A89984]">{s.scoreLabel}</div>
            <div className="text-2xl font-bold font-mono-num text-[#F59E0B] mt-1">
              {matchState.totalScores[myPlayerId] ?? 0}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] font-bold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            {s.resumeGame}
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-xl bg-[#3B2114] hover:bg-[#4E2C1B] text-[#FAF3E8] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            {s.restartMatch}
          </button>
          <button
            type="button"
            onClick={onTitleScreen}
            className="w-full py-2.5 rounded-xl bg-[#160C07] hover:bg-[#2E190E] text-[#D6C7B2] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            {s.backToTitle}
          </button>
        </div>
      </div>
    </div>
  );
};

export const VictoryPodiumModal: React.FC<{
  lang: Language;
  matchState: MatchState;
  myPlayerId: number;
  bestScoreEver: number;
  onPlayAgain: () => void;
  onTitleScreen: () => void;
}> = ({ lang, matchState, myPlayerId, bestScoreEver, onPlayAgain, onTitleScreen }) => {
  const s = STRINGS[lang];
  const leaderboard = getLeaderboard(matchState);
  const champion = leaderboard[0];
  const myScore = matchState.totalScores[myPlayerId] ?? 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label={s.winnerPodiumTitle}
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#23140D] border-2 border-[#F59E0B] shadow-2xl p-6 text-[#FAF3E8] max-h-[92vh] overflow-y-auto">
        <div className="text-center">
          <div className="text-xs font-bold uppercase tracking-widest text-[#F59E0B]">
            {s.winnerPodiumTitle}
          </div>
          <h2 className="text-3xl font-bold font-display text-[#FEF3C7] mt-1">
            👑 {lang === 'bn' ? champion.player.nameBn : champion.player.name}
          </h2>
          <p className="text-sm text-[#34D399] font-mono-num font-bold mt-1">
            Champion Score: {champion.totalScore} PTS
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 my-4">
          <div className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/25 text-center">
            <div className="text-[11px] uppercase text-[#A89984]">Your Score / Best</div>
            <div className="text-lg font-bold font-mono-num text-[#F59E0B] mt-0.5">
              {myScore} / {Math.max(bestScoreEver, myScore)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/25 text-center">
            <div className="text-[11px] uppercase text-[#A89984]">Rounds Completed</div>
            <div className="text-lg font-bold font-mono-num text-[#FEF3C7] mt-0.5">
              {matchState.totalRounds} / {matchState.totalRounds}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#160C07] border border-[#F59E0B]/25 text-center">
            <div className="text-[11px] uppercase text-[#A89984]">Chor Caught Rate</div>
            <div className="text-lg font-bold font-mono-num text-[#34D399] mt-0.5">
              {matchState.roundHistory.filter((r) => r.policeGuessedCorrectly).length}/
              {matchState.roundHistory.length}
            </div>
          </div>
        </div>

        <div className="space-y-2 my-4">
          {leaderboard.map((entry) => (
            <div
              key={entry.player.id}
              className={`flex items-center justify-between p-3 rounded-xl border ${
                entry.rank === 1
                  ? 'bg-[#3B2110] border-[#F59E0B]'
                  : 'bg-[#160C07] border-[#F59E0B]/15'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-6 text-center font-mono-num font-bold text-sm text-[#F59E0B]">
                  #{entry.rank}
                </span>
                <AvatarIconSvg avatarId={entry.player.avatarId} className="w-10 h-10" />
                <div>
                  <div className="text-sm font-bold text-[#FEF3C7]">
                    {lang === 'bn' ? entry.player.nameBn : entry.player.name}
                    {entry.player.id === myPlayerId ? ' (You)' : ''}
                  </div>
                  <div className="text-[11px] text-[#A89984] tabular-nums">
                    Babu: {entry.timesBabu} · Police Wins: {entry.successfulDetections} · Chor Escapes:{' '}
                    {entry.successfulEscapes}
                  </div>
                </div>
              </div>
              <div className="text-lg font-bold font-mono-num text-[#FDE68A]">
                {entry.totalScore} pts
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 mt-5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] font-bold text-sm shadow-lg transition-colors whitespace-nowrap shrink-0"
          >
            {s.playAgain}
          </button>
          <button
            type="button"
            onClick={onTitleScreen}
            className="px-5 py-3 rounded-xl bg-[#3B2114] hover:bg-[#4E2C1B] text-[#FAF3E8] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            {s.backToTitle}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AndroidProjectModal: React.FC<{
  onClose: () => void;
}> = ({ onClose }) => {
  const [selectedPath, setSelectedPath] = useState<string>(ANDROID_KOTLIN_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile =
    ANDROID_KOTLIN_FILES.find((f) => f.path === selectedPath) ?? ANDROID_KOTLIN_FILES[0];

  const handleCopyFile = () => {
    navigator.clipboard?.writeText(activeFile.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFullProjectBundle = () => {
    const bundleContent = ANDROID_KOTLIN_FILES.map(
      (f) =>
        `// ============================================================================\n// FILE: ${f.path}\n// ============================================================================\n\n${f.code}\n\n`
    ).join('\n');
    const blob = new Blob([bundleContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ChorDakatPoliceBabu-Android-Kotlin-Project.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(14, 8, 5, 0.90)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Android Kotlin Jetpack Compose Source Project"
    >
      <div className="w-full max-w-5xl h-[86vh] rounded-2xl bg-[#1A100B] border-2 border-[#B45309] shadow-2xl flex flex-col overflow-hidden text-[#FAF3E8]">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#23140D] border-b border-[#F59E0B]/25">
          <div>
            <h2 className="text-lg font-bold font-display text-[#FDE68A]">
              Android Kotlin + Jetpack Compose + Room + DataStore Project
            </h2>
            <p className="text-xs text-[#A89984]">
              Complete production-ready source files · Min SDK 24 · Target SDK 35 · MVVM + StateFlow + JUnit4
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadFullProjectBundle}
              className="px-3.5 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              ⬇ Download All Source Files
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Android Source Viewer"
              className="px-3 py-1.5 rounded-lg bg-[#3B2114] hover:bg-[#4E2C1B] text-xs font-semibold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
            >
              ✕ Close
            </button>
          </div>
        </div>

        <div className="flex-1 flex min-h-0">
          <div className="w-72 bg-[#160C07] border-r border-[#F59E0B]/20 overflow-y-auto p-3 space-y-1 shrink-0">
            {ANDROID_KOTLIN_FILES.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors truncate ${
                  file.path === activeFile.path
                    ? 'bg-[#D97706] text-white font-bold'
                    : 'text-[#D6C7B2] hover:bg-[#23140D] hover:text-white'
                }`}
              >
                {file.title}
              </button>
            ))}
          </div>

          <div className="flex-1 flex flex-col min-w-0 bg-[#120A06]">
            <div className="flex items-center justify-between px-4 py-2 bg-[#1B100A] border-b border-[#F59E0B]/15">
              <span className="font-mono text-xs text-[#FCD34D] truncate">{activeFile.path}</span>
              <button
                type="button"
                onClick={handleCopyFile}
                className="px-3 py-1 rounded bg-[#3B2114] hover:bg-[#4E2C1B] text-xs font-semibold text-[#FEF3C7] transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? '✓ Copied!' : 'Copy File'}
              </button>
            </div>
            <pre className="flex-1 p-4 overflow-auto text-xs font-mono text-[#E7DCCB] leading-relaxed select-text">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
