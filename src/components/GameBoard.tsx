import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  Crosshair,
  Eye,
  Flame,
  Gavel,
  Heart,
  Loader2,
  LogOut,
  Moon,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sun,
  Swords,
  Trophy,
  Type,
  Vote,
  X,
} from 'lucide-react';
import { POWER_UP_DEFS, type PowerUpId } from '../shared/economy.ts';
import {
  ALL_ROLES_INFO,
  type AnyNightSequenceRole,
  type ClientGameState,
  type LanguageCode,
  type MorningRoleReportItem,
  type PublicPlayerView,
  type PublicUserProfile,
} from '../shared/types.ts';
import { getStrings, resolveLang, roleLabel, ROLE_SHORT_DESC, teamLabel } from '../shared/i18n.ts';
import { soundEngine } from '../utils/audio.ts';
import { OwnedAvatarBadge } from './AvatarBadge.tsx';
import { GameReportArchive } from './GameReportArchive.tsx';
import { BG_DAY_PATH, BG_NIGHT_PATH, PlayerAvatar, RolePortrait } from './RoleArt.tsx';

interface GameBoardProps {
  user: PublicUserProfile;
  game: ClientGameState;
  lang?: LanguageCode;
  busy: boolean;
  error: string | null;
  onStartNight: () => void;
  onSubmitNightAction: (payload: {
    skip?: boolean;
    targetId?: string | null;
    predictedTeam?: 'EVIL' | 'NEUTRAL' | null;
  }) => void;
  onSubmitJudgeAction?: (payload: {
    action: 'DECLINE' | 'JUDGE' | 'TIEBREAK';
    targetId?: string | null;
  }) => void;
  onUsePowerUp: (powerUpId: PowerUpId) => void;
  onAdvanceNightStep: () => void;
  onAdvanceMorning: () => void;
  onSubmitVote: (targetId: string | null) => void;
  onAdvanceVoteResult: () => void;
  onOpenGuidebook: (book?: 'ROLES' | 'INTERACTIONS') => void;
  onConfirmExit: () => void;
  onPlayAgain: () => void;
  onReturnToMenu: () => void;
}

const NightRoleIcon: React.FC<{ role: AnyNightSequenceRole; className?: string }> = ({
  role,
  className = 'h-4 w-4',
}) => {
  if (role === 'THIEF') return <Swords className={className} />;
  if (role === 'GUARDIAN') return <Shield className={className} />;
  if (role === 'DEVIL') return <Flame className={className} />;
  if (role === 'PEMBUNUH') return <Skull className={className} />;
  if (role === 'DOKTOR') return <Shield className={className} />;
  if (role === 'DETEKTIF') return <Crosshair className={className} />;
  if (role === 'COPIER') return <Copy className={className} />;
  if (role === 'ENVIOUS') return <Heart className={className} />;
  return <Sparkles className={className} />;
};

const REPORT_STYLE_MAP: Record<
  MorningRoleReportItem['outcomeKind'],
  { card: string; badge: string }
> = {
  ACTION: {
    card: 'border-white/12 bg-black/35',
    badge: 'text-[#e6dfd1]',
  },
  SAVED: {
    card: 'border-emerald-500/40 bg-emerald-950/30',
    badge: 'text-emerald-300',
  },
  SUCCESS: {
    card: 'border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/12',
    badge: 'text-[var(--accent-primary)]',
  },
  FAILED: {
    card: 'border-red-500/40 bg-red-950/35',
    badge: 'text-red-300',
  },
  SKIPPED: {
    card: 'border-violet-500/35 bg-violet-950/25',
    badge: 'text-violet-300',
  },
  ELIMINATED: {
    card: 'border-white/8 bg-black/45 opacity-75',
    badge: 'text-[var(--text-muted)]',
  },
  NO_ACTION: {
    card: 'border-white/8 bg-black/35 opacity-80',
    badge: 'text-[var(--text-secondary)]',
  },
};

const CONFETTI_COLORS = ['#c8a24a', '#f5d87a', '#f2eee7', '#a78bfa', '#34d399', '#e11d48'];

