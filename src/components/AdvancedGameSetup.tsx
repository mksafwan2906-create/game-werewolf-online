import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Info, Lock, Shield, Skull, Sparkles, Swords, Users } from 'lucide-react';
import {
  ADVANCED_ROLE_LOCKED_HINT_EN,
  ADVANCED_ROLE_LOCKED_HINT_MS,
} from '../shared/economy.ts';
import {
  ADVANCED_ROLES_INFO,
  ALL_ADVANCED_ROLES,
  BASIC_ROLES_INFO,
  type AdvancedRoleId,
  type DifficultyId,
  type LanguageCode,
  type RoleId,
  type ThemeId,
} from '../shared/types.ts';
import { getStrings, resolveLang, roleLabel, ROLE_SHORT_DESC, teamLabel } from '../shared/i18n.ts';
import { soundEngine } from '../utils/audio.ts';
import { BG_NIGHT_PATH, RolePortrait } from './RoleArt.tsx';

function getBackdropForTheme(theme?: ThemeId, plan?: 'FREE' | 'STAR'): string {
  if (theme === 'star-eclipse' && plan === 'STAR') {
    return '/src/assets/images/theme_star_eclipse_1798700842078.jpg';
  }
  return BG_NIGHT_PATH;
}

const BASIC_BASE_ROLES: RoleId[] = [
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
  'JOKER',
  'VILLAGER',
];

