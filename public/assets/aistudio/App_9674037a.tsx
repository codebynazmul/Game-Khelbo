import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AVATAR_IDS,
  BotDifficulty,
  DEFAULT_PLAYERS_VS_BOTS,
  GameMode,
  MatchState,
  PlayerConfig,
  Role,
  RoundPhase,
  advanceFromRoundResult,
  advanceFromScoreboard,
  buildOnlineMultiplayerPlayers,
  confirmPlayerPeeked,
  createNewMatch,
  getBotStrategy,
  proceedToPoliceGuess,
  renamePlayerInMatch,
  submitPoliceGuess,
} from './game/engine';
import {
  ROLE_METADATA,
  STRINGS,
  formatBilingualRoleName,
} from './game/i18n';
import {
  AppSettings,
  clearMatchHistory,
  computeAggregatedStats,
  loadActiveMatchState,
  loadMatchHistory,
  loadSettings,
  recordCompletedMatch,
  saveActiveMatchState,
  saveSettings,
} from './game/storage';
import { audioHaptics } from './game/audioHaptics';
import { Canvas25DTabletop } from './components/Canvas25DTabletop';
import { AvatarIconSvg, TitleEmblemSvg } from './components/RoleIcons';
import {
  ActiveModalType,
  AndroidProjectModal,
  HowToPlayModal,
  InGameRenameModal,
  OnlineMultiplayerModal,
  OnlineRoomInfo,
  PauseModal,
  SettingsModal,
  SetupModal,
  StatsHistoryModal,
  VictoryPodiumModal,
} from './components/ModalsAndDrawers';

