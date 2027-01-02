import { useCallback, useEffect, useRef, useState } from 'react';
import type { PowerUpId } from './shared/economy.ts';
import type {
  OnlineRoomCreateInput,
  OnlineRoomSnapshot,
  OnlineRoomSummary,
  ServerInfoResponse,
} from './shared/onlineTypes.ts';
import type {
  AdvancedRoleId,
  ClientGameState,
  DifficultyId,
  GameModeType,
  LanguageCode,
  PublicUserProfile,
  UserSettings,
} from './shared/types.ts';
import { getStrings, resolveLang } from './shared/i18n.ts';
import { api, setAuthToken } from './utils/api.ts';
import { soundEngine } from './utils/audio.ts';
import { onlineWs } from './utils/onlineWs.ts';
import { setServerBaseUrl } from './utils/serverConfig.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { LanguageSelectionScreen } from './components/LanguageSelectionScreen.tsx';
import { LoadingScreen } from './components/LoadingScreen.tsx';
import { TutorialModal } from './components/TutorialModal.tsx';
import { GuidebookBooksModal, type GuidebookId } from './components/GuidebookBooksModal.tsx';
import {
  GameSetup,
  MainMenu,
  ModeSelection,
  ProfileScreen,
  RoleSelection,
  SettingsScreen,
} from './components/MetaScreens.tsx';
import { AdvancedGameSetup } from './components/AdvancedGameSetup.tsx';
import { PlanSelectionScreen } from './components/PlanSelectionScreen.tsx';
import { StarPlanModal } from './components/StarPlanModal.tsx';
import { TasksScreen } from './components/TasksScreen.tsx';
import { ShopScreen } from './components/ShopScreen.tsx';
import { LuckyWheelScreen } from './components/LuckyWheelScreen.tsx';
import { RoleCharactersScreen } from './components/RoleCharactersScreen.tsx';
import { BoxesScreen } from './components/BoxesScreen.tsx';
import { GameBoard } from './components/GameBoard.tsx';
import { OnlineModeMenu } from './components/OnlineModeMenu.tsx';
import { OnlineAdvancedLobbyScreen } from './components/OnlineAdvancedLobbyScreen.tsx';
import { OnlineLobbyScreen } from './components/OnlineLobbyScreen.tsx';
import { OnlineWaitingRoom } from './components/OnlineWaitingRoom.tsx';
import { OnlineGameScreen } from './components/OnlineGameScreen.tsx';

