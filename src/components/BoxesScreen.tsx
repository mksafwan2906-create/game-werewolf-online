import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Crown,
  Gem,
  Gift,
  History,
  Layers,
  Package,
  Sparkles,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import {
  AVATAR_CATALOG,
  GOOD_BOX_CONFIG,
  LEGEND_BOX_CONFIG,
  RARE_BOX_CONFIG,
  type BoxId,
} from '../shared/economy.ts';
import {
  BASIC_ROLES_INFO,
  type BoxOpenResult,
  type FactRewardClaimResult,
  type FactRewardSessionView,
  type PublicUserProfile,
} from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
import { OwnedAvatarBadge } from './AvatarBadge.tsx';
import { CurrencyBar, formatCountdown } from './CurrencyBar.tsx';
import { FactRewardModal } from './FactRewardModal.tsx';
import { BG_NIGHT_PATH, RolePortrait } from './RoleArt.tsx';

interface BoxesScreenProps {
  user: PublicUserProfile;
  onBack: () => void;
  onUserUpdated: (user: PublicUserProfile) => void;
}

export const BoxesScreen: React.FC<BoxesScreenProps> = ({ user, onBack, onUserUpdated }) => {
  const [openingId, setOpeningId] = useState<BoxId | null>(null);
  const [startingFact, setStartingFact] = useState<'RARE' | 'GOOD' | null>(null);
  const [factSession, setFactSession] = useState<FactRewardSessionView | null>(null);
  const [openedResult, setOpenedResult] = useState<BoxOpenResult | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const openTimerRef = useRef<number | null>(null);
  const pendingUserRef = useRef<PublicUserProfile | null>(null);
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (pendingUserRef.current) {
        onUserUpdatedRef.current(pendingUserRef.current);
        pendingUserRef.current = null;
      }
    };
  }, []);

  const serverOffsetMs = useMemo(
    () => (user.dailyClaims.serverNow ?? user.luckyWheel.serverNow) - Date.now(),
    [user.dailyClaims.serverNow, user.luckyWheel.serverNow],
  );
  const [nowLocal, setNowLocal] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowLocal(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const nowServer = nowLocal + serverOffsetMs;
  const rareFreeReady =
    !user.dailyClaims.rareBoxNextFreeAt || nowServer >= user.dailyClaims.rareBoxNextFreeAt;
  const goodFreeReady =
    !user.dailyClaims.goodBoxNextFreeAt || nowServer >= user.dailyClaims.goodBoxNextFreeAt;
  const rareCountdown = formatCountdown(user.dailyClaims.rareBoxNextFreeAt, serverOffsetMs, nowLocal);
  const goodCountdown = formatCountdown(user.dailyClaims.goodBoxNextFreeAt, serverOffsetMs, nowLocal);

  const rareBonusClaims = user.dailyClaims.rareBoxBonusClaims ?? 0;
  const goodBoxFactProgress = user.dailyClaims.goodBoxFactProgress ?? 0;
  const goodBoxFactRequired = user.dailyClaims.goodBoxFactRequired ?? 5;
  const goodBoxFactReady = goodBoxFactProgress >= goodBoxFactRequired;

  const isStarPlan = user.plan === 'STAR';
  const isEn = user.settings?.language === 'en';
  const goodAdvCounter = user.dailyClaims.goodBoxAdvCounter ?? user.goodBoxAdvCounter ?? 0;
  const goodAdvEvery = user.dailyClaims.goodBoxAdvGuaranteeEvery ?? GOOD_BOX_CONFIG.advancedRoleGuaranteeEvery;
  const legendsAdvCounter = user.dailyClaims.legendsBoxAdvCounter ?? user.legendsBoxAdvCounter ?? 0;
  const legendsAdvEvery = user.dailyClaims.legendsBoxAdvGuaranteeEvery ?? LEGEND_BOX_CONFIG.advancedRoleGuaranteeEvery;
  const showRareDot = rareFreeReady || rareBonusClaims > 0;
  const showGoodDot = goodFreeReady || goodBoxFactReady;

  const handleStartFactForBox = async (boxId: 'RARE' | 'GOOD') => {
    soundEngine.playSfx('click');
    setNotice(null);
    setStartingFact(boxId);
    try {
      const session = await api.startFactReward(boxId === 'RARE' ? 'RARE_BOX' : 'GOOD_BOX');
      setFactSession(session);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal memulakan sesi Fact Reward.',
      });
    } finally {
      setStartingFact(null);
    }
  };

  const handleFactClaimed = (result: FactRewardClaimResult) => {
    setFactSession(null);
    onUserUpdated(result.user);
    if (result.boxResult) setOpenedResult(result.boxResult);
    setNotice({ kind: 'ok', text: result.message });
  };

  const handleFactCancelled = (msg: string) => {
    setFactSession(null);
    setNotice({ kind: 'err', text: msg });
  };

  const handleOpen = async (
    boxId: BoxId,
    method: 'FREE' | 'BONUS' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD',
  ) => {
    soundEngine.playSfx('click');
    setNotice(null);
    setOpeningId(boxId);
    try {
      const res = await api.openBox(boxId, method);
      soundEngine.playSfx('boxOpen');
      pendingUserRef.current = res.user;
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        pendingUserRef.current = null;
        setOpeningId(null);
        setOpenedResult(res);
        onUserUpdated(res.user);
      }, 650);
    } catch (err) {
      setOpeningId(null);
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuka kotak.',
      });
    }
  };

  const awardedAvatarDef = openedResult?.rewards.avatarAwarded
    ? AVATAR_CATALOG.find((a) => a.id === openedResult.rewards.avatarAwarded)
    : null;

  const boxLabel = (id: BoxId) =>
    id === 'RARE' ? 'KOTAK RARE' : id === 'GOOD' ? 'KOTAK GOOD' : 'KOTAK LEGENDA';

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
                <Package className="h-5 w-5 text-[var(--accent-primary)]" />
                KOTAK GANJARAN
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Setiap kotak mempunyai pemasa reset bebas mengikut masa pelayan dan pelan akaun anda.
              </p>
            </div>
          </div>

          <CurrencyBar user={user} />
        </header>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 px-5 py-3 text-xs">
          <span className="text-[var(--text-secondary)]">
            {isStarPlan ? (
              <>
                <strong className="text-[#fde047]">Pelan Star Aktif:</strong> Reset Kotak Rare setiap{' '}
                <strong className="text-white">1 jam</strong> · Kotak Good setiap{' '}
                <strong className="text-white">5 jam</strong>.
              </>
            ) : (
              <>
                <strong className="text-white">Pelan Percuma:</strong> Reset Kotak Rare &amp; Kotak Good setiap{' '}
                <strong className="text-white">24 jam</strong>. Naik taraf ke Pelan Star untuk reset 1 jam / 5 jam.
              </>
            )}
          </span>
          <span className="tabular-nums text-[var(--accent-primary)]">
            Diamond Dimiliki: {user.diamonds}
          </span>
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

        <div className="grid gap-6 lg:grid-cols-3">
          {/* 1. KOTAK RARE */}
          <div className="relative flex flex-col justify-between rounded-2xl border border-purple-500/50 bg-gradient-to-b from-purple-950/45 via-[#141022] to-[#0c0a14] p-6 shadow-[0_0_40px_rgba(168,85,247,0.14)]">
            {showRareDot && (
              <span
                aria-label="Tuntutan Kotak Rare tersedia"
                className="absolute top-4 right-4 h-3 w-3 rounded-full bg-red-500 ring-2 ring-red-950"
              />
            )}
            <div>
              <div className="flex items-center justify-between pr-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-purple-400/40 bg-purple-900/40 text-purple-300">
                  <Gift className={`h-7 w-7 ${openingId === 'RARE' ? 'animate-bounce' : ''}`} />
                </span>
                <span className="text-right text-xs font-semibold tabular-nums text-purple-300">
                  {rareFreeReady ? 'Percuma Tersedia' : `Reset: ${rareCountdown}`}
                </span>
              </div>

              <h2 className="mt-5 font-display text-2xl font-bold text-white">KOTAK RARE</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-purple-100/75">
                Reset percuma setiap {isStarPlan ? '1 jam (Pelan Star)' : '24 jam'}. Anda juga boleh
                membuka menggunakan tuntutan bonus, Fact Reward atau Tiket Iklan.
              </p>

              <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    Star ({RARE_BOX_CONFIG.starMin}–{RARE_BOX_CONFIG.starMax})
                  </span>
                  <span className="font-bold tabular-nums text-amber-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sky-200">
                    <Gem className="h-3.5 w-3.5 text-sky-400" />
                    Diamond ({RARE_BOX_CONFIG.diamondMin}–{RARE_BOX_CONFIG.diamondMax})
                  </span>
                  <span className="font-bold tabular-nums text-sky-300">15%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-purple-200">
                    <Ticket className="h-3.5 w-3.5 text-purple-400" />
                    Tiket Iklan (1)
                  </span>
                  <span className="font-bold tabular-nums text-purple-300">5%</span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {rareBonusClaims > 0 && (
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={() => handleOpen('RARE', 'BONUS')}
                  className="min-h-[42px] w-full cursor-pointer rounded-xl border border-[#facc15]/60 bg-[#eab308]/20 px-4 py-2.5 text-xs font-bold tracking-[0.12em] text-[#fef08a] transition-colors hover:bg-[#eab308]/35 disabled:opacity-50"
                >
                  {openingId === 'RARE'
                    ? 'MEMBUKA...'
                    : `GUNA TUNTUTAN BONUS (${rareBonusClaims})`}
                </button>
              )}

              {rareFreeReady ? (
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={() => handleOpen('RARE', 'FREE')}
                  className="min-h-[44px] w-full cursor-pointer rounded-xl bg-purple-600 px-4 py-3 text-xs font-bold tracking-[0.14em] text-white transition-colors hover:bg-purple-500 disabled:opacity-50"
                >
                  {openingId === 'RARE' ? 'MEMBUKA...' : 'BUKA PERCUMA'}
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={openingId !== null || startingFact !== null}
                    onClick={() => handleStartFactForBox('RARE')}
                    className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-purple-400/50 bg-black/40 px-3 py-2.5 text-[11px] font-semibold tracking-wider text-white hover:border-purple-300 hover:bg-purple-950/40 disabled:opacity-45"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                    {startingFact === 'RARE' ? 'MEMULAKAN...' : 'BACA FAKTA'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      openingId !== null || user.adsTickets < RARE_BOX_CONFIG.adsTicketCostAfterFree
                    }
                    onClick={() => handleOpen('RARE', 'ADS_TICKET')}
                    className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    1 TIKET
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 2. KOTAK GOOD */}
          <div className="relative flex flex-col justify-between rounded-2xl border border-amber-400/55 bg-gradient-to-b from-emerald-950/40 via-[#161a14] to-[#0c0e0c] p-6 shadow-[0_0_45px_rgba(200,162,74,0.16)]">
            {showGoodDot && (
              <span
                aria-label="Tuntutan Kotak Good tersedia"
                className="absolute top-4 right-4 h-3 w-3 rounded-full bg-red-500 ring-2 ring-red-950"
              />
            )}
            <div>
              <div className="flex items-center justify-between pr-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-900/35 text-amber-300">
                  <Package className={`h-7 w-7 ${openingId === 'GOOD' ? 'animate-bounce' : ''}`} />
                </span>
                <span className="text-right text-xs font-semibold tabular-nums text-emerald-300">
                  {goodFreeReady ? 'Percuma Tersedia' : `Reset: ${goodCountdown}`}
                </span>
              </div>

              <h2 className="mt-5 font-display text-2xl font-bold text-white">KOTAK GOOD</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-amber-100/75">
                Reset percuma setiap {isStarPlan ? '5 jam (Pelan Star)' : '24 jam'}. Dijamin
                memberi Star, 1 Kad Peranan Asas, dan Diamond (1–15).
              </p>

              <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    Star ({GOOD_BOX_CONFIG.starMin}–{GOOD_BOX_CONFIG.starMax})
                  </span>
                  <span className="font-bold tabular-nums text-amber-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-emerald-200">
                    <Layers className="h-3.5 w-3.5 text-emerald-400" />
                    1 Kad Peranan Asas Rawak
                  </span>
                  <span className="font-bold tabular-nums text-emerald-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sky-200">
                    <Gem className="h-3.5 w-3.5 text-sky-400" />
                    Diamond ({GOOD_BOX_CONFIG.diamondMin}–{GOOD_BOX_CONFIG.diamondMax})
                  </span>
                  <span className="font-bold tabular-nums text-sky-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-purple-200">
                    <Ticket className="h-3.5 w-3.5 text-purple-400" />
                    Tiket Iklan (1)
                  </span>
                  <span className="font-bold tabular-nums text-purple-300">10%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-200">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    {isEn ? 'Advanced Role Card (Random)' : 'Kad Peranan Lanjutan (Rawak)'}
                  </span>
                  <span className="font-bold tabular-nums text-amber-300">
                    {GOOD_BOX_CONFIG.advancedRoleCardChancePercent}%
                  </span>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-amber-400/30 bg-black/35 p-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-amber-200">
                    {isEn ? 'Guaranteed Advanced Card' : 'Jaminan Kad Lanjutan'}
                  </span>
                  <span className="font-bold tabular-nums text-amber-300">
                    {goodAdvCounter}/{goodAdvEvery}
                    {goodAdvCounter === goodAdvEvery - 1
                      ? isEn
                        ? ' · NEXT!'
                        : ' · SETERUSNYA!'
                      : ''}
                  </span>
                </div>
                <div className="grid grid-cols-10 gap-1">
                  {Array.from({ length: goodAdvEvery }, (_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 rounded-full transition-colors ${
                        i < goodAdvCounter ? 'bg-amber-400' : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-amber-100/75">
                  {isEn
                    ? `5% chance per opening. Every ${goodAdvEvery}th Good Box opening guarantees 1 random Advanced Role Card!`
                    : `5% peluang mendapat Advanced Role Card. Setiap ${goodAdvEvery} pembukaan Kotak Good, anda dijamin mendapat 1 Advanced Role Card secara rawak!`}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2">
              {goodFreeReady ? (
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={() => handleOpen('GOOD', 'FREE')}
                  className="min-h-[44px] w-full cursor-pointer rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                >
                  {openingId === 'GOOD' ? 'MEMBUKA...' : 'BUKA PERCUMA'}
                </button>
              ) : (
                <>
                  <div className="rounded-xl border border-amber-400/25 bg-black/35 p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-amber-200/85">
                        Kemajuan Fact Reward
                      </span>
                      <span className="font-bold tabular-nums text-[var(--accent-primary)]">
                        SESI {goodBoxFactProgress}/{goodBoxFactRequired}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {Array.from({ length: goodBoxFactRequired }, (_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 rounded-full transition-colors ${
                            i < goodBoxFactProgress ? 'bg-[var(--accent-primary)]' : 'bg-white/10'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {goodBoxFactReady ? (
                    <button
                      type="button"
                      disabled={openingId !== null}
                      onClick={() => handleOpen('GOOD', 'FACT_REWARD')}
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45"
                    >
                      <Package className="h-3.5 w-3.5" />
                      {openingId === 'GOOD' ? 'MEMBUKA...' : 'BUKA KOTAK GOOD'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={openingId !== null || startingFact !== null}
                      onClick={() => handleStartFactForBox('GOOD')}
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-black/40 px-4 py-2.5 text-xs font-semibold text-amber-100 hover:border-amber-300 hover:bg-amber-950/35 disabled:opacity-45"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                      {startingFact === 'GOOD'
                        ? 'MEMULAKAN...'
                        : `BACA FAKTA (${goodBoxFactProgress + 1}/${goodBoxFactRequired})`}
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={
                        openingId !== null ||
                        user.earnedDiamonds < GOOD_BOX_CONFIG.diamondCostAfterFree
                      }
                      onClick={() => handleOpen('GOOD', 'DIAMOND')}
                      className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Gem className="h-3.5 w-3.5" />
                      {GOOD_BOX_CONFIG.diamondCostAfterFree} DM
                    </button>
                    <button
                      type="button"
                      disabled={
                        openingId !== null ||
                        user.adsTickets < GOOD_BOX_CONFIG.adsTicketCostAfterFree
                      }
                      onClick={() => handleOpen('GOOD', 'ADS_TICKET')}
                      className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      5 TIKET
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3. KOTAK LEGENDA (DIBUKA — TEPAT 200 DIAMOND SAHAJA) */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#facc15]/65 bg-gradient-to-b from-[#43141c]/65 via-[#221410] to-[#0f0906] p-6 shadow-[0_0_50px_rgba(234,179,8,0.22)]">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#facc15]/60 bg-[#eab308]/20 text-[#fde047]">
                  <Crown className={`h-7 w-7 ${openingId === 'LEGENDS' ? 'animate-bounce' : ''}`} />
                </span>
                <span className="flex items-center gap-1 text-xs font-bold tabular-nums text-[#fde047]">
                  <Gem className="h-3.5 w-3.5 text-[#38bdf8]" />
                  {LEGEND_BOX_CONFIG.diamondCost} Diamond
                </span>
              </div>

              <h2 className="mt-5 font-display text-2xl font-bold text-[#fef3c7]">KOTAK LEGENDA</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#f5e7c4]/80">
                Peti premium tanpa tuntutan percuma, tanpa iklan dan tanpa masa reset. Setiap
                pembukaan memerlukan tepat <strong>200 Diamond</strong>.
              </p>

              <div className="mt-5 space-y-2 border-t border-[#facc15]/20 pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    Star ({LEGEND_BOX_CONFIG.starMin}–{LEGEND_BOX_CONFIG.starMax})
                  </span>
                  <span className="font-bold tabular-nums text-amber-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sky-200">
                    <Gem className="h-3.5 w-3.5 text-sky-400" />
                    Diamond ({LEGEND_BOX_CONFIG.diamondMin}–{LEGEND_BOX_CONFIG.diamondMax})
                  </span>
                  <span className="font-bold tabular-nums text-sky-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-emerald-200">
                    <Layers className="h-3.5 w-3.5 text-emerald-400" />
                    {LEGEND_BOX_CONFIG.roleCardsCount} Kad Peranan Asas
                  </span>
                  <span className="font-bold tabular-nums text-emerald-300">100%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-purple-200">
                    <Ticket className="h-3.5 w-3.5 text-purple-400" />
                    Tiket Iklan (Roll Tambahan)
                  </span>
                  <span className="font-bold tabular-nums text-purple-300">
                    {LEGEND_BOX_CONFIG.adsTicketChancePercent}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#fde047]">
                    <Sparkles className="h-3.5 w-3.5 text-[#facc15]" />
                    Avatar Legenda / Mitos (Roll Tambahan)
                  </span>
                  <span className="font-bold tabular-nums text-[#fde047]">
                    {LEGEND_BOX_CONFIG.legendAvatarChancePercent}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-200">
                    <Crown className="h-3.5 w-3.5 text-amber-400" />
                    {isEn ? 'Advanced Role Card (Random)' : 'Kad Peranan Lanjutan (Rawak)'}
                  </span>
                  <span className="font-bold tabular-nums text-amber-300">
                    {LEGEND_BOX_CONFIG.advancedRoleCardChancePercent}%
                  </span>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#facc15]/35 bg-black/40 p-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#fef08a]">
                    {isEn ? 'Guaranteed Advanced Card' : 'Jaminan Kad Lanjutan'}
                  </span>
                  <span className="font-bold tabular-nums text-[#fde047]">
                    {legendsAdvCounter}/{legendsAdvEvery}
                    {legendsAdvCounter === legendsAdvEvery - 1
                      ? isEn
                        ? ' · NEXT!'
                        : ' · SETERUSNYA!'
                      : ''}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: legendsAdvEvery }, (_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 rounded-full transition-colors ${
                        i < legendsAdvCounter ? 'bg-[#facc15]' : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-[#fef3c7]/80">
                  {isEn
                    ? `10% chance per opening. Every ${legendsAdvEvery}th Legends Box opening guarantees 1 random Advanced Role Card!`
                    : `10% peluang mendapat Advanced Role Card. Setiap ${legendsAdvEvery} pembukaan Kotak Legends, anda dijamin mendapat 1 Advanced Role Card secara rawak!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={openingId !== null || user.diamonds < LEGEND_BOX_CONFIG.diamondCost}
              onClick={() => handleOpen('LEGENDS', 'DIAMOND')}
              className="mt-6 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#facc15]/80 bg-gradient-to-r from-[#b45309] via-[#d97706] to-[#eab308] px-4 py-3 text-xs font-bold tracking-[0.14em] text-[#090703] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Gem className="h-4 w-4" />
              {openingId === 'LEGENDS'
                ? 'MEMBUKA...'
                : user.diamonds < LEGEND_BOX_CONFIG.diamondCost
                ? `PERLU ${LEGEND_BOX_CONFIG.diamondCost} DIAMOND`
                : `BUKA (${LEGEND_BOX_CONFIG.diamondCost} DIAMOND)`}
            </button>
          </div>
        </div>

        {/* Sejarah Pembukaan Kotak */}
        {user.dailyClaims.boxHistory && user.dailyClaims.boxHistory.length > 0 && (
          <section className="mt-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
            <h2 className="font-display flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              <History className="h-4 w-4" />
              Rekod Pembukaan Terkini
            </h2>
            <ul className="mt-3 divide-y divide-white/8 text-xs">
              {user.dailyClaims.boxHistory.slice(0, 6).map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <span className="font-semibold text-white">{boxLabel(h.boxId)}</span>
                    <span className="mx-2 text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-secondary)]">{h.summary}</span>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                    {new Date(h.createdAt).toLocaleString('ms-MY', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Modal Pendedahan Ganjaran Kotak */}
      {openedResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-rise-fade relative w-full max-w-md rounded-2xl border border-[var(--accent-primary)] bg-gradient-to-b from-[#1e1a12] to-[#0d0d14] p-7 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setOpenedResult(null)}
              aria-label="Tutup ganjaran kotak"
              className="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/40 text-[var(--text-secondary)] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-xs font-semibold tracking-[0.18em] text-[var(--accent-primary)]">
              {boxLabel(openedResult.boxId)} DIBUKA
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">Ganjaran Anda!</h2>

            <div className="mt-5 space-y-2.5 text-sm">
              {openedResult.rewards.stars > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-3">
                  <span className="flex items-center gap-2 text-amber-200">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    Star
                  </span>
                  <span className="font-display text-lg font-bold tabular-nums text-white">
                    +{openedResult.rewards.stars}
                  </span>
                </div>
              )}

              {openedResult.rewards.diamonds > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-sky-500/35 bg-sky-950/30 px-4 py-3">
                  <span className="flex items-center gap-2 text-sky-200">
                    <Gem className="h-4 w-4 text-sky-400" />
                    Diamond
                    {(openedResult.rewards.avatarDuplicateBonusDiamonds ?? 0) > 0 && (
                      <span className="text-[11px] text-sky-300/80">(Termasuk ganti pendua)</span>
                    )}
                  </span>
                  <span className="font-display text-lg font-bold tabular-nums text-white">
                    +{openedResult.rewards.diamonds}
                  </span>
                </div>
              )}

              {openedResult.rewards.adsTickets > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-purple-500/35 bg-purple-950/30 px-4 py-3">
                  <span className="flex items-center gap-2 text-purple-200">
                    <Ticket className="h-4 w-4 text-purple-400" />
                    Tiket Iklan
                  </span>
                  <span className="font-display text-lg font-bold tabular-nums text-white">
                    +{openedResult.rewards.adsTickets}
                  </span>
                </div>
              )}

              {(openedResult.rewards.roleCards && openedResult.rewards.roleCards.length > 0
                ? openedResult.rewards.roleCards
                : openedResult.rewards.roleCard
                ? [openedResult.rewards.roleCard]
                : []
              ).map((r, idx) => (
                <div
                  key={`${r}-${idx}`}
                  className="flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-left"
                >
                  <RolePortrait role={r} className="h-12 w-12 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-emerald-300">Kad Peranan Baharu</p>
                    <p className="truncate font-display text-base font-bold text-white">
                      +1 {BASIC_ROLES_INFO[r].name}
                    </p>
                  </div>
                </div>
              ))}

              {openedResult.rewards.advancedRoleCard && (
                <div className="flex items-center gap-3 rounded-xl border border-amber-400/60 bg-amber-950/35 px-4 py-3 text-left">
                  <RolePortrait
                    role={openedResult.rewards.advancedRoleCard.roleId}
                    className="h-14 w-14 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        {openedResult.rewards.advancedRoleCard.isNewUnlock
                          ? isEn
                            ? 'NEW ADVANCED ROLE UNLOCKED!'
                            : 'PERANAN LANJUTAN BAHARU DIBUKA!'
                          : isEn
                          ? 'DUPLICATE ADVANCED CARD (+1)'
                          : 'KAD PENDUA LANJUTAN (+1)'}
                      </p>
                      {openedResult.rewards.advancedRoleCard.isGuaranteed && (
                        <span className="rounded border border-amber-300/60 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200">
                          {isEn ? 'GUARANTEED' : 'DIJAMIN'}
                        </span>
                      )}
                    </div>
                    <p className="truncate font-display text-base font-bold text-white">
                      +1 {openedResult.rewards.advancedRoleCard.roleName}
                    </p>
                    <p className="text-[11px] tabular-nums text-amber-100/75">
                      {isEn
                        ? `Total owned: ${openedResult.rewards.advancedRoleCard.newCardCount} card(s)`
                        : `Jumlah dimiliki: ${openedResult.rewards.advancedRoleCard.newCardCount} kad`}
                    </p>
                  </div>
                </div>
              )}

              {awardedAvatarDef && (
                <div className="flex items-center gap-3 rounded-xl border border-[#facc15]/60 bg-[#eab308]/15 px-4 py-3 text-left">
                  <OwnedAvatarBadge avatarId={awardedAvatarDef.id} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#fde047]">
                      Avatar Eksklusif Diperoleh!
                    </p>
                    <p className="truncate font-display text-base font-bold text-white">
                      {awardedAvatarDef.name}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOpenedResult(null)}
              className="mt-6 min-h-[44px] w-full cursor-pointer rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f]"
            >
              TUTUP
            </button>
          </div>
        </div>
      )}

      {factSession && (
        <FactRewardModal
          session={factSession}
          onClaimed={handleFactClaimed}
          onCancelled={handleFactCancelled}
        />
      )}
    </div>
  );
};
