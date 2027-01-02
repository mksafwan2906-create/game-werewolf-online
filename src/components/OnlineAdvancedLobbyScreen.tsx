import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { ALL_ADVANCED_ROLE_IDS } from '../shared/economy.ts';
import {
  ONLINE_ADV_MAX_PLAYERS,
  getOnlineAdvancedMinPlayers,
  type OnlineRoomSummary,
  type OnlineRoomType,
} from '../shared/onlineTypes.ts';
import {
  ADVANCED_ROLES_INFO,
  type AdvancedRoleId,
  type LanguageCode,
  type PublicUserProfile,
} from '../shared/types.ts';

interface OnlineAdvancedLobbyScreenProps {
  lang: LanguageCode;
  user: PublicUserProfile;
  rooms: OnlineRoomSummary[];
  connected: boolean;
  error: string | null;
  onRefresh: () => void;
  onCreateRoom: (input: {
    roomType: OnlineRoomType;
    gameMode: 'ADVANCED';
    maxPlayers: number;
    isPublic: boolean;
    selectedAdvancedRoles: AdvancedRoleId[];
  }) => void;
  onJoinRoom: (roomId: string) => void;
  onJoinByCode: (code: string) => void;
  onBack: () => void;
}

export const OnlineAdvancedLobbyScreen: React.FC<OnlineAdvancedLobbyScreenProps> = ({
  lang,
  user,
  rooms,
  connected,
  error,
  onRefresh,
  onCreateRoom,
  onJoinRoom,
  onJoinByCode,
  onBack,
}) => {
  const isEn = lang === 'en';
  const [tab, setTab] = useState<'JOIN' | 'CREATE'>('JOIN');
  const [joinCode, setJoinCode] = useState('');
  const [roomType, setRoomType] = useState<OnlineRoomType>('HUMANS_AND_BOTS');
  const [isPublic, setIsPublic] = useState(true);
  const [selectedRoles, setSelectedRoles] = useState<AdvancedRoleId[]>(() => {
    const owned = ALL_ADVANCED_ROLE_IDS.filter((r) => user.advancedRoleCharacters?.[r]?.unlocked);
    return owned.length > 0 ? [owned[0]] : [];
  });

  const minPlayers = useMemo(() => getOnlineAdvancedMinPlayers(selectedRoles), [selectedRoles]);
  const [maxPlayers, setMaxPlayers] = useState<number>(() => Math.max(7, minPlayers));

  const clampedMaxPlayers = Math.max(minPlayers, Math.min(ONLINE_ADV_MAX_PLAYERS, maxPlayers));

  const advancedRooms = useMemo(
    () => rooms.filter((r) => r.gameMode === 'ADVANCED'),
    [rooms],
  );

  const ownedSet = useMemo(() => {
    const set = new Set<AdvancedRoleId>();
    for (const r of ALL_ADVANCED_ROLE_IDS) {
      if (user.advancedRoleCharacters?.[r]?.unlocked) set.add(r);
    }
    return set;
  }, [user.advancedRoleCharacters]);

  const toggleRole = (roleId: AdvancedRoleId) => {
    if (!ownedSet.has(roleId)) return;
    setSelectedRoles((prev) => {
      const next = prev.includes(roleId)
        ? prev.filter((x) => x !== roleId)
        : [...prev, roleId];
      const nextMin = getOnlineAdvancedMinPlayers(next);
      setMaxPlayers((cur) => Math.max(nextMin, Math.min(ONLINE_ADV_MAX_PLAYERS, cur)));
      return next;
    });
  };

  const handleCreate = () => {
    onCreateRoom({
      roomType,
      gameMode: 'ADVANCED',
      maxPlayers: clampedMaxPlayers,
      isPublic,
      selectedAdvancedRoles: selectedRoles,
    });
  };

  const handleJoinCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    onJoinByCode(joinCode.trim().toUpperCase());
  };

  return (
    <div className="min-h-screen bg-[#07070c] text-stone-100 px-4 py-6 md:py-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-stone-900 border border-stone-800 hover:border-violet-400/50 text-stone-300 text-sm transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {isEn ? 'Online Modes' : 'Mod Online'}
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}
            />
            <span className="text-xs text-stone-400">
              {connected ? (isEn ? 'Live Sync' : 'Langsung') : isEn ? 'Connecting' : 'Menyambung'}
            </span>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-800/90 pb-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-violet-300 font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              {isEn ? 'Online · Advanced Roles' : 'Online · Peranan Lanjutan'}
            </div>
            <h1 className="font-display text-2xl md:text-4xl font-semibold text-amber-100">
              {isEn ? 'Advanced Multiplayer Rooms' : 'Bilik Berbilang Pemain Lanjutan'}
            </h1>
            <p className="text-xs md:text-sm text-stone-400">
              {isEn
                ? 'Creators can only include Advanced roles they own. Joiners never need to own the room’s roles.'
                : 'Pencipta hanya boleh memilih peranan Lanjutan yang dimiliki. Peserta tidak perlu memiliki kad tersebut untuk menyertai.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-stone-900/90 border border-stone-800 p-1">
            <button
              type="button"
              onClick={() => setTab('JOIN')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === 'JOIN'
                  ? 'bg-violet-600/30 text-violet-100 border border-violet-400/40'
                  : 'text-stone-400 hover:text-stone-200 border border-transparent'
              }`}
            >
              {isEn ? 'JOIN ROOM' : 'SERTAI BILIK'}
            </button>
            <button
              type="button"
              onClick={() => setTab('CREATE')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === 'CREATE'
                  ? 'bg-amber-500/20 text-amber-100 border border-amber-400/40'
                  : 'text-stone-400 hover:text-stone-200 border border-transparent'
              }`}
            >
              {isEn ? 'CREATE ROOM' : 'CIPTA BILIK'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {tab === 'JOIN' ? (
          <div className="space-y-5">
            <form
              onSubmit={handleJoinCodeSubmit}
              className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-stone-800 bg-stone-950/75 p-4"
            >
              <div className="flex-1 flex items-center gap-2 rounded-xl bg-stone-900 border border-stone-800 px-3">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                  placeholder={isEn ? 'Enter 6-character Room Code' : 'Masukkan Kod Bilik 6 aksara'}
                  className="w-full bg-transparent py-2.5 text-sm tracking-widest uppercase outline-none placeholder:normal-case placeholder:tracking-normal text-stone-100"
                />
              </div>
              <button
                type="submit"
                disabled={joinCode.trim().length < 4}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-semibold text-sm transition cursor-pointer"
              >
                {isEn ? 'Join by Code' : 'Sertai Kod'}
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 border border-stone-700 hover:border-stone-500 text-stone-200 text-sm transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {isEn ? 'Refresh' : 'Muat Semula'}
              </button>
            </form>

            {advancedRooms.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-800 bg-stone-950/50 py-14 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-violet-400/70 mx-auto" />
                <p className="text-stone-300 font-medium">
                  {isEn ? 'No public Advanced rooms yet.' : 'Belum ada bilik Lanjutan awam lagi.'}
                </p>
                <button
                  type="button"
                  onClick={() => setTab('CREATE')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600/25 border border-violet-400/40 text-violet-100 text-sm hover:bg-violet-600/35 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {isEn ? 'Create the first room' : 'Cipta bilik pertama'}
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {advancedRooms.map((r) => (
                  <div
                    key={r.roomId}
                    className="rounded-2xl border border-stone-800 hover:border-violet-400/50 bg-stone-950/85 p-5 flex flex-col justify-between gap-4 transition"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-lg font-bold tracking-widest text-amber-300">
                            {r.code}
                          </div>
                          <div className="text-xs text-stone-400">
                            {isEn ? 'Creator' : 'Pencipta'}: <span className="text-stone-200">{r.creatorName || r.hostName}</span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-violet-950/80 border border-violet-500/40 text-violet-200">
                          {r.roomType === 'HUMANS_AND_BOTS' ? (
                            <>
                              <Bot className="w-3 h-3" /> {isEn ? 'Humans + Bots' : 'Manusia + Bot'}
                            </>
                          ) : (
                            <>
                              <Users className="w-3 h-3" /> {isEn ? 'Humans Only' : 'Manusia Sahaja'}
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {r.selectedAdvancedRoles.length === 0 ? (
                          <span className="text-xs text-stone-500">
                            {isEn ? '6 Basic Roles only' : '6 Peranan Asas sahaja'}
                          </span>
                        ) : (
                          r.selectedAdvancedRoles.map((roleId) => (
                            <span
                              key={roleId}
                              className="px-2 py-0.5 rounded bg-stone-900 border border-violet-500/30 text-[11px] text-violet-200"
                            >
                              {ADVANCED_ROLES_INFO[roleId]?.name || roleId}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-stone-800/80">
                      <div className="text-xs text-stone-400 space-x-2">
                        <span>
                          <strong className="text-stone-100">{r.humanCount}</strong>/{r.maxPlayers}{' '}
                          {isEn ? 'players' : 'pemain'}
                        </span>
                        <span>·</span>
                        <span>
                          {r.availableSlots} {isEn ? 'slots open' : 'slot kosong'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!r.joinable}
                        onClick={() => onJoinRoom(r.roomId)}
                        className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {r.joinable ? (isEn ? 'Join' : 'Sertai') : r.joinBlockedReason || (isEn ? 'Full' : 'Penuh')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-5 rounded-2xl border border-stone-800 bg-stone-950/80 p-5 md:p-6">
              <div className="space-y-3">
                <h2 className="font-display text-lg font-semibold text-stone-100">
                  {isEn ? '1. Select Advanced Roles (Owned Cards Only)' : '1. Pilih Peranan Lanjutan (Kad Dimiliki Sahaja)'}
                </h2>
                <p className="text-xs text-stone-400">
                  {isEn
                    ? '6 Basic roles are always included. Each selected Advanced role raises minimum players by 1.'
                    : '6 Peranan Asas sentiasa disertakan. Setiap peranan Lanjutan meningkatkan bilangan minimum pemain sebanyak 1.'}
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {ALL_ADVANCED_ROLE_IDS.map((roleId) => {
                    const info = ADVANCED_ROLES_INFO[roleId];
                    const owned = ownedSet.has(roleId);
                    const active = selectedRoles.includes(roleId);
                    return (
                      <button
                        key={roleId}
                        type="button"
                        disabled={!owned}
                        onClick={() => toggleRole(roleId)}
                        className={`text-left rounded-xl p-3.5 border transition ${
                          !owned
                            ? 'bg-stone-950/60 border-stone-800/70 opacity-55 cursor-not-allowed'
                            : active
                              ? 'bg-violet-950/50 border-violet-400/70 shadow cursor-pointer'
                              : 'bg-stone-900/70 border-stone-800 hover:border-violet-500/40 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-stone-100">{info.name}</span>
                          {!owned ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-rose-300">
                              <Lock className="w-3 h-3" /> {isEn ? 'Locked' : 'Terkunci'}
                            </span>
                          ) : active ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 font-semibold">
                              <ShieldCheck className="w-3.5 h-3.5" /> {isEn ? 'Selected' : 'Dipilih'}
                            </span>
                          ) : (
                            <span className="text-[10px] text-stone-400">{info.teamLabel}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-400 mt-1 line-clamp-2">{info.shortDesc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-stone-800">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    {isEn ? '2. Room Type' : '2. Jenis Bilik'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRoomType('HUMANS_ONLY')}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        roomType === 'HUMANS_ONLY'
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                          : 'bg-stone-900 border-stone-800 text-stone-400'
                      }`}
                    >
                      {isEn ? 'Humans Only' : 'Manusia Sahaja'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomType('HUMANS_AND_BOTS')}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        roomType === 'HUMANS_AND_BOTS'
                          ? 'bg-violet-500/20 border-violet-400/50 text-violet-100'
                          : 'bg-stone-900 border-stone-800 text-stone-400'
                      }`}
                    >
                      {isEn ? 'Humans + Bots' : 'Manusia + Bot'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    {isEn ? '3. Visibility' : '3. Keterlihatan'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPublic(true)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        isPublic
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                          : 'bg-stone-900 border-stone-800 text-stone-400'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      {isEn ? 'Public' : 'Awam'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublic(false)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        !isPublic
                          ? 'bg-stone-800 border-stone-500 text-stone-100'
                          : 'bg-stone-900 border-stone-800 text-stone-400'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {isEn ? 'Private' : 'Peribadi'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-stone-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-stone-400">
                    {isEn ? '4. Total Players' : '4. Jumlah Pemain'}
                  </span>
                  <span className="font-mono text-sm font-bold text-amber-300">
                    {clampedMaxPlayers} {isEn ? 'Players' : 'Pemain'} ({minPlayers}–{ONLINE_ADV_MAX_PLAYERS})
                  </span>
                </div>
                <input
                  type="range"
                  min={minPlayers}
                  max={ONLINE_ADV_MAX_PLAYERS}
                  value={clampedMaxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full accent-violet-500 cursor-pointer"
                />
                <p className="text-[11px] text-stone-400">
                  {isEn
                    ? `Formula: 6 Basic + ${selectedRoles.length} Advanced + ${clampedMaxPlayers - 6 - selectedRoles.length} Villagers.`
                    : `Formula: 6 Asas + ${selectedRoles.length} Lanjutan + ${clampedMaxPlayers - 6 - selectedRoles.length} Penduduk.`}
                </p>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-violet-500/30 bg-gradient-to-b from-violet-950/30 to-stone-950/90 p-5 h-fit">
              <h3 className="font-display text-lg font-semibold text-amber-100">
                {isEn ? 'Room Summary' : 'Ringkasan Bilik'}
              </h3>
              <ul className="space-y-2 text-xs text-stone-300">
                <li className="flex justify-between">
                  <span className="text-stone-400">{isEn ? 'Mode' : 'Mod'}</span>
                  <span className="font-semibold text-violet-300">ADVANCED</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-stone-400">{isEn ? 'Advanced Roles' : 'Peranan Lanjutan'}</span>
                  <span className="font-semibold">{selectedRoles.length}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-stone-400">{isEn ? 'Players' : 'Pemain'}</span>
                  <span className="font-semibold">{clampedMaxPlayers}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-stone-400">{isEn ? 'Your Plan' : 'Pelan Anda'}</span>
                  <span className="font-semibold text-amber-300">{user.plan}</span>
                </li>
              </ul>

              <div className="rounded-xl bg-stone-900/80 border border-amber-500/20 p-3 text-[11px] text-amber-100/90 space-y-1">
                <div className="font-semibold text-amber-300">
                  {isEn ? 'Win Rewards (Advanced)' : 'Ganjaran Menang (Lanjutan)'}
                </div>
                {user.plan === 'FREE' ? (
                  <>
                    <div>{isEn ? 'Creator Win: 30 Stars + 10 Diamonds' : 'Pencipta Menang: 30 Bintang + 10 Diamond'}</div>
                    <div>{isEn ? 'Participant Win: 20 Stars + 5 Diamonds' : 'Peserta Menang: 20 Bintang + 5 Diamond'}</div>
                  </>
                ) : (
                  <div>{isEn ? 'Star Plan Win: 10 Stars' : 'Pelan Bintang Menang: 10 Bintang'}</div>
                )}
              </div>

              <button
                type="button"
                onClick={handleCreate}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:brightness-110 text-white font-semibold text-sm shadow-lg transition cursor-pointer"
              >
                {isEn ? 'Create Advanced Room' : 'Cipta Bilik Lanjutan'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