type AppScreen =
  | 'AUTH'
  | 'LANGUAGE_SELECT'
  | 'LOADING'
  | 'PLAN_SELECT'
  | 'MAIN_MENU'
  | 'MODE_SELECT'
  | 'ROLE_SELECT'
  | 'GAME_SETUP'
  | 'ADVANCED_GAME_SETUP'
  | 'GAME_LOADING'
  | 'GAMEPLAY'
  | 'ONLINE_MODE_SELECT'
  | 'ONLINE_LOBBY'
  | 'ONLINE_ADVANCED_LOBBY'
  | 'ONLINE_ROOM'
  | 'SHOP'
  | 'AVATAR_SHOP'
  | 'LUCKY_WHEEL'
  | 'ROLE_CHARACTERS'
  | 'BOXES'
  | 'TASKS'
  | 'PROFILE'
  | 'OPTIONS'
  | 'SETTINGS';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('AUTH');
  const [user, setUser] = useState<PublicUserProfile | null>(null);
  const [game, setGame] = useState<ClientGameState | null>(null);
  const lastConfigRef = useRef<{
    mode: GameModeType;
    totalPlayers: number;
    difficulty: DifficultyId;
    selectedAdvancedRoles: AdvancedRoleId[];
  }>({
    mode: 'BASIC',
    totalPlayers: 6,
    difficulty: 'NORMAL',
    selectedAdvancedRoles: [],
  });

  const [gameBusy, setGameBusy] = useState(false);
  const [langSaving, setLangSaving] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [gameLoadStatus, setGameLoadStatus] = useState('MENYEDIAKAN PERMAINAN...');
  const pendingGameReadyRef = useRef<ClientGameState | null>(null);
  const gameLoadDoneRef = useRef(false);
  const activeGameIdRef = useRef<string | null>(null);
  activeGameIdRef.current = game?.id ?? null;

  const lang: LanguageCode = resolveLang(user?.settings.language);
  const s = getStrings(lang);

  // Overlays for Intro Tutorial, In-Game Guidebook, Pelan Star & pemberitahuan
  const [showIntroTutorial, setShowIntroTutorial] = useState(false);
  const [pendingModeAfterTutorial, setPendingModeAfterTutorial] = useState(false);
  const [activeBook, setActiveBook] = useState<GuidebookId | null>(null);
  const [starPlanOpen, setStarPlanOpen] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showNotice = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setGlobalNotice({ kind, text });
    window.setTimeout(() => {
      setGlobalNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Online Multiplayer live state
  const [wsConnected, setWsConnected] = useState(false);
  const [wsServerId, setWsServerId] = useState<string | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfoResponse | null>(null);
  const [onlineActionBusy, setOnlineActionBusy] = useState(false);
  const [onlineRooms, setOnlineRooms] = useState<OnlineRoomSummary[]>([]);
  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineRoomSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [warningBanner, setWarningBanner] = useState<{
    label: string;
    reason: string;
    banned: boolean;
  } | null>(null);

  const refreshOnlineData = useCallback(() => {
    onlineWs.requestRooms();
    api
      .listOnlineRooms()
      .then((rooms) => setOnlineRooms(rooms))
      .catch(() => {});
    api
      .getServerInfo()
      .then((info) => setServerInfo(info))
      .catch(() => {});
  }, []);

  const handleOnlineCreateRoom = useCallback(async (input: OnlineRoomCreateInput) => {
    setOnlineError(null);
    setOnlineActionBusy(true);
    try {
      const snap = await api.createOnlineRoom(input);
      setOnlineSnapshot(snap);
      setScreen('ONLINE_ROOM');
      onlineWs.connect();
      if (onlineWs.isConnected) {
        onlineWs.syncRoom();
      }
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Gagal mencipta bilik baharu.');
    } finally {
      setOnlineActionBusy(false);
    }
  }, []);

  const handleOnlineJoinRoom = useCallback(async (roomId: string) => {
    setOnlineError(null);
    setOnlineActionBusy(true);
    try {
      const snap = await api.joinOnlineRoom(roomId);
      setOnlineSnapshot(snap);
      setScreen('ONLINE_ROOM');
      onlineWs.connect();
      if (onlineWs.isConnected) {
        onlineWs.syncRoom();
      }
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Gagal menyertai bilik.');
      refreshOnlineData();
    } finally {
      setOnlineActionBusy(false);
    }
  }, [refreshOnlineData]);

  const handleOnlineJoinByCode = useCallback(async (code: string) => {
    setOnlineError(null);
    setOnlineActionBusy(true);
    try {
      const snap = await api.joinOnlineRoomByCode(code);
      setOnlineSnapshot(snap);
      setScreen('ONLINE_ROOM');
      onlineWs.connect();
      if (onlineWs.isConnected) {
        onlineWs.syncRoom();
      }
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Bilik dengan kod tersebut tidak ditemui.');
    } finally {
      setOnlineActionBusy(false);
    }
  }, []);

  const handleChangeServerUrl = useCallback((rawUrl: string) => {
    setServerBaseUrl(rawUrl);
    onlineWs.disconnect();
    setAuthToken(null);
    setWsConnected(false);
    setWsServerId(null);
    setServerInfo(null);
    setOnlineSnapshot(null);
    setOnlineRooms([]);
    setOnlineError(null);
    setGame(null);
    setUser(null);
    setScreen('AUTH');
  }, []);

  useEffect(() => {
    const unsub = onlineWs.subscribe((ev) => {
      if (ev.type === 'connected') {
        setWsConnected(true);
        setWsServerId(ev.serverId ?? null);
        setOnlineRooms(ev.rooms);
      } else if (ev.type === 'disconnected') {
        setWsConnected(false);
      } else if (ev.type === 'rooms:list') {
        setOnlineRooms(ev.rooms);
      } else if (ev.type === 'room:state') {
        setOnlineSnapshot(ev.snapshot);
        setOnlineError(null);
        setScreen((prev) =>
          prev === 'ONLINE_LOBBY' ||
          prev === 'ONLINE_ADVANCED_LOBBY' ||
          prev === 'ONLINE_ROOM' ||
          prev === 'ONLINE_MODE_SELECT' ||
          prev === 'MODE_SELECT'
            ? 'ONLINE_ROOM'
            : prev,
        );
      } else if (ev.type === 'room:left') {
        setOnlineSnapshot(null);
        setScreen((prev) => (prev === 'ONLINE_ROOM' ? 'ONLINE_MODE_SELECT' : prev));
      } else if (ev.type === 'chat:message') {
        setOnlineSnapshot((prev) => {
          if (!prev) return prev;
          const msg = ev.message;
          if (msg.channel === 'LOBBY') {
            if (prev.lobbyChatMessages.some((m) => m.id === msg.id)) return prev;
            const lobbyChatMessages = [...prev.lobbyChatMessages, msg].slice(-100);
            return {
              ...prev,
              lobbyChatMessages,
              chatMessages: prev.allowedChatChannel === 'LOBBY' ? lobbyChatMessages : prev.chatMessages,
            };
          }
          if (msg.channel === 'ALIVE') {
            if (!prev.canReadLivingChat) return prev;
            if (prev.livingChatMessages.some((m) => m.id === msg.id)) return prev;
            const livingChatMessages = [...prev.livingChatMessages, msg].slice(-120);
            return {
              ...prev,
              livingChatMessages,
              chatMessages: prev.allowedChatChannel === 'ALIVE' ? livingChatMessages : prev.chatMessages,
            };
          }
          // DEAD chat: strictly append only if viewer is authorized (dead)
          if (!prev.canReadDeadChat) return prev;
          if (prev.deadChatMessages.some((m) => m.id === msg.id)) return prev;
          const deadChatMessages = [...prev.deadChatMessages, msg].slice(-120);
          return {
            ...prev,
            deadChatMessages,
            chatMessages: prev.allowedChatChannel === 'DEAD' ? deadChatMessages : prev.chatMessages,
          };
        });
      } else if (ev.type === 'user:updated') {
        setUser(ev.user);
      } else if (ev.type === 'moderation:warning') {
        setWarningBanner({ label: ev.label, reason: ev.reason, banned: ev.banned });
      } else if (ev.type === 'moderation:banned') {
        setWarningBanner({ label: 'AKAUN DISEKAT', reason: ev.message, banned: true });
      } else if (ev.type === 'error') {
        setOnlineError(ev.message);
      }
    });
    return unsub;
  }, []);

  // Apply theme, display mode, and audio settings globally whenever user settings change
  useEffect(() => {
    const theme = user?.settings.theme ?? 'obsidian-crimson';
    const displayMode = user?.settings.displayMode ?? 'full';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-display', displayMode);
    if (user?.settings) {
      soundEngine.applySettings(user.settings);
    }
  }, [user?.settings]);

  // Rekod masa penggunaan aplikasi dan hari aktif secara automatik pada pelayan
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = user?.id ?? null;

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const ping = () => {
      if (!active || document.visibilityState !== 'visible') return;
      api
        .sendHeartbeat()
        .then((res) => {
          if (!active || !res) return;
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  totalPlaytimeSeconds: res.totalPlaytimeSeconds,
                  activeDays: res.activeDays,
                  playtimeByDay: res.playtimeByDay,
                }
              : prev,
          );
        })
        .catch(() => {});
    };
    ping();
    const interval = window.setInterval(ping, 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  // Keep user profile stats synchronized when a game finishes
  useEffect(() => {
    if (game?.phase === 'FINISHED' && game.result?.updatedProfile) {
      setUser(game.result.updatedProfile);
    }
  }, [game?.phase, game?.result?.updatedProfile]);

  const handleAuthenticated = useCallback((authenticatedUser: PublicUserProfile) => {
    setUser(authenticatedUser);
    soundEngine.applySettings(authenticatedUser.settings);
    if (!authenticatedUser.settings.language) {
      setScreen('LANGUAGE_SELECT');
    } else {
      setScreen('LOADING');
    }
  }, []);

  const handleSelectInitialLanguage = useCallback(async (chosen: LanguageCode) => {
    setLangSaving(true);
    try {
      const updated = await api.updateSettings({ language: chosen });
      if (!updated.settings.language) {
        throw new Error(
          chosen === 'en'
            ? 'Could not save language preference. Please try again.'
            : 'Pilihan bahasa tidak dapat disimpan. Sila cuba lagi.',
        );
      }
      setUser(updated);
      soundEngine.applySettings(updated.settings);
      setScreen('LOADING');
    } catch (err) {
      showNotice(
        err instanceof Error
          ? err.message
          : chosen === 'en'
          ? 'Could not save language preference.'
          : 'Gagal menyimpan pilihan bahasa.',
        'err',
      );
    } finally {
      setLangSaving(false);
    }
  }, [showNotice]);

  const handleLoadingComplete = useCallback(() => {
    if (user && !user.settings.language) {
      setScreen('LANGUAGE_SELECT');
    } else if (user && !user.planSelected) {
      setScreen('PLAN_SELECT');
    } else {
      setScreen('MAIN_MENU');
    }
  }, [user]);

  const enterGameplayIfReady = useCallback(() => {
    const readyGame = pendingGameReadyRef.current;
    if (!readyGame || !gameLoadDoneRef.current) return;
    pendingGameReadyRef.current = null;
    gameLoadDoneRef.current = false;
    setGame(readyGame);
    setGameError(null);
    setScreen('GAMEPLAY');
    if (user && !user.hasSeenGuidebook) {
      setActiveBook('ROLES');
    }
  }, [user]);

  const handlePlay = () => {
    soundEngine.unlockAndStartMusic();
    if (user && !user.hasSeenIntroTutorial) {
      setPendingModeAfterTutorial(true);
      setShowIntroTutorial(true);
      return;
    }
    setScreen('MODE_SELECT');
  };

  const handleFinishIntroTutorial = async () => {
    setShowIntroTutorial(false);
    if (user && !user.hasSeenIntroTutorial) {
      try {
        const updated = await api.markTutorialSeen('intro');
        setUser(updated);
      } catch {
        // Non-blocking
      }
    }
    if (pendingModeAfterTutorial) {
      setPendingModeAfterTutorial(false);
      setScreen('MODE_SELECT');
    }
  };

  const handleCloseBooks = async () => {
    setActiveBook(null);
    if (user && !user.hasSeenGuidebook) {
      try {
        const updated = await api.markTutorialSeen('guidebook');
        setUser(updated);
      } catch {
        // Non-blocking
      }
    }
  };

  const handleCreateGame = async (totalPlayers: number, difficulty: DifficultyId) => {
    lastConfigRef.current = { mode: 'BASIC', totalPlayers, difficulty, selectedAdvancedRoles: [] };
    soundEngine.unlockAndStartMusic();
    setSetupError(null);
    setGameBusy(true);
    pendingGameReadyRef.current = null;
    gameLoadDoneRef.current = false;
    setGameLoadStatus(lang === 'en' ? 'PREPARING MATCH...' : 'MENYEDIAKAN PERMAINAN...');
    setScreen('GAME_LOADING');

    try {
      setGameLoadStatus(lang === 'en' ? 'SETTING UP PLAYERS AND BOTS...' : 'MENYEDIAKAN PEMAIN DAN BOT...');
      const created = await api.createGame(totalPlayers, difficulty);
      setGameLoadStatus(lang === 'en' ? 'ASSIGNING ROLES SECRETLY...' : 'MENGAGIHKAN ROLE SECARA RAHSIA...');
      if (!created.rolesVerified) {
        throw new Error(
          lang === 'en'
            ? 'Role verification failed. Please try again.'
            : 'Pengesahan pembahagian role gagal. Sila cuba lagi.',
        );
      }
      pendingGameReadyRef.current = created;
      setGameLoadStatus(lang === 'en' ? 'VERIFYING ALL ROLES...' : 'MENGESAHKAN SEMUA ROLE...');
      enterGameplayIfReady();
    } catch (err) {
      setSetupError(
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Failed to start match.'
          : 'Gagal memulakan permainan.',
      );
      setScreen('GAME_SETUP');
    } finally {
      setGameBusy(false);
    }
  };

  const handleCreateAdvancedGame = async (
    totalPlayers: number,
    difficulty: DifficultyId,
    selectedAdvancedRoles: AdvancedRoleId[],
  ) => {
    lastConfigRef.current = {
      mode: 'ADVANCED',
      totalPlayers,
      difficulty,
      selectedAdvancedRoles,
    };
    soundEngine.unlockAndStartMusic();
    setSetupError(null);
    setGameBusy(true);
    pendingGameReadyRef.current = null;
    gameLoadDoneRef.current = false;
    setGameLoadStatus(lang === 'en' ? 'PREPARING ADVANCED MODE...' : 'MENYEDIAKAN ADVANCED MODE...');
    setScreen('GAME_LOADING');

    try {
      setGameLoadStatus(lang === 'en' ? 'SETTING UP PLAYERS AND BOTS...' : 'MENYEDIAKAN PEMAIN DAN BOT...');
      const created = await api.createAdvancedGame(
        totalPlayers,
        difficulty,
        selectedAdvancedRoles,
      );
      setGameLoadStatus(lang === 'en' ? 'ASSIGNING ROLES EVENLY...' : 'MENGAGIHKAN ROLE SECARA SAMA RATA...');
      if (!created.rolesVerified) {
        throw new Error(
          lang === 'en'
            ? 'Role verification failed. Please try again.'
            : 'Pengesahan pembahagian role gagal. Sila cuba lagi.',
        );
      }
      pendingGameReadyRef.current = created;
      setGameLoadStatus(lang === 'en' ? 'VERIFYING ALL ROLES...' : 'MENGESAHKAN SEMUA ROLE...');
      enterGameplayIfReady();
    } catch (err) {
      setSetupError(
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Failed to start Advanced Mode.'
          : 'Gagal memulakan Advanced Mode.',
      );
      setScreen('ADVANCED_GAME_SETUP');
    } finally {
      setGameBusy(false);
    }
  };

  const handleGameLoadingComplete = useCallback(() => {
    gameLoadDoneRef.current = true;
    enterGameplayIfReady();
  }, [enterGameplayIfReady]);

  const runGameAction = async (targetGameId: string, fn: () => Promise<ClientGameState>) => {
    setGameError(null);
    setGameBusy(true);
    try {
      const next = await fn();
      if (activeGameIdRef.current === targetGameId) {
        setGame(next);
      }
    } catch (err) {
      if (activeGameIdRef.current === targetGameId) {
        setGameError(err instanceof Error ? err.message : 'Tindakan gagal. Sila cuba lagi.');
      }
    } finally {
      setGameBusy(false);
    }
  };

  const handleUsePowerUp = async (powerUpId: PowerUpId) => {
    if (!game) return;
    const targetGameId = game.id;
    setGameError(null);
    setGameBusy(true);
    try {
      const res = await api.usePowerUp(targetGameId, powerUpId);
      setUser(res.user);
      if (activeGameIdRef.current === targetGameId) {
        setGame(res.game);
      }
      soundEngine.playSfx('powerUp');
    } catch (err) {
      if (activeGameIdRef.current === targetGameId) {
        setGameError(err instanceof Error ? err.message : 'Gagal menggunakan Power-Up.');
      }
    } finally {
      setGameBusy(false);
    }
  };

  const handleConfirmExitGame = async () => {
    const activeId = game?.id;
    activeGameIdRef.current = null;
    setGame(null);
    setGameError(null);
    setActiveBook(null);
    setScreen('MAIN_MENU');
    if (activeId) {
      await api.abandonGame(activeId).catch(() => {});
    }
    try {
      const fresh = await api.getProfile();
      setUser(fresh);
    } catch {
      // ignore
    }
  };

  const handlePlayAgain = () => {
    const { mode, totalPlayers, difficulty, selectedAdvancedRoles } = lastConfigRef.current;
    if (mode === 'ADVANCED') {
      handleCreateAdvancedGame(totalPlayers, difficulty, selectedAdvancedRoles);
    } else {
      handleCreateGame(totalPlayers, difficulty);
    }
  };

  const handleUpdateSettings = async (partial: Partial<UserSettings>) => {
    if (!user) return;
    const previous = user.settings;
    const optimistic: UserSettings = { ...user.settings, ...partial };
    setUser({ ...user, settings: optimistic });
    soundEngine.applySettings(optimistic);
    try {
      const updated = await api.updateSettings(partial);
      setUser(updated);
    } catch (err) {
      setUser((prev) => (prev ? { ...prev, settings: previous } : prev));
      soundEngine.applySettings(previous);
      showNotice(
        err instanceof Error ? err.message : 'Tetapan ini tidak dapat disimpan.',
        'err',
      );
    }
  };

  const handleLogout = async () => {
    soundEngine.stopAmbientMusic();
    onlineWs.disconnect();
    setOnlineSnapshot(null);
    setOnlineRooms([]);
    setOnlineError(null);
    setWarningBanner(null);
    setWsConnected(false);
    setWsServerId(null);
    await api.logout();
    activeGameIdRef.current = null;
    setGame(null);
    setUser(null);
    setStarPlanOpen(false);
    setGlobalNotice(null);
    setShowIntroTutorial(false);
    setActiveBook(null);
    setPendingModeAfterTutorial(false);
    setScreen('AUTH');
  };

  if (!user || screen === 'AUTH') {
    return <AuthScreen onAuthenticated={handleAuthenticated} lang={lang} />;
  }

  if (screen === 'LANGUAGE_SELECT') {
    return (
      <LanguageSelectionScreen
        initialLanguage={user.settings.language ?? null}
        saving={langSaving}
        onSelect={handleSelectInitialLanguage}
      />
    );
  }

  if (screen === 'LOADING') {
    return <LoadingScreen mode="boot" lang={lang} onComplete={handleLoadingComplete} />;
  }

  if (screen === 'GAME_LOADING') {
    return (
      <LoadingScreen
        mode="game"
        lang={lang}
        statusText={gameLoadStatus}
        onComplete={handleGameLoadingComplete}
      />
    );
  }

  if (screen === 'PLAN_SELECT') {
    return (
      <div className="relative min-h-screen w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/80 via-[#09090e]/90 to-black/95" />
        <PlanSelectionScreen
          user={user}
          lang={lang}
          onComplete={(updatedUser, message) => {
            setUser(updatedUser);
            setScreen('MAIN_MENU');
            if (message) showNotice(message, 'ok');
          }}
        />
      </div>
    );
  }

  return (
    <>
      {screen === 'MAIN_MENU' && (
        <MainMenu
          user={user}
          lang={lang}
          onPlay={handlePlay}
          onOpenShop={() => setScreen('SHOP')}
          onOpenLuckyWheel={() => setScreen('LUCKY_WHEEL')}
          onOpenRoleCharacters={() => setScreen('ROLE_CHARACTERS')}
          onOpenBoxes={() => setScreen('BOXES')}
          onOpenTasks={() => setScreen('TASKS')}
          onOpenProfile={() => setScreen('PROFILE')}
          onOpenOptions={() => setScreen('OPTIONS')}
          onOpenSettings={() => setScreen('SETTINGS')}
          onOpenStarPlan={() => setStarPlanOpen(true)}
          onOpenBook={(book) => setActiveBook(book)}
        />
      )}

      {screen === 'MODE_SELECT' && (
        <ModeSelection
          theme={user.settings.theme}
          plan={user.plan}
          lang={lang}
          onBack={() => setScreen('MAIN_MENU')}
          onSelectOffline={() => setScreen('ROLE_SELECT')}
          onSelectOnline={() => {
            setOnlineError(null);
            setWarningBanner(null);
            onlineWs.connect();
            refreshOnlineData();
            setScreen(onlineSnapshot ? 'ONLINE_ROOM' : 'ONLINE_MODE_SELECT');
          }}
          onOpenTutorial={() => {
            setPendingModeAfterTutorial(false);
            setShowIntroTutorial(true);
          }}
        />
      )}

      {screen === 'ONLINE_MODE_SELECT' && (
        <OnlineModeMenu
          lang={lang}
          onBack={() => {
            onlineWs.disconnect();
            setScreen('MODE_SELECT');
          }}
          onSelectBasic={() => {
            setOnlineError(null);
            refreshOnlineData();
            setScreen('ONLINE_LOBBY');
          }}
          onSelectAdvanced={() => {
            setOnlineError(null);
            refreshOnlineData();
            setScreen('ONLINE_ADVANCED_LOBBY');
          }}
        />
      )}

      {screen === 'ONLINE_ADVANCED_LOBBY' && (
        <OnlineAdvancedLobbyScreen
          lang={lang}
          user={user}
          rooms={onlineRooms}
          connected={wsConnected}
          error={onlineError}
          onRefresh={refreshOnlineData}
          onCreateRoom={handleOnlineCreateRoom}
          onJoinRoom={handleOnlineJoinRoom}
          onJoinByCode={handleOnlineJoinByCode}
          onBack={() => setScreen('ONLINE_MODE_SELECT')}
        />
      )}

      {screen === 'ONLINE_LOBBY' && (
        <OnlineLobbyScreen
          user={user}
          rooms={onlineRooms.filter((r) => r.gameMode === 'BASIC')}
          connected={wsConnected}
          serverInfo={serverInfo}
          wsServerId={wsServerId}
          busyAction={onlineActionBusy}
          onBack={() => setScreen('ONLINE_MODE_SELECT')}
          onRefreshRooms={refreshOnlineData}
          onCreateRoom={handleOnlineCreateRoom}
          onJoinRoom={handleOnlineJoinRoom}
          onJoinByCode={handleOnlineJoinByCode}
          onChangeServerUrl={handleChangeServerUrl}
          onUserUpdate={setUser}
          errorMsg={onlineError}
          onClearError={() => setOnlineError(null)}
        />
      )}

      {screen === 'ONLINE_ROOM' && onlineSnapshot && (
        onlineSnapshot.status === 'WAITING' ? (
          <OnlineWaitingRoom
            user={user}
            snapshot={onlineSnapshot}
            lang={lang}
            serverId={wsServerId ?? serverInfo?.serverId ?? null}
            warningBanner={warningBanner}
            onDismissWarning={() => setWarningBanner(null)}
            errorMsg={onlineError}
            onClearError={() => setOnlineError(null)}
            onLeave={() => {
              const target = onlineSnapshot.gameMode === 'ADVANCED' ? 'ONLINE_ADVANCED_LOBBY' : 'ONLINE_LOBBY';
              onlineWs.leaveRoom();
              setOnlineSnapshot(null);
              setOnlineError(null);
              setScreen(target);
              refreshOnlineData();
            }}
            onStartGame={() => onlineWs.startGame()}
            onUpdateSettings={(s) => onlineWs.updateRoomSettings(s)}
            onSendChat={(text) => onlineWs.sendChat(text, 'LOBBY')}
          />
        ) : (
          <OnlineGameScreen
            user={user}
            snapshot={onlineSnapshot}
            lang={lang}
            warningBanner={warningBanner}
            onDismissWarning={() => setWarningBanner(null)}
            errorMsg={onlineError}
            onClearError={() => setOnlineError(null)}
            onNightAction={(payload) => onlineWs.sendNightAction(payload)}
            onJudgeAction={(payload) => onlineWs.sendJudgeAction(payload)}
            onVote={(targetId) => onlineWs.sendVote(targetId)}
            onSendChat={(text, channel) => onlineWs.sendChat(text, channel)}
            onStayInRoom={() => onlineWs.stayInRoom()}
            onReturnLobby={() => onlineWs.returnToLobby()}
            onLeaveRoom={() => {
              const target = onlineSnapshot.gameMode === 'ADVANCED' ? 'ONLINE_ADVANCED_LOBBY' : 'ONLINE_LOBBY';
              onlineWs.leaveRoom();
              setOnlineSnapshot(null);
              setOnlineError(null);
              setScreen(target);
              refreshOnlineData();
            }}
            onOpenGuidebook={(book) => setActiveBook(book === 'ADVANCED' ? 'INTERACTIONS' : 'ROLES')}
          />
        )
      )}

      {screen === 'ROLE_SELECT' && (
        <RoleSelection
          theme={user.settings.theme}
          plan={user.plan}
          lang={lang}
          onBack={() => setScreen('MODE_SELECT')}
          onSelectBasic={() => {
            setSetupError(null);
            setScreen('GAME_SETUP');
          }}
          onSelectAdvanced={() => {
            setSetupError(null);
            setScreen('ADVANCED_GAME_SETUP');
          }}
        />
      )}

      {screen === 'GAME_SETUP' && (
        <GameSetup
          theme={user.settings.theme}
          plan={user.plan}
          lang={lang}
          onBack={() => setScreen('ROLE_SELECT')}
          onCreateGame={handleCreateGame}
          creating={gameBusy}
          error={setupError}
        />
      )}

      {screen === 'ADVANCED_GAME_SETUP' && (
        <AdvancedGameSetup
          theme={user.settings.theme}
          plan={user.plan}
          lang={lang}
          unlockedAdvancedRoles={user.unlockedAdvancedRoles}
          onBack={() => setScreen('ROLE_SELECT')}
          onCreateGame={handleCreateAdvancedGame}
          creating={gameBusy}
          error={setupError}
        />
      )}

      {screen === 'GAMEPLAY' && game && (
        <GameBoard
          user={user}
          game={game}
          lang={lang}
          busy={gameBusy}
          error={gameError}
          onStartNight={() => runGameAction(game.id, () => api.startNight(game.id))}
          onSubmitNightAction={(payload) =>
            runGameAction(game.id, () => api.submitNightAction(game.id, payload))
          }
          onSubmitJudgeAction={(payload) =>
            runGameAction(game.id, () => api.submitJudgeAction(game.id, payload))
          }
          onUsePowerUp={handleUsePowerUp}
          onAdvanceNightStep={() => runGameAction(game.id, () => api.advanceNightStep(game.id))}
          onAdvanceMorning={() => runGameAction(game.id, () => api.advanceMorning(game.id))}
          onSubmitVote={(targetId) => runGameAction(game.id, () => api.submitVote(game.id, targetId))}
          onAdvanceVoteResult={() => runGameAction(game.id, () => api.advanceVoteResult(game.id))}
          onOpenGuidebook={(book) => setActiveBook(book ?? 'ROLES')}
          onConfirmExit={handleConfirmExitGame}
          onPlayAgain={handlePlayAgain}
          onReturnToMenu={() => {
            activeGameIdRef.current = null;
            setGame(null);
            setGameError(null);
            setScreen('MAIN_MENU');
          }}
        />
      )}

      {screen === 'SHOP' && (
        <ShopScreen
          user={user}
          initialTab="AVATARS"
          onBack={() => setScreen('MAIN_MENU')}
          onUserUpdated={setUser}
          onOpenStarPlan={() => setStarPlanOpen(true)}
          onOpenBoxes={() => setScreen('BOXES')}
        />
      )}

      {screen === 'AVATAR_SHOP' && (
        <ShopScreen
          user={user}
          initialTab="AVATARS"
          onBack={() => setScreen('PROFILE')}
          onUserUpdated={setUser}
          onOpenStarPlan={() => setStarPlanOpen(true)}
          onOpenBoxes={() => setScreen('BOXES')}
        />
      )}

      {screen === 'LUCKY_WHEEL' && (
        <LuckyWheelScreen
          user={user}
          onBack={() => setScreen('MAIN_MENU')}
          onUserUpdated={setUser}
        />
      )}

      {screen === 'ROLE_CHARACTERS' && (
        <RoleCharactersScreen
          user={user}
          onBack={() => setScreen('MAIN_MENU')}
          onUserUpdated={setUser}
        />
      )}

      {screen === 'BOXES' && (
        <BoxesScreen
          user={user}
          onBack={() => setScreen('MAIN_MENU')}
          onUserUpdated={setUser}
        />
      )}

      {screen === 'TASKS' && (
        <TasksScreen
          user={user}
          onBack={() => setScreen('MAIN_MENU')}
          onUserUpdated={setUser}
          onOpenShop={() => setScreen('SHOP')}
        />
      )}

      {screen === 'PROFILE' && (
        <ProfileScreen
          user={user}
          lang={lang}
          onBack={() => setScreen('MAIN_MENU')}
          onLogout={handleLogout}
          onOpenAvatarShop={() => setScreen('AVATAR_SHOP')}
          onOpenStarPlan={() => setStarPlanOpen(true)}
        />
      )}

      {(screen === 'OPTIONS' || screen === 'SETTINGS') && (
        <SettingsScreen
          modeLabel={screen === 'OPTIONS' ? s.optionsBtn : s.settingsBtn}
          user={user}
          settings={user.settings}
          lang={lang}
          onBack={() => setScreen('MAIN_MENU')}
          onUpdateSettings={handleUpdateSettings}
          onOpenTutorial={() => {
            setPendingModeAfterTutorial(false);
            setShowIntroTutorial(true);
          }}
          onOpenGuidebook={(book) => setActiveBook(book ?? 'ROLES')}
          onOpenStarPlan={() => setStarPlanOpen(true)}
          onLogout={handleLogout}
        />
      )}

      {starPlanOpen && (
        <StarPlanModal
          user={user}
          onClose={() => setStarPlanOpen(false)}
          onActivated={(updatedUser, message) => {
            setUser(updatedUser);
            showNotice(message, 'ok');
          }}
        />
      )}

      {showIntroTutorial && (
        <TutorialModal
          variant="intro"
          lang={lang}
          onFinish={handleFinishIntroTutorial}
          onClose={handleFinishIntroTutorial}
        />
      )}

      {activeBook && (
        <GuidebookBooksModal
          initialBook={activeBook}
          lang={lang}
          onClose={handleCloseBooks}
        />
      )}

      {globalNotice && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 z-[60] w-[min(92vw,480px)] -translate-x-1/2 rounded-xl border px-4 py-3 text-center text-xs font-semibold shadow-2xl backdrop-blur-md ${
            globalNotice.kind === 'ok'
              ? 'border-amber-400/50 bg-[#1a1409]/95 text-amber-100'
              : 'border-red-500/50 bg-[#1f0a0d]/95 text-red-100'
          }`}
        >
          {globalNotice.text}
        </div>
      )}
    </>
  );
}
