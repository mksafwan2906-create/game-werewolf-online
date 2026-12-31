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
  ALL_BASIC_ROLES,
  ROLE_LEVEL_PROBABILITY_CAP,
  ROLE_LEVEL_UPGRADE_REQUIREMENTS,
  getNextRoleProbability,
  getNormalizedRoleProbabilities,
  getRoleProbabilityUpgradeStarCost,
} from '../shared/economy.ts';
import {
  ADVANCE_ROLES_LOCKED,
  BASIC_ROLES_INFO,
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
  const [loreRoleId, setLoreRoleId] = useState<RoleId | null>(null);

  const actualProbabilities = useMemo(
    () => getNormalizedRoleProbabilities(user.roleCharacters),
    [user.roleCharacters],
  );

  const visibleRoles = ALL_BASIC_ROLES.filter((r) => {
    if (filter === 'ALL') return true;
    return BASIC_ROLES_INFO[r].team === filter;
  });

  const handleUpgradeProb = async (roleId: RoleId) => {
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
        text: err instanceof Error ? err.message : 'Gagal menaik taraf kebarangkalian.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpgradeLevel = async (roleId: RoleId) => {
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
        text: err instanceof Error ? err.message : 'Gagal menaik taraf tahap.',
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
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#c7c0d2]">PERANAN LANJUTAN</h2>
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5" />
              AKAN DATANG
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {ADVANCE_ROLES_LOCKED.map((role) => (
              <div
                key={role.id}
                aria-disabled="true"
                className="flex items-center justify-between rounded-2xl border border-dashed border-white/15 bg-black/35 p-5 opacity-70"
              >
                <div>
                  <p className="text-xs text-[var(--text-muted)]">{role.team}</p>
                  <p className="mt-0.5 font-display text-base font-bold text-[#b8b0c4]">
                    {role.name}
                  </p>
                </div>
                <span className="flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
                  <Lock className="h-3.5 w-3.5" />
                  AKAN DATANG
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {loreRoleId && (
        <RoleLoreModal
          roleId={loreRoleId}
          actualProbability={actualProbabilities[loreRoleId]}
          level={user.roleCharacters[loreRoleId]?.level}
          cards={user.roleCharacters[loreRoleId]?.cards}
          onClose={() => setLoreRoleId(null)}
        />
      )}
    </div>
  );
};