export const AdvancedGameSetup: React.FC<{
  theme?: ThemeId;
  plan?: 'FREE' | 'STAR';
  lang?: LanguageCode;
  unlockedAdvancedRoles?: AdvancedRoleId[];
  onBack: () => void;
  onCreateGame: (
    totalPlayers: number,
    difficulty: DifficultyId,
    selectedAdvancedRoles: AdvancedRoleId[],
  ) => Promise<void>;
  creating: boolean;
  error: string | null;
}> = ({
  theme,
  plan,
  lang: langProp,
  unlockedAdvancedRoles,
  onBack,
  onCreateGame,
  creating,
  error,
}) => {
  const lang = resolveLang(langProp);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const ownedSet = useMemo(
    () => new Set<AdvancedRoleId>(unlockedAdvancedRoles && unlockedAdvancedRoles.length > 0 ? unlockedAdvancedRoles : ['GUARDIAN']),
    [unlockedAdvancedRoles],
  );
  const [totalPlayers, setTotalPlayers] = useState(12);
  const [difficulty, setDifficulty] = useState<DifficultyId>('NORMAL');
  const [selectedAdvanced, setSelectedAdvanced] = useState<AdvancedRoleId[]>(() => {
    const initial: AdvancedRoleId[] = [];
    if (ownedSet.has('GUARDIAN')) initial.push('GUARDIAN');
    if (ownedSet.has('DEVIL')) initial.push('DEVIL');
    if (initial.length === 0) {
      const first = [...ownedSet][0];
      if (first) initial.push(first);
    }
    return initial;
  });

  const safeSelectedAdvanced = useMemo(
    () => selectedAdvanced.filter((id) => ownedSet.has(id)),
    [selectedAdvanced, ownedSet],
  );

  const botCount = totalPlayers - 1;
  const fixedNonVillagerBasic = 5; // Pembunuh, Doktor, Detektif, Peramal, Joker
  const villagerCount = Math.max(1, totalPlayers - fixedNonVillagerBasic - safeSelectedAdvanced.length);
  const distinctRoleCount = BASIC_BASE_ROLES.length + safeSelectedAdvanced.length;
  const equalProbabilityPct = (100 / distinctRoleCount).toFixed(1);
  const isValidSelection = safeSelectedAdvanced.length >= 1 && safeSelectedAdvanced.length <= 6;
  const isValidPlayers = totalPlayers >= 12 && totalPlayers <= 20;
  const canStart = isValidSelection && isValidPlayers && !creating;

  const backdrop = getBackdropForTheme(theme, plan);

  const toggleAdvancedRole = (roleId: AdvancedRoleId) => {
    if (!ownedSet.has(roleId)) return;
    soundEngine.playSfx('click');
    setSelectedAdvanced((prev) => {
      const cleaned = prev.filter((id) => ownedSet.has(id));
      return cleaned.includes(roleId)
        ? cleaned.filter((id) => id !== roleId)
        : [...cleaned, roleId];
    });
  };

  const difficulties: Array<{ id: DifficultyId; label: string; desc: string }> = [
    {
      id: 'EASY',
      label: isEn ? 'EASY' : 'MUDAH',
      desc: isEn
        ? 'Bots are easier to mislead and occasionally make random mistakes.'
        : 'BOT lebih mudah diperdaya dan kadang-kadang membuat kesilapan rawak.',
    },
    {
      id: 'NORMAL',
      label: isEn ? 'NORMAL' : 'BIASA',
      desc: isEn
        ? 'Bots make balanced decisions and form suspicions from morning events.'
        : 'BOT membuat keputusan seimbang dan mula mengesyaki berdasarkan kejadian pagi.',
    },
    {
      id: 'HARD',
      label: isEn ? 'HARD' : 'SUKAR',
      desc: isEn
        ? 'Bots play more strategically and observe carefully while staying fair.'
        : 'BOT lebih strategik, tajam memerhati dan mencabar tetapi masih adil.',
    },
  ];

  const distributionList = useMemo(() => {
    const items: Array<{ key: string; name: string; teamLabel: string; count: number; isAdv: boolean }> = [
      { key: 'PEMBUNUH', name: BASIC_ROLES_INFO.PEMBUNUH.name, teamLabel: BASIC_ROLES_INFO.PEMBUNUH.teamLabel, count: 1, isAdv: false },
      { key: 'DOKTOR', name: BASIC_ROLES_INFO.DOKTOR.name, teamLabel: BASIC_ROLES_INFO.DOKTOR.teamLabel, count: 1, isAdv: false },
      { key: 'DETEKTIF', name: BASIC_ROLES_INFO.DETEKTIF.name, teamLabel: BASIC_ROLES_INFO.DETEKTIF.teamLabel, count: 1, isAdv: false },
      { key: 'PERAMAL', name: BASIC_ROLES_INFO.PERAMAL.name, teamLabel: BASIC_ROLES_INFO.PERAMAL.teamLabel, count: 1, isAdv: false },
      { key: 'JOKER', name: BASIC_ROLES_INFO.JOKER.name, teamLabel: BASIC_ROLES_INFO.JOKER.teamLabel, count: 1, isAdv: false },
      ...safeSelectedAdvanced.map((id) => ({
        key: id,
        name: ADVANCED_ROLES_INFO[id].name,
        teamLabel: ADVANCED_ROLES_INFO[id].teamLabel,
        count: 1,
        isAdv: true,
      })),
      { key: 'VILLAGER', name: BASIC_ROLES_INFO.VILLAGER.name, teamLabel: BASIC_ROLES_INFO.VILLAGER.teamLabel, count: villagerCount, isAdv: false },
    ];
    return items;
  }, [safeSelectedAdvanced, villagerCount]);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <img
        src={backdrop}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-30"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/75 via-[#09090e]/85 to-black/95" />
      <div
        className="ambient-fog pointer-events-none fixed inset-0 animate-mist"
        style={{
          background: 'radial-gradient(ellipse at 50% 25%, var(--fog-tint) 0%, transparent 65%)',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 sm:px-8 sm:py-8">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onBack();
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              aria-label="Kembali"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-bold tracking-wider text-white sm:text-2xl">
                {s.advSetupTitle}
              </h1>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                {s.advSetupSub}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/12 px-3 py-1.5 text-xs font-bold tabular-nums tracking-wider text-amber-200">
            {safeSelectedAdvanced.length}/{ownedSet.size} {isEn ? 'selected' : 'dipilih'}
          </span>
        </header>

        <div className="grid gap-8 lg:grid-cols-5">
          {/* Kiri: Kawalan */}
          <div className="space-y-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7 lg:col-span-3">
            {/* Jumlah Pemain 12-20 */}
            <div>
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                    <Users className="h-5 w-5 text-[var(--accent-primary)]" />
                    Jumlah Pemain
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Minimum 12 dan maksimum 20 pemain termasuk anda.
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-display text-3xl font-bold tabular-nums text-[var(--accent-primary)]">
                    {totalPlayers}
                  </span>
                  <p className="text-xs text-[var(--text-muted)]">1 anda + {botCount} BOT</p>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2">
                {[12, 14, 16, 18, 20].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      soundEngine.playSfx('click');
                      setTotalPlayers(num);
                    }}
                    className={`min-h-11 flex-1 rounded-lg border py-2.5 text-sm font-semibold tabular-nums transition-colors ${
                      totalPlayers === num
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#0a0a0f]'
                        : 'border-[var(--border-subtle)] bg-black/30 text-[var(--text-secondary)] hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={12}
                max={20}
                step={1}
                value={totalPlayers}
                onChange={(e) => setTotalPlayers(Number(e.target.value))}
                aria-label="Slider jumlah pemain mod lanjutan"
                className="mt-4 w-full accent-[var(--accent-primary)]"
              />
            </div>

            <div className="h-px bg-white/10" />

            {/* Pilihan 1-6 Peranan Lanjutan */}
            <div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                    <Swords className="h-5 w-5 text-[var(--accent-primary)]" />
                    Pilih Peranan Lanjutan (1–6)
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Semua 6 Peranan Asas wajib dimasukkan. Pilih sekurang-kurangnya 1 Peranan Lanjutan.
                  </p>
                </div>
                <span
                  className={`text-xs font-bold tabular-nums tracking-wider ${
                    isValidSelection ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {safeSelectedAdvanced.length}/{ownedSet.size} {isEn ? 'selected' : 'dipilih'}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {ALL_ADVANCED_ROLES.map((roleId) => {
                  const info = ADVANCED_ROLES_INFO[roleId];
                  const isUnlocked = ownedSet.has(roleId);
                  const selected = isUnlocked && safeSelectedAdvanced.includes(roleId);
                  const teamColor =
                    info.team === 'EVIL'
                      ? 'text-red-300'
                      : info.team === 'NEUTRAL'
                      ? 'text-violet-300'
                      : 'text-emerald-300';
                  const TeamIcon =
                    info.team === 'EVIL' ? Skull : info.team === 'NEUTRAL' ? Sparkles : Shield;

                  return (
                    <button
                      key={roleId}
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => toggleAdvancedRole(roleId)}
                      aria-pressed={selected}
                      className={`group flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                        !isUnlocked
                          ? 'cursor-not-allowed border-white/10 bg-black/45 opacity-70'
                          : selected
                          ? 'cursor-pointer border-[var(--accent-primary)] bg-[var(--accent-primary)]/14 shadow-[0_0_20px_rgba(200,162,74,0.12)]'
                          : 'cursor-pointer border-[var(--border-subtle)] bg-black/25 hover:border-white/30'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <RolePortrait
                          role={roleId}
                          className={`h-14 w-14 rounded-lg ${isUnlocked ? '' : 'opacity-45 grayscale-[40%]'}`}
                        />
                        {!isUnlocked && (
                          <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50 text-amber-300">
                            <Lock className="h-5 w-5" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`flex items-center gap-1 text-[10px] font-semibold tracking-wider ${teamColor}`}>
                              <TeamIcon className="h-3 w-3 shrink-0" />
                              {teamLabel(info.team, lang)}
                            </p>
                            <h3 className="truncate font-display text-sm font-bold text-white">
                              {roleLabel(roleId, lang)}
                            </h3>
                          </div>
                          {isUnlocked ? (
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#0a0a0f]'
                                  : 'border-white/25 bg-black/40 text-transparent'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200">
                              <Lock className="h-2.5 w-2.5" />
                              {isEn ? 'Locked' : 'Dikunci'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {isUnlocked
                            ? ROLE_SHORT_DESC[roleId][lang]
                            : isEn
                            ? ADVANCED_ROLE_LOCKED_HINT_EN
                            : ADVANCED_ROLE_LOCKED_HINT_MS}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {!isValidSelection && (
                <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                  Sila pilih sekurang-kurangnya 1 Peranan Lanjutan (1/6 hingga 6/6) sebelum memulakan permainan.
                </p>
              )}
            </div>

            <div className="h-px bg-white/10" />

            {/* Tahap Kesukaran */}
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Tahap Kesukaran BOT</h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Semua BOT hanya menggunakan maklumat awam dan logik permainan sebenar.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {difficulties.map((d) => {
                  const active = difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playSfx('click');
                        setDifficulty(d.id);
                      }}
                      className={`flex flex-col rounded-xl border p-4 text-left transition-all ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/12'
                          : 'border-[var(--border-subtle)] bg-black/25 hover:border-white/25'
                      }`}
                    >
                      <span
                        className={`font-display text-sm font-bold tracking-wider ${
                          active ? 'text-[var(--accent-primary)]' : 'text-white'
                        }`}
                      >
                        {d.label}
                      </span>
                      <span className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {d.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-950/50 px-4 py-3 text-xs text-red-200"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={!canStart}
              onClick={() => {
                if (!canStart) return;
                soundEngine.playSfx('night');
                onCreateGame(totalPlayers, difficulty, safeSelectedAdvanced);
              }}
              className="min-h-12 w-full rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? s.creatingGame : isEn ? 'START ADVANCED MODE' : 'MULA ADVANCED MODE'}
            </button>
          </div>

          {/* Kanan: Pratonton agihan */}
          <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7 lg:col-span-2">
            <h2 className="font-display text-lg font-semibold text-white">Agihan Peranan</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Jumlah keseluruhan: <strong className="text-white tabular-nums">{totalPlayers}</strong> pemain ({safeSelectedAdvanced.length}/6 Peranan Lanjutan).
            </p>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3.5 text-xs text-emerald-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <p className="leading-relaxed">
                <strong>Peluang Sama Rata (1/{distinctRoleCount}):</strong> Setiap jenis peranan berbeza mempunyai peluang awal yang sama (~{equalProbabilityPct}%) untuk anda — tanpa mengira sejarah perlawanan atau bilangan salinan Villager.
              </p>
            </div>

            <div className="mt-5 max-h-[420px] space-y-2.5 overflow-y-auto divide-y divide-white/5 pr-1">
              {distributionList.map((item) => (
                <div key={item.key} className="flex items-center justify-between pt-2.5 first:pt-0">
                  <div>
                    <p className={`text-sm font-semibold ${item.isAdv ? 'text-amber-200' : 'text-white'}`}>
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.teamLabel}
                      {item.isAdv ? ' · Lanjutan' : ''}
                    </p>
                  </div>
                  <span className="font-display text-base font-bold tabular-nums text-[var(--accent-primary)]">
                    ×{item.count}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-auto pt-6">
              <div className="grid grid-cols-3 gap-2">
                {ALL_ADVANCED_ROLES.map((r) => (
                  <div
                    key={r}
                    className={`overflow-hidden rounded-lg border transition-opacity ${
                      safeSelectedAdvanced.includes(r)
                        ? 'border-[var(--accent-primary)]/70 opacity-100'
                        : 'border-white/10 opacity-35 grayscale'
                    }`}
                  >
                    <RolePortrait role={r} className="h-14 w-full rounded-none border-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
