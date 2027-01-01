import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  BookOpen,
  Gem,
  Layers,
  Lock,
  Star,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  ADVANCED_ROLE_LOCKED_HINT_EN,
  ADVANCED_ROLE_LOCKED_HINT_MS,
  ALL_BASIC_ROLES,
  ROLE_LEVEL_PROBABILITY_CAP,
  ROLE_LEVEL_UPGRADE_REQUIREMENTS,
  getNextRoleProbability,
  getNormalizedAdvancedRoleProbabilities,
  getNormalizedRoleProbabilities,
  getRoleProbabilityUpgradeStarCost,
} from '../shared/economy.ts';
import {
  ADVANCED_ROLES_INFO,
  ALL_ADVANCED_ROLES,
  BASIC_ROLES_INFO,
  type AdvancedRoleId,
  type AnyRoleId,
  type PublicUserProfile,
  type RoleId,
  type TeamId,
} from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
import { CurrencyBar } from './CurrencyBar.tsx';
import { BG_NIGHT_PATH, RolePortrait } from './RoleArt.tsx';
import { RoleLoreModal } from './RoleLoreModal.tsx';

interface RoleCharactersScreenProps {
  user: PublicUserProfile;
  onBack: () => void;
  onUserUpdated: (user: PublicUserProfile) => void;
}