function getOrCreateClientId(): string {
  try {
    const key = 'cdpb_mp_client_id_v1';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `client_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `client_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState(() => loadMatchHistory());
  const [activeModal, setActiveModal] = useState<ActiveModalType>('none');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isHoldingPeek, setIsHoldingPeek] = useState(false);

  // Player's local identity (seat index 0 in VS_BOTS, or 0..3 in ONLINE_MULTIPLAYER)
  const [myPlayerId, setMyPlayerId] = useState<number>(0);
  const [myProfileName, setMyProfileName] = useState<string>('Player 1');
  const [myProfileAvatar, setMyProfileAvatar] = useState<string>(AVATAR_IDS[0]);

  // WebSocket Online Multiplayer State
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomInfo | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const [shellState, setShellState] = useState<'title' | 'playing' | 'paused' | 'gameover'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'playing';
      }
    }
    return 'title';
  });

  const [matchState, setMatchState] = useState<MatchState>(() => {
    const saved = loadActiveMatchState();
    if (saved && saved.phase !== RoundPhase.MATCH_OVER) {
      return saved;
    }
    return createNewMatch({
      mode: GameMode.VS_BOTS,
      difficulty: loadSettings().botDifficulty,
      totalRounds: loadSettings().defaultRounds,
      timerEnabled: loadSettings().timerEnabled,
    });
  });

  const lang = settings.language;
  const s = STRINGS[lang];
  const stats = useMemo(() => computeAggregatedStats(history), [history]);

  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  useEffect(() => {
    audioHaptics.configure({
      soundEnabled: settings.soundEnabled,
      musicEnabled: settings.musicEnabled,
      vibrationEnabled: settings.vibrationEnabled,
    });
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveActiveMatchState(matchState);
  }, [matchState]);

  // WebSocket Connection Management for Online Multiplayer (6-Digit Code)
  const sendWsMessage = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          ...payload,
          clientId: clientIdRef.current,
        })
      );
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let isUnmounted = false;
    let reconnectTimeout: number | null = null;

    const connectWebSocket = () => {
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isUnmounted) return;
          setWsConnected(true);
        };

        ws.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const data = JSON.parse(String(event.data));
            if (data.type === 'room:joined') {
              setOnlineError(null);
              setMyPlayerId(Number(data.mySeatId ?? 0));
              setOnlineRoom(data.room);
            } else if (data.type === 'room:state') {
              const room: OnlineRoomInfo = data.room;
              setOnlineRoom(room);
              const mySeat = room.seats.find((st) => st.clientId === clientIdRef.current);
              if (mySeat) {
                setMyPlayerId(mySeat.seatId);
              }
              if (room.status === 'PLAYING' && room.matchState) {
                setMatchState(room.matchState);
                setActiveModal((curr) => (curr === 'onlineLobby' ? 'none' : curr));
                if (room.matchState.phase === RoundPhase.MATCH_OVER) {
                  setShellState('gameover');
                } else {
                  setShellState((curr) => (curr === 'title' ? 'playing' : curr));
                }
              }
            } else if (data.type === 'room:error') {
              setOnlineError(String(data.message || 'Unable to join room.'));
            }
          } catch {
            // Ignore malformed payload
          }
        };

        ws.onclose = () => {
          if (isUnmounted) return;
          setWsConnected(false);
          reconnectTimeout = window.setTimeout(connectWebSocket, 2000);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connectWebSocket();

    return () => {
      isUnmounted = true;
      if (reconnectTimeout !== null) window.clearTimeout(reconnectTimeout);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  // Create a 6-digit Online Multiplayer room (with instant local fallback if WS is still connecting)
  const handleCreateOnlineRoom = useCallback(() => {
    setOnlineError(null);
    const sent = sendWsMessage({
      type: 'room:create',
      playerName: myProfileName,
      avatarId: myProfileAvatar,
      difficulty: settings.botDifficulty,
      totalRounds: settings.defaultRounds,
      timerEnabled: settings.timerEnabled,
    });

    if (!sent) {
      // Fallback 6-digit room so UI responds immediately even before WS handshake finishes
      const fallbackCode = String(Math.floor(100000 + Math.random() * 900000));
      setMyPlayerId(0);
      setOnlineRoom({
        roomCode: fallbackCode,
        hostClientId: clientIdRef.current,
        status: 'LOBBY',
        difficulty: settings.botDifficulty,
        totalRounds: settings.defaultRounds,
        timerEnabled: settings.timerEnabled,
        seats: [
          {
            seatId: 0,
            clientId: clientIdRef.current,
            name: myProfileName,
            nameBn: myProfileName,
            avatarId: myProfileAvatar,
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
        ],
        matchState: null,
      });
    }
  }, [
    myProfileName,
    myProfileAvatar,
    settings.botDifficulty,
    settings.defaultRounds,
    settings.timerEnabled,
    sendWsMessage,
  ]);

  const handleOpenOnlineMultiplayer = useCallback(() => {
    setActiveModal('onlineLobby');
    if (!onlineRoom || onlineRoom.status === 'PLAYING') {
      handleCreateOnlineRoom();
    }
  }, [onlineRoom, handleCreateOnlineRoom]);

  const handleJoinOnlineRoomByCode = useCallback(
    (code: string) => {
      const cleaned = code.trim();
      if (cleaned.length !== 6) return;
      setOnlineError(null);
      const sent = sendWsMessage({
        type: 'room:join',
        roomCode: cleaned,
        playerName: myProfileName,
        avatarId: myProfileAvatar,
      });
      if (!sent) {
        setOnlineError('Connecting to multiplayer server... please try again in a moment.');
      }
    },
    [myProfileName, myProfileAvatar, sendWsMessage]
  );

  // In-game or in-lobby player name & icon update (Role is strictly locked and never changed!)
  const handleRenameMyPlayer = useCallback(
    (newName: string, newAvatarId: string) => {
      const cleaned = newName.trim() || 'Player 1';
      setMyProfileName(cleaned);
      setMyProfileAvatar(newAvatarId);

      // Update local matchState immediately (roles remain 100% locked)
      setMatchState((prev) => renamePlayerInMatch(prev, myPlayerId, cleaned, newAvatarId));

      // Sync to online room if in Online Multiplayer
      if (onlineRoom) {
        setOnlineRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            seats: prev.seats.map((st) =>
              st.seatId === myPlayerId
                ? { ...st, name: cleaned, nameBn: cleaned, avatarId: newAvatarId }
                : st
            ),
          };
        });
        sendWsMessage({
          type: 'player:rename',
          roomCode: onlineRoom.roomCode,
          seatId: myPlayerId,
          newName: cleaned,
          newAvatarId,
        });
      }
    },
    [myPlayerId, onlineRoom, sendWsMessage]
  );

  const startMatchWithMode = useCallback(
    (
      mode: GameMode,
      customConfig?: {
        roomCode?: string;
        difficulty?: BotDifficulty;
        totalRounds?: 3 | 5 | 10;
        timerEnabled?: boolean;
        players?: PlayerConfig[];
      }
    ) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      document.body.dataset.state = 'playing';
      setShellState('playing');
      setActiveModal('none');
      setIsHoldingPeek(false);
      setDockCollapsed(false);

      if (mode === GameMode.VS_BOTS) {
        setMyPlayerId(0);
      }

      const defaultVsBotsPlayers = DEFAULT_PLAYERS_VS_BOTS.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              name: myProfileName,
              nameBn: myProfileName,
              avatarId: myProfileAvatar,
            }
          : { ...p }
      );

      const nextMatch = createNewMatch({
        mode,
        roomCode: customConfig?.roomCode,
        difficulty: customConfig?.difficulty ?? settings.botDifficulty,
        totalRounds: customConfig?.totalRounds ?? settings.defaultRounds,
        timerEnabled: customConfig?.timerEnabled ?? settings.timerEnabled,
        players: customConfig?.players ?? defaultVsBotsPlayers,
      });
      setMatchState(nextMatch);
      audioHaptics.playShuffle();
    },
    [
      myProfileName,
      myProfileAvatar,
      settings.botDifficulty,
      settings.defaultRounds,
      settings.timerEnabled,
    ]
  );

  const handleStartOnlineMatchFromLobby = useCallback(() => {
    if (onlineRoom) {
      const sent = sendWsMessage({
        type: 'room:start',
        roomCode: onlineRoom.roomCode,
      });
      if (sent) {
        audioHaptics.playShuffle();
        return;
      }
    }

    // Fallback start if offline
    const joinedHumans = onlineRoom
      ? onlineRoom.seats
          .filter((st) => !st.isBot)
          .map((st) => ({
            seatId: st.seatId,
            name: st.name,
            nameBn: st.nameBn,
            avatarId: st.avatarId,
          }))
      : [{ seatId: 0, name: myProfileName, nameBn: myProfileName, avatarId: myProfileAvatar }];

    startMatchWithMode(GameMode.ONLINE_MULTIPLAYER, {
      roomCode: onlineRoom?.roomCode ?? '482915',
      difficulty: onlineRoom?.difficulty ?? settings.botDifficulty,
      totalRounds: onlineRoom?.totalRounds ?? settings.defaultRounds,
      timerEnabled: onlineRoom?.timerEnabled ?? settings.timerEnabled,
      players: buildOnlineMultiplayerPlayers(joinedHumans),
    });
  }, [
    onlineRoom,
    myProfileName,
    myProfileAvatar,
    settings.botDifficulty,
    settings.defaultRounds,
    settings.timerEnabled,
    sendWsMessage,
    startMatchWithMode,
  ]);

  const handleSetHoldingPeek = useCallback((holding: boolean) => {
    setIsHoldingPeek((prev) => {
      if (holding && !prev) {
        audioHaptics.playChitFlip();
      }
      return holding;
    });
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        setIsHoldingPeek(false);
        audioHaptics.stopBackgroundMusic();
      } else if (settings.musicEnabled) {
        audioHaptics.startBackgroundMusic();
      }
    };
    const onBlur = () => {
      setIsHoldingPeek(false);
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [settings.musicEnabled]);

  const handleSelectSuspect = useCallback(
    (suspectPlayerId: number) => {
      if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
        const sent = sendWsMessage({
          type: 'game:action',
          roomCode: matchState.roomCode,
          action: 'police_guess',
          seatId: myPlayerId,
          suspectId: suspectPlayerId,
        });
        if (sent) return;
      }

      setMatchState((prev) => {
        if (prev.phase !== RoundPhase.POLICE_GUESS) return prev;
        if (!prev.suspectPlayerIds.includes(suspectPlayerId)) return prev;
        const next = submitPoliceGuess(prev, suspectPlayerId);
        if (next.lastRoundResult) {
          audioHaptics.playRoundResult(next.lastRoundResult.policeGuessedCorrectly);
        }
        return next;
      });
    },
    [matchState.mode, matchState.roomCode, myPlayerId, sendWsMessage]
  );

  // AI Bot Police decision & optional 15s countdown timer (for local / single-player mode)
  const botDecisionTimeoutRef = useRef<number | null>(null);
  useEffect(() => {
    if (shellState !== 'playing' || matchState.phase !== RoundPhase.POLICE_GUESS) {
      if (botDecisionTimeoutRef.current !== null) {
        window.clearTimeout(botDecisionTimeoutRef.current);
        botDecisionTimeoutRef.current = null;
      }
      return;
    }

    // In ONLINE_MULTIPLAYER when connected to WS, server schedules AI bot turn authoritatively
    if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && wsConnected) {
      return;
    }

    const policePlayer = matchState.players[matchState.policePlayerId];
    if (policePlayer?.isBot) {
      botDecisionTimeoutRef.current = window.setTimeout(() => {
        const strategy = getBotStrategy(matchState.difficulty);
        const chosenId = strategy.chooseSuspect(
          matchState.policePlayerId,
          matchState.suspectPlayerIds,
          matchState.currentRoles,
          matchState.behavioralTells,
          matchState.roundHistory
        );
        handleSelectSuspect(chosenId);
      }, 1100);

      return () => {
        if (botDecisionTimeoutRef.current !== null) {
          window.clearTimeout(botDecisionTimeoutRef.current);
          botDecisionTimeoutRef.current = null;
        }
      };
    }

    if (!matchState.timerEnabled) return;

    const intervalId = window.setInterval(() => {
      if (document.hidden) return;
      setMatchState((prev) => {
        if (prev.phase !== RoundPhase.POLICE_GUESS) return prev;
        if (prev.timerSecondsRemaining <= 1) {
          const randomSuspect =
            prev.suspectPlayerIds[Math.floor(Math.random() * prev.suspectPlayerIds.length)];
          const resolved = submitPoliceGuess(prev, randomSuspect);
          if (resolved.lastRoundResult) {
            audioHaptics.playRoundResult(resolved.lastRoundResult.policeGuessedCorrectly);
          }
          return resolved;
        }
        const nextRem = prev.timerSecondsRemaining - 1;
        audioHaptics.playTimerTick(nextRem <= 5);
        return {
          ...prev,
          timerSecondsRemaining: nextRem,
        };
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [
    shellState,
    wsConnected,
    matchState.mode,
    matchState.phase,
    matchState.policePlayerId,
    matchState.difficulty,
    matchState.timerEnabled,
    matchState.players,
    matchState.suspectPlayerIds,
    matchState.currentRoles,
    matchState.behavioralTells,
    matchState.roundHistory,
    handleSelectSuspect,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        activeModal !== 'none'
      ) {
        return;
      }

      if (shellState === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startMatchWithMode(GameMode.VS_BOTS);
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setShellState((prev) =>
          prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev
        );
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleUpdateSettings({ soundEnabled: !settings.soundEnabled });
        return;
      }

      if (e.code === 'KeyL') {
        e.preventDefault();
        handleUpdateSettings({ language: settings.language === 'bn' ? 'en' : 'bn' });
        return;
      }

      if (e.code === 'KeyH') {
        e.preventDefault();
        setDockCollapsed((v) => !v);
        return;
      }

      if (e.code === 'KeyR' && shellState === 'playing') {
        e.preventDefault();
        if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
          sendWsMessage({
            type: 'game:action',
            roomCode: matchState.roomCode,
            action: 'restart_match',
            seatId: myPlayerId,
          });
        } else {
          startMatchWithMode(matchState.mode);
        }
        return;
      }

      if (shellState === 'playing') {
        if (e.code === 'Space' && matchState.phase === RoundPhase.PEEKING && !e.repeat) {
          e.preventDefault();
          handleSetHoldingPeek(true);
        } else if (
          (e.code === 'Digit1' || e.code === 'Digit2') &&
          matchState.phase === RoundPhase.POLICE_GUESS
        ) {
          const policePlayer = matchState.players[matchState.policePlayerId];
          const canGuess =
            !policePlayer?.isBot &&
            (matchState.mode !== GameMode.ONLINE_MULTIPLAYER ||
              matchState.policePlayerId === myPlayerId);
          if (canGuess) {
            const idx = e.code === 'Digit1' ? 0 : 1;
            const targetId = matchState.suspectPlayerIds[idx];
            if (typeof targetId === 'number') {
              handleSelectSuspect(targetId);
            }
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        handleSetHoldingPeek(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    shellState,
    activeModal,
    matchState,
    myPlayerId,
    settings.soundEnabled,
    settings.language,
    startMatchWithMode,
    handleUpdateSettings,
    handleSetHoldingPeek,
    handleSelectSuspect,
    sendWsMessage,
  ]);

  const handleConfirmPeek = () => {
    setIsHoldingPeek(false);
    if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
      const sent = sendWsMessage({
        type: 'game:action',
        roomCode: matchState.roomCode,
        action: 'confirm_peek',
        seatId: myPlayerId,
      });
      if (sent) {
        audioHaptics.playChitFlip();
        return;
      }
    }

    const next = confirmPlayerPeeked(matchState, myPlayerId);
    if (next.phase === RoundPhase.BABU_COMMAND) {
      audioHaptics.playBabuCommand();
    } else {
      audioHaptics.playChitFlip();
    }
    setMatchState(next);
  };

  const handleProceedToPolice = () => {
    audioHaptics.playChitFlip();
    if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
      const sent = sendWsMessage({
        type: 'game:action',
        roomCode: matchState.roomCode,
        action: 'proceed_police',
        seatId: myPlayerId,
      });
      if (sent) return;
    }
    setMatchState((prev) => proceedToPoliceGuess(prev));
  };

  const handleViewScoreboard = () => {
    audioHaptics.playChitFlip();
    if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
      const sent = sendWsMessage({
        type: 'game:action',
        roomCode: matchState.roomCode,
        action: 'view_scoreboard',
        seatId: myPlayerId,
      });
      if (sent) return;
    }
    setMatchState((prev) => advanceFromRoundResult(prev));
  };

  const handleAdvanceFromScoreboard = () => {
    if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
      const sent = sendWsMessage({
        type: 'game:action',
        roomCode: matchState.roomCode,
        action: 'next_round',
        seatId: myPlayerId,
      });
      if (sent) {
        audioHaptics.playShuffle();
        return;
      }
    }

    const next = advanceFromScoreboard(matchState);
    setMatchState(next);
    if (next.phase === RoundPhase.MATCH_OVER) {
      audioHaptics.playVictoryFanfare();
      recordCompletedMatch(next);
      setHistory(loadMatchHistory());
      setShellState('gameover');
    } else {
      audioHaptics.playShuffle();
    }
  };

  const myPlayer = matchState.players[myPlayerId] ?? matchState.players[0];
  const myRole = matchState.currentRoles[myPlayerId] ?? Role.BABU;
  const babuPlayer = matchState.players[matchState.babuPlayerId] ?? matchState.players[0];
  const policePlayer = matchState.players[matchState.policePlayerId] ?? matchState.players[1];
  const hasMyPlayerConfirmedPeek = matchState.peekedPlayers.includes(myPlayerId);
  const canLocalPlayerGuessPolice =
    !policePlayer.isBot &&
    (matchState.mode !== GameMode.ONLINE_MULTIPLAYER ||
      matchState.policePlayerId === myPlayerId);

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#1A0F0A]">
      {/* 1. 60fps 2.5D Compose-Style Canvas Tabletop with the 4 Uploaded Character Icons */}
      <Canvas25DTabletop
        shellState={shellState}
        matchState={matchState}
        myPlayerId={myPlayerId}
        isHoldingPeek={isHoldingPeek}
        isSheetCollapsed={dockCollapsed}
        isModalOpen={activeModal !== 'none' || shellState === 'paused' || shellState === 'gameover'}
        language={lang}
        onSelectSuspectFromCanvas={handleSelectSuspect}
        onToggleHoldPeekFromCanvas={handleSetHoldingPeek}
      />

      {/* 2. TITLE / HOME SCREEN OVERLAY (`shellState === 'title'`) */}
      {shellState === 'title' && (
        <main
          className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(26,15,10,0.18) 0%, rgba(16,9,5,0.85) 80%)',
          }}
        >
          {/* Top Navigation Bar */}
          <div className="flex items-center justify-between gap-2 pointer-events-auto flex-wrap">
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ language: settings.language === 'bn' ? 'en' : 'bn' })
              }
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#26150D] hover:bg-[#382014] border border-[#F59E0B]/40 text-xs font-bold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
            >
              {settings.language === 'bn' ? 'বাংলা · EN' : 'English · বাংলা'}
            </button>

            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => setActiveModal('howToPlay')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#26150D] hover:bg-[#382014] border border-[#F59E0B]/30 text-xs font-semibold text-[#FAF3E8] transition-colors whitespace-nowrap shrink-0"
              >
                {s.howToPlay}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('stats')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#26150D] hover:bg-[#382014] border border-[#F59E0B]/30 text-xs font-semibold text-[#FAF3E8] transition-colors whitespace-nowrap shrink-0"
              >
                {s.statsAndHistory}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#26150D] hover:bg-[#382014] border border-[#F59E0B]/30 text-xs font-semibold text-[#FAF3E8] transition-colors whitespace-nowrap shrink-0"
              >
                {s.settings}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('androidCode')}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#3B2110] hover:bg-[#522E17] border border-[#F59E0B] text-xs font-bold text-[#FDE68A] transition-colors whitespace-nowrap shrink-0"
              >
                {s.androidSource}
              </button>
            </div>
          </div>

          {/* Center Emblem, 4 Uploaded Character Icons Preview & Primary Mode Buttons */}
          <div className="my-auto flex flex-col items-center text-center max-w-md mx-auto w-full pointer-events-auto px-2">
            <TitleEmblemSvg className="w-full max-w-[380px]" />
            <p className="mt-1.5 text-xs sm:text-sm text-[#E7DCCB] font-medium">
              {s.subtitle}
            </p>

            {/* Quick Character Icon & Editable Name Bar on Title Screen */}
            <div className="mt-3 w-full p-2.5 rounded-2xl bg-[#23140D]/95 border border-[#F59E0B]/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AvatarIconSvg avatarId={myProfileAvatar} className="w-10 h-10" />
                <div className="text-left min-w-0">
                  <div className="text-xs font-bold text-[#FEF3C7] truncate">{myProfileName}</div>
                  <div className="text-[10px] text-[#A89984] truncate">
                    🔒 Role dealt randomly each round
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('renameInGame')}
                className="px-3 py-1.5 rounded-xl bg-[#3B2110] hover:bg-[#522E17] border border-[#F59E0B]/50 text-xs font-bold text-[#FDE68A] whitespace-nowrap shrink-0"
              >
                ✏️ {s.editNameBtn}
              </button>
            </div>

            <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
              <button
                type="button"
                data-start="true"
                onClick={() => startMatchWithMode(GameMode.VS_BOTS)}
                className="sm:col-span-2 min-h-[52px] px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] font-bold text-base shadow-xl transition-transform active:scale-98 whitespace-nowrap"
              >
                {s.playVsBots}
              </button>
              <button
                type="button"
                data-testid="open-online-multiplayer-btn"
                onClick={handleOpenOnlineMultiplayer}
                className="min-h-[52px] px-3.5 py-3 rounded-xl bg-[#26150D] hover:bg-[#382014] border-2 border-[#F59E0B] text-[#FEF3C7] font-bold text-sm shadow-lg transition-colors whitespace-nowrap truncate"
              >
                {s.onlineMultiplayer}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('setup')}
                className="min-h-[52px] px-4 py-3 rounded-xl bg-[#1F110A] hover:bg-[#2F1A10] border border-[#F59E0B]/35 text-[#D6C7B2] font-bold text-sm transition-colors whitespace-nowrap"
              >
                {s.setupMatch}
              </button>
            </div>
          </div>

          {/* Flat Control Hint Line */}
          <div className="text-center text-xs text-[#D6C7B2]/90 tracking-wide">
            6-Digit Online Multiplayer (2 Players + 2 AI · 3 Players + 1 AI) · Editable Name · Locked Chit Roles
          </div>
        </main>
      )}

      {/* 3. ACTIVE GAMEPLAY HUD (`shellState === 'playing'`) */}
      {shellState === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
          {/* COMPACT 2-ROW TOP HUD (Zero Horizontal Overflow) */}
          <div className="w-full px-3 pt-2.5 flex flex-col gap-1.5 pointer-events-auto">
            {/* Row 1: Round X/Y, My Score (+ Room Code if Online), and 44dp buttons */}
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#23140D]/95 border border-[#B45309] shadow">
                <div className="whitespace-nowrap">
                  <span className="text-[10px] font-bold uppercase text-[#FCD34D] block leading-none">
                    {s.roundLabel}
                  </span>
                  <span className="text-base sm:text-lg font-bold font-mono-num text-[#FAF3E8]">
                    {matchState.currentRound}/{matchState.totalRounds}
                  </span>
                </div>
                <div className="h-6 w-[1px] bg-[#F59E0B]/25" />
                <div className="whitespace-nowrap">
                  <span className="text-[10px] font-bold uppercase text-[#FCD34D] block leading-none">
                    {s.scoreLabel}
                  </span>
                  <span className="text-base sm:text-lg font-bold font-mono-num text-[#F59E0B]">
                    {matchState.totalScores[myPlayerId] ?? 0}
                  </span>
                </div>
                {matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode && (
                  <>
                    <div className="h-6 w-[1px] bg-[#F59E0B]/25 hidden sm:block" />
                    <button
                      type="button"
                      onClick={() => setActiveModal('onlineLobby')}
                      className="hidden sm:block text-left whitespace-nowrap"
                    >
                      <span className="text-[10px] font-bold uppercase text-[#38BDF8] block leading-none">
                        ROOM CODE
                      </span>
                      <span className="text-sm font-bold font-mono-num text-[#FEF3C7]">
                        {matchState.roomCode}
                      </span>
                    </button>
                  </>
                )}
              </div>

              {/* 44dp Action Buttons (Edit Name In-Game, Language, Sound, Restart, Pause) */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-edit-name-btn"
                  aria-label="Edit Your Player Name (Role is Locked)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setActiveModal('renameInGame');
                  }}
                  className="h-11 px-2.5 flex items-center justify-center gap-1 rounded-xl bg-[#3B2110]/95 hover:bg-[#522E17] border border-[#F59E0B] text-xs font-bold text-[#FDE68A] transition-colors shrink-0"
                >
                  <span>✏️</span>
                  <span className="hidden sm:inline">{s.editNameBtn}</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Toggle Bangla or English Language"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleUpdateSettings({ language: settings.language === 'bn' ? 'en' : 'bn' });
                  }}
                  className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#23140D]/95 hover:bg-[#382014] border border-[#B45309] text-xs font-bold text-[#FDE68A] transition-colors shrink-0"
                >
                  {settings.language === 'bn' ? 'EN' : 'বাং'}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={settings.soundEnabled ? 'Mute Audio [M]' : 'Unmute Audio [M]'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleUpdateSettings({ soundEnabled: !settings.soundEnabled });
                  }}
                  className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#23140D]/95 hover:bg-[#382014] border border-[#B45309] text-[#FDE68A] transition-colors shrink-0"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                    {settings.soundEnabled ? (
                      <path d="M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07" />
                    ) : (
                      <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
                    )}
                  </svg>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Restart Match [R]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
                      sendWsMessage({
                        type: 'game:action',
                        roomCode: matchState.roomCode,
                        action: 'restart_match',
                        seatId: myPlayerId,
                      });
                    } else {
                      startMatchWithMode(matchState.mode);
                    }
                  }}
                  className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#23140D]/95 hover:bg-[#382014] border border-[#B45309] text-[#FDE68A] transition-colors shrink-0"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Pause Game [P]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShellState('paused');
                  }}
                  className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#23140D]/95 hover:bg-[#382014] border border-[#B45309] text-[#FDE68A] transition-colors shrink-0"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Row 2: Horizontally Scrollable Mini-Scoreboard of 4 Players with Custom Icons */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full py-0.5">
              {matchState.players.map((p) => {
                const role = matchState.currentRoles[p.id];
                const isMe = p.id === myPlayerId;
                const isBabuShown =
                  (matchState.phase === RoundPhase.BABU_COMMAND ||
                    matchState.phase === RoundPhase.POLICE_GUESS ||
                    matchState.phase === RoundPhase.ROUND_RESULT ||
                    matchState.phase === RoundPhase.SCOREBOARD) &&
                  role === Role.BABU;
                const isPoliceShown =
                  (matchState.phase === RoundPhase.POLICE_GUESS ||
                    matchState.phase === RoundPhase.ROUND_RESULT ||
                    matchState.phase === RoundPhase.SCOREBOARD) &&
                  role === Role.POLICE;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (isMe) setActiveModal('renameInGame');
                    }}
                    title={isMe ? 'Click to edit your name (Role is locked)' : p.name}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs whitespace-nowrap shrink-0 transition-colors ${
                      isMe
                        ? 'bg-[#2B170D]/95 border-[#F59E0B] hover:bg-[#3B2110]'
                        : 'bg-[#1A0E08]/90 border-[#F59E0B]/25'
                    }`}
                  >
                    <AvatarIconSvg avatarId={p.avatarId} className="w-5 h-5" />
                    <span className="font-semibold text-[#FAF3E8]">
                      {lang === 'bn' ? p.nameBn : p.name}:
                    </span>
                    <span className="font-mono-num font-bold text-[#F59E0B]">
                      {matchState.totalScores[p.id] ?? 0}
                    </span>
                    {isBabuShown && <span className="text-[#FDE68A] font-semibold">· Babu</span>}
                    {isPoliceShown && <span className="text-[#60A5FA] font-semibold">· Police</span>}
                  </button>
                );
              })}

              {matchState.phase === RoundPhase.POLICE_GUESS && matchState.timerEnabled && (
                <div className="ml-auto px-2.5 py-1 rounded-lg bg-[#26150D] border border-[#F59E0B] text-xs font-mono-num font-bold text-[#34D399] whitespace-nowrap shrink-0">
                  {s.timerLabel}: {matchState.timerSecondsRemaining}s
                </div>
              )}
            </div>
          </div>

          {/* COMPACT BOTTOM SHEET ACTION PANEL (Max 28% of screen height + Drag Handle) */}
          <div className="pointer-events-auto w-full max-w-2xl mx-auto">
            <div
              className={`w-full rounded-t-3xl bg-[#23140D]/98 border-t-2 border-[#B45309] shadow-2xl px-4 pb-3 pt-1.5 text-[#FAF3E8] transition-all overflow-y-auto ${
                dockCollapsed ? 'max-h-[48px]' : 'max-h-[28vh]'
              }`}
            >
              <button
                type="button"
                aria-label={dockCollapsed ? 'Expand Action Panel' : 'Collapse Action Panel'}
                onClick={() => setDockCollapsed((v) => !v)}
                className="w-full min-h-[28px] flex flex-col items-center justify-center group"
              >
                <span className="w-11 h-1.5 rounded-full bg-[#F59E0B]/70 group-hover:bg-[#FDE68A] transition-colors" />
              </button>

              {!dockCollapsed && (
                <div className="mt-1">
                  {/* PHASE B: PEEKING AT SECRET CHIT (Hold-to-Peek + Confirm) */}
                  {matchState.phase === RoundPhase.PEEKING && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#FEF3C7] truncate">
                          {isHoldingPeek
                            ? `🔒 ${formatBilingualRoleName(myRole)} · ${ROLE_METADATA[myRole].pointsLabel} PTS (Locked)`
                            : `${lang === 'bn' ? myPlayer.nameBn : myPlayer.name}: Hold button or your chit on table`}
                        </span>
                        {matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode && (
                          <span className="text-[11px] font-mono-num text-[#38BDF8] shrink-0">
                            Code: {matchState.roomCode}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onPointerDown={() => handleSetHoldingPeek(true)}
                          onPointerUp={() => handleSetHoldingPeek(false)}
                          onPointerLeave={() => handleSetHoldingPeek(false)}
                          onPointerCancel={() => handleSetHoldingPeek(false)}
                          className={`min-h-[52px] px-3 py-2.5 rounded-xl font-bold text-base border-2 transition-all whitespace-nowrap truncate ${
                            isHoldingPeek
                              ? 'bg-[#FEF3C7] text-[#1C0D06] border-[#F59E0B]'
                              : 'bg-[#3B2110] hover:bg-[#522E17] text-[#FDE68A] border-[#F59E0B]'
                          }`}
                        >
                          {isHoldingPeek ? s.peekingNow : s.holdToPeek}
                        </button>

                        <button
                          type="button"
                          disabled={hasMyPlayerConfirmedPeek}
                          onClick={handleConfirmPeek}
                          className="min-h-[52px] px-3 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 text-[#1C0D06] font-bold text-base shadow-lg transition-colors whitespace-nowrap truncate"
                        >
                          {hasMyPlayerConfirmedPeek
                            ? s.waitingOthersPeek
                            : `${s.confirmPeek} →`}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* PHASE C: BABU PUBLIC COMMAND */}
                  {matchState.phase === RoundPhase.BABU_COMMAND && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#FEF3C7] truncate">
                          {lang === 'bn' ? babuPlayer.nameBn : babuPlayer.name} (Babu · +1000) →{' '}
                          <span className="text-[#60A5FA]">
                            {lang === 'bn' ? policePlayer.nameBn : policePlayer.name} (Police)
                          </span>
                        </span>
                        <span className="text-xs text-[#FCD34D] hidden sm:inline truncate">
                          {s.babuCommandBanner}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleProceedToPolice}
                        className="w-full min-h-[52px] px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] font-bold text-base shadow-lg transition-colors whitespace-nowrap"
                      >
                        {s.orderInvestigation} →
                      </button>
                    </div>
                  )}

                  {/* PHASE D: POLICE GUESS BETWEEN THE 2 UNREVEALED SUSPECTS */}
                  {matchState.phase === RoundPhase.POLICE_GUESS && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-[#FEF3C7]">
                        <span className="truncate">
                          {policePlayer.isBot
                            ? `${lang === 'bn' ? policePlayer.nameBn : policePlayer.name} ${s.policeTurnBot}`
                            : canLocalPlayerGuessPolice
                            ? s.policeTurnHuman
                            : `${lang === 'bn' ? policePlayer.nameBn : policePlayer.name} ${s.policeTurnOtherHuman}`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {matchState.suspectPlayerIds.map((suspectId, idx) => {
                          const suspect = matchState.players[suspectId];
                          return (
                            <button
                              key={suspectId}
                              type="button"
                              disabled={!canLocalPlayerGuessPolice}
                              onClick={() => handleSelectSuspect(suspectId)}
                              className="min-h-[52px] px-3 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#DC2626] disabled:opacity-50 border border-[#FCA5A5]/40 text-white font-bold text-base shadow flex items-center justify-center gap-2 transition-colors whitespace-nowrap truncate"
                            >
                              <AvatarIconSvg avatarId={suspect.avatarId} className="w-6 h-6" />
                              <span>
                                [{idx + 1}] {lang === 'bn' ? suspect.nameBn : suspect.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* PHASE E: ROUND RESULT DRAMATIC REVEAL */}
                  {matchState.phase === RoundPhase.ROUND_RESULT && matchState.lastRoundResult && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs sm:text-sm font-bold truncate ${
                            matchState.lastRoundResult.policeGuessedCorrectly
                              ? 'text-[#34D399]'
                              : 'text-[#F87171]'
                          }`}
                        >
                          {matchState.lastRoundResult.policeGuessedCorrectly
                            ? s.chorCaughtTitle
                            : s.chorEscapedTitle}
                        </span>
                        <div className="flex items-center gap-2 text-xs font-mono-num shrink-0">
                          {matchState.players.map((p) => {
                            const pts = matchState.lastRoundResult!.pointsAwarded[p.id];
                            return (
                              <span key={p.id} className="text-[#FDE68A]">
                                {lang === 'bn' ? p.nameBn : p.name.split(' ')[0]}: +{pts}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleViewScoreboard}
                        className="w-full min-h-[52px] px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] font-bold text-base shadow-lg transition-colors whitespace-nowrap"
                      >
                        {s.viewScoreboard} →
                      </button>
                    </div>
                  )}

                  {/* PHASE F: SCOREBOARD */}
                  {matchState.phase === RoundPhase.SCOREBOARD && (
                    <div className="flex flex-col gap-2">
                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        {matchState.players.map((p) => (
                          <div
                            key={p.id}
                            className="p-1.5 rounded-lg bg-[#140B06] border border-[#F59E0B]/25 flex flex-col items-center"
                          >
                            <div className="text-[11px] font-semibold text-[#FEF3C7] truncate w-full">
                              {lang === 'bn' ? p.nameBn : p.name}
                            </div>
                            <div className="text-xs font-bold font-mono-num text-[#F59E0B]">
                              {matchState.totalScores[p.id] ?? 0}
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleAdvanceFromScoreboard}
                        className="w-full min-h-[52px] px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C0D06] font-bold text-base shadow-lg transition-colors whitespace-nowrap"
                      >
                        {matchState.currentRound >= matchState.totalRounds
                          ? `${s.finishMatch} →`
                          : `${s.nextRound} →`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. PAUSE MODAL (`shellState === 'paused'`) */}
      {shellState === 'paused' && (
        <PauseModal
          lang={lang}
          matchState={matchState}
          myPlayerId={myPlayerId}
          onResume={() => setShellState('playing')}
          onRestart={() => {
            if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
              sendWsMessage({
                type: 'game:action',
                roomCode: matchState.roomCode,
                action: 'restart_match',
                seatId: myPlayerId,
              });
              setShellState('playing');
            } else {
              startMatchWithMode(matchState.mode);
            }
          }}
          onTitleScreen={() => setShellState('title')}
        />
      )}

      {/* 5. FINAL VICTORY PODIUM MODAL (`shellState === 'gameover'`) */}
      {shellState === 'gameover' && (
        <VictoryPodiumModal
          lang={lang}
          matchState={matchState}
          myPlayerId={myPlayerId}
          bestScoreEver={stats.bestScore}
          onPlayAgain={() => {
            if (matchState.mode === GameMode.ONLINE_MULTIPLAYER && matchState.roomCode) {
              sendWsMessage({
                type: 'game:action',
                roomCode: matchState.roomCode,
                action: 'restart_match',
                seatId: myPlayerId,
              });
              setShellState('playing');
            } else {
              startMatchWithMode(matchState.mode);
            }
          }}
          onTitleScreen={() => setShellState('title')}
        />
      )}

      {/* 6. ONLINE MULTIPLAYER (6-DIGIT CODE) MODAL */}
      {activeModal === 'onlineLobby' && (
        <OnlineMultiplayerModal
          lang={lang}
          wsConnected={wsConnected}
          room={onlineRoom}
          mySeatId={myPlayerId}
          errorMessage={onlineError}
          playerName={myProfileName}
          playerAvatarId={myProfileAvatar}
          onUpdateMyProfile={handleRenameMyPlayer}
          onCreateNewRoom={handleCreateOnlineRoom}
          onJoinRoomByCode={handleJoinOnlineRoomByCode}
          onUpdateRoomConfig={(cfg) => {
            if (!onlineRoom) return;
            setOnlineRoom((prev) => (prev ? { ...prev, ...cfg } : prev));
            sendWsMessage({
              type: 'room:config',
              roomCode: onlineRoom.roomCode,
              ...cfg,
            });
          }}
          onStartOnlineMatch={handleStartOnlineMatchFromLobby}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* 7. IN-GAME PLAYER NAME & ICON EDITOR (ROLE IS LOCKED) */}
      {activeModal === 'renameInGame' && (
        <InGameRenameModal
          lang={lang}
          currentPlayer={myPlayer}
          currentRole={myRole}
          isRoleRevealedOrPeeked={
            shellState === 'playing' &&
            (isHoldingPeek ||
              matchState.peekedPlayers.includes(myPlayerId) ||
              matchState.phase !== RoundPhase.PEEKING)
          }
          onSaveNameAndAvatar={handleRenameMyPlayer}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* 8. SECONDARY MODALS */}
      {activeModal === 'setup' && (
        <SetupModal
          lang={lang}
          initialMode={matchState.mode}
          settings={settings}
          players={matchState.players}
          onClose={() => setActiveModal('none')}
          onOpenOnlineLobby={handleOpenOnlineMultiplayer}
          onStartConfiguredMatch={(cfg) => {
            handleUpdateSettings({
              botDifficulty: cfg.difficulty,
              defaultRounds: cfg.totalRounds,
              timerEnabled: cfg.timerEnabled,
            });
            if (cfg.players[0]) {
              setMyProfileName(cfg.players[0].name);
              setMyProfileAvatar(cfg.players[0].avatarId);
            }
            startMatchWithMode(cfg.mode, cfg);
          }}
        />
      )}

      {activeModal === 'howToPlay' && (
        <HowToPlayModal lang={lang} onClose={() => setActiveModal('none')} />
      )}

      {activeModal === 'stats' && (
        <StatsHistoryModal
          lang={lang}
          stats={stats}
          onClearHistory={() => {
            clearMatchHistory();
            setHistory([]);
          }}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'androidCode' && (
        <AndroidProjectModal onClose={() => setActiveModal('none')} />
      )}
    </div>
  );
}
