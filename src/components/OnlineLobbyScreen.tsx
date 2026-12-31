import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  BOTS_ROOM_MAX_HUMANS,
  BOTS_ROOM_MIN_BOTS,
  BOTS_ROOM_MIN_HUMANS,
  ONLINE_MAX_PLAYERS,
  ONLINE_MIN_PLAYERS,
  type OnlineGameMode,
  type OnlineRoomCreateInput,
  type OnlineRoomSummary,
  type OnlineRoomType,
  type ServerInfoResponse,
} from '../shared/onlineTypes.ts';
import type { PublicUserProfile } from '../shared/types.ts';
import { api } from '../utils/api.ts';
import {
  copyTextSafely,
  getEffectiveServerOrigin,
  getServerBaseUrl,
  isUsingCustomServer,
  validateServerUrlForPage,
} from '../utils/serverConfig.ts';

interface OnlineLobbyScreenProps {
  user: PublicUserProfile;
  rooms: OnlineRoomSummary[];
  connected: boolean;
  serverInfo: ServerInfoResponse | null;
  wsServerId: string | null;
  busyAction?: boolean;
  onBack: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (input: OnlineRoomCreateInput) => void;
  onJoinRoom: (roomId: string) => void;
  onJoinByCode: (code: string) => void;
  onChangeServerUrl: (rawUrl: string) => void;
  onUserUpdate: (user: PublicUserProfile) => void;
  errorMsg: string | null;
  onClearError: () => void;
}

