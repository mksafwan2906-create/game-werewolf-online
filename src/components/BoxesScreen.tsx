import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Crown,
  Gem,
  Gift,
  Layers,
  Lock,
  Package,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import { GOOD_BOX_CONFIG, RARE_BOX_CONFIG, type BoxId } from '../shared/economy.ts';
import {
  BASIC_ROLES_INFO,
  type BoxOpenResult,
  type FactRewardClaimResult,
  type FactRewardSessionView,
  type PublicUserProfile,
} from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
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
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
      }
      if (pendingUserRef.current) {
        onUserUpdatedRef.current(pendingUserRef.current);
        pendingUserRef.current = null;
      }
    };
  }, []);

  const serverOffsetMs = useMemo(
    () => user.luckyWheel.serverNow - Date.now(),
    [user.luckyWheel.serverNow],
  );
  const [nowLocal, setNowLocal] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowLocal(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const dailyCountdown = formatCountdown(user.dailyClaims.nextDailyResetAt, serverOffsetMs, nowLocal);

  const goodBoxFactProgress = user.dailyClaims.goodBoxFactProgress ?? 0;
  const goodBoxFactRequired = user.dailyClaims.goodBoxFactRequired ?? 5;
  const goodBoxFactReady = goodBoxFactProgress >= goodBoxFactRequired;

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
    if (result.boxResult) {
      setOpenedResult(result.boxResult);
    }
    setNotice({ kind: 'ok', text: result.message });
  };

  const handleFactCancelled = (msg: string) => {
    setFactSession(null);
    setNotice({ kind: 'err', text: msg });
  };

  const handleOpen = async (
    boxId: BoxId,
    method: 'FREE' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD',
  ) => {
    soundEngine.playSfx('click');
    if (boxId === 'LEGENDS') return;

    setNotice(null);
    setOpeningId(boxId);
    try {
      const res = await api.openBox(boxId, method);
      soundEngine.playSfx('boxOpen');
      pendingUserRef.current = res.user;
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
      }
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wider text-white">
                <Package className="h-5 w-5 text-[var(--accent-primary)]" />
                BOXES
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Buka kotak ganjaran harian. Tiada pembelian wang sebenar untuk kotak rawak.
              </p>
            </div>
          </div>

          <CurrencyBar user={user} />
        </header>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-5 py-3 text-xs">
          <span className="text-[var(--text-secondary)]">
            Reset kotak percuma harian menggunakan masa pelayan.
          </span>
          <span className="flex items-center gap-1.5 font-semibold tabular-nums text-[var(--accent-primary)]">
            <Clock className="h-3.5 w-3.5" />
            {dailyCountdown}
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
          {/* 1. RARE BOX (Purple fantasy theme) */}
          <div className="flex flex-col justify-between rounded-2xl border border-purple-500/50 bg-gradient-to-b from-purple-950/45 via-[#141022] to-[#0c0a14] p-6 shadow-[0_0_40px_rgba(168,85,247,0.14)]">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-purple-400/40 bg-purple-900/40 text-purple-300">
                  <Gift className={`h-7 w-7 ${openingId === 'RARE' ? 'animate-bounce' : ''}`} />
                </span>
                <span className="text-xs font-semibold text-purple-300">
                  {user.dailyClaims.rareBoxFreeClaimed ? 'Percuma Digunakan' : 'Percuma Hari Ini'}
                </span>
              </div>

              <h2 className="mt-5 font-display text-2xl font-bold text-white">RARE BOX</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-purple-100/75">
                Setiap ganjaran diundi secara berasingan — anda boleh menerima lebih daripada satu
                ganjaran serentak.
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
                    Ads Ticket (1)
                  </span>
                  <span className="font-bold tabular-nums text-purple-300">5%</span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {!user.dailyClaims.rareBoxFreeClaimed ? (
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={() => handleOpen('RARE', 'FREE')}
                  className="w-full rounded-xl bg-purple-600 px-4 py-3 text-xs font-bold tracking-[0.14em] text-white transition-colors hover:bg-purple-500 disabled:opacity-50"
                >
                  {openingId === 'RARE' ? 'MEMBUKA...' : 'BUKA PERCUMA'}
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={openingId !== null || startingFact !== null}
                    onClick={() => handleStartFactForBox('RARE')}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/50 bg-black/40 px-3 py-3 text-[11px] font-semibold tracking-wider text-white hover:border-purple-300 hover:bg-purple-950/40 disabled:opacity-45"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                    {startingFact === 'RARE' ? 'MEMULAKAN...' : 'FACT REWARD'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      openingId !== null || user.adsTickets < RARE_BOX_CONFIG.adsTicketCostAfterFree
                    }
                    onClick={() => handleOpen('RARE', 'ADS_TICKET')}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-3 text-xs font-bold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    1 TIKET
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 2. GOOD BOX (Gold & Emerald fantasy theme) */}
          <div className="flex flex-col justify-between rounded-2xl border border-amber-400/55 bg-gradient-to-b from-emerald-950/40 via-[#161a14] to-[#0c0e0c] p-6 shadow-[0_0_45px_rgba(200,162,74,0.16)]">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-900/35 text-amber-300">
                  <Package className={`h-7 w-7 ${openingId === 'GOOD' ? 'animate-bounce' : ''}`} />
                </span>
                <span className="text-xs font-semibold text-emerald-300">
                  {user.dailyClaims.goodBoxFreeClaimed ? 'Percuma Digunakan' : 'Percuma Hari Ini'}
                </span>
              </div>

              <h2 className="mt-5 font-display text-2xl font-bold text-white">GOOD BOX</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-amber-100/75">
                Dijamin memberikan Star, satu kad Basic Role rawak, dan Diamond (1–15) dalam satu
                pembukaan.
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
                    1 Kad Basic Role Rawak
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
                    Ads Ticket (1)
                  </span>
                  <span className="font-bold tabular-nums text-purple-300">10%</span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2">
              {!user.dailyClaims.goodBoxFreeClaimed ? (
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={() => handleOpen('GOOD', 'FREE')}
                  className="w-full rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                >
                  {openingId === 'GOOD' ? 'MEMBUKA...' : 'BUKA PERCUMA'}
                </button>
              ) : (
                <>
                  {/* 5-Session Fact Reward Progress Strip */}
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
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45"
                    >
                      <Package className="h-3.5 w-3.5" />
                      {openingId === 'GOOD' ? 'MEMBUKA...' : 'OPEN GOOD BOX'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={openingId !== null || startingFact !== null}
                      onClick={() => handleStartFactForBox('GOOD')}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-black/40 px-4 py-2.5 text-xs font-semibold text-amber-100 hover:border-amber-300 hover:bg-amber-950/35 disabled:opacity-45"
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
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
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
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      5 TIKET
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3. LEGENDS BOX (Crimson / dark gold — LOCKED COMING SOON) */}
          <div
            aria-disabled="true"
            className="flex flex-col justify-between rounded-2xl border border-red-500/35 bg-gradient-to-b from-red-950/35 via-[#181012] to-[#0c0809] p-6 opacity-80"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-400/35 bg-red-950/50 text-red-300">
                  <Crown className="h-7 w-7" />
                </span>
                <span className="flex items-center gap-1 text-xs font-semibold tracking-wider text-amber-300">
                  <Lock className="h-3.5 w-3.5" />
                  COMING SOON
                </span>
              </div>

              <h2 className="mt-5 font-display text-2xl font-bold text-[#e7dada]">LEGENDS BOX</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                Kotak legenda tertinggi yang akan diperkenalkan bersama set Advance Roles pada kemas
                kini akan datang.
              </p>
            </div>

            <button
              type="button"
              disabled
              className="mt-6 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/45 px-4 py-3 text-xs font-bold tracking-[0.16em] text-[var(--text-muted)]"
            >
              <Lock className="h-3.5 w-3.5" />
              COMING SOON
            </button>
          </div>
        </div>
      </div>

      {/* Box Reward Reveal Modal */}
      {openedResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-[var(--accent-primary)] bg-gradient-to-b from-[#1e1a12] to-[#0d0d14] p-7 text-center shadow-2xl animate-rise-fade">
            <button
              type="button"
              onClick={() => setOpenedResult(null)}
              aria-label="Tutup ganjaran kotak"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-[var(--text-secondary)] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-xs font-semibold tracking-[0.18em] text-[var(--accent-primary)]">
              {openedResult.boxId === 'RARE' ? 'RARE BOX DIBUKA' : 'GOOD BOX DIBUKA'}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">
              Ganjaran Anda!
            </h2>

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
                    Ads Ticket
                  </span>
                  <span className="font-display text-lg font-bold tabular-nums text-white">
                    +{openedResult.rewards.adsTickets}
                  </span>
                </div>
              )}

              {openedResult.rewards.roleCard && (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-left">
                  <RolePortrait
                    role={openedResult.rewards.roleCard}
                    className="h-12 w-12 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-emerald-300">Kad Role Baharu</p>
                    <p className="truncate font-display text-base font-bold text-white">
                      +1 {BASIC_ROLES_INFO[openedResult.rewards.roleCard].name}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOpenedResult(null)}
              className="mt-6 w-full rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f]"
            >
              TUTUP
            </button>
          </div>
        </div>
      )}

      {/* Full-screen 30-second Fact Reward reading session */}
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
