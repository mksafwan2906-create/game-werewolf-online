import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Gem,
  History,
  RotateCw,
  Sparkles,
  Star,
  Ticket,
  Trophy,
} from 'lucide-react';
import {
  LUCKY_WHEEL_PROBABILITIES,
  LUCKY_WHEEL_SLICES,
  LUCKY_WHEEL_TICKET_COST,
} from '../shared/economy.ts';
import type {
  FactRewardClaimResult,
  FactRewardSessionView,
  PublicUserProfile,
  WheelSpinResult,
} from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
import { CurrencyBar, formatCountdown } from './CurrencyBar.tsx';
import { FactRewardModal } from './FactRewardModal.tsx';
import { BG_NIGHT_PATH } from './RoleArt.tsx';

interface LuckyWheelScreenProps {
  user: PublicUserProfile;
  onBack: () => void;
  onUserUpdated: (user: PublicUserProfile) => void;
}

const SLICE_COUNT = LUCKY_WHEEL_SLICES.length;
const SLICE_DEG = 360 / SLICE_COUNT;

function describeArcSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const rad1 = ((startAngle - 90) * Math.PI) / 180;
  const rad2 = ((endAngle - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad1);
  const y1 = cy + r * Math.sin(rad1);
  const x2 = cx + r * Math.cos(rad2);
  const y2 = cy + r * Math.sin(rad2);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export const LuckyWheelScreen: React.FC<LuckyWheelScreenProps> = ({
  user,
  onBack,
  onUserUpdated,
}) => {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [reward, setReward] = useState<WheelSpinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [startingFact, setStartingFact] = useState(false);
  const [factSession, setFactSession] = useState<FactRewardSessionView | null>(null);

  const timersRef = useRef<number[]>([]);
  const pendingUserRef = useRef<PublicUserProfile | null>(null);
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;

  useEffect(() => {
    return () => {
      for (const tid of timersRef.current) window.clearTimeout(tid);
      timersRef.current = [];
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

  const canFreeSpinNow =
    !user.luckyWheel.nextSpinAt || nowLocal + serverOffsetMs >= user.luckyWheel.nextSpinAt;
  const countdown = formatCountdown(user.luckyWheel.nextSpinAt, serverOffsetMs, nowLocal);
  const bonusSpins = user.luckyWheel.bonusSpins ?? 0;

  const handleSpin = async (method: 'FREE' | 'BONUS' | 'ADS_TICKET') => {
    if (spinning) return;
    soundEngine.playSfx('click');
    setError(null);
    setNotice(null);
    setReward(null);
    setSpinning(true);

    try {
      const result = await api.spinLuckyWheel(method);
      const sliceCenter = result.sliceIndex * SLICE_DEG + SLICE_DEG / 2;
      const targetMod = (360 - sliceCenter) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const nextRotation = rotation + 360 * 6 + delta;
      setRotation(nextRotation);

      pendingUserRef.current = result.user;

      for (const tid of timersRef.current) window.clearTimeout(tid);
      timersRef.current = [];

      [0, 320, 680, 1100, 1650, 2350, 3200].forEach((ms) => {
        const tid = window.setTimeout(() => soundEngine.playSfx('wheelTick'), ms);
        timersRef.current.push(tid);
      });

      const doneTid = window.setTimeout(() => {
        pendingUserRef.current = null;
        setSpinning(false);
        setReward(result);
        onUserUpdated(result.user);
        soundEngine.playSfx('reward');
      }, 4200);
      timersRef.current.push(doneTid);
    } catch (err) {
      setSpinning(false);
      setError(err instanceof Error ? err.message : 'Gagal memutar roda.');
    }
  };

  const handleStartFact = async () => {
    if (spinning || startingFact) return;
    soundEngine.playSfx('click');
    setError(null);
    setNotice(null);
    setStartingFact(true);
    try {
      const session = await api.startFactReward('LUCKY_WHEEL');
      setFactSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulakan sesi Fact Reward.');
    } finally {
      setStartingFact(false);
    }
  };

  const handleFactClaimed = (result: FactRewardClaimResult) => {
    setFactSession(null);
    onUserUpdated(result.user);
    setNotice(result.message);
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
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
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
                <RotateCw className="h-5 w-5 text-[var(--accent-primary)]" />
                RODA BERTUAH
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                1 pusingan percuma setiap 24 jam (masa pelayan), serta pusingan tambahan melalui
                Bonus, Fact Reward 30 saat atau Tiket Iklan.
              </p>
            </div>
          </div>

          <CurrencyBar user={user} />
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Kanvas Roda */}
          <div className="flex flex-col items-center lg:col-span-7">
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute -top-3 z-20 h-0 w-0 border-l-[14px] border-r-[14px] border-t-[26px] border-l-transparent border-r-transparent border-t-[var(--accent-primary)] drop-shadow-[0_4px_10px_rgba(200,162,74,0.65)]"
              />

              <div className="rounded-full border-4 border-[var(--accent-primary)]/75 bg-black/60 p-3 shadow-[0_0_55px_rgba(200,162,74,0.22)]">
                <svg
                  viewBox="0 0 320 320"
                  className="h-72 w-72 sm:h-96 sm:w-96"
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: spinning
                      ? 'transform 4.1s cubic-bezier(0.12, 0.8, 0.14, 1)'
                      : 'none',
                  }}
                >
                  {LUCKY_WHEEL_SLICES.map((slice) => {
                    const start = slice.index * SLICE_DEG;
                    const end = start + SLICE_DEG;
                    const mid = start + SLICE_DEG / 2;
                    const rad = ((mid - 90) * Math.PI) / 180;
                    const tx = 160 + 104 * Math.cos(rad);
                    const ty = 160 + 104 * Math.sin(rad);

                    return (
                      <g key={slice.index}>
                        <path
                          d={describeArcSlice(160, 160, 152, start, end)}
                          fill={slice.color}
                          stroke="rgba(255,255,255,0.18)"
                          strokeWidth="1.5"
                        />
                        <text
                          x={tx}
                          y={ty}
                          fill={slice.accent}
                          fontSize="11"
                          fontWeight="700"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${mid}, ${tx}, ${ty})`}
                        >
                          {slice.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="160" cy="160" r="28" fill="#0d0d14" stroke="#c8a24a" strokeWidth="3" />
                  <circle cx="160" cy="160" r="8" fill="#c8a24a" />
                </svg>
              </div>
            </div>

            {/* Butang Pusingan */}
            <div className="mt-7 w-full max-w-md space-y-2.5">
              {bonusSpins > 0 && (
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => handleSpin('BONUS')}
                  className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#facc15]/75 bg-[#eab308]/20 px-6 py-3 text-xs font-bold tracking-[0.14em] text-[#fef08a] transition hover:bg-[#eab308]/35 disabled:opacity-45"
                >
                  <Sparkles className="h-4 w-4" />
                  {spinning ? 'MEMUTAR...' : `PUSING GUNA BONUS (${bonusSpins} TERSISA)`}
                </button>
              )}

              <button
                type="button"
                disabled={spinning || !canFreeSpinNow}
                onClick={() => handleSpin('FREE')}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-8 py-3.5 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
                {spinning ? 'MEMUTAR...' : canFreeSpinNow ? 'PUSING PERCUMA' : `RESET · ${countdown}`}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={spinning || startingFact}
                  onClick={handleStartFact}
                  className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-purple-400/50 bg-black/40 px-3 py-2.5 text-xs font-semibold text-white hover:border-purple-300 hover:bg-purple-950/40 disabled:opacity-45"
                >
                  <BookOpen className="h-3.5 w-3.5 text-purple-300" />
                  {startingFact ? 'MEMULAKAN...' : 'BACA FAKTA (+1 SPIN)'}
                </button>
                <button
                  type="button"
                  disabled={spinning || user.adsTickets < LUCKY_WHEEL_TICKET_COST}
                  onClick={() => handleSpin('ADS_TICKET')}
                  className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  GUNA 1 TIKET
                </button>
              </div>
            </div>

            {notice && (
              <p role="status" className="mt-3 text-center text-xs text-emerald-300">
                {notice}
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-center text-xs text-red-300">
                {error}
              </p>
            )}
          </div>

          {/* Panel Maklumat & Rekod */}
          <div className="space-y-5 lg:col-span-5">
            {reward && (
              <div className="animate-rise-fade rounded-2xl border border-[var(--accent-primary)] bg-gradient-to-b from-[var(--accent-primary)]/20 to-[var(--bg-surface)] p-6 text-center">
                <Trophy className="mx-auto h-10 w-10 text-[var(--accent-primary)]" />
                <p className="mt-2 text-xs font-semibold tracking-[0.18em] text-[var(--accent-primary)]">
                  GANJARAN DIPEROLEH
                </p>
                <h2 className="mt-1 font-display text-3xl font-bold text-white">{reward.label}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Ganjaran telah dimasukkan terus ke baki akaun anda.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h2 className="font-display text-base font-bold text-white">Jadual Kebarangkalian</h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Jumlah peluang tepat 100%, dikira secara rawak di pelayan.
              </p>

              <div className="mt-4 space-y-3 divide-y divide-white/8">
                {LUCKY_WHEEL_PROBABILITIES.map((item) => (
                  <div
                    key={item.currency}
                    className="flex items-center justify-between pt-3 text-sm first:pt-0"
                  >
                    <span className="flex items-center gap-2.5 text-white">
                      {item.currency === 'STAR' && (
                        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      )}
                      {item.currency === 'DIAMOND' && <Gem className="h-4 w-4 text-sky-400" />}
                      {item.currency === 'ADS_TICKET' && (
                        <Ticket className="h-4 w-4 text-purple-400" />
                      )}
                      {item.label}
                    </span>
                    <span className="font-display text-base font-bold tabular-nums text-[var(--accent-primary)]">
                      {item.probability}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <Clock className="h-4 w-4 text-[var(--accent-primary)]" />
                  Pusingan Percuma Seterusnya
                </span>
                <span className="font-display text-base font-bold tabular-nums text-white">
                  {canFreeSpinNow ? 'TERSEDIA' : countdown}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                Kiraan masa berjalan di pelayan walaupun anda log keluar atau menutup aplikasi.
              </p>
            </div>

            {user.luckyWheel.history && user.luckyWheel.history.length > 0 && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <h2 className="font-display flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                  <History className="h-4 w-4" />
                  Rekod Pusingan Terkini
                </h2>
                <ul className="mt-3 divide-y divide-white/8 text-xs">
                  {user.luckyWheel.history.slice(0, 5).map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="font-semibold text-white">
                        {h.label}{' '}
                        <span className="font-normal text-[var(--text-muted)]">
                          ({h.method === 'FREE' ? 'Percuma' : h.method === 'BONUS' ? 'Bonus' : 'Tiket'})
                        </span>
                      </span>
                      <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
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
              </div>
            )}
          </div>
        </div>
      </div>

      {factSession && (
        <FactRewardModal
          session={factSession}
          onClaimed={handleFactClaimed}
          onCancelled={(msg) => {
            setFactSession(null);
            setError(msg);
          }}
        />
      )}
    </div>
  );
};
