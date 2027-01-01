import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  EyeOff,
  LogOut,
  MessageSquare,
  Moon,
  RotateCcw,
  Send,
  ShieldAlert,
  Skull,
  Star,
  Sun,
  Users,
  Vote,
} from 'lucide-react';
import {
  SKIP_VOTE_ID,
  type OnlineRoomSnapshot,
} from '../shared/onlineTypes.ts';
import { BASIC_ROLES_INFO, type PublicUserProfile } from '../shared/types.ts';

interface OnlineGameScreenProps {
  user: PublicUserProfile;
  snapshot: OnlineRoomSnapshot;
  warningBanner: { label: string; reason: string; banned: boolean } | null;
  onDismissWarning: () => void;
  errorMsg?: string | null;
  onClearError?: () => void;
  onNightAction: (payload: { skip?: boolean; targetId?: string | null }) => void;
  onVote: (targetId: string) => void;
  onSendChat: (text: string) => void;
  onStayInRoom: () => void;
  onReturnLobby: () => void;
  onLeaveRoom: () => void;
  onOpenGuidebook?: (book: 'ROLES' | 'INTERACTIONS') => void;
}

function formatMMSS(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function OnlineGameScreen({
  user,
  snapshot,
  warningBanner,
  onDismissWarning,
  errorMsg,
  onClearError,
  onNightAction,
  onVote,
  onSendChat,
  onStayInRoom,
  onReturnLobby,
  onLeaveRoom,
  onOpenGuidebook,
}: OnlineGameScreenProps) {
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [chatText, setChatText] = useState('');
  const [submittingNight, setSubmittingNight] = useState(false);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const serverDeltaRef = useRef<number>(snapshot.serverNow - Date.now());
  const lastServerNowRef = useRef<number>(snapshot.serverNow);

  if (lastServerNowRef.current !== snapshot.serverNow) {
    lastServerNowRef.current = snapshot.serverNow;
    serverDeltaRef.current = snapshot.serverNow - Date.now();
  }

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    setSelectedTarget('');
    setSubmittingNight(false);
    setSubmittingVote(false);
  }, [snapshot.phase, snapshot.round, snapshot.activeNightRole]);

  useEffect(() => {
    if (snapshot.nightActionSubmitted) setSubmittingNight(false);
  }, [snapshot.nightActionSubmitted]);

  useEffect(() => {
    if (snapshot.hasVotedThisRound) setSubmittingVote(false);
  }, [snapshot.hasVotedThisRound]);

  useEffect(() => {
    if (errorMsg) {
      setSubmittingNight(false);
      setSubmittingVote(false);
    }
  }, [errorMsg]);

  useEffect(() => {
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 120) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [snapshot.chatMessages.length]);

  const remainingMs = snapshot.phaseEndsAtMs
    ? Math.max(0, snapshot.phaseEndsAtMs - (nowMs + serverDeltaRef.current))
    : 0;

  const myRoleMeta = snapshot.myRole ? BASIC_ROLES_INFO[snapshot.myRole] : null;
  const isFinished = snapshot.phase === 'FINISHED';
  const livingTargetsForVote = snapshot.players.filter(
    (p) => p.alive && p.id !== snapshot.myPlayerId,
  );

  const phaseTitle =
    snapshot.phase === 'ROLE_REVEAL'
      ? 'PENGENALAN PERANAN'
      : snapshot.phase === 'NIGHT_ACTION'
      ? `MALAM ${snapshot.round}`
      : snapshot.phase === 'MORNING_REPORT'
      ? `LAPORAN PAGI ${snapshot.round}`
      : snapshot.phase === 'DISCUSSION'
      ? `PERBINCANGAN ${snapshot.round}`
      : snapshot.phase === 'VOTING'
      ? `UNDIAN ${snapshot.round}`
      : snapshot.phase === 'VOTE_RESULT'
      ? `KEPUTUSAN UNDIAN ${snapshot.round}`
      : 'PERMAINAN TAMAT';

  const chatChannelLabel =
    snapshot.allowedChatChannel === 'DEAD'
      ? 'DEAD CHAT (PEMAIN TERSINGKIR SAHAJA)'
      : snapshot.allowedChatChannel === 'ALIVE'
      ? 'ALIVE CHAT (PEMAIN HIDUP SAHAJA)'
      : 'LOBBY CHAT';

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  return (
    <div className="min-h-screen px-3 py-4 sm:px-5 lg:px-8 max-w-7xl mx-auto">
      {/* Top Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-700/70 bg-zinc-950/90 px-4 py-3 mb-4 shadow-xl">
        <div className="flex items-center gap-3 flex-wrap">
          {snapshot.phase === 'NIGHT_ACTION' || snapshot.phase === 'ROLE_REVEAL' ? (
            <Moon className="w-5 h-5 text-violet-400" />
          ) : (
            <Sun className="w-5 h-5 text-amber-400" />
          )}
          <div>
            <div className="text-sm sm:text-base font-bold tracking-wider text-zinc-100">
              {phaseTitle}
            </div>
            <div className="text-[11px] text-zinc-400">
              Bilik <span className="font-mono text-amber-300">{snapshot.code}</span> ·{' '}
              <span className={snapshot.gameMode === 'CRAZY' ? 'text-red-300 font-bold' : 'text-emerald-300 font-bold'}>
                {snapshot.gameMode === 'CRAZY' ? 'CRAZY (2 Killers)' : 'NORMAL'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {snapshot.phaseEndsAtMs && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-amber-500/50 text-amber-300 font-mono text-sm font-bold">
              <Clock className="w-4 h-4" />
              {formatMMSS(remainingMs)}
            </div>
          )}

          {myRoleMeta && (
            <div
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider ${
                snapshot.myTeam === 'EVIL'
                  ? 'border-red-500/60 bg-red-950/60 text-red-200'
                  : snapshot.myTeam === 'NEUTRAL'
                  ? 'border-violet-500/60 bg-violet-950/60 text-violet-200'
                  : 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
              }`}
            >
              {myRoleMeta.name}
              {!snapshot.myAlive && ' · DAH MATI'}
            </div>
          )}

          {onOpenGuidebook && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenGuidebook('ROLES')}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-500/40 bg-amber-950/35 text-amber-200 hover:border-amber-400 text-xs font-semibold cursor-pointer"
                title="Book 1: Main Role Guidebook"
                aria-label="Buka Book 1: Main Role Guidebook"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">B1</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenGuidebook('INTERACTIONS')}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-500/40 bg-red-950/35 text-red-200 hover:border-red-400 text-xs font-semibold cursor-pointer"
                title="Book 2: Special Interaction"
                aria-label="Buka Book 2: Special Interaction"
              >
                <BookMarked className="w-3.5 h-3.5 text-red-400" />
                <span className="hidden sm:inline">B2</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-red-500/50 hover:text-red-200 text-xs cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </div>

      {/* Moderation warning */}
      {warningBanner && (
        <div
          className={`mb-4 rounded-xl border p-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm ${
            warningBanner.banned
              ? 'border-red-500/70 bg-red-950/60 text-red-100'
              : 'border-amber-500/70 bg-amber-950/50 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {warningBanner.banned ? (
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>
              <strong>{warningBanner.label}:</strong> {warningBanner.reason}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissWarning}
            className="text-xs font-bold uppercase hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-500/60 bg-red-950/60 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-100"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="text-xs font-bold uppercase hover:underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          )}
        </div>
      )}

      {/* Main 12-col layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Center: Action & Players */}
        <div className="lg:col-span-8 space-y-4">
          {/* NIGHT TURN TRACKER (shows DAH MATI / SKIPPED!) */}
          {snapshot.phase === 'NIGHT_ACTION' && (
            <div className="rounded-xl border border-violet-500/40 bg-zinc-950/90 p-4 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-violet-300">
                  NIGHT TURN TRACKER
                </h2>
                {snapshot.nightAllTurnsDone && (
                  <span className="text-[11px] font-bold uppercase text-amber-300 animate-pulse">
                    MORNING — STARTING
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {snapshot.nightTurns.map((turn) => {
                  const isDead = Boolean(turn.dead || turn.status === 'SKIPPED');
                  const isActive = turn.status === 'IN_PROGRESS';
                  const isDone = turn.status === 'COMPLETED';
                  return (
                    <div
                      key={turn.role}
                      className={`rounded-lg border p-3 text-center transition ${
                        isDead
                          ? 'border-zinc-800 bg-zinc-950/70 opacity-75'
                          : isActive
                          ? 'border-violet-400 bg-violet-950/50 shadow-md shadow-violet-900/30'
                          : isDone
                          ? 'border-emerald-500/50 bg-emerald-950/30'
                          : 'border-zinc-800 bg-zinc-900/60'
                      }`}
                    >
                      <div className="text-xs font-bold tracking-wider text-zinc-100">
                        {turn.displayLabel}
                      </div>
                      <div
                        className={`mt-1 text-[10px] font-bold uppercase tracking-wide ${
                          isDead
                            ? 'text-red-400'
                            : isActive
                            ? 'text-violet-300'
                            : isDone
                            ? 'text-emerald-300'
                            : 'text-zinc-500'
                        }`}
                      >
                        {isDead
                          ? 'DAH MATI (SKIPPED)'
                          : isActive
                          ? 'IN PROGRESS'
                          : isDone
                          ? 'COMPLETED'
                          : 'WAITING'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Night Prompt */}
              {snapshot.nightPrompt ? (
                <div className="mt-4 rounded-xl border border-amber-500/50 bg-amber-950/20 p-4">
                  <h3 className="text-sm font-bold text-amber-300">{snapshot.nightPrompt.title}</h3>
                  <p className="text-xs text-zinc-300 mt-1 mb-3">
                    {snapshot.nightPrompt.instruction}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                    {snapshot.nightPrompt.validTargets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTarget(t.id)}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                          selectedTarget === t.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
                        }`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!selectedTarget || submittingNight}
                      onClick={() => {
                        if (submittingNight || !selectedTarget) return;
                        setSubmittingNight(true);
                        onNightAction({ skip: false, targetId: selectedTarget });
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-zinc-950 font-bold text-xs uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                    >
                      {submittingNight ? 'Menghantar...' : 'Sahkan Pilihan'}
                    </button>
                    {snapshot.nightPrompt.canSkip && (
                      <button
                        type="button"
                        disabled={submittingNight}
                        onClick={() => {
                          if (submittingNight) return;
                          setSubmittingNight(true);
                          onNightAction({ skip: true });
                        }}
                        className="px-4 py-2 rounded-lg bg-zinc-800 border border-zinc-600 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 font-bold text-xs uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                      >
                        Tidak Meramal
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-zinc-400 italic text-center">
                  {snapshot.nightActionSubmitted
                    ? 'Tindakan anda telah direkodkan. Menunggu giliran lain selesai...'
                    : snapshot.myAlive
                    ? 'Sila tunggu giliran malam diteruskan...'
                    : 'Anda telah tersingkir. Anda boleh berbual di Dead Chat sementara permainan berjalan.'}
                </p>
              )}
            </div>
          )}

          {/* ROLE REVEAL */}
          {snapshot.phase === 'ROLE_REVEAL' && myRoleMeta && (
            <div className="rounded-xl border border-amber-500/50 bg-zinc-950/90 p-5 text-center shadow-xl">
              <div className="text-xs uppercase tracking-widest text-amber-300 mb-1">
                Peranan Rahsia Anda
              </div>
              <div className="text-3xl font-extrabold tracking-wider text-zinc-100">
                {myRoleMeta.name}
              </div>
              <div className="text-xs font-semibold text-zinc-400 mt-1">{myRoleMeta.teamLabel}</div>
              <p className="text-sm text-zinc-300 mt-3 max-w-lg mx-auto">
                {myRoleMeta.powerSummary}
              </p>
              {snapshot.gameMode === 'CRAZY' && snapshot.myRole === 'PEMBUNUH' && (
                <div className="mt-3 inline-block px-3 py-1.5 rounded-lg bg-red-950/60 border border-red-500/50 text-xs text-red-200">
                  Mod Crazy: Rakan Pembunuh anda ditandakan dengan label <strong className="text-red-300">PEMBUNUH</strong> di senarai pemain.
                </div>
              )}
            </div>
          )}

          {/* MORNING REPORT */}
          {(snapshot.phase === 'MORNING_REPORT' || snapshot.phase === 'DISCUSSION') &&
            snapshot.lastMorningRoleReports.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-zinc-950/90 p-4 shadow-xl">
                <h2 className="text-xs font-bold uppercase tracking-widest text-amber-300 mb-3">
                  LAPORAN PAGI {snapshot.round} (SEMUA 4 ROLE)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {snapshot.lastMorningRoleReports.map((rep) => (
                    <div
                      key={rep.role}
                      className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-zinc-100">
                          {rep.displayLabel} ({rep.malayName})
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            rep.outcomeKind === 'ELIMINATED'
                              ? 'text-red-400'
                              : rep.outcomeKind === 'SUCCESS' || rep.outcomeKind === 'SAVED'
                              ? 'text-emerald-300'
                              : 'text-zinc-400'
                          }`}
                        >
                          {rep.statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{rep.summaryText}</p>
                    </div>
                  ))}
                </div>
                {snapshot.phase === 'DISCUSSION' && (
                  <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    Fasa Perbincangan aktif! Gunakan chat di sebelah kanan untuk berbincang sebelum Undian bermula.
                  </div>
                )}
              </div>
            )}

          {/* VOTING PANEL (30s + SKIP VOTE) */}
          {snapshot.phase === 'VOTING' && (
            <div className="rounded-xl border border-red-500/50 bg-zinc-950/90 p-4 shadow-xl">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-sm font-bold uppercase tracking-widest text-red-300 flex items-center gap-2">
                  <Vote className="w-4 h-4" />
                  FASA UNDIAN (30 SAAT)
                </h2>
                <span className="font-mono text-sm font-bold text-red-300">
                  {formatMMSS(remainingMs)}
                </span>
              </div>
              <p className="text-xs text-amber-200/90 mb-3">
                Amaran: Pemain hidup yang gagal menghantar undian sebelum masa tamat akan tersingkir (<strong>Tidak menghantar undian sebelum masa tamat</strong>). Pilih <strong>SKIP VOTE</strong> jika tidak mahu menyingkirkan sesiapa.
              </p>

              {snapshot.myAlive ? (
                snapshot.hasVotedThisRound ? (
                  <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Undian anda telah direkodkan! Menunggu pemain hidup lain...
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {livingTargetsForVote.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          disabled={submittingVote}
                          onClick={() => {
                            if (submittingVote) return;
                            setSubmittingVote(true);
                            onVote(p.id);
                          }}
                          className="py-2.5 px-3 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-red-500/70 hover:bg-red-950/40 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-zinc-100 cursor-pointer transition"
                        >
                          Undi {p.name}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={submittingVote}
                        onClick={() => {
                          if (submittingVote) return;
                          setSubmittingVote(true);
                          onVote(SKIP_VOTE_ID);
                        }}
                        className="py-2.5 px-3 rounded-lg border border-amber-500/50 bg-amber-950/30 hover:bg-amber-900/40 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-amber-200 cursor-pointer transition"
                      >
                        SKIP VOTE
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-xs text-zinc-400">
                  Anda telah mati dan tidak boleh mengundi.
                </div>
              )}
            </div>
          )}

          {/* VOTE RESULT */}
          {snapshot.phase === 'VOTE_RESULT' && (
            <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/90 p-4 shadow-xl">
              <h2 className="text-sm font-bold uppercase tracking-widest text-amber-300 mb-2">
                KEPUTUSAN UNDIAN
              </h2>
              <p className="text-sm text-zinc-100 mb-3">{snapshot.voteOutcomeText}</p>
              <div className="space-y-1.5">
                {snapshot.voteTally
                  .filter((t) => t.count > 0)
                  .map((t) => (
                    <div
                      key={t.targetId}
                      className="flex items-center justify-between text-xs bg-zinc-900/80 border border-zinc-800 rounded-lg px-3 py-2"
                    >
                      <span className="font-bold text-zinc-100">{t.targetName}</span>
                      <span className="text-amber-300 font-semibold">
                        {t.count} undi ({t.voters.join(', ')})
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* PLAYERS GRID */}
          <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-4 shadow-xl">
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-300 flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-amber-300" />
              Pemain ({snapshot.players.filter((p) => p.alive).length} Hidup / {snapshot.players.length} Jumlah)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {snapshot.players.map((p) => {
                const roleInfo = p.role ? BASIC_ROLES_INFO[p.role] : null;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border p-2.5 transition ${
                      !p.alive
                        ? 'border-zinc-800 bg-zinc-950/60 opacity-65'
                        : p.id === snapshot.myPlayerId
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-zinc-800 bg-zinc-900/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-zinc-100 truncate">{p.name}</span>
                      {!p.alive ? (
                        <Skull className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : !p.isHuman ? (
                        <Bot className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      ) : null}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                      <span className={p.alive ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                        {p.alive ? 'HIDUP' : 'DAH MATI'}
                      </span>
                      {roleInfo && (
                        <span className="font-bold text-amber-300 uppercase">
                          {roleInfo.name}
                        </span>
                      )}
                    </div>
                    {!p.alive && p.eliminatedReason && (
                      <div className="mt-1 text-[10px] text-zinc-400 truncate" title={p.eliminatedReason}>
                        {p.eliminatedReason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* MATCH RESULT PANEL */}
          {isFinished && snapshot.result && (
            <div className="rounded-xl border border-amber-500/60 bg-gradient-to-br from-zinc-950 via-zinc-900 to-amber-950/30 p-5 shadow-2xl">
              <div className="text-center mb-4">
                <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  {snapshot.result.winnerTitle}
                </div>
                <div
                  className={`text-2xl sm:text-3xl font-extrabold mt-1 ${
                    snapshot.result.userWon ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {snapshot.result.userWon ? 'VICTORY!' : 'DEFEAT'}
                </div>
                <p className="text-sm text-zinc-300 mt-1">{snapshot.result.reason}</p>
                <div className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-zinc-950/80 border border-amber-500/50 text-amber-300 font-bold text-sm">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  {snapshot.result.starsEarned > 0
                    ? `+${snapshot.result.starsEarned} STAR`
                    : '0 STAR'}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onStayInRoom}
                  className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  STAY IN ROOM
                </button>
                {snapshot.isHost && (
                  <button
                    type="button"
                    onClick={onReturnLobby}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Buka Pusingan Baharu
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2.5 rounded-lg bg-zinc-800 border border-red-500/50 hover:bg-red-950/60 text-red-200 font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  LEAVE ROOM
                </button>
              </div>
            </div>
          )}

          {/* Host Log */}
          {snapshot.hostLogs.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-2">
                Log Host Terkini
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                {snapshot.hostLogs
                  .slice(-8)
                  .reverse()
                  .map((log) => (
                    <div key={log.id} className="text-[11px] text-zinc-300">
                      <span className="text-zinc-500 font-mono mr-1.5">[{log.phaseLabel}]</span>
                      {log.text}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: STRICT AUTHORIZED LIVE CHAT (ALIVE / DEAD / LOBBY) */}
        <div
          className={`lg:col-span-4 rounded-xl border bg-zinc-950/90 p-4 shadow-xl flex flex-col h-[560px] ${
            snapshot.allowedChatChannel === 'DEAD'
              ? 'border-violet-500/50'
              : snapshot.allowedChatChannel === 'ALIVE'
              ? 'border-emerald-500/40'
              : 'border-zinc-700/70'
          }`}
        >
          <div className="pb-2.5 mb-2.5 border-b border-zinc-800">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              {snapshot.allowedChatChannel === 'DEAD' ? (
                <EyeOff className="w-4 h-4 text-violet-400" />
              ) : (
                <MessageSquare className="w-4 h-4 text-emerald-400" />
              )}
              <span
                className={
                  snapshot.allowedChatChannel === 'DEAD'
                    ? 'text-violet-300'
                    : snapshot.allowedChatChannel === 'ALIVE'
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }
              >
                {chatChannelLabel}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 mt-1">
              {snapshot.allowedChatChannel === 'DEAD'
                ? 'Terasing sepenuhnya: pemain hidup tidak boleh membaca mesej ini.'
                : snapshot.allowedChatChannel === 'ALIVE'
                ? 'Hanya pemain hidup. Bot tidak boleh membaca atau membalas.'
                : 'Semua pemain dalam bilik boleh berbual.'}
            </p>
          </div>

          <div ref={chatContainerRef} className="flex-1 overflow-y-auto space-y-2 pr-1">
            {snapshot.chatMessages.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  m.isSystem
                    ? 'bg-zinc-900/60 border border-zinc-800 text-amber-200/90 italic'
                    : m.senderId === snapshot.myPlayerId
                    ? snapshot.allowedChatChannel === 'DEAD'
                      ? 'bg-violet-950/40 border border-violet-500/40 text-zinc-100'
                      : 'bg-emerald-950/40 border border-emerald-500/40 text-zinc-100'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200'
                }`}
              >
                {!m.isSystem && (
                  <div
                    className={`text-[11px] font-bold mb-0.5 ${
                      snapshot.allowedChatChannel === 'DEAD'
                        ? 'text-violet-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {m.senderName}
                  </div>
                )}
                <div className="break-words">{m.text}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={240}
              disabled={!snapshot.canSendChat || user.moderation?.banned}
              placeholder={
                user.moderation?.banned
                  ? 'Akaun disekat daripada chat'
                  : snapshot.allowedChatChannel === 'DEAD'
                  ? 'Mesej ke Dead Chat...'
                  : 'Tulis mesej...'
              }
              className="flex-1 rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!snapshot.canSendChat || !chatText.trim()}
              className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-zinc-950 font-bold text-xs cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
