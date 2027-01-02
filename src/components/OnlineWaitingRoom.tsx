import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Send,
  Server,
  ShieldAlert,
  User,
  Users,
} from 'lucide-react';
import {
  ONLINE_ADV_MAX_PLAYERS,
  ONLINE_MAX_PLAYERS,
  ONLINE_MIN_PLAYERS,
  getOnlineAdvancedMinPlayers,
  type OnlineGameMode,
  type OnlineRoomSnapshot,
} from '../shared/onlineTypes.ts';
import {
  ADVANCED_ROLES_INFO,
  type AdvancedRoleId,
  type LanguageCode,
  type PublicUserProfile,
} from '../shared/types.ts';
import { copyTextSafely } from '../utils/serverConfig.ts';
import { OnlineVoiceBar } from './OnlineVoiceBar.tsx';

interface OnlineWaitingRoomProps {
  user: PublicUserProfile;
  snapshot: OnlineRoomSnapshot;
  lang?: LanguageCode;
  serverId?: string | null;
  warningBanner: { label: string; reason: string; banned: boolean } | null;
  onDismissWarning: () => void;
  errorMsg?: string | null;
  onClearError?: () => void;
  onLeave: () => void;
  onStartGame: () => void;
  onUpdateSettings: (s: {
    gameMode?: OnlineGameMode;
    maxPlayers?: number;
    isPublic?: boolean;
    selectedAdvancedRoles?: AdvancedRoleId[];
  }) => void;
  onSendChat: (text: string) => void;
}

