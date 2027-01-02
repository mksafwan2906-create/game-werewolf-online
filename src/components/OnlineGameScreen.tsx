import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  Diamond,
  Eye,
  Gavel,
  Heart,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  RefreshCw,
  Send,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Vote,
} from 'lucide-react';
import {
  SKIP_VOTE_ID,
  type ChatChannel,
  type OnlineRoomSnapshot,
} from '../shared/onlineTypes.ts';
import {
  ALL_ROLES_INFO,
  type LanguageCode,
  type PublicUserProfile,
} from '../shared/types.ts';
import { GameReportArchive } from './GameReportArchive.tsx';
import { OnlineVoiceBar } from './OnlineVoiceBar.tsx';

interface OnlineGameScreenProps {
  user: PublicUserProfile;
  snapshot: OnlineRoomSnapshot;
  lang?: LanguageCode;
  warningBanner: { label: string; reason: string; banned: boolean } | null;
  onDismissWarning: () => void;
  errorMsg?: string | null;
  onClearError?: () => void;
  onNightAction: (payload: {
    skip?: boolean;
    targetId?: string | null;
    wantsPredict?: boolean;
    predictedTeam?: 'EVIL' | 'NEUTRAL' | null;
  }) => void;
  onJudgeAction?: (payload: {
    action: 'DECLINE' | 'JUDGE' | 'TIEBREAK';
    targetId?: string | null;
  }) => void;
  onVote: (targetId: string) => void;
  onSendChat: (text: string, channel?: ChatChannel) => void;
  onStayInRoom: () => void;
  onReturnLobby: () => void;
  onLeaveRoom: () => void;
  onOpenGuidebook: (book: 'BASIC' | 'ADVANCED') => void;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function OnlineGameScreen({
  user,
  snapshot,
  lang = 'ms',
  warningBanner,
  onDismissWarning,
  errorMsg,
  onClearError,
  onNightAction,
  onJudgeAction,
  onVote,
  onSendChat,
  onStayInRoom,
  onReturnLobby,
  onLeaveRoom,
  onOpenGuidebook,
}: OnlineGameScreenProps) {
  const isEn = lang === 'en';
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [seerPredictTeam, setSeerPredictTeam] = useState<'EVIL' | 'NEUTRAL'>('EVIL');
  const [judgeTarget, setJudgeTarget] = useState<string>('');
  const [chatText, setChatText] = useState('');
  const [chatTab, setChatTab] = useState<'LIVING' | 'DEAD'>(snapshot.myAlive ? 'LIVING' : 'DEAD');
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const chatRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedTarget('');
    setJudgeTarget('');
  }, [
    snapshot.phase,
    snapshot.round,
    snapshot.activeNightRole,
    snapshot.myRole,
    snapshot.nightPrompt?.role,
    snapshot.judgePrompt?.kind,
  ]);

  useEffect(() => {
    if (snapshot.myAlive) {
      setChatTab('LIVING');
    } else if (snapshot.phase !== 'LOBBY' && snapshot.phase !== 'FINISHED') {
      setChatTab('DEAD');
    }
  }, [snapshot.myAlive, snapshot.phase]);

  useEffect(() => {
    const update = () => {
      if (!snapshot.phaseEndsAtMs) {
        setRemainingSec(0);
        return;
      }
      setRemainingSec(Math.max(0, (snapshot.phaseEndsAtMs - Date.now()) / 1000));
    };
    update();
    const id = window.setInterval(update, 400);
    return () => window.clearInterval(id);
  }, [snapshot.phaseEndsAtMs]);

  const roleMeta = snapshot.myRole ? ALL_ROLES_INFO[snapshot.myRole] : null;
  const isNight = snapshot.phase === 'NIGHT_ACTION';
  const isFinished = snapshot.phase === 'FINISHED';

  const visibleChatMessages = useMemo(() => {
    if (isFinished) return snapshot.lobbyChatMessages;
    if (snapshot.myAlive) return snapshot.livingChatMessages;
    return chatTab === 'DEAD' ? snapshot.deadChatMessages : snapshot.livingChatMessages;
  }, [isFinished, snapshot.myAlive, snapshot.livingChatMessages, snapshot.deadChatMessages, snapshot.lobbyChatMessages, chatTab]);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [visibleChatMessages.length, chatTab]);

  const canTypeInActiveChat = isFinished
    ? !user.moderation?.banned
    : snapshot.myAlive
      ? chatTab === 'LIVING' && !user.moderation?.banned
      : chatTab === 'DEAD' && !user.moderation?.banned;

  const activeSendChannel: ChatChannel = isFinished
    ? 'LOBBY'
    : snapshot.myAlive
      ? 'ALIVE'
      : 'DEAD';

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatText.trim();
    if (!txt || !canTypeInActiveChat) return;
    onSendChat(txt, activeSendChannel);
    setChatText('');
  };

  const livingPlayers = snapshot.players.filter((p) => p.alive);
  const deadPlayers = snapshot.players.filter((p) => !p.alive);
  const adv = snapshot.advancedStatus;

  const phaseLabel = (() => {
    switch (snapshot.phase) {
      case 'ROLE_REVEAL':
        return isEn ? 'ROLE REVEAL' : 'DEDAHAN PERANAN';
      case 'NIGHT_ACTION':
        return isEn ? `NIGHT ${snapshot.round}` : `MALAM ${snapshot.round}`;
      case 'MORNING_REPORT':
        return isEn ? `MORNING ${snapshot.round}` : `PAGI ${snapshot.round}`;
      case 'DISCUSSION':
        return isEn ? `DISCUSSION · DAY ${snapshot.round}` : `PERBINCANGAN · HARI ${snapshot.round}`;
      case 'VOTING':
        return snapshot.judgePrompt
          ? isEn
            ? 'THE JUDGE'
            : 'KEPUTUSAN HAKIM'
          : isEn
            ? `VOTING · DAY ${snapshot.round}`
            : `UNDIAN · HARI ${snapshot.round}`;
      case 'VOTE_RESULT':
        return isEn ? 'VOTE RESULT' : 'KEPUTUSAN UNDIAN';
      case 'FINISHED':
        return isEn ? 'MATCH ENDED' : 'PERLAWANAN TAMAT';
      default:
        return 'LOBBY';
    }
  })();

  return (
    <div
      className={`min-h-screen px-3 py-4 md:px-6 md:py-6 text-stone-100 transition-colors duration-500 ${
        isNight ? 'bg-[#05050d]' : 'bg-[#09090f]'
      }`}
    >
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-800 bg-stone-950/90 px-4 py-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-stone-900 border border-amber-500/30 text-xs font-bold tracking-wider text-amber-200">
              {isNight ? <Moon className="w-3.5 h-3.5 text-violet-300" /> : <Sun className="w-3.5 h-3.5 text-amber-300" />}
              {phaseLabel}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                snapshot.gameMode === 'ADVANCED'
                  ? 'border-violet-500/40 bg-violet-950/50 text-violet-200'
                  : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
              }`}
            >
              {snapshot.gameMode}
            </span>
            <span className="font-mono text-xs text-stone-400">{snapshot.code}</span>
            {snapshot.phaseEndsAtMs && !isFinished && (
              <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-300">
                <Clock className="w-3.5 h-3.5" />
                {formatSeconds(remainingSec)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowArchiveModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-700 hover:border-amber-500/50 text-xs font-semibold text-stone-200 cursor-pointer"
            >
              {snapshot.reportArchiveLocked ? (
                <Lock className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <BookOpen className="w-3.5 h-3.5 text-emerald-300" />
              )}
              {isEn ? 'Reports' : 'Laporan'}
            </button>
            <button
              type="button"
              onClick={() => onOpenGuidebook(snapshot.gameMode === 'ADVANCED' ? 'ADVANCED' : 'BASIC')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-700 hover:border-violet-400/50 text-xs font-semibold text-stone-200 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {isEn ? 'Rules' : 'Panduan'}
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/40 border border-rose-500/30 hover:bg-rose-950/70 text-xs font-semibold text-rose-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {isEn ? 'Leave' : 'Keluar'}
            </button>
          </div>
        </div>

        {/* Alerts */}
        {warningBanner && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-950/50 px-4 py-2.5 text-xs text-amber-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
              <span>
                <strong>{warningBanner.label}:</strong> {warningBanner.reason}
              </span>
            </div>
            <button type="button" onClick={onDismissWarning} className="text-amber-300 underline cursor-pointer">
              {isEn ? 'Close' : 'Tutup'}
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200">
            <span>{errorMsg}</span>
            {onClearError && (
              <button type="button" onClick={onClearError} className="underline cursor-pointer">
                {isEn ? 'Dismiss' : 'Tutup'}
              </button>
            )}
          </div>
        )}

        {/* Envious state banner */}
        {adv?.enviousBanner === 'ENTERED_LOVING' && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-100">
            <Heart className="w-4 h-4 text-emerald-300" />
            {isEn
              ? `You entered the LOVING state (Good Team). Loved player: ${adv.enviousLovedPlayerName ?? '-'}`
              : `Anda kini berada dalam Keadaan CINTA (Good Team). Insan disayangi: ${adv.enviousLovedPlayerName ?? '-'}`}
          </div>
        )}
        {adv?.enviousBanner === 'LOST_LOVE' && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-100">
            <Skull className="w-4 h-4 text-rose-300" />
            {isEn
              ? 'Your loved player died. You immediately reverted to ENVIOUS (Evil Team, 0/3 nights).'
              : 'Insan yang disayangi telah tiada. Anda kembali ke Keadaan IRI (Evil Team, 0/3 malam).'}
          </div>
        )}

        {/* Main grid */}
        <div className="grid lg:grid-cols-12 gap-4">
          {/* Left: My Role Card + Players */}
          <div className="lg:col-span-3 space-y-4">
            {roleMeta && (
              <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-b from-stone-900 to-stone-950 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-amber-400 font-bold">
                    {isEn ? 'Your Role' : 'Peranan Anda'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      snapshot.myAlive
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-950 text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {snapshot.myAlive ? (isEn ? 'ALIVE' : 'HIDUP') : isEn ? 'DEAD' : 'MATI'}
                  </span>
                </div>
                <div className="font-display text-xl font-bold text-amber-100">{roleMeta.name}</div>
                <div className="text-xs font-semibold text-violet-300">
                  {snapshot.myTeamLabel || roleMeta.teamLabel}
                </div>
                <p className="text-[11px] text-stone-400 leading-relaxed">{roleMeta.shortDesc}</p>

                {/* Private Advanced/Role status */}
                {adv && (
                  <div className="pt-2 border-t border-stone-800 space-y-1 text-[11px] text-stone-300">
                    {snapshot.myRole === 'DOKTOR' && (
                      <div>
                        {isEn ? 'Self-save:' : 'Rawat diri:'}{' '}
                        <strong className={adv.doctorSelfHealUsed ? 'text-rose-300' : 'text-emerald-300'}>
                          {adv.doctorSelfHealUsed ? (isEn ? 'Used' : 'Sudah guna') : isEn ? 'Available' : 'Tersedia'}
                        </strong>
                      </div>
                    )}
                    {snapshot.myRole === 'GUARDIAN' && adv.guardianLastTargetName && (
                      <div>
                        {isEn ? 'Last protected:' : 'Dilindungi sebelum:'}{' '}
                        <strong className="text-cyan-300">{adv.guardianLastTargetName}</strong>
                      </div>
                    )}
                    {snapshot.myRole === 'DEVIL' && adv.devilBondTargetName && (
                      <div>
                        Shadow Bond: <strong className="text-rose-300">{adv.devilBondTargetName}</strong>
                      </div>
                    )}
                    {snapshot.myRole === 'COPIER' && adv.copierTargetName && (
                      <div>
                        {isEn ? 'Copied target:' : 'Sasaran salinan:'}{' '}
                        <strong className="text-amber-300">{adv.copierTargetName}</strong>
                      </div>
                    )}
                    {snapshot.myRole === 'ENVIOUS' && adv.enviousState && (
                      <div>
                        {isEn ? 'State:' : 'Keadaan:'}{' '}
                        <strong className={adv.enviousState === 'LOVING' ? 'text-emerald-300' : 'text-rose-300'}>
                          {adv.enviousState} ({adv.enviousNightsSpent}/3)
                        </strong>
                      </div>
                    )}
                    {adv.thiefStolenFromName && (
                      <div>
                        {isEn ? 'Stolen from:' : 'Dicuri daripada:'}{' '}
                        <strong className="text-violet-300">{adv.thiefStolenFromName}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-stone-800 bg-stone-950/85 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-stone-300">
                <span>
                  {isEn ? 'Alive' : 'Hidup'} ({livingPlayers.length})
                </span>
                <span className="text-rose-400">
                  {isEn ? 'Dead' : 'Mati'} ({deadPlayers.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                {snapshot.players.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs border ${
                      p.alive
                        ? p.id === snapshot.myPlayerId
                          ? 'border-amber-500/40 bg-amber-950/25'
                          : 'border-stone-800 bg-stone-900/60'
                        : 'border-stone-900 bg-stone-950/70 opacity-60 line-through'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {p.isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                      <span className="truncate font-medium">{p.name}</span>
                    </div>
                    {isFinished && p.role ? (
                      <span className="text-[10px] font-bold text-violet-300 shrink-0">
                        {ALL_ROLES_INFO[p.role]?.name || p.role}
                      </span>
                    ) : !p.alive ? (
                      <Skull className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Center: Dynamic Action Board */}
          <div className="lg:col-span-5 space-y-4">
            {/* Result Card */}
            {isFinished && snapshot.result && (
              <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-b from-amber-950/40 via-stone-950 to-stone-950 p-6 space-y-4 text-center">
                <Trophy className="w-10 h-10 text-amber-300 mx-auto" />
                <div className="space-y-1">
                  <h2 className="font-display text-2xl md:text-3xl font-bold text-amber-100">
                    {snapshot.result.winnerTitle}
                  </h2>
                  <p className="text-sm text-stone-300">{snapshot.result.reason}</p>
                </div>

                <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-xl bg-stone-900/90 border border-stone-700 px-4 py-2.5 text-sm">
                  <span className={snapshot.result.userWon ? 'text-emerald-300 font-bold' : 'text-stone-400 font-semibold'}>
                    {snapshot.result.userWon ? (isEn ? 'VICTORY' : 'MENANG') : isEn ? 'DEFEAT' : 'KALAH'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                    <Star className="w-4 h-4 fill-amber-300" /> +{snapshot.result.starsEarned}
                  </span>
                  {snapshot.result.diamondsEarned > 0 && (
                    <span className="inline-flex items-center gap-1 text-cyan-300 font-bold">
                      <Diamond className="w-4 h-4" /> +{snapshot.result.diamondsEarned}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {snapshot.isHost ? (
                    <button
                      type="button"
                      onClick={onReturnLobby}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      {isEn ? 'Return to Lobby (Rematch)' : 'Kembali ke Lobi (Main Semula)'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onStayInRoom}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isEn ? 'Ready for Rematch' : 'Sedia Main Semula'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowArchiveModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600/30 border border-violet-400/50 text-violet-100 font-semibold text-xs cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    {isEn ? 'Open Full Archive' : 'Buka Arkib Penuh'}
                  </button>
                </div>
              </div>
            )}

            {/* Night Turn Tracker */}
            {isNight && snapshot.nightTurns.length > 0 && (
              <div className="rounded-2xl border border-violet-500/30 bg-stone-950/90 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <Sparkles className="w-4 h-4" />
                  {isEn ? 'Night Sequence' : 'Turutan Malam'}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {snapshot.nightTurns.map((t, idx) => (
                    <div
                      key={t.role}
                      className={`rounded-lg px-2.5 py-2 border text-[11px] ${
                        t.status === 'IN_PROGRESS'
                          ? 'border-amber-400/70 bg-amber-950/40 text-amber-100'
                          : t.status === 'COMPLETED'
                            ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                            : t.status === 'SKIPPED'
                              ? 'border-stone-800 bg-stone-950 text-stone-500 line-through'
                              : 'border-stone-800 bg-stone-900/50 text-stone-400'
                      }`}
                    >
                      <div className="font-bold truncate">
                        {idx + 1}. {isEn ? t.displayLabel : t.malayName}
                      </div>
                      <div className="text-[10px] opacity-80">
                        {t.statusLabel || t.status}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active Night Prompt */}
            {isNight && snapshot.nightPrompt && snapshot.nightPrompt.active && (
              <div className="rounded-2xl border border-amber-500/50 bg-stone-950 p-5 space-y-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-amber-200">
                    {snapshot.nightPrompt.title}
                  </h3>
                  <p className="text-xs text-stone-300 mt-1">{snapshot.nightPrompt.instruction}</p>
                  {snapshot.nightPrompt.note && (
                    <p className="text-[11px] text-amber-300/90 mt-1">{snapshot.nightPrompt.note}</p>
                  )}
                </div>

                {snapshot.nightPrompt.requiresPredictionTeam && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                      {isEn ? 'Predict Team' : 'Ramal Pasukan'}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['EVIL', 'NEUTRAL'] as const).map((teamOpt) => (
                        <button
                          key={teamOpt}
                          type="button"
                          onClick={() => setSeerPredictTeam(teamOpt)}
                          className={`py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                            seerPredictTeam === teamOpt
                              ? 'border-violet-400 bg-violet-600/30 text-violet-100'
                              : 'border-stone-800 bg-stone-900 text-stone-400'
                          }`}
                        >
                          {teamOpt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {snapshot.nightPrompt.validTargets.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {snapshot.nightPrompt.validTargets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTarget(t.id)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          selectedTarget === t.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                            : 'border-stone-800 bg-stone-900/80 text-stone-300 hover:border-stone-600'
                        }`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {snapshot.nightPrompt.validTargets.length > 0 && (
                    <button
                      type="button"
                      disabled={!selectedTarget}
                      onClick={() =>
                        onNightAction({
                          skip: false,
                          targetId: selectedTarget,
                          wantsPredict: snapshot.nightPrompt?.requiresPredictionTeam ? true : undefined,
                          predictedTeam: snapshot.nightPrompt?.requiresPredictionTeam ? seerPredictTeam : null,
                        })
                      }
                      className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-bold text-xs cursor-pointer"
                    >
                      {isEn ? 'Confirm Action' : 'Sahkan Tindakan'}
                    </button>
                  )}
                  {snapshot.nightPrompt.canSkip && (
                    <button
                      type="button"
                      onClick={() => onNightAction({ skip: true, targetId: null, wantsPredict: false })}
                      className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 font-semibold text-xs cursor-pointer"
                    >
                      {isEn ? 'Skip' : 'Langkau'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Judge Prompt */}
            {snapshot.phase === 'VOTING' && snapshot.judgePrompt && snapshot.judgePrompt.active && onJudgeAction && (
              <div className="rounded-2xl border border-violet-400/60 bg-violet-950/30 p-5 space-y-4">
                <div className="flex items-start gap-2.5">
                  <Gavel className="w-5 h-5 text-violet-300 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-lg font-bold text-violet-100">
                      {snapshot.judgePrompt.title}
                    </h3>
                    <p className="text-xs text-stone-300 mt-1">{snapshot.judgePrompt.instruction}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {snapshot.judgePrompt.validTargets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setJudgeTarget(t.id)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                        judgeTarget === t.id
                          ? 'border-violet-300 bg-violet-500/30 text-white'
                          : 'border-stone-800 bg-stone-900 text-stone-300'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!judgeTarget}
                    onClick={() =>
                      onJudgeAction({
                        action: snapshot.judgePrompt?.kind === 'TIEBREAK' ? 'TIEBREAK' : 'JUDGE',
                        targetId: judgeTarget,
                      })
                    }
                    className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    {snapshot.judgePrompt.kind === 'TIEBREAK'
                      ? isEn
                        ? 'Break Tie'
                        : 'Putuskan Seri'
                      : isEn
                        ? 'Execute Judgement'
                        : 'Hakimi Pemain'}
                  </button>
                  {snapshot.judgePrompt.kind === 'DECISION' && (
                    <button
                      type="button"
                      onClick={() => onJudgeAction({ action: 'DECLINE' })}
                      className="px-4 py-2.5 rounded-xl bg-stone-800 border border-stone-600 text-stone-200 font-semibold text-xs cursor-pointer"
                    >
                      {isEn ? 'Normal Vote' : 'Undian Biasa'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Voting Panel */}
            {snapshot.phase === 'VOTING' && !snapshot.judgePrompt && (
              <div className="rounded-2xl border border-amber-500/40 bg-stone-950/90 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-200">
                    <Vote className="w-4 h-4" />
                    {isEn ? 'Cast Your Vote' : 'Hantar Undian Anda'}
                  </div>
                  {snapshot.hasVotedThisRound && (
                    <span className="text-xs text-emerald-300 font-semibold">
                      {isEn ? 'Vote submitted' : 'Undian dihantar'}
                    </span>
                  )}
                </div>

                {snapshot.judgeStatusNote && (
                  <p className="text-xs text-violet-300">{snapshot.judgeStatusNote}</p>
                )}

                {snapshot.canVote && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {livingPlayers
                        .filter((p) => p.id !== snapshot.myPlayerId)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onVote(p.id)}
                            className="px-3 py-2.5 rounded-xl border border-stone-800 bg-stone-900 hover:border-amber-400 text-xs font-semibold text-stone-200 transition cursor-pointer"
                          >
                            {p.name}
                          </button>
                        ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onVote(SKIP_VOTE_ID)}
                      className="w-full py-2 rounded-xl border border-stone-700 bg-stone-900/60 hover:bg-stone-800 text-xs font-semibold text-stone-300 cursor-pointer"
                    >
                      {isEn ? 'Skip Vote' : 'Langkau Undian'}
                    </button>
                  </>
                )}

                {snapshot.voteTally.length > 0 && (
                  <div className="pt-3 border-t border-stone-800 space-y-1.5">
                    {snapshot.voteTally.map((vt) => (
                      <div key={vt.targetId} className="flex items-center justify-between text-xs text-stone-300">
                        <span>{vt.targetName}</span>
                        <span className="font-mono font-bold text-amber-300">{vt.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Morning Role Reports (role names only!) */}
            {snapshot.phase === 'MORNING_REPORT' && snapshot.lastMorningRoleReports.length > 0 && (
              <div className="rounded-2xl border border-amber-500/35 bg-stone-950/90 p-5 space-y-3">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-200">
                  <Sun className="w-4 h-4" />
                  {isEn ? `Morning ${snapshot.round} Role Report` : `Laporan Peranan Pagi ${snapshot.round}`}
                </div>
                <div className="space-y-2">
                  {snapshot.lastMorningRoleReports.map((rep) => (
                    <div
                      key={rep.role}
                      className="rounded-xl border border-stone-800 bg-stone-900/70 px-3 py-2 text-xs flex items-start justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-amber-200">
                          {isEn ? rep.displayLabel : rep.malayName}
                        </span>
                        <p className="text-stone-300 mt-0.5">{rep.summaryText}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-stone-950 border border-stone-700 text-stone-300 shrink-0">
                        {rep.statusLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Vote Outcome */}
            {snapshot.phase === 'VOTE_RESULT' && snapshot.voteOutcomeText && (
              <div className="rounded-2xl border border-amber-500/40 bg-stone-950/90 p-5 text-center space-y-2">
                <Shield className="w-6 h-6 text-amber-300 mx-auto" />
                <p className="text-sm font-semibold text-amber-100">{snapshot.voteOutcomeText}</p>
              </div>
            )}

            {/* Host Log */}
            <div className="rounded-2xl border border-stone-800 bg-stone-950/85 p-4 space-y-2.5 max-h-[260px] overflow-y-auto">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                {isEn ? 'Match Log' : 'Log Pengacara'}
              </div>
              {snapshot.hostLogs.map((l) => (
                <div key={l.id} className="text-xs border-l-2 border-stone-700 pl-2.5 py-0.5">
                  <span className="text-[10px] font-mono text-stone-500 mr-1.5">[{l.phaseLabel}]</span>
                  <span
                    className={
                      l.tone === 'gold'
                        ? 'text-amber-200'
                        : l.tone === 'danger'
                          ? 'text-rose-200'
                          : l.tone === 'violet'
                            ? 'text-violet-200'
                            : 'text-stone-300'
                    }
                  >
                    {l.text}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Dual-Channel Living/Dead Chat + Voice */}
          <div className="lg:col-span-4 space-y-3 flex flex-col">
            <OnlineVoiceBar
              lang={lang}
              mySeatId={snapshot.myPlayerId}
              permissions={snapshot.myVoicePermissions}
              participants={snapshot.voiceParticipants}
            />

            <div className="flex-1 min-h-[380px] max-h-[540px] rounded-2xl border border-stone-800 bg-stone-950/90 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-200">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  {isFinished
                    ? isEn
                      ? 'Lobby Chat'
                      : 'Sembang Lobi'
                    : isEn
                      ? 'Dual-Channel Chat'
                      : 'Sembang Dua Saluran'}
                </div>

                {!isFinished && !snapshot.myAlive && (
                  <div className="inline-flex rounded-lg bg-stone-900 border border-stone-800 p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setChatTab('DEAD')}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        chatTab === 'DEAD' ? 'bg-violet-600/40 text-violet-100' : 'text-stone-400'
                      }`}
                    >
                      {isEn ? 'DEAD (R/W)' : 'MATI'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatTab('LIVING')}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        chatTab === 'LIVING' ? 'bg-amber-600/30 text-amber-100' : 'text-stone-400'
                      }`}
                    >
                      {isEn ? 'LIVING (Read)' : 'HIDUP (Baca)'}
                    </button>
                  </div>
                )}
                {!isFinished && snapshot.myAlive && (
                  <span className="text-[10px] font-semibold text-emerald-300">
                    {isEn ? 'Living Only' : 'Hidup Sahaja'}
                  </span>
                )}
              </div>

              <div ref={chatRef} className="flex-1 overflow-y-auto space-y-2 pr-1">
                {visibleChatMessages.length === 0 ? (
                  <div className="text-center text-xs text-stone-500 py-8">
                    {isEn ? 'No messages yet.' : 'Belum ada mesej.'}
                  </div>
                ) : (
                  visibleChatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg px-3 py-2 text-xs border ${
                        m.channel === 'DEAD'
                          ? 'bg-violet-950/35 border-violet-500/30 text-violet-100'
                          : m.senderId === snapshot.myPlayerId
                            ? 'bg-amber-950/35 border-amber-500/35 text-stone-100'
                            : 'bg-stone-900 border-stone-800 text-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className={`text-[11px] font-bold ${m.channel === 'DEAD' ? 'text-violet-300' : 'text-amber-300'}`}>
                          {m.senderName}
                        </span>
                        {m.channel === 'DEAD' && (
                          <span className="text-[9px] uppercase tracking-wider text-violet-400">DEAD</span>
                        )}
                      </div>
                      <div className="break-words">{m.text}</div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleChatSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={280}
                  disabled={!canTypeInActiveChat}
                  placeholder={
                    user.moderation?.banned
                      ? isEn
                        ? 'Account muted'
                        : 'Akaun disekat'
                      : !snapshot.myAlive && chatTab === 'LIVING' && !isFinished
                        ? isEn
                          ? 'Read-only for dead players'
                          : 'Baca sahaja untuk pemain mati'
                        : isEn
                          ? `Message ${activeSendChannel.toLowerCase()} chat...`
                          : `Tulis mesej ${activeSendChannel === 'DEAD' ? 'mati' : 'hidup'}...`
                  }
                  className="flex-1 rounded-lg bg-stone-900 border border-stone-700 px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-amber-500 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!canTypeInActiveChat || !chatText.trim()}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-bold text-xs cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Report Archive Modal */}
      {showArchiveModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-stone-700 bg-[#0b0b12] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-lg font-bold text-amber-100">
                  {snapshot.reportArchiveLocked
                    ? isEn
                      ? 'Current Night Report (Archive Locked)'
                      : 'Laporan Malam Semasa (Arkib Dikunci)'
                    : isEn
                      ? 'Full Match Report Archive'
                      : 'Arkib Laporan Penuh'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowArchiveModal(false)}
                className="px-3 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs text-stone-200 cursor-pointer"
              >
                {isEn ? 'Close' : 'Tutup'}
              </button>
            </div>
            <GameReportArchive
              sections={snapshot.reportArchive}
              lang={lang}
              locked={snapshot.reportArchiveLocked}
            />
          </div>
        </div>
      )}
    </div>
  );
}