const VictoryConfetti: React.FC = () => {
  const pieces = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        id: i,
        left: `${(i * 2.38 + (i % 5) * 1.1) % 100}%`,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        delay: `${(i % 12) * 0.28}s`,
        dur: `${3.6 + (i % 7) * 0.42}s`,
        drift: `${((i % 2 === 0 ? 1 : -1) * (16 + (i % 5) * 12))}px`,
        width: i % 3 === 0 ? 10 : 7,
        height: i % 3 === 0 ? 6 : 11,
      })),
    [],
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[55] overflow-hidden"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className="animate-confetti absolute -top-4 rounded-[1px]"
          style={
            {
              left: p.left,
              width: p.width,
              height: p.height,
              backgroundColor: p.color,
              '--confetti-delay': p.delay,
              '--confetti-dur': p.dur,
              '--confetti-drift': p.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

const MorningRoleReportsGrid: React.FC<{
  reports: MorningRoleReportItem[];
  round: number;
  title?: string;
  lang?: LanguageCode;
}> = ({ reports, round, title, lang = 'ms' }) => {
  if (reports.length === 0) return null;
  return (
    <div>
      <h3 className="mb-3 font-display text-sm font-semibold tracking-[0.12em] text-[var(--accent-primary)]">
        {title ||
          (lang === 'en' ? `COMPLETE NIGHT ${round} REPORT` : `LAPORAN LENGKAP MALAM ${round}`)}
      </h3>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {reports.map((item) => {
          const style = REPORT_STYLE_MAP[item.outcomeKind] ?? REPORT_STYLE_MAP.ACTION;
          return (
            <div
              key={item.role}
              className={`rounded-xl border px-4 py-3 transition-colors ${style.card}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--accent-primary)]">
                    <NightRoleIcon role={item.role} className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-display text-xs font-bold tracking-[0.1em] text-white">
                      {item.displayLabel}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{item.malayName}</p>
                  </div>
                </div>
                <span className={`shrink-0 text-[11px] font-semibold ${style.badge}`}>
                  {item.statusLabel}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#e1dbe9]">{item.summaryText}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const GameBoard: React.FC<GameBoardProps> = ({
  user,
  game,
  lang: langProp,
  busy,
  error,
  onStartNight,
  onSubmitNightAction,
  onSubmitJudgeAction,
  onUsePowerUp,
  onAdvanceNightStep,
  onAdvanceMorning,
  onSubmitVote,
  onAdvanceVoteResult,
  onOpenGuidebook,
  onConfirmExit,
  onPlayAgain,
  onReturnToMenu,
}) => {
  const lang = resolveLang(langProp ?? user.settings.language);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [peramalChoice, setPeramalChoice] = useState<'ASK' | 'PREDICT'>('ASK');
  const [predictedTeam, setPredictedTeam] = useState<'EVIL' | 'NEUTRAL'>('EVIL');
  const [showExitModal, setShowExitModal] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [postGameTab, setPostGameTab] = useState<'ROLES' | 'REPORTS'>('ROLES');
  const [rolePanelOpen, setRolePanelOpen] = useState(true);
  const [voteSubmitting, setVoteSubmitting] = useState(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const voteTimerRef = useRef<number | null>(null);
  const gameIdRef = useRef<string>(game.id);

  const myRoleInfo = ALL_ROLES_INFO[game.myRole];
  const myDisplayTeamLabel = game.myTeamLabel || teamLabel(myRoleInfo.team, lang);
  const aliveCount = game.players.filter((p) => p.alive).length;
  const maxVoteCount = Math.max(1, ...game.voteTally.map((v) => v.count));

  const activeTurnItem = game.nightTurns.find((t) => t.role === game.activeNightRole) ?? null;

  // Reset result modal and post-game tab when switching into a brand new game
  useEffect(() => {
    if (gameIdRef.current !== game.id) {
      gameIdRef.current = game.id;
      setShowResultModal(false);
      setPostGameTab('ROLES');
    }
  }, [game.id]);

  // Clear vote timer on unmount
  useEffect(() => {
    return () => {
      if (voteTimerRef.current !== null) {
        window.clearTimeout(voteTimerRef.current);
      }
    };
  }, []);

  // Clear local selection when phase, round, active night role, or judge prompt shifts
  useEffect(() => {
    setSelectedTargetId(null);
    setPeramalChoice('ASK');
    setPredictedTeam('EVIL');
  }, [game.phase, game.round, game.activeNightRole, game.judgePrompt?.kind]);

  // Smooth auto-scroll ONLY inside the Host log container (never scrolls the main page)
  useEffect(() => {
    const el = logContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 120) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [game.hostMessages.length]);

  // Open end-game result modal + play victory music or sad trombone ONCE
  const prevPhaseRef = useRef<string>(game.phase);
  useEffect(() => {
    if (prevPhaseRef.current === game.phase) return;
    prevPhaseRef.current = game.phase;
    if (game.phase === 'NIGHT_ACTION') soundEngine.playSfx('night');
    if (game.phase === 'MORNING_REPORT') soundEngine.playSfx('dawn');
    if (game.phase === 'VOTE_RESULT') soundEngine.playSfx('vote');
    if (game.phase === 'FINISHED' && game.result) {
      setShowResultModal(true);
      soundEngine.playSfx(game.result.userWon ? 'win' : 'lose');
    }
  }, [game.phase, game.result]);

  // Turn-change & completion SFX during Night Phase
  const prevTurnSnapshotRef = useRef<string>('');
  useEffect(() => {
    if (game.phase !== 'NIGHT_ACTION') {
      prevTurnSnapshotRef.current = '';
      return;
    }
    const snapshot = game.nightTurns.map((t) => `${t.role}:${t.status}`).join('|');
    const prev = prevTurnSnapshotRef.current;
    prevTurnSnapshotRef.current = snapshot;
    if (!prev) return;

    const prevMap = new Map(prev.split('|').map((s) => s.split(':') as [string, string]));
    for (const turn of game.nightTurns) {
      const oldStatus = prevMap.get(turn.role);
      if (oldStatus && oldStatus !== 'COMPLETED' && turn.status === 'COMPLETED') {
        soundEngine.playSfx('turnComplete');
        return;
      }
      if (oldStatus === 'WAITING' && turn.status === 'IN_PROGRESS') {
        soundEngine.playSfx('stepShift');
        return;
      }
    }
  }, [game.phase, game.nightTurns]);

  // Sequential Night Turn auto-progression with natural suspense pacing
  useEffect(() => {
    if (game.phase !== 'NIGHT_ACTION') return;
    if (game.nightStepAwaitingHuman) return;
    if (busy || showExitModal) return;

    let delayMs = 1700;
    if (game.nightAllTurnsDone) {
      delayMs = 1350;
    } else if (activeTurnItem?.status === 'COMPLETED') {
      delayMs = 1000;
    } else if (activeTurnItem?.status === 'IN_PROGRESS') {
      delayMs = 1800;
    }

    const timer = window.setTimeout(() => {
      onAdvanceNightStep();
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    game.phase,
    game.round,
    game.activeNightRole,
    game.nightAllTurnsDone,
    game.nightStepAwaitingHuman,
    activeTurnItem?.status,
    busy,
    showExitModal,
    onAdvanceNightStep,
  ]);

  const isJudgeDecision = Boolean(game.judgePrompt?.active && game.judgePrompt.kind === 'DECISION');
  const isJudgeTiebreak = Boolean(game.judgePrompt?.active && game.judgePrompt.kind === 'TIEBREAK');

  const selectableIds = new Set<string>();
  if (game.phase === 'NIGHT_ACTION' && game.nightPrompt) {
    if (game.myRole !== 'PERAMAL' || peramalChoice === 'PREDICT') {
      for (const t of game.nightPrompt.validTargets) selectableIds.add(t.id);
    }
  } else if (game.phase === 'VOTING' && !voteSubmitting) {
    if ((isJudgeDecision || isJudgeTiebreak) && game.judgePrompt) {
      for (const t of game.judgePrompt.validTargets) selectableIds.add(t.id);
    } else if (game.canVote) {
      for (const p of game.players) {
        if (p.alive && !p.isHuman) selectableIds.add(p.id);
      }
    }
  }

  const handlePlayerClick = (player: PublicPlayerView) => {
    if (!selectableIds.has(player.id) || busy || voteSubmitting) return;
    soundEngine.playSfx('click');
    setSelectedTargetId((curr) => (curr === player.id ? null : player.id));
  };

  const confirmNightAction = () => {
    if (!game.nightPrompt || !selectedTargetId || busy) return;

    if (game.myRole === 'PEMBUNUH') soundEngine.playSfx('attack');
    else if (game.myRole === 'DOKTOR') soundEngine.playSfx('save');
    else if (game.myRole === 'DETEKTIF') soundEngine.playSfx('shot');
    else if (game.myRole === 'PERAMAL') soundEngine.playSfx('oracle');
    else soundEngine.playSfx('click');

    if (game.myRole === 'PERAMAL' && game.nightPrompt.requiresPredictionTeam) {
      onSubmitNightAction({ targetId: selectedTargetId, predictedTeam });
    } else {
      onSubmitNightAction({ targetId: selectedTargetId });
    }
  };

  const handleVoteClick = () => {
    if (busy || voteSubmitting || (game.canVote && !selectedTargetId)) return;
    soundEngine.playSfx('vote');
    setVoteSubmitting(true);
    const chosen = game.canVote ? selectedTargetId : null;
    voteTimerRef.current = window.setTimeout(() => {
      voteTimerRef.current = null;
      setVoteSubmitting(false);
      onSubmitVote(chosen);
    }, 900);
  };

  const phaseTitle = (() => {
    switch (game.phase) {
      case 'ROLE_REVEAL':
        return s.roleRevealPhase;
      case 'NIGHT_ACTION':
      case 'NIGHT_RESOLVING':
        return s.nightPhase(game.round);
      case 'MORNING_REPORT':
        return s.morningPhase(game.round);
      case 'VOTING':
        return s.votingPhase(game.round);
      case 'VOTE_RESULT':
        return s.voteResultPhase(game.round);
      case 'FINISHED':
        return s.finishedPhase;
    }
  })();

  const actionButtonLabel = (() => {
    if (game.myRole === 'THIEF') return isEn ? 'STEAL ROLE' : 'CURI ROLE';
    if (game.myRole === 'GUARDIAN') return isEn ? 'PROTECT PLAYER' : 'LINDUNGI PEMAIN';
    if (game.myRole === 'DEVIL') return isEn ? 'CAST SHADOW BOND' : 'IKAT SHADOW BOND';
    if (game.myRole === 'PEMBUNUH') return isEn ? 'ATTACK TARGET' : 'SERANG SASARAN';
    if (game.myRole === 'DOKTOR') return isEn ? 'SAVE PLAYER' : 'SELAMATKAN PEMAIN';
    if (game.myRole === 'DETEKTIF') return isEn ? 'SHOOT SUSPECT' : 'TEMBAK SUSPEK';
    if (game.myRole === 'PERAMAL') return isEn ? 'CONFIRM PREDICTION' : 'SAHKAN RAMALAN';
    if (game.myRole === 'COPIER') return isEn ? 'COPY THIS PLAYER' : 'COPY PEMAIN INI';
    if (game.myRole === 'ENVIOUS') return isEn ? 'CHOOSE LOVED PLAYER' : 'PILIH PEMAIN DISAYANGI';
    return s.confirm;
  })();

  const bgUrl = game.isNight ? BG_NIGHT_PATH : BG_DAY_PATH;
  const userWon = Boolean(game.result?.userWon);

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Victory confetti ONLY when player wins */}
      {game.phase === 'FINISHED' && userWon && showResultModal && <VictoryConfetti />}

      {/* Dynamic day/night backdrop */}
      <img
        src={bgUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-35 transition-opacity duration-700"
      />
      <div
        className={`pointer-events-none fixed inset-0 transition-colors duration-700 ${
          game.isNight
            ? 'bg-gradient-to-b from-[#06060c]/88 via-[#090910]/84 to-[#06060b]/96'
            : 'bg-gradient-to-b from-[#171b22]/80 via-[#101218]/82 to-[#09090e]/95'
        }`}
      />
      <div
        className="ambient-fog pointer-events-none fixed inset-0 animate-mist"
        style={{
          background: game.isNight
            ? 'radial-gradient(ellipse at 50% 20%, var(--fog-tint) 0%, transparent 65%)'
            : 'radial-gradient(ellipse at 50% 15%, rgba(200,162,74,0.12) 0%, transparent 65%)',
        }}
      />

      {/* TOP HUD BAR — Clean, non-overlapping with Night Turn Tracker */}
      <header className="relative z-20 flex items-center justify-between gap-4 border-b border-white/10 bg-black/55 px-4 py-3 backdrop-blur-md sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {game.isNight ? (
            <Moon className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
          ) : (
            <Sun className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-bold tracking-[0.12em] text-white sm:text-base">
              {phaseTitle}
            </h1>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              <span
                className={
                  game.mode === 'ADVANCED'
                    ? 'font-semibold text-amber-300'
                    : 'font-semibold text-[var(--accent-primary)]'
                }
              >
                {game.mode === 'ADVANCED' ? 'ADVANCED MODE' : 'BASIC MODE'}
              </span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span className="tabular-nums">
                {aliveCount}/{game.totalPlayers}
              </span>{' '}
              {s.aliveCountLabel}
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              {game.difficulty}
              {!game.myAlive && (
                <>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span className="text-red-300">{s.spectatorMode}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onOpenGuidebook('ROLES');
            }}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400"
            aria-label="Buka Book 1: Main Role Guidebook"
            title="Book 1: Main Role Guidebook"
          >
            <BookOpen className="h-4 w-4 text-amber-400" />
            <span className="hidden md:inline">BOOK 1</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onOpenGuidebook('INTERACTIONS');
            }}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/35 px-2.5 text-xs font-semibold text-red-200 transition-colors hover:border-red-400"
            aria-label="Buka Book 2: Special Interaction"
            title="Book 2: Special Interaction"
          >
            <BookMarked className="h-4 w-4 text-red-400" />
            <span className="hidden md:inline">BOOK 2</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              setShowExitModal(true);
            }}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/35 px-3 text-xs font-semibold text-red-200 transition-colors hover:bg-red-900/55"
            aria-label="Keluar permainan"
          >
            <LogOut className="h-3.5 w-3.5" />
            EXIT
          </button>
        </div>
      </header>

      {/* NIGHT TURN TRACKER */}
      {game.phase === 'NIGHT_ACTION' && (
        <section
          aria-label="Night Turn Tracker"
          className="relative z-10 border-b border-white/10 bg-[#0b0b12]/90 px-4 py-4 backdrop-blur-md sm:px-8"
        >
          <div className="mx-auto max-w-7xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[var(--accent-primary)]">
                <Moon className="h-3.5 w-3.5" />
                <span>
                  {s.nightTrackerTitle} {game.round}
                </span>
              </div>
              <span className="text-xs text-[var(--text-secondary)]">
                {game.nightAllTurnsDone
                  ? isEn
                    ? 'MORNING — STARTING...'
                    : 'PAGI — BERMULA...'
                  : activeTurnItem?.status === 'SKIPPED' || activeTurnItem?.dead
                  ? isEn
                    ? `${activeTurnItem.displayLabel} — DEAD (SKIPPED)`
                    : `${activeTurnItem.displayLabel} — DAH MATI (SKIPPED)`
                  : activeTurnItem?.status === 'COMPLETED'
                  ? isEn
                    ? `${activeTurnItem.displayLabel} finished — moving to next turn...`
                    : `${activeTurnItem.displayLabel} selesai — beralih ke giliran seterusnya...`
                  : game.nightStepAwaitingHuman && activeTurnItem
                  ? isEn
                    ? `Your turn as ${activeTurnItem.displayLabel}`
                    : `Giliran anda sebagai ${activeTurnItem.displayLabel}`
                  : activeTurnItem
                  ? isEn
                    ? `Host is processing ${activeTurnItem.displayLabel}'s turn...`
                    : `Host sedang memproses giliran ${activeTurnItem.displayLabel}...`
                  : isEn
                  ? 'Processing...'
                  : 'Memproses...'}
              </span>
            </div>

            <div
              className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${
                game.nightTurns.length > 4 ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-4'
              }`}
            >
              {game.nightTurns.map((turn, idx) => {
                const isDead = Boolean(turn.dead || turn.status === 'SKIPPED');
                const isActive = !isDead && turn.status === 'IN_PROGRESS';
                const isDone = !isDead && turn.status === 'COMPLETED';
                return (
                  <div
                    key={turn.role}
                    className={`relative overflow-hidden rounded-xl border px-3.5 py-3 transition-all duration-300 ${
                      isDead
                        ? 'border-red-900/50 bg-black/55 opacity-75'
                        : isDone
                        ? 'border-emerald-500/55 bg-emerald-950/35'
                        : isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/14 shadow-[0_0_24px_rgba(200,162,74,0.18)]'
                        : 'border-white/10 bg-black/35 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          isDead
                            ? 'bg-red-950/60 text-red-400'
                            : isDone
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : isActive
                            ? 'bg-[var(--accent-primary)]/25 text-[var(--accent-primary)]'
                            : 'bg-white/5 text-[var(--text-muted)]'
                        }`}
                      >
                        <NightRoleIcon role={turn.role} className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`truncate font-display text-xs font-bold tracking-[0.12em] ${
                            isDead
                              ? 'text-red-300/80 line-through'
                              : isDone
                              ? 'text-emerald-200'
                              : isActive
                              ? 'text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {idx + 1}. {turn.displayLabel}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {turn.malayName}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider">
                      {isDead ? (
                        <span className="flex items-center gap-1 text-red-400">
                          <Skull className="h-3.5 w-3.5" />
                          DAH MATI (SKIPPED)
                        </span>
                      ) : isDone ? (
                        <span className="flex items-center gap-1 text-emerald-300 animate-rise-fade">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          ✓ COMPLETED
                        </span>
                      ) : isActive ? (
                        <span className="flex items-center gap-1.5 text-[var(--accent-primary)]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {turn.isMyTurn ? 'IN PROGRESS (ANDA)' : 'IN PROGRESS'}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[var(--text-muted)]">
                          <Clock className="h-3 w-3" />
                          WAITING
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* MAIN GAMEPLAY AREA */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 lg:grid-cols-12 sm:px-8">
        {/* LEFT COLUMN */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* ROLE REVEAL */}
          {game.phase === 'ROLE_REVEAL' && (
            <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-6 shadow-2xl animate-rise-fade sm:p-8">
              <div className="grid items-center gap-6 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <RolePortrait role={game.myRole} className="h-64 w-full sm:h-72" />
                </div>
                <div className="sm:col-span-7">
                  <p className="text-xs font-semibold tracking-[0.18em] text-[var(--accent-primary)]">
                    {myDisplayTeamLabel} · {isEn ? 'Your Secret Role' : 'Role Rahsia Anda'}
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
                    {roleLabel(game.myRole, lang)}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {ROLE_SHORT_DESC[game.myRole][lang]}
                  </p>
                  <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-[#d9d2e3]">
                    <span className="font-semibold text-[var(--accent-primary)]">
                      {isEn ? 'Win Condition: ' : 'Syarat Menang: '}
                    </span>
                    {isEn
                      ? 'Follow your team victory rule in Book 2: Special Interaction.'
                      : myRoleInfo.winCondition}
                  </p>
                  {game.rolesVerified && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {isEn
                        ? `All ${game.totalPlayers} players verified with exactly one role.`
                        : `Semua ${game.totalPlayers} pemain telah disahkan menerima tepat satu role.`}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      soundEngine.playSfx('night');
                      onStartNight();
                    }}
                    className="mt-6 w-full rounded-xl bg-[var(--accent-primary)] px-6 py-3.5 text-xs font-bold tracking-[0.16em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 sm:w-auto"
                  >
                    {busy
                      ? isEn
                        ? 'STARTING...'
                        : 'MEMULAKAN...'
                      : isEn
                      ? 'BEGIN FIRST NIGHT'
                      : 'MULAKAN MALAM PERTAMA'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* FINISHED COMPACT SUMMARY STRIP + TABS (ROLES REVEAL / GAME REPORTS) */}
          {game.phase === 'FINISHED' && game.result && (
            <div className="space-y-4">
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-6 py-5 animate-rise-fade">
                <div>
                  <p className="text-xs font-semibold tracking-[0.16em] text-[var(--accent-primary)]">
                    {isEn ? 'Match Ended · Full Inspection Unlocked' : 'Permainan Tamat · Pendedahan & Arkib Penuh'}
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white">
                    {game.result.winnerTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{game.result.reason}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSfx('click');
                      setShowResultModal(true);
                    }}
                    className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-strong)] bg-[var(--accent-primary)]/15 px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-primary)]/25"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    {isEn ? 'VIEW RESULT' : 'LIHAT KEPUTUSAN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSfx('click');
                      onPlayAgain();
                    }}
                    className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {s.playAgainBtn}
                  </button>
                </div>
              </section>

              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0b0d1a]/85 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    setPostGameTab('ROLES');
                  }}
                  className={`flex-1 rounded-lg px-4 py-2.5 text-xs font-bold tracking-[0.14em] transition-all cursor-pointer ${
                    postGameTab === 'ROLES'
                      ? 'bg-[var(--accent-primary)] text-[#0a0a0f] shadow'
                      : 'text-[var(--text-secondary)] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {s.rolesRevealTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    setPostGameTab('REPORTS');
                  }}
                  className={`flex-1 rounded-lg px-4 py-2.5 text-xs font-bold tracking-[0.14em] transition-all cursor-pointer ${
                    postGameTab === 'REPORTS'
                      ? 'bg-emerald-400 text-[#05140e] shadow'
                      : 'text-[var(--text-secondary)] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {s.gameReportsTab}
                </button>
              </div>
            </div>
          )}

          {/* CONTEXTUAL ACTION PANEL */}
          {game.phase !== 'ROLE_REVEAL' && game.phase !== 'FINISHED' && (
            <section
              key={`${game.phase}-${game.activeNightRole ?? 'none'}-${activeTurnItem?.status ?? 'none'}`}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 p-5 animate-rise-fade sm:p-6"
            >
              {game.phase === 'NIGHT_ACTION' && (
                <div>
                  {game.nightPrompt ? (
                    <div>
                      <div className="flex items-center gap-2 text-[var(--accent-primary)]">
                        <NightRoleIcon role={game.nightPrompt.role as AnyNightSequenceRole} className="h-4 w-4" />
                        <h2 className="font-display text-lg font-bold text-white">
                          {game.nightPrompt.title}
                        </h2>
                      </div>
                      <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                        {game.nightPrompt.instruction}
                      </p>
                      {game.nightPrompt.note && (
                        <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-xs text-amber-200">
                          {game.nightPrompt.note}
                        </p>
                      )}

                      {game.myRole === 'PERAMAL' && peramalChoice === 'ASK' ? (
                        <div className="mt-5 flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              soundEngine.playSfx('oracle');
                              setPeramalChoice('PREDICT');
                            }}
                            className="rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)]"
                          >
                            YA, BUAT RAMALAN
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              soundEngine.playSfx('click');
                              onSubmitNightAction({ skip: true });
                            }}
                            className="rounded-lg border border-[var(--border-subtle)] bg-black/35 px-5 py-2.5 text-xs font-semibold tracking-wider text-white transition-colors hover:border-white/30"
                          >
                            TIDAK, SIMPAN UNTUK MALAM SETERUSNYA
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3">
                          {game.myRole === 'PERAMAL' && game.nightPrompt.requiresPredictionTeam && (
                            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-3">
                              <span className="mr-1 text-xs font-semibold text-[var(--text-secondary)]">
                                Teka Pasukan Sasaran:
                              </span>
                              {(game.nightPrompt.predictionTeams ?? ['EVIL', 'NEUTRAL']).map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playSfx('click');
                                    setPredictedTeam(t);
                                  }}
                                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold tracking-wider transition-colors ${
                                    predictedTeam === t
                                      ? t === 'EVIL'
                                        ? 'border-red-400 bg-red-600/30 text-red-100'
                                        : 'border-violet-400 bg-violet-600/30 text-violet-100'
                                      : 'border-white/15 bg-black/30 text-[var(--text-secondary)] hover:text-white'
                                  }`}
                                >
                                  {t}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-[var(--accent-primary)]">
                              {selectedTargetId
                                ? `Sasaran dipilih: ${
                                    game.players.find((p) => p.id === selectedTargetId)?.name
                                  }${
                                    game.myRole === 'PERAMAL' && game.nightPrompt.requiresPredictionTeam
                                      ? ` (${predictedTeam})`
                                      : ''
                                  }`
                                : 'Klik kad pemain di bawah untuk memilih sasaran.'}
                            </p>
                            <div className="flex items-center gap-2">
                              {game.myRole === 'PERAMAL' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playSfx('click');
                                    setPeramalChoice('ASK');
                                    setSelectedTargetId(null);
                                  }}
                                  className="rounded-lg border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-white"
                                >
                                  BATAL
                                </button>
                              )}
                              {game.nightPrompt.canSkip && game.myRole !== 'PERAMAL' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    soundEngine.playSfx('click');
                                    onSubmitNightAction({ skip: true });
                                  }}
                                  className="rounded-lg border border-[var(--border-subtle)] bg-black/35 px-4 py-2.5 text-xs font-semibold text-white hover:border-white/30 disabled:opacity-40"
                                >
                                  LANGKAU
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!selectedTargetId || busy}
                                onClick={confirmNightAction}
                                className="rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {busy ? 'MEMPROSES...' : actionButtonLabel}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* IN-GAME POWER-UPS PANEL */}
                      {game.canUsePowerUpsNow && (
                        <div className="mt-5 border-t border-white/10 pt-4">
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--accent-primary)]">
                              POWER-UPS (PETUNJUK RAHSIA)
                            </p>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              Hanya anda yang boleh melihat petunjuk ini
                            </span>
                          </div>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {(['directionArrow', 'wordClue'] as PowerUpId[]).map((pid) => {
                              const def = POWER_UP_DEFS[pid];
                              const qty = user.inventory[pid] ?? 0;
                              return (
                                <button
                                  key={pid}
                                  type="button"
                                  disabled={busy || qty <= 0}
                                  onClick={() => onUsePowerUp(pid)}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3.5 py-2.5 text-left transition-colors hover:border-[var(--accent-primary)]/70 hover:bg-[var(--accent-primary)]/10 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
                                      {pid === 'directionArrow' ? (
                                        <Compass className="h-4 w-4" />
                                      ) : (
                                        <Type className="h-4 w-4" />
                                      )}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-white">
                                        {def.name}
                                      </p>
                                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                                        {pid === 'directionArrow' ? 'Petunjuk arah' : 'Satu huruf unik'}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="shrink-0 rounded-md bg-white/8 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[var(--accent-primary)]">
                                    ×{qty}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {game.myPowerUpClues.length > 0 && (
                            <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 p-3">
                              <p className="text-[11px] font-semibold tracking-wider text-[var(--accent-primary)]">
                                Petunjuk Ditemui
                              </p>
                              {game.myPowerUpClues.slice(-4).map((clue) => (
                                <p key={clue.id} className="text-xs text-[#f5ecd4]">
                                  <span className="font-semibold">Malam {clue.round}:</span>{' '}
                                  {clue.text}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : game.nightAllTurnsDone ? (
                    <div className="flex items-center gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-display text-lg font-bold text-white">
                          Semua Giliran Malam Selesai
                        </h2>
                        <p className="mt-0.5 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                          Host sedang menyelesaikan keputusan malam dan membuka waktu pagi...
                        </p>
                      </div>
                    </div>
                  ) : activeTurnItem?.status === 'COMPLETED' ? (
                    <div className="flex items-center gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-display text-lg font-bold text-emerald-200">
                          {activeTurnItem.displayLabel} — ✓ COMPLETED
                        </h2>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                          Tindakan rahsia telah direkodkan oleh Host. Beralih ke giliran seterusnya...
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]">
                        {activeTurnItem ? (
                          <NightRoleIcon role={activeTurnItem.role} className="h-5 w-5" />
                        ) : (
                          <Moon className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-bold text-white">
                            {activeTurnItem
                              ? `Giliran ${activeTurnItem.displayLabel} (${activeTurnItem.malayName})`
                              : 'Malam Sedang Berlangsung'}
                          </h2>
                          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                        </div>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {activeTurnItem
                            ? activeTurnItem.instruction
                            : 'Host sedang memproses tindakan malam...'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Current-Night-Only Compact Report Archive during active Night Phase */}
                  <div className="mt-5 border-t border-white/10 pt-4">
                    <GameReportArchive
                      sections={game.reportArchive ?? []}
                      lang={lang}
                      locked={true}
                      compact
                    />
                  </div>
                </div>
              )}

              {/* COMPLETE ROLE MORNING REPORT */}
              {game.phase === 'MORNING_REPORT' && (
                <div>
                  <h2 className="mb-1 font-display text-xl font-bold text-white">
                    {isEn ? `Morning ${game.round} Announcement` : `Pengumuman Pagi ${game.round}`}
                  </h2>
                  <p className="mb-4 text-xs text-[var(--text-secondary)]">
                    {isEn
                      ? 'All night role actions are reported in turn order (Villager excluded). Player identities remain hidden.'
                      : 'Semua tindakan role malam ini dilaporkan mengikut urutan giliran (Villager dikecualikan). Identiti pemain kekal rahsia.'}
                  </p>

                  <MorningRoleReportsGrid
                    reports={game.lastMorningRoleReports}
                    round={game.round}
                    lang={lang}
                  />

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <span className="text-xs text-[var(--text-secondary)]">
                      {game.detektifAlive
                        ? isEn
                          ? 'Detective is alive — no voting this morning.'
                          : 'Detective masih hidup — tiada Voting pagi ini.'
                        : isEn
                        ? 'Detective is dead — village voting is required.'
                        : 'Detective telah mati — Voting kampung wajib dijalankan.'}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        soundEngine.playSfx('click');
                        onAdvanceMorning();
                      }}
                      className="rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                    >
                      {busy
                        ? isEn
                          ? 'PROCESSING...'
                          : 'MEMPROSES...'
                        : game.detektifAlive
                        ? isEn
                          ? 'NEXT NIGHT'
                          : 'MALAM SETERUSNYA'
                        : isEn
                        ? 'START VOTING'
                        : 'MULA VOTING'}
                    </button>
                  </div>
                </div>
              )}

              {game.phase === 'VOTING' && (
                <div>
                  {game.judgeStatusNote && (
                    <p className="mb-3 rounded-lg border border-amber-500/35 bg-amber-950/30 px-3.5 py-2 text-xs text-amber-200">
                      {game.judgeStatusNote}
                    </p>
                  )}

                  {isJudgeDecision && game.judgePrompt && onSubmitJudgeAction ? (
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center gap-2 text-amber-300">
                          <Gavel className="h-4 w-4" />
                          <h2 className="font-display text-lg font-bold text-white">
                            {game.judgePrompt.title}
                          </h2>
                        </div>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {game.judgePrompt.instruction}
                        </p>
                        <p className="mt-2 text-xs text-[var(--accent-primary)]">
                          {selectedTargetId
                            ? `Sasaran dipilih: ${
                                game.players.find((p) => p.id === selectedTargetId)?.name
                              }`
                            : 'Pilih seorang pemain hidup di bawah untuk dihakimi, atau tekan Tolak untuk undian biasa.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={busy || !selectedTargetId}
                          onClick={() => {
                            if (!selectedTargetId) return;
                            soundEngine.playSfx('vote');
                            onSubmitJudgeAction({ action: 'JUDGE', targetId: selectedTargetId });
                          }}
                          className="flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Gavel className="h-3.5 w-3.5" />
                          {busy ? 'MEMPROSES...' : 'HAKIMI PEMAIN'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            soundEngine.playSfx('click');
                            onSubmitJudgeAction({ action: 'DECLINE' });
                          }}
                          className="rounded-lg border border-[var(--border-subtle)] bg-black/35 px-5 py-2.5 text-xs font-semibold tracking-wider text-white transition-colors hover:border-white/30 disabled:opacity-40"
                        >
                          TOLAK (UNDIAN BIASA)
                        </button>
                      </div>
                    </div>
                  ) : isJudgeTiebreak && game.judgePrompt && onSubmitJudgeAction ? (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-amber-300">
                          <Gavel className="h-4 w-4" />
                          <h2 className="font-display text-lg font-bold text-white">
                            {game.judgePrompt.title}
                          </h2>
                        </div>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {game.judgePrompt.instruction}
                        </p>
                        <p className="mt-2 text-xs text-[var(--accent-primary)]">
                          {selectedTargetId
                            ? `Calon seri dipilih: ${
                                game.players.find((p) => p.id === selectedTargetId)?.name
                              }`
                            : 'Pilih salah seorang calon seri yang diserlahkan di bawah.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy || !selectedTargetId}
                        onClick={() => {
                          if (!selectedTargetId) return;
                          soundEngine.playSfx('vote');
                          onSubmitJudgeAction({ action: 'TIEBREAK', targetId: selectedTargetId });
                        }}
                        className="flex shrink-0 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 py-3 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Gavel className="h-3.5 w-3.5" />
                        {busy ? 'MEMPROSES...' : 'SINGKIRKAN CALON SERI'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-[var(--accent-primary)]">
                          <Vote className="h-4 w-4" />
                          <h2 className="font-display text-lg font-bold text-white">
                            Sesi Undian Pagi {game.round}
                          </h2>
                        </div>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {voteSubmitting
                            ? 'BOT sedang membuat keputusan dan Host sedang mengira semua undi...'
                            : game.canVote
                            ? selectedTargetId
                              ? `Anda memilih untuk mengundi: ${
                                  game.players.find((p) => p.id === selectedTargetId)?.name
                                }`
                              : 'Pilih seorang pemain hidup di bawah untuk diundi keluar. Jika seri, tiada siapa tersingkir (kecuali The Judge hidup).'
                            : 'Sebagai penonton atau Judge yang menolak penghakiman, tekan butang untuk melihat keputusan undian.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy || voteSubmitting || (game.canVote && !selectedTargetId)}
                        onClick={handleVoteClick}
                        className="flex shrink-0 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 py-3 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {(busy || voteSubmitting) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {busy || voteSubmitting
                          ? 'MENGIRA UNDI...'
                          : game.canVote
                          ? 'HANTAR UNDI'
                          : 'LIHAT KEPUTUSAN UNDIAN'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {game.phase === 'VOTE_RESULT' && (
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {isEn ? `Morning ${game.round} Vote Result` : `Keputusan Voting Pagi ${game.round}`}
                  </h2>
                  <p className="mt-1.5 text-sm text-[#e5e0ec]">{game.voteOutcomeText}</p>

                  <div className="mt-4 space-y-2.5">
                    {game.voteTally
                      .filter((t) => t.count > 0)
                      .map((item) => (
                        <div key={item.targetId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-white">
                              {item.targetName}
                              <span className="ml-2 font-normal text-[var(--text-muted)]">
                                ({item.voters.join(', ')})
                              </span>
                            </span>
                            <span className="font-bold tabular-nums text-[var(--accent-primary)]">
                              {item.count} {isEn ? 'votes' : 'undi'}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full origin-left rounded-full bg-[var(--accent-danger-soft)] transition-transform duration-300"
                              style={{ transform: `scaleX(${item.count / maxVoteCount})` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>

                  <div className="mt-5 flex justify-end border-t border-white/10 pt-4">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        soundEngine.playSfx('night');
                        onAdvanceVoteResult();
                      }}
                      className="rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                    >
                      {busy
                        ? isEn
                          ? 'PROCESSING...'
                          : 'MEMPROSES...'
                        : isEn
                        ? 'CONTINUE TO NIGHT'
                        : 'TERUSKAN MALAM'}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2 text-xs text-red-200"
                >
                  {error}
                </div>
              )}
            </section>
          )}

          {/* POST-GAME FULL GAME REPORTS TAB */}
          {game.phase === 'FINISHED' && postGameTab === 'REPORTS' && (
            <section className="rounded-2xl border border-emerald-400/25 bg-[var(--bg-surface)]/92 p-5 sm:p-6 animate-rise-fade">
              <GameReportArchive
                sections={game.reportArchive ?? []}
                lang={lang}
                locked={false}
              />
            </section>
          )}

          {/* VILLAGE PLAYERS GRID — Full Faction-Colored Role Reveal when FINISHED (ROLES tab) */}
          {(game.phase !== 'FINISHED' || postGameTab === 'ROLES') && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold tracking-[0.14em] text-[var(--text-secondary)]">
                {game.phase === 'FINISHED'
                  ? isEn
                    ? `FULL ROLE REVEAL (${game.players.length} PLAYERS)`
                    : `PENDEDAHAN PENUH ROLE (${game.players.length} PEMAIN)`
                  : isEn
                  ? `PLAYERS (${game.players.length})`
                  : `SENARAI PEMAIN (${game.players.length})`}
              </h2>
              {selectableIds.size > 0 && (
                <span className="text-xs text-[var(--accent-primary)]">
                  {isEn ? 'Select target' : 'Pilih sasaran'}
                </span>
              )}
            </div>

            <div
              className={`grid gap-3 ${
                game.phase === 'FINISHED'
                  ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
              }`}
            >
              {game.players.map((player) => {
                const isSelectable = selectableIds.has(player.id);
                const isSelected = selectedTargetId === player.id;
                const revealRole = game.phase === 'FINISHED' && player.role;

                const factionCardClass = revealRole
                  ? player.team === 'EVIL'
                    ? 'border-red-500/55 bg-red-950/30'
                    : player.team === 'NEUTRAL'
                    ? 'border-violet-500/55 bg-violet-950/30'
                    : 'border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10'
                  : '';

                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={!isSelectable || busy || voteSubmitting}
                    onClick={() => handlePlayerClick(player)}
                    className={`flex flex-col items-center rounded-xl border p-4 text-center transition-all duration-150 ${
                      isSelected
                        ? 'scale-[1.02] border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 shadow-lg'
                        : revealRole
                        ? factionCardClass
                        : isSelectable
                        ? 'cursor-pointer border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 hover:border-[var(--accent-primary)]/70 hover:bg-[var(--bg-surface-elevated)]'
                        : 'cursor-default border-white/8 bg-[var(--bg-surface)]/70'
                    } ${!player.alive && !revealRole ? 'opacity-65' : ''}`}
                  >
                    {player.isHuman && player.selectedAvatarId ? (
                      <OwnedAvatarBadge
                        avatarId={player.selectedAvatarId}
                        size="lg"
                        alive={player.alive}
                        isHuman
                      />
                    ) : (
                      <PlayerAvatar
                        name={player.name}
                        index={player.avatarIndex}
                        alive={player.alive}
                        isHuman={player.isHuman}
                      />
                    )}
                    <p className="mt-2.5 w-full truncate text-sm font-semibold text-white">
                      {player.name}
                      {player.isHuman && (
                        <span className="ml-1 text-xs font-normal text-[var(--accent-primary)]">
                          (Anda)
                        </span>
                      )}
                    </p>
                    {revealRole && player.role ? (
                      <>
                        <p
                          className={`mt-1.5 font-display text-xs font-bold tracking-[0.1em] ${
                            player.team === 'EVIL'
                              ? 'text-red-300'
                              : player.team === 'NEUTRAL'
                              ? 'text-violet-300'
                              : 'text-[var(--accent-primary)]'
                          }`}
                        >
                          {ALL_ROLES_INFO[player.role].name.toUpperCase()}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-[#cfc9d8]">
                          {(player.teamLabel || ALL_ROLES_INFO[player.role].teamLabel).toUpperCase()}
                        </p>
                        {player.enviousState && (
                          <p className="mt-0.5 text-[10px] text-amber-200">
                            {player.enviousState === 'LOVING'
                              ? (isEn ? 'Loving State — Good Team' : 'Loving State — Good Team')
                              : (isEn ? 'Envious State — Evil Team' : 'Envious State — Evil Team')}
                          </p>
                        )}
                        <p
                          className={`mt-1.5 text-[11px] font-semibold ${
                            player.alive ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          {player.alive ? 'Hidup' : 'Tersingkir'}
                        </p>
                      </>
                    ) : (
                      <>
                        <p
                          className={`mt-0.5 text-xs ${
                            player.alive ? 'text-[#b7c4b0]' : 'text-red-300'
                          }`}
                        >
                          {player.alive ? 'Hidup' : 'Tersingkir'}
                        </p>
                        {player.isHuman ? (
                          <p className="mt-1.5 text-[11px] font-medium text-[var(--accent-primary)]">
                            {ALL_ROLES_INFO[game.myRole].name}
                          </p>
                        ) : (
                          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                            Peranan Rahsia
                          </p>
                        )}
                      </>
                    )}
                    {isSelected && (
                      <span className="mt-1.5 text-[11px] font-bold tracking-wider text-[var(--accent-primary)]">
                        DIPILIH
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
          )}

          {/* Show final night's role report below the revealed roles after game ends */}
          {game.phase === 'FINISHED' && postGameTab === 'ROLES' && game.lastMorningRoleReports.length > 0 && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5 sm:p-6">
              <MorningRoleReportsGrid
                reports={game.lastMorningRoleReports}
                round={game.round}
                lang={lang}
                title={
                  isEn
                    ? `FINAL NIGHT REPORT (NIGHT ${game.round})`
                    : `LAPORAN MALAM TERAKHIR (MALAM ${game.round})`
                }
              />
            </section>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <aside className="flex flex-col gap-5 lg:col-span-4">
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setRolePanelOpen((o) => !o);
              }}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-white/5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[var(--accent-primary)]">
                <Eye className="h-4 w-4" />
                <span>{s.myRoleTitle}</span>
              </div>
              {rolePanelOpen ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>

            {rolePanelOpen && (
              <div className="border-t border-white/10 p-5">
                <div className="flex items-center gap-4">
                  <RolePortrait role={game.myRole} className="h-20 w-20 shrink-0 rounded-lg" />
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{myDisplayTeamLabel}</p>
                    <h3 className="font-display text-xl font-bold text-white">
                      {roleLabel(game.myRole, lang)}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--accent-primary)]">
                      {myRoleInfo.nightOrderLabel}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {ROLE_SHORT_DESC[game.myRole][lang]}
                </p>

                {game.mode === 'ADVANCED' && game.advancedStatus && (
                  <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-[#e0d8ea]">
                    <p className="mb-1 text-[11px] font-semibold tracking-wider text-amber-300">
                      Status Rahsia Mod Lanjutan
                    </p>
                    {game.myRole === 'DOKTOR' && (
                      <p>
                        · Rawat diri sendiri:{' '}
                        <strong>
                          {game.advancedStatus.doctorSelfHealUsed ? 'Sudah digunakan' : 'Tersedia (1×)'}
                        </strong>
                      </p>
                    )}
                    {game.myRole === 'GUARDIAN' && game.advancedStatus.guardianLastTargetName && (
                      <p>
                        · Lindungan malam lepas: <strong>{game.advancedStatus.guardianLastTargetName}</strong>
                      </p>
                    )}
                    {game.myRole === 'DEVIL' && game.advancedStatus.devilBondTargetName && (
                      <p>
                        · Mangsa Shadow Bond: <strong>{game.advancedStatus.devilBondTargetName}</strong>
                      </p>
                    )}
                    {game.myRole === 'COPIER' && game.advancedStatus.copierTargetName && (
                      <p>
                        · Sasaran Salinan Kekal: <strong>{game.advancedStatus.copierTargetName}</strong>
                      </p>
                    )}
                    {game.advancedStatus.thiefStolenFromName && (
                      <p>
                        · Kecurian Malam 1: <strong>{game.advancedStatus.thiefStolenFromName}</strong>
                      </p>
                    )}
                    {game.myRole === 'ENVIOUS' && game.advancedStatus.enviousState && (
                      <div className="mt-2 space-y-2 rounded-xl border border-fuchsia-400/25 bg-fuchsia-950/20 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-fuchsia-200">
                            THE ENVIOUS
                          </span>
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                              game.advancedStatus.enviousState === 'LOVING'
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                : 'border-red-400/40 bg-red-500/15 text-red-200'
                            }`}
                          >
                            {game.advancedStatus.enviousState === 'LOVING'
                              ? 'LOVING STATE — GOOD TEAM'
                              : 'ENVIOUS STATE — EVIL TEAM'}
                          </span>
                        </div>

                        {game.advancedStatus.enviousState === 'ENVIOUS' ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] tabular-nums text-amber-100/90">
                              <span>{isEn ? 'Nights in Envious State' : 'Malam dalam Envious State'}</span>
                              <strong>{Math.min(3, game.advancedStatus.enviousNightsSpent)}/3</strong>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {[1, 2, 3].map((step) => {
                                const filled = game.advancedStatus!.enviousNightsSpent >= step;
                                return (
                                  <div
                                    key={step}
                                    className={`h-2 rounded-full transition-colors ${
                                      filled ? 'bg-amber-400' : 'bg-white/15'
                                    }`}
                                    title={`${isEn ? 'Night' : 'Malam'} ${step}: ${filled ? `${step}/3` : `${Math.min(3, game.advancedStatus!.enviousNightsSpent)}/3`}`}
                                  />
                                );
                              })}
                            </div>
                            {game.advancedStatus.enviousNightsSpent >= 3 && (
                              <p className="text-[11px] font-semibold text-amber-300">
                                {isEn
                                  ? 'YOUR TIME HAS COME! Choose one living player to love during your night turn.'
                                  : 'MASA ANDA TELAH TIBA! Pilih seorang pemain hidup untuk disayangi pada giliran malam anda.'}
                              </p>
                            )}
                          </div>
                        ) : (
                          game.advancedStatus.enviousLovedPlayerName && (
                            <p className="text-[11px] text-emerald-100/90">
                              {isEn ? 'Loved player:' : 'Pemain disayangi:'}{' '}
                              <strong className="text-emerald-200">{game.advancedStatus.enviousLovedPlayerName}</strong>
                            </p>
                          )
                        )}

                        {game.advancedStatus.enviousBanner === 'ENTERED_LOVING' &&
                          game.advancedStatus.enviousState === 'LOVING' && (
                            <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/45 px-2.5 py-2 text-[11px] text-emerald-100">
                              <p className="font-bold">
                                {isEn ? 'YOU HAVE ENTERED LOVING STATE!' : 'ANDA TELAH MEMASUKI LOVING STATE!'}
                              </p>
                              <p>
                                {isEn ? 'Your team is now GOOD.' : 'Pasukan anda kini ialah GOOD.'}
                              </p>
                            </div>
                          )}

                        {game.advancedStatus.enviousBanner === 'LOST_LOVE' &&
                          game.advancedStatus.enviousState === 'ENVIOUS' && (
                            <div className="rounded-lg border border-red-400/40 bg-red-950/45 px-2.5 py-2 text-[11px] text-red-100">
                              <p className="font-bold">
                                {isEn ? 'YOUR LOVE HAS BEEN LOST!' : 'CINTA ANDA TELAH HILANG!'}
                              </p>
                              <p>
                                {isEn
                                  ? 'You have returned to ENVIOUS STATE. You must complete three more nights before choosing again.'
                                  : 'Anda telah kembali ke ENVIOUS STATE. Anda mesti melengkapkan tiga malam lagi sebelum memilih semula.'}
                              </p>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                )}

                {game.myPowerUpClues.length > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <p className="mb-1 text-[11px] font-semibold tracking-wider text-[var(--accent-primary)]">
                      Petunjuk Power-Up Anda
                    </p>
                    <ul className="space-y-1 text-xs text-[#f5ecd4]">
                      {game.myPowerUpClues.slice(-4).map((clue) => (
                        <li key={clue.id}>
                          · M{clue.round}: {clue.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {game.myNightActionLog.length > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <p className="mb-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
                      Rekod Tindakan Rahsia Anda
                    </p>
                    <ul className="space-y-1 text-xs text-[#cfc8d9]">
                      {game.myNightActionLog.slice(-3).map((entry, idx) => (
                        <li key={idx}>· {entry}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92">
            <div className="border-b border-white/10 px-5 py-3.5">
              <h2 className="font-display text-xs font-semibold tracking-[0.14em] text-[var(--text-secondary)]">
                {s.hostLogTitle}
              </h2>
            </div>

            <div ref={logContainerRef} className="max-h-[420px] flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {game.hostMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.speakerType === 'HOST' || msg.speakerType === 'SYSTEM'
                      ? msg.tone === 'danger'
                        ? 'border-red-500/30 bg-red-950/35 text-red-100'
                        : msg.tone === 'gold'
                        ? 'border-[var(--border-strong)] bg-[var(--accent-primary)]/10 text-[#f5ecd4]'
                        : msg.tone === 'violet'
                        ? 'border-violet-500/35 bg-violet-950/35 text-violet-100'
                        : 'border-white/10 bg-black/35 text-[#e2dce9]'
                      : 'border-white/6 bg-white/5 text-[#d4cedd]'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[var(--accent-primary)]">
                      {msg.speaker}
                    </span>
                    <span className="text-[var(--text-muted)]">{msg.phaseLabel}</span>
                  </div>
                  <p>{msg.text}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* DRAMATIC END GAME RESULT MODAL (with X button to inspect roles!) */}
      {game.phase === 'FINISHED' && game.result && showResultModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="result-modal-title"
        >
          <div
            className={`relative w-full max-w-lg overflow-hidden rounded-2xl border p-7 text-center shadow-2xl animate-rise-fade sm:p-8 ${
              userWon
                ? 'border-[var(--accent-primary)] bg-gradient-to-b from-[#1e1a12] via-[#14131c] to-[#0c0c12] shadow-[0_0_60px_rgba(200,162,74,0.26)]'
                : 'border-red-500/45 bg-gradient-to-b from-[#211015] via-[#141219] to-[#0a0a0f] shadow-[0_0_50px_rgba(185,28,28,0.22)]'
            }`}
          >
            {/* X close button — closes ONLY the modal box */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setShowResultModal(false);
              }}
              aria-label="Tutup kotak keputusan"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-[var(--text-secondary)] transition-colors hover:border-white/40 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div
              className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border ${
                userWon
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                  : 'border-red-500/40 bg-red-950/50 text-red-300'
              }`}
            >
              {userWon ? <Trophy className="h-8 w-8" /> : <Skull className="h-8 w-8" />}
            </div>

            <p
              className={`text-xs font-semibold tracking-[0.2em] ${
                userWon ? 'text-[var(--accent-primary)]' : 'text-red-300'
              }`}
            >
              {game.result.winnerTitle}
            </p>
            <h2
              id="result-modal-title"
              className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl"
            >
              {userWon
                ? isEn
                  ? 'CONGRATULATIONS! YOU WON!'
                  : 'TAHNIAH! ANDA MENANG!'
                : isEn
                ? 'MATCH ENDED — YOU LOST'
                : 'PERMAINAN TAMAT — ANDA KALAH'}
            </h2>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">{game.result.reason}</p>

            <p className="mt-5 text-sm leading-relaxed text-[#e6e0ee]">
              {userWon
                ? isEn
                  ? 'Congratulations! You navigated the night and proved your strategy. Every decision carried you to victory in WEREWOLF: THE BROKEN ROLES!'
                  : 'Tahniah! Anda berjaya mengharungi permainan ini dan membuktikan strategi anda. Setiap keputusan membawa anda ke kemenangan dalam WEREWOLF: THE BROKEN ROLES!'
                : isEn
                ? 'Do not give up! Every match reveals new patterns. Try a fresh strategy and return stronger next round!'
                : 'Jangan kecewa! Setiap kekalahan memberikan pengalaman baharu. Cuba strategi berbeza dan kembali lebih bersedia!'}
            </p>

            <div className="mt-5 flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-black/35 px-4 py-3">
              <Star
                className={`h-5 w-5 ${
                  userWon ? 'fill-current text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span className="font-display text-lg font-bold tabular-nums text-white">
                {userWon ? `+${game.result.starsEarned} Star` : '0 Star'}
              </span>
            </div>

            {game.result.newlyUnlockedAchievements.length > 0 && (
              <div className="mt-4 rounded-xl border border-[var(--border-strong)] bg-[var(--accent-primary)]/10 p-3.5 text-left">
                <p className="mb-1.5 text-xs font-semibold tracking-wider text-[var(--accent-primary)]">
                  {isEn ? 'New Achievement Unlocked!' : 'Achievement Baharu Dibuka!'}
                </p>
                <div className="space-y-1">
                  {game.result.newlyUnlockedAchievements.map((ach) => (
                    <div key={ach.id} className="flex items-center gap-2 text-xs text-white">
                      <Award className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <span className="font-semibold">{ach.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setPostGameTab('REPORTS');
                setShowResultModal(false);
              }}
              className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-emerald-200 transition-colors hover:bg-emerald-500/25 cursor-pointer"
            >
              <BookMarked className="h-3.5 w-3.5" />
              {s.viewArchiveBtn}
            </button>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  setShowResultModal(false);
                  onPlayAgain();
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {s.playAgainBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  setShowResultModal(false);
                  onReturnToMenu();
                }}
                className="rounded-xl border border-[var(--border-subtle)] bg-black/40 px-5 py-3 text-xs font-semibold tracking-[0.14em] text-white transition-colors hover:border-white/35"
              >
                {s.returnMenuBtn}
              </button>
            </div>
            <p className="mt-3 text-[11px] text-[var(--text-muted)]">
              {isEn
                ? 'Press X at the top corner to inspect all revealed roles and full match reports.'
                : 'Tekan butang X di penjuru atas untuk melihat pendedahan penuh role dan laporan perlawanan.'}
            </p>
          </div>
        </div>
      )}

      {/* EXIT CONFIRMATION MODAL */}
      {showExitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[var(--bg-surface)] p-7 shadow-2xl animate-rise-fade">
            <h2 id="exit-dialog-title" className="font-display text-xl font-bold text-white">
              {isEn ? 'ARE YOU SURE YOU WANT TO EXIT?' : 'ADAKAH ANDA PASTI INGIN KELUAR?'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              {isEn
                ? 'If you leave, your current match progress will be discarded and you will need to start a new game.'
                : 'Jika anda keluar, progres permainan semasa akan terhapus dan permainan ini perlu dimulakan semula.'}
            </p>
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {isEn
                ? 'Your account, achievements, Stars, and win statistics will not be affected.'
                : 'Akaun, pencapaian, Star dan statistik kemenangan anda tidak akan terjejas.'}
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  setShowExitModal(false);
                }}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold tracking-wider text-white transition-colors hover:bg-white/10"
              >
                {s.back}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  setShowExitModal(false);
                  onConfirmExit();
                }}
                className="rounded-lg bg-[var(--accent-danger)] px-4 py-2.5 text-xs font-bold tracking-wider text-white transition-colors hover:bg-[var(--accent-danger-soft)]"
              >
                {isEn ? 'YES, EXIT' : 'YA, KELUAR'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