export function OnlineWaitingRoom({
  user,
  snapshot,
  lang = 'ms',
  serverId,
  warningBanner,
  onDismissWarning,
  errorMsg,
  onClearError,
  onLeave,
  onStartGame,
  onUpdateSettings,
  onSendChat,
}: OnlineWaitingRoomProps) {
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 120) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [snapshot.chatMessages.length]);

  const handleCopyCode = async () => {
    const ok = await copyTextSafely(snapshot.code);
    setCopied(ok);
    if (ok) {
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-10 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 rounded-xl border border-zinc-700/70 bg-zinc-950/90 p-4 sm:p-5 shadow-xl">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
              KOD BILIK
            </span>
            <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.2em] text-amber-300">
              {snapshot.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-amber-500/40 text-amber-200 hover:bg-amber-500/15 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Disalin!' : 'COPY ROOM CODE'}
            </button>
          </div>
          <div className="mt-2 flex items-center gap-3 flex-wrap text-xs text-zinc-300">
            <span className="font-bold text-zinc-100">
              {snapshot.humanCount} / {snapshot.maxPlayers} PLAYERS
            </span>
            <span className="text-zinc-600">•</span>
            <span
              className={`font-bold uppercase ${
                snapshot.gameMode === 'ADVANCED' ? 'text-violet-300' : 'text-emerald-300'
              }`}
            >
              {snapshot.gameMode === 'ADVANCED'
                ? lang === 'en'
                  ? `ADVANCED (${6 + snapshot.selectedAdvancedRoles.length} Roles)`
                  : `LANJUTAN (${6 + snapshot.selectedAdvancedRoles.length} Peranan)`
                : lang === 'en'
                  ? 'BASIC (6 Roles)'
                  : 'ASAS (6 Peranan)'}
            </span>
            <span className="text-zinc-600">•</span>
            <span className="text-violet-300 font-semibold">
              {snapshot.roomType === 'HUMANS_AND_BOTS'
                ? `Manusia + Bot (${snapshot.plannedBotCount} bot)`
                : 'Manusia Sahaja'}
            </span>
            {serverId && (
              <>
                <span className="text-zinc-600">•</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
                  <Server className="w-3 h-3 text-amber-400" />
                  Server ID: {serverId}
                </span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onLeave}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 border border-red-500/40 text-red-200 hover:bg-red-950/60 text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Keluar Bilik
        </button>
      </div>

      {/* Warning banner */}
      {warningBanner && (
        <div
          className={`mb-5 rounded-xl border p-4 flex items-center justify-between gap-3 ${
            warningBanner.banned
              ? 'border-red-500/70 bg-red-950/60 text-red-100'
              : 'border-amber-500/70 bg-amber-950/50 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm">
            {warningBanner.banned ? (
              <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <span>
              <strong className="uppercase">{warningBanner.label}:</strong> {warningBanner.reason}
              {warningBanner.banned && ' Akaun anda kini disekat daripada chat.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissWarning}
            className="text-xs font-bold uppercase tracking-wider hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-500/60 bg-red-950/60 p-4 flex items-center justify-between gap-3 text-sm text-red-100"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="text-xs font-bold uppercase tracking-wider hover:underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Players & Host Controls */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-5 shadow-xl">
            <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-200 flex items-center gap-2 mb-4">
              <Users className="w-4 h-4 text-amber-300" />
              Senarai Pemain ({snapshot.humanCount} Manusia
              {snapshot.roomType === 'HUMANS_AND_BOTS' ? ` + ${snapshot.plannedBotCount} Bot` : ''})
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {snapshot.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 p-3 rounded-lg border ${
                    p.id === snapshot.myPlayerId
                      ? 'border-amber-500/60 bg-amber-500/10'
                      : 'border-zinc-800 bg-zinc-900/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        p.isHost
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                          : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                      }`}
                    >
                      {p.isHost ? <Crown className="w-4 h-4" /> : <User className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-100 truncate">
                        {p.name} {p.id === snapshot.myPlayerId && <span className="text-amber-300 text-xs">(Anda)</span>}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {p.isHost ? 'HOST · HUMAN' : 'HUMAN'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      p.connected ? 'bg-emerald-400' : 'bg-red-500'
                    }`}
                    title={p.connected ? 'Dalam talian' : 'Terputus'}
                  />
                </div>
              ))}

              {/* Preview planned BOT slots for Humans & Bots rooms */}
              {snapshot.roomType === 'HUMANS_AND_BOTS' &&
                Array.from({ length: snapshot.plannedBotCount }).map((_, idx) => (
                  <div
                    key={`planned_bot_${idx}`}
                    className="flex items-center gap-2.5 p-3 rounded-lg border border-dashed border-violet-500/40 bg-violet-950/20"
                  >
                    <div className="w-8 h-8 rounded-full flex items-center justify-center bg-violet-900/40 text-violet-300 border border-violet-500/40">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-violet-200">Slot Bot #{idx + 1}</div>
                      <div className="text-[11px] text-violet-400">BOT (Tiada akses chat)</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Host Controls */}
          <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-5 shadow-xl">
            {snapshot.isHost ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      {lang === 'en' ? 'Mode:' : 'Mod:'}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-lg border text-xs font-bold ${
                        snapshot.gameMode === 'ADVANCED'
                          ? 'border-violet-500/50 bg-violet-950/50 text-violet-200'
                          : 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                      }`}
                    >
                      {snapshot.gameMode}
                    </span>
                    {snapshot.gameMode === 'ADVANCED' && snapshot.selectedAdvancedRoles.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {snapshot.selectedAdvancedRoles.map((rid) => (
                          <span
                            key={rid}
                            className="px-2 py-0.5 rounded bg-zinc-900 border border-violet-500/30 text-[10px] text-violet-200"
                          >
                            {ADVANCED_ROLES_INFO[rid]?.name || rid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">Slot:</span>
                    <button
                      type="button"
                      disabled={
                        snapshot.maxPlayers <=
                        Math.max(
                          snapshot.gameMode === 'ADVANCED'
                            ? getOnlineAdvancedMinPlayers(snapshot.selectedAdvancedRoles)
                            : ONLINE_MIN_PLAYERS,
                          snapshot.humanCount,
                        )
                      }
                      onClick={() => onUpdateSettings({ maxPlayers: snapshot.maxPlayers - 1 })}
                      className="w-7 h-7 rounded bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      −
                    </button>
                    <span className="text-sm font-bold text-amber-300 w-6 text-center">
                      {snapshot.maxPlayers}
                    </span>
                    <button
                      type="button"
                      disabled={
                        snapshot.maxPlayers >=
                        (snapshot.gameMode === 'ADVANCED' ? ONLINE_ADV_MAX_PLAYERS : ONLINE_MAX_PLAYERS)
                      }
                      onClick={() => onUpdateSettings({ maxPlayers: snapshot.maxPlayers + 1 })}
                      className="w-7 h-7 rounded bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {snapshot.startBlockedReason && (
                  <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-500/40 rounded-lg px-3 py-2">
                    {snapshot.startBlockedReason}
                  </p>
                )}

                <button
                  type="button"
                  disabled={!snapshot.canStart}
                  onClick={onStartGame}
                  className="w-full py-3.5 rounded-lg bg-gradient-to-r from-red-700 via-red-600 to-amber-600 hover:from-red-600 hover:to-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  MULA PERMAINAN
                </button>
              </div>
            ) : (
              <div className="text-center py-3">
                <p className="text-sm font-semibold text-zinc-200">
                  Menunggu Hos memulakan permainan...
                </p>
                {snapshot.startBlockedReason && (
                  <p className="text-xs text-zinc-400 mt-1">{snapshot.startBlockedReason}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Lobby Chat */}
        <div className="lg:col-span-5 rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-4 shadow-xl flex flex-col h-[500px]">
          <div className="pb-3 mb-3 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-widest text-amber-300">
              LOBBY CHAT
            </h2>
            <span className="text-[10px] font-semibold text-zinc-400">
              {lang === 'en' ? 'Humans Only · Moderated' : 'Manusia Sahaja · Moderasi Aktif'}
            </span>
          </div>

          <div className="mb-3">
            <OnlineVoiceBar
              lang={lang}
              mySeatId={snapshot.myPlayerId}
              permissions={snapshot.myVoicePermissions}
              participants={snapshot.voiceParticipants}
            />
          </div>

          <div ref={chatContainerRef} className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {snapshot.chatMessages.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  m.isSystem
                    ? 'bg-zinc-900/60 border border-zinc-800 text-amber-200/90 italic'
                    : m.senderId === snapshot.myPlayerId
                    ? 'bg-amber-950/40 border border-amber-500/40 text-zinc-100'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200'
                }`}
              >
                {!m.isSystem && (
                  <div className="text-[11px] font-bold text-amber-300 mb-0.5">{m.senderName}</div>
                )}
                <div className="break-words">{m.text}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend} className="mt-3 flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={240}
              disabled={!snapshot.canSendChat || user.moderation?.banned}
              placeholder={
                user.moderation?.banned
                  ? 'Akaun disekat daripada chat'
                  : 'Tulis mesej di lobi...'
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