export function OnlineLobbyScreen({
  user,
  rooms,
  connected,
  serverInfo,
  wsServerId,
  busyAction = false,
  onBack,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onJoinByCode,
  onChangeServerUrl,
  onUserUpdate,
  errorMsg,
  onClearError,
}: OnlineLobbyScreenProps) {
  const [roomType, setRoomType] = useState<OnlineRoomType>('HUMANS_ONLY');
  const [gameMode, setGameMode] = useState<OnlineGameMode>('NORMAL');
  const [maxPlayers, setMaxPlayers] = useState<number>(6);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState('');
  const [appealText, setAppealText] = useState('');
  const [appealBusy, setAppealBusy] = useState(false);
  const [appealMsg, setAppealMsg] = useState<string | null>(null);
  const [appealErr, setAppealErr] = useState<string | null>(null);
  const [showLanPanel, setShowLanPanel] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getServerBaseUrl());
  const [serverUrlErr, setServerUrlErr] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const onRefreshRef = React.useRef(onRefreshRooms);
  useEffect(() => {
    onRefreshRef.current = onRefreshRooms;
  }, [onRefreshRooms]);

  // Auto-refresh Public Rooms every 5 seconds while in the Online Lobby
  useEffect(() => {
    const timer = window.setInterval(() => {
      onRefreshRef.current();
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const isBanned = Boolean(user.moderation?.banned);
  const warnings = user.moderation?.warnings ?? 0;
  const hasPendingAppeal = Boolean(user.moderation?.appeals?.some((a) => a.status === 'PENDING'));
  const activeServerId = wsServerId ?? serverInfo?.serverId ?? null;
  const activeOrigin = getEffectiveServerOrigin();
  const customServerActive = isUsingCustomServer();
  const normalizedJoinCode = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  const handleCopyLanUrl = async (url: string) => {
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl((curr) => (curr === url ? null : curr)), 1800);
    }
  };

  const handleApplyServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setServerUrlErr(null);
    const check = validateServerUrlForPage(
      serverUrlInput,
      window.location.protocol,
      window.location.origin,
    );
    if (!check.ok) {
      setServerUrlErr(check.error);
      return;
    }
    onChangeServerUrl(check.normalized);
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppealBusy(true);
    setAppealErr(null);
    setAppealMsg(null);
    try {
      const res = await api.submitModerationAppeal(appealText);
      onUserUpdate(res.user);
      setAppealMsg(res.message);
      setAppealText('');
    } catch (err) {
      setAppealErr(err instanceof Error ? err.message : 'Gagal menghantar rayuan.');
    } finally {
      setAppealBusy(false);
    }
  };

  const maxHumansInBotsRoom = Math.min(
    BOTS_ROOM_MAX_HUMANS,
    Math.max(BOTS_ROOM_MIN_HUMANS, maxPlayers - BOTS_ROOM_MIN_BOTS),
  );

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-10 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-zinc-900/80 border border-zinc-700/70 text-zinc-200 hover:border-amber-500/50 hover:text-amber-300 transition cursor-pointer text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-wider text-zinc-100">
              ONLINE MULTIPLAYER
            </h1>
            <p className="text-xs text-zinc-400">
              Basic Roles · WebSocket Langsung · Ganjaran Menang: <span className="text-amber-300 font-semibold">+10 Star</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {warnings > 0 && !isBanned && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-950/60 border border-amber-500/50 text-amber-200 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              WARNING {warnings}/3
            </div>
          )}
          {activeServerId && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900/90 border border-zinc-700/80 text-zinc-300 text-[11px] font-mono"
              title="Semua pemain mesti mempunyai Server ID yang sama untuk melihat bilik yang sama."
            >
              <Server className="w-3.5 h-3.5 text-amber-400" />
              ID: {activeServerId}
            </div>
          )}
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
              connected
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/50 border-red-500/40 text-red-300'
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {connected ? 'Bersambung' : 'Menyambung...'}
          </div>
        </div>
      </div>

      {/* Collapsible Server & LAN Settings */}
      <div className="mb-5 rounded-xl border border-zinc-800 bg-zinc-950/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLanPanel((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-900/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5 text-xs text-zinc-200 flex-wrap">
            <Server className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-bold uppercase tracking-wider">Pelayan &amp; Mod LAN (Wi-Fi / Hotspot)</span>
            <span className="text-zinc-500">·</span>
            <span className="font-mono text-[11px] text-amber-300/90 truncate max-w-[260px] sm:max-w-none">
              {activeOrigin}
            </span>
            {customServerActive && (
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-violet-950/60 border border-violet-500/50 text-violet-200">
                Tersuai
              </span>
            )}
          </div>
          {showLanPanel ? (
            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {showLanPanel && (
          <div className="px-4 pb-4 pt-2 border-t border-zinc-800/80 space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Alamat LAN Pelayan Ini
                </div>
                <p className="text-zinc-400 leading-relaxed">
                  Pastikan semua peranti (Wi-Fi / Hotspot sama) menyambung ke alamat IP pelayan dan melihat <span className="text-amber-300 font-semibold">Server ID</span> yang sama.
                </p>
                {serverInfo && serverInfo.lanUrls.length > 0 ? (
                  <div className="space-y-1.5">
                    {serverInfo.lanUrls.map((url) => (
                      <div
                        key={url}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700/80"
                      >
                        <span className="font-mono text-amber-200 truncate">{url}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyLanUrl(url)}
                          className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-bold uppercase text-zinc-200 hover:border-amber-500/60 cursor-pointer shrink-0"
                        >
                          {copiedUrl === url ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedUrl === url ? 'Disalin' : 'Salin'}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-lg bg-zinc-900/70 border border-zinc-800 text-zinc-400">
                    Tiada alamat IPv4 LAN dikesan pada mesin pelayan ini.
                  </div>
                )}
              </div>

              <form onSubmit={handleApplyServerUrl} className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Sambung ke URL / IP Pelayan Lain
                </label>
                <p className="text-zinc-400 leading-relaxed">
                  Tukar jika hos menjalankan pelayan pada IP LAN lain (cth: <span className="font-mono text-zinc-300">http://192.168.1.10:3000</span>). Anda perlu Log In semula pada pelayan baharu.
                </p>
                <input
                  type="text"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder="Kosongkan untuk pelayan lalai (asal)"
                  className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 font-mono text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
                {serverUrlErr && <p className="text-[11px] text-red-300">{serverUrlErr}</p>}
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-[11px] uppercase tracking-wider cursor-pointer"
                  >
                    Simpan &amp; Sambung
                  </button>
                  {customServerActive && (
                    <button
                      type="button"
                      onClick={() => {
                        setServerUrlInput('');
                        setServerUrlErr(null);
                        onChangeServerUrl('');
                      }}
                      className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 hover:border-amber-500/50 font-bold text-[11px] uppercase tracking-wider cursor-pointer"
                    >
                      Reset Lalai
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Ban & Appeal Panel */}
      {isBanned && (
        <div className="mb-6 rounded-xl border border-red-500/60 bg-red-950/40 p-5 shadow-lg">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h2 className="text-base font-bold text-red-200 tracking-wide">
                AKAUN DISEKAT (WARNING 3/3)
              </h2>
              <p className="text-sm text-red-100/90 mt-1">
                {user.moderation.banReason || 'Akaun anda disekat daripada ciri Online Mode kerana pelanggaran berulang peraturan chat.'}
              </p>
              {hasPendingAppeal ? (
                <p className="mt-3 text-xs text-amber-200 bg-amber-950/40 border border-amber-500/40 rounded-lg px-3 py-2">
                  Rayuan semakan anda telah direkodkan dan sedang menunggu penelitian pentadbir.
                </p>
              ) : (
                <form onSubmit={handleSubmitAppeal} className="mt-4 space-y-2">
                  <label className="block text-xs text-zinc-300 font-medium">
                    Hantar Rayuan Semakan Akaun (min. 10 aksara)
                  </label>
                  <textarea
                    value={appealText}
                    onChange={(e) => setAppealText(e.target.value)}
                    rows={2}
                    maxLength={400}
                    placeholder="Terangkan sebab rayuan anda dengan sopan..."
                    className="w-full rounded-lg bg-zinc-950/80 border border-zinc-700 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                  {appealErr && <p className="text-xs text-red-300">{appealErr}</p>}
                  {appealMsg && <p className="text-xs text-emerald-300">{appealMsg}</p>}
                  <button
                    type="submit"
                    disabled={appealBusy || appealText.trim().length < 10}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    {appealBusy ? 'Menghantar...' : 'Hantar Rayuan'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMsg && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={onClearError}
            className="text-xs font-bold uppercase tracking-wider text-red-300 hover:text-white cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Create Room */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-5 shadow-xl">
            <h2 className="text-sm font-bold tracking-widest uppercase text-amber-300 flex items-center gap-2 mb-4">
              <Plus className="w-4 h-4" />
              CIPTA BILIK BAHARU
            </h2>

            {/* Room Type */}
            <div className="grid grid-cols-2 gap-2.5 mb-4">
              <button
                type="button"
                onClick={() => setRoomType('HUMANS_ONLY')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                  roomType === 'HUMANS_ONLY'
                    ? 'border-amber-500/80 bg-amber-500/15 text-amber-100'
                    : 'border-zinc-700/70 bg-zinc-900/60 text-zinc-400 hover:border-zinc-500'
                }`}
              >
                <Users className="w-4 h-4 mb-1.5 text-amber-300" />
                <div className="text-xs font-bold uppercase">Manusia Sahaja</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">6–12 pemain sebenar</div>
              </button>
              <button
                type="button"
                onClick={() => setRoomType('HUMANS_AND_BOTS')}
                className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                  roomType === 'HUMANS_AND_BOTS'
                    ? 'border-violet-400/80 bg-violet-500/15 text-violet-100'
                    : 'border-zinc-700/70 bg-zinc-900/60 text-zinc-400 hover:border-zinc-500'
                }`}
              >
                <Bot className="w-4 h-4 mb-1.5 text-violet-300" />
                <div className="text-xs font-bold uppercase">Manusia + Bot</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">2–8 manusia, min 4 bot</div>
              </button>
            </div>

            {/* Game Mode */}
            <div className="mb-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Mod Permainan
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setGameMode('NORMAL')}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    gameMode === 'NORMAL'
                      ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200'
                      : 'border-zinc-700/70 bg-zinc-900/60 text-zinc-400 hover:border-zinc-500'
                  }`}
                >
                  NORMAL (1 Killer)
                </button>
                <button
                  type="button"
                  onClick={() => setGameMode('CRAZY')}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    gameMode === 'CRAZY'
                      ? 'border-red-500/80 bg-red-950/60 text-red-200'
                      : 'border-zinc-700/70 bg-zinc-900/60 text-zinc-400 hover:border-zinc-500'
                  }`}
                >
                  CRAZY (2 Killers)
                </button>
              </div>
              {gameMode === 'CRAZY' && (
                <p className="mt-1.5 text-[11px] text-red-300/90">
                  Good Team mesti menyingkirkan kedua-dua Pembunuh untuk menang!
                </p>
              )}
            </div>

            {/* Total Players */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Jumlah Pemain
                </label>
                <span className="text-sm font-bold text-amber-300">{maxPlayers} Pemain</span>
              </div>
              <input
                type="range"
                min={ONLINE_MIN_PLAYERS}
                max={ONLINE_MAX_PLAYERS}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              {roomType === 'HUMANS_AND_BOTS' && (
                <p className="mt-1 text-[11px] text-violet-200/90">
                  Maksimum <span className="font-bold">{maxHumansInBotsRoom}</span> manusia dibenarkan supaya baki minimum <span className="font-bold">{BOTS_ROOM_MIN_BOTS} bot</span> kekal terjamin. (Formula: bot = jumlah − manusia)
                </p>
              )}
            </div>

            {/* Visibility */}
            <div className="flex items-center justify-between mb-5 rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs text-zinc-300">
                {isPublic ? (
                  <Globe className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-400" />
                )}
                <span>{isPublic ? 'Bilik Awam (papar dalam senarai)' : 'Bilik Persendirian (kod sahaja)'}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPublic((v) => !v)}
                className="text-[11px] font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                Tukar
              </button>
            </div>

            <button
              type="button"
              disabled={busyAction || isBanned}
              onClick={() => onCreateRoom({ roomType, gameMode, maxPlayers, isPublic })}
              className="w-full py-3 rounded-lg bg-gradient-to-r from-red-700 via-red-600 to-amber-600 hover:from-red-600 hover:to-amber-500 disabled:opacity-40 text-white font-bold text-sm tracking-widest uppercase shadow-lg transition cursor-pointer"
            >
              {busyAction
                ? 'MEMPROSES...'
                : roomType === 'HUMANS_AND_BOTS'
                ? 'CREATE ROOM FOR HUMANS AND BOTS'
                : 'CREATE ROOM'}
            </button>
          </div>

          {/* Join Using Code */}
          <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-5 shadow-xl">
            <h2 className="text-sm font-bold tracking-widest uppercase text-zinc-200 flex items-center gap-2 mb-3">
              <KeyRound className="w-4 h-4 text-amber-300" />
              JOIN USING CODE
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (normalizedJoinCode.length === 6) {
                  onJoinByCode(normalizedJoinCode);
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9\s\-_]/g, '').slice(0, 10))
                }
                placeholder="Cth: W4R9K2 atau W4R-9K2"
                className="flex-1 rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2.5 text-sm font-mono tracking-widest text-zinc-100 uppercase focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={busyAction || isBanned || normalizedJoinCode.length !== 6}
                className="px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-zinc-950 font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                {busyAction ? '...' : 'Sertai'}
              </button>
            </form>
          </div>
        </div>

        {/* Right: Public Rooms Browser */}
        <div className="lg:col-span-7 rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-5 shadow-xl flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold tracking-widest uppercase text-zinc-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              PUBLIC ROOMS ({rooms.length})
            </h2>
            <button
              type="button"
              onClick={onRefreshRooms}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 hover:border-amber-500/50 hover:text-amber-300 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Muat Semula
            </button>
          </div>

          {rooms.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-14 text-center border border-dashed border-zinc-800 rounded-xl">
              <Users className="w-10 h-10 text-zinc-600 mb-3" />
              <p className="text-sm font-semibold text-zinc-300">Tiada bilik awam buat masa ini</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                Cipta bilik baharu dan kongsi kod bilik kepada rakan anda untuk bermain bersama secara langsung.
              </p>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[480px] pr-1">
              {rooms.map((room) => {
                const isWaiting = room.status === 'WAITING';
                const isFull = Boolean(room.isFull);
                const canJoin = room.joinable !== undefined ? room.joinable : isWaiting && !isFull;
                const botSlotsNote =
                  room.roomType === 'HUMANS_AND_BOTS'
                    ? ` · Manusia + Bot`
                    : '';
                const badgeText = !isWaiting ? 'IN GAME' : isFull ? 'PENUH' : 'WAITING';
                const buttonLabel = !isWaiting
                  ? 'Sedang Main'
                  : isFull
                  ? 'Penuh'
                  : 'Sertai';
                return (
                  <div
                    key={room.roomId}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-zinc-800 bg-zinc-900/70 hover:border-zinc-600 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-amber-300 text-sm tracking-widest">
                          {room.code}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            room.gameMode === 'CRAZY'
                              ? 'border-red-500/50 bg-red-950/60 text-red-200'
                              : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                          }`}
                        >
                          {room.gameMode}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            canJoin
                              ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                              : isFull && isWaiting
                              ? 'border-red-500/50 bg-red-950/50 text-red-200'
                              : 'border-zinc-600 bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {badgeText}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-400 mt-1.5">
                        Hos: <span className="text-zinc-200 font-semibold">{room.hostName}</span> ·{' '}
                        <span className="text-zinc-200 font-semibold">
                          {room.humanCount}/{room.maxAllowedHumans ?? room.maxPlayers}
                        </span>{' '}
                        {room.roomType === 'HUMANS_AND_BOTS' ? `manusia (jumlah ${room.maxPlayers})` : 'pemain'}
                        {botSlotsNote}
                      </div>
                      {!canJoin && room.joinBlockedReason && (
                        <div className="text-[11px] text-amber-300/80 mt-1">
                          {room.joinBlockedReason}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!canJoin || busyAction || isBanned}
                      onClick={() => onJoinRoom(room.roomId)}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold text-xs uppercase tracking-wider cursor-pointer transition"
                    >
                      {buttonLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