export const RoleCharactersScreen: React.FC<RoleCharactersScreenProps> = ({
  user,
  onBack,
  onUserUpdated,
}) => {
  const [filter, setFilter] = useState<'ALL' | TeamId>('ALL');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [loreRoleId, setLoreRoleId] = useState<AnyRoleId | null>(null);

  const isEn = user.settings?.language === 'en';
  const actualProbabilities = useMemo(
    () => getNormalizedRoleProbabilities(user.roleCharacters),
    [user.roleCharacters],
  );
  const unlockedAdvList = useMemo(
    () =>
      user.unlockedAdvancedRoles ??
      ALL_ADVANCED_ROLES.filter((r) => Boolean(user.advancedRoleCharacters?.[r]?.unlocked)),
    [user.unlockedAdvancedRoles, user.advancedRoleCharacters],
  );
  const actualAdvProbabilities = useMemo(
    () =>
      getNormalizedAdvancedRoleProbabilities(
        user.advancedRoleCharacters,
        unlockedAdvList.length > 0 ? unlockedAdvList : ['GUARDIAN'],
      ),
    [user.advancedRoleCharacters, unlockedAdvList],
  );

  const visibleRoles = ALL_BASIC_ROLES.filter((r) => {
    if (filter === 'ALL') return true;
    return BASIC_ROLES_INFO[r].team === filter;
  });

  const visibleAdvancedRoles = ALL_ADVANCED_ROLES.filter((r) => {
    if (filter === 'ALL') return true;
    return ADVANCED_ROLES_INFO[r].team === filter;
  });

  const handleUpgradeProb = async (roleId: AnyRoleId) => {
    soundEngine.playSfx('click');
    setBusyKey(`prob_${roleId}`);
    setNotice(null);
    try {
      const res = await api.upgradeRoleProbability(roleId);
      onUserUpdated(res.user);
      soundEngine.playSfx('upgrade');
      setNotice({ kind: 'ok', text: res.message });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : isEn ? 'Failed to upgrade probability.' : 'Gagal menaik taraf kebarangkalian.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpgradeLevel = async (roleId: AnyRoleId) => {
    soundEngine.playSfx('click');
    setBusyKey(`lvl_${roleId}`);
    setNotice(null);
    try {
      const res = await api.upgradeRoleLevel(roleId);
      onUserUpdated(res.user);
      soundEngine.playSfx('upgrade');
      setNotice({ kind: 'ok', text: res.message });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : isEn ? 'Failed to upgrade level.' : 'Gagal menaik taraf tahap.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const filterButtons: Array<{ id: 'ALL' | TeamId; label: string }> = [
    { id: 'ALL', label: 'Semua' },
    { id: 'GOOD', label: 'Pasukan Baik' },
    { id: 'EVIL', label: 'Pasukan Jahat' },
    { id: 'NEUTRAL', label: 'Pasukan Neutral' },
  ];

  const teamLabelMy = (team: TeamId) =>
    team === 'EVIL' ? 'Pasukan Jahat' : team === 'NEUTRAL' ? 'Pasukan Neutral' : 'Pasukan Baik';

  const teamStyle = (team: TeamId) => {
    if (team === 'EVIL')
      return { card: 'border-red-500/40 bg-red-950/15', text: 'text-red-300' };
    if (team === 'NEUTRAL')
      return { card: 'border-violet-500/40 bg-violet-950/15', text: 'text-violet-300' };
    return { card: 'border-amber-400/35 bg-amber-950/12', text: 'text-amber-300' };
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <img
        src={BG_NIGHT_PATH}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-22"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/80 via-[#09090e]/88 to-black/96" />

      <div className="relative z-10 mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onBack();
              }}
              aria-label="Kembali"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wider text-white">
                <Users className="h-5 w-5 text-[var(--accent-primary)]" />
                KARAKTER PERANAN
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Tekan mana-mana kad peranan untuk membaca cerita &amp; panduan penuh. Peluang
                sebenar diselaraskan terus dengan pengiraan pelayan (jumlah 100%).
              </p>
            </div>
          </div>

          <CurrencyBar user={user} />
        </header>

        <div className="mb-6 flex flex-wrap gap-1.5 rounded-xl bg-black/40 p-1.5">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setFilter(btn.id);
              }}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold tracking-wider transition-colors ${
                filter === btn.id
                  ? 'bg-[var(--accent-primary)] text-[#0a0a0f]'
                  : 'text-[var(--text-secondary)] hover:bg-white/5 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {notice && (
          <div
            role="status"
            className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
              notice.kind === 'ok'
                ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-200'
                : 'border-red-500/45 bg-red-950/35 text-red-200'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold tracking-wider text-white">
            {isEn ? 'BASIC ROLES' : 'PERANAN ASAS'}
          </h2>
          <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
            {ALL_BASIC_ROLES.length} / {ALL_BASIC_ROLES.length} {isEn ? 'Owned' : 'Dimiliki'}
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleRoles.map((roleId) => {
            const meta = BASIC_ROLES_INFO[roleId];
            const state = user.roleCharacters[roleId] ?? {
              level: 1,
              cards: 0,
              probability: 16.5,
            };
            const actualPct = actualProbabilities[roleId] ?? 0;
            const cap = ROLE_LEVEL_PROBABILITY_CAP[state.level];
            const nextProb = getNextRoleProbability(state.probability, state.level);
            const probStarCost = getRoleProbabilityUpgradeStarCost(state.probability, state.level);
            const levelReq =
              state.level < 3
                ? ROLE_LEVEL_UPGRADE_REQUIREMENTS[state.level as 1 | 2]
                : null;
            const canUpgradeProb = nextProb !== null && probStarCost !== null && user.stars >= probStarCost;
            const canUpgradeLevel =
              levelReq !== null &&
              state.cards >= levelReq.cardsRequired &&
              user.diamonds >= levelReq.diamondsRequired;
            const style = teamStyle(meta.team);

            return (
              <div
                key={roleId}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-[var(--accent-primary)]/50 ${style.card}`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSfx('click');
                      setLoreRoleId(roleId);
                    }}
                    className="flex w-full cursor-pointer items-start gap-4 text-left group"
                  >
                    <RolePortrait role={roleId} className="h-20 w-20 shrink-0 rounded-xl transition-transform group-hover:scale-105" />
                    <div className="min-w-0 flex-1">
                      <p className={`text-[11px] font-semibold tracking-wider ${style.text}`}>
                        {teamLabelMy(meta.team)}
                      </p>
                      <h2 className="truncate font-display text-lg font-bold text-white group-hover:text-[var(--accent-primary)]">
                        {meta.name}
                      </h2>
                      <p className="mt-1 text-xs font-semibold text-white tabular-nums">
                        Tahap {state.level} / 3
                      </p>
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-primary)]">
                        <BookOpen className="h-3.5 w-3.5" />
                        Lihat Cerita &amp; Panduan
                      </span>
                    </div>
                  </button>

                  <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">Peluang Sebenar (Pelayan)</span>
                      <span className="font-bold tabular-nums text-[var(--accent-primary)]">
                        {actualPct.toFixed(1)}%
                      </span>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[var(--text-muted)]">Pemberat Naik Taraf</span>
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {state.probability} / {cap}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-300"
                          style={{ transform: `scaleX(${Math.min(1, state.probability / cap)})` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <Layers className="h-3.5 w-3.5 text-emerald-300" />
                        Kad Dimiliki
                      </span>
                      <span className="font-semibold tabular-nums text-white">
                        {levelReq ? `${state.cards} / ${levelReq.cardsRequired}` : `${state.cards} (MAKS)`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-2">
                  <button
                    type="button"
                    disabled={!canUpgradeProb || busyKey !== null}
                    onClick={() => handleUpgradeProb(roleId)}
                    className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-900/45 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5" />
                      {nextProb !== null
                        ? busyKey === `prob_${roleId}`
                          ? 'MEMPROSES...'
                          : `Pemberat ${state.probability} → ${nextProb}`
                        : `HAD TAHAP ${state.level}`}
                    </span>
                    {probStarCost !== null && (
                      <span className="flex items-center gap-1 tabular-nums text-amber-300">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {probStarCost}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!canUpgradeLevel || busyKey !== null}
                    onClick={() => handleUpgradeLevel(roleId)}
                    className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl bg-sky-600/85 px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="flex items-center gap-1.5">
                      <ArrowUpCircle className="h-3.5 w-3.5" />
                      {levelReq
                        ? busyKey === `lvl_${roleId}`
                          ? 'MEMPROSES...'
                          : `NAIK KE TAHAP ${levelReq.nextLevel}`
                        : 'TAHAP MAKSIMUM'}
                    </span>
                    {levelReq && (
                      <span className="flex items-center gap-2 tabular-nums">
                        <span>{levelReq.cardsRequired} kad</span>
                        <span className="flex items-center gap-0.5 text-sky-200">
                          <Gem className="h-3 w-3" />
                          {levelReq.diamondsRequired}
                        </span>
                      </span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <section className="mt-10 border-t border-white/10 pt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold tracking-wider text-white">
                {isEn ? 'ADVANCED ROLES' : 'PERANAN LANJUTAN'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {isEn
                  ? 'Guardian is free for every player. Unlock the other 5 cards via Good Box, Legends Box, or Star Plan — then upgrade duplicates up to Level 3.'
                  : 'Guardian percuma untuk semua pemain. Dapatkan 5 kad lain melalui Kotak Good, Kotak Legends atau Pelan Star — kumpul pendua untuk naik taraf hingga Tahap 3.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/12 px-3 py-1.5 text-[11px] font-bold tabular-nums tracking-wider text-emerald-200">
              {unlockedAdvList.length} / {ALL_ADVANCED_ROLES.length} {isEn ? 'Owned' : 'Dimiliki'}
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleAdvancedRoles.map((roleId) => {
              const meta = ADVANCED_ROLES_INFO[roleId];
              const style = teamStyle(meta.team);
              const advState = user.advancedRoleCharacters?.[roleId] ?? {
                unlocked: roleId === 'GUARDIAN',
                level: 1 as const,
                cards: roleId === 'GUARDIAN' ? 1 : 0,
                probability: 16.5,
              };
              const isUnlocked = Boolean(advState.unlocked);
              const cap = ROLE_LEVEL_PROBABILITY_CAP[advState.level];
              const nextProb = getNextRoleProbability(advState.probability, advState.level);
              const probStarCost = getRoleProbabilityUpgradeStarCost(advState.probability, advState.level);
              const levelReq =
                advState.level < 3
                  ? ROLE_LEVEL_UPGRADE_REQUIREMENTS[advState.level as 1 | 2]
                  : null;
              const canUpgradeProb =
                isUnlocked && nextProb !== null && probStarCost !== null && user.stars >= probStarCost;
              const canUpgradeLevel =
                isUnlocked &&
                levelReq !== null &&
                advState.cards >= levelReq.cardsRequired &&
                user.diamonds >= levelReq.diamondsRequired;
              const actualAdvPct = isUnlocked ? actualAdvProbabilities[roleId] ?? 0 : 0;

              return (
                <div
                  key={roleId}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                    isUnlocked ? style.card : 'border-white/15 bg-black/45'
                  }`}
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSfx('click');
                        setLoreRoleId(roleId);
                      }}
                      className="group flex w-full cursor-pointer items-start gap-4 text-left"
                    >
                      <div className="relative shrink-0">
                        <RolePortrait
                          role={roleId}
                          className={`h-20 w-20 rounded-xl transition-transform group-hover:scale-105 ${
                            isUnlocked ? '' : 'opacity-45 grayscale-[35%]'
                          }`}
                        />
                        {!isUnlocked && (
                          <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 text-amber-300">
                            <Lock className="h-7 w-7" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className={`text-[11px] font-semibold tracking-wider ${style.text}`}>
                            {meta.teamLabel}
                          </p>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              isUnlocked
                                ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                : 'border border-amber-400/40 bg-amber-500/15 text-amber-200'
                            }`}
                          >
                            {isUnlocked ? (isEn ? 'Owned' : 'Dimiliki') : isEn ? 'Locked' : 'Dikunci'}
                          </span>
                        </div>
                        <h3 className="truncate font-display text-lg font-bold text-white group-hover:text-[var(--accent-primary)]">
                          {meta.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                          {isUnlocked
                            ? `${isEn ? 'Level' : 'Tahap'} ${advState.level} / 3`
                            : meta.nightOrderLabel}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-primary)]">
                          <BookOpen className="h-3.5 w-3.5" />
                          {isEn ? 'View Full Guide' : 'Lihat Maklumat Penuh'}
                        </span>
                      </div>
                    </button>

                    <p className="mt-3.5 border-t border-white/10 pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {meta.shortDesc}
                    </p>

                    {isUnlocked ? (
                      <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--text-secondary)]">
                            {isEn ? 'Collection Weight' : 'Peluang Sebenar (Koleksi)'}
                          </span>
                          <span className="font-bold tabular-nums text-[var(--accent-primary)]">
                            {actualAdvPct.toFixed(1)}%
                          </span>
                        </div>

                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-[var(--text-muted)]">
                              {isEn ? 'Upgrade Weight' : 'Pemberat Naik Taraf'}
                            </span>
                            <span className="tabular-nums text-[var(--text-secondary)]">
                              {advState.probability} / {cap}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-300"
                              style={{ transform: `scaleX(${Math.min(1, advState.probability / cap)})` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <Layers className="h-3.5 w-3.5 text-emerald-300" />
                            {isEn ? 'Cards Owned' : 'Kad Dimiliki'}
                          </span>
                          <span className="font-semibold tabular-nums text-white">
                            {levelReq ? `${advState.cards} / ${levelReq.cardsRequired}` : `${advState.cards} (MAKS)`}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-950/25 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
                        <div className="flex items-start gap-2">
                          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span>{isEn ? ADVANCED_ROLE_LOCKED_HINT_EN : ADVANCED_ROLE_LOCKED_HINT_MS}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {isUnlocked ? (
                    <div className="mt-5 space-y-2">
                      <button
                        type="button"
                        disabled={!canUpgradeProb || busyKey !== null}
                        onClick={() => handleUpgradeProb(roleId)}
                        className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-900/45 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span className="flex items-center gap-1.5">
                          <TrendingUp className="h-3.5 w-3.5" />
                          {nextProb !== null
                            ? busyKey === `prob_${roleId}`
                              ? isEn ? 'PROCESSING...' : 'MEMPROSES...'
                              : `${isEn ? 'Weight' : 'Pemberat'} ${advState.probability} → ${nextProb}`
                            : isEn ? `LEVEL ${advState.level} CAP` : `HAD TAHAP ${advState.level}`}
                        </span>
                        {probStarCost !== null && (
                          <span className="flex items-center gap-1 tabular-nums text-amber-300">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {probStarCost}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={!canUpgradeLevel || busyKey !== null}
                        onClick={() => handleUpgradeLevel(roleId)}
                        className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl bg-sky-600/85 px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span className="flex items-center gap-1.5">
                          <ArrowUpCircle className="h-3.5 w-3.5" />
                          {levelReq
                            ? busyKey === `lvl_${roleId}`
                              ? isEn ? 'PROCESSING...' : 'MEMPROSES...'
                              : isEn ? `UPGRADE TO LV ${levelReq.nextLevel}` : `NAIK KE TAHAP ${levelReq.nextLevel}`
                            : isEn ? 'MAX LEVEL' : 'TAHAP MAKSIMUM'}
                        </span>
                        {levelReq && (
                          <span className="flex items-center gap-2 tabular-nums">
                            <span>{levelReq.cardsRequired} {isEn ? 'cards' : 'kad'}</span>
                            <span className="flex items-center gap-0.5 text-sky-200">
                              <Gem className="h-3 w-3" />
                              {levelReq.diamondsRequired}
                            </span>
                          </span>
                        )}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSfx('click');
                        setLoreRoleId(roleId);
                      }}
                      className="mt-4 flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-xs font-semibold text-white/85 transition-colors hover:border-amber-400/50 hover:text-amber-200"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0" />
                      <span>{isEn ? 'Read Role Guide' : 'Baca Panduan Peranan'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {loreRoleId && (
        <RoleLoreModal
          roleId={loreRoleId}
          actualProbability={
            loreRoleId in BASIC_ROLES_INFO
              ? actualProbabilities[loreRoleId as RoleId]
              : user.advancedRoleCharacters?.[loreRoleId as AdvancedRoleId]?.unlocked
              ? actualAdvProbabilities[loreRoleId as AdvancedRoleId]
              : undefined
          }
          level={
            loreRoleId in BASIC_ROLES_INFO
              ? user.roleCharacters[loreRoleId as RoleId]?.level
              : user.advancedRoleCharacters?.[loreRoleId as AdvancedRoleId]?.level
          }
          cards={
            loreRoleId in BASIC_ROLES_INFO
              ? user.roleCharacters[loreRoleId as RoleId]?.cards
              : user.advancedRoleCharacters?.[loreRoleId as AdvancedRoleId]?.cards
          }
          unlocked={
            loreRoleId in BASIC_ROLES_INFO
              ? true
              : Boolean(user.advancedRoleCharacters?.[loreRoleId as AdvancedRoleId]?.unlocked)
          }
          lang={user.settings?.language}
          onClose={() => setLoreRoleId(null)}
        />
      )}
    </div>
  );
};
