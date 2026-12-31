import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Clock, Gem, RotateCw, Star, Ticket, Trophy } from 'lucide-react';
import { LUCKY_WHEEL_PROBABILITIES, LUCKY_WHEEL_SLICES } from '../shared/economy.ts';
import type { PublicUserProfile, WheelSpinResult } from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
import { CurrencyBar, formatCountdown } from './CurrencyBar.tsx';
import { BG_NIGHT_PATH } from './RoleArt.tsx';

interface LuckyWheelScreenProps {
  user: PublicUserProfile;
  onBack: () => void;
  onUserUpdated: (user: PublicUserProfile) => void;
}

const SLICE_COUNT = LUCKY_WHEEL_SLICES.length; // 10
const SLICE_DEG = 360 / SLICE_COUNT; // 36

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

  const canSpinNow =
    !user.luckyWheel.nextSpinAt || nowLocal + serverOffsetMs >= user.luckyWheel.nextSpinAt;
  const countdown = formatCountdown(user.luckyWheel.nextSpinAt, serverOffsetMs, nowLocal);

  const handleSpin = async () => {
    if (spinning || !canSpinNow) return;
    soundEngine.playSfx('click');
    setError(null);
    setReward(null);
    setSpinning(true);

    try {
      const result = await api.spinLuckyWheel();
      // Land slice center precisely beneath the top pointer (0 deg)
      const sliceCenter = result.sliceIndex * SLICE_DEG + SLICE_DEG / 2;
      const targetMod = (360 - sliceCenter) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const nextRotation = rotation + 360 * 6 + delta;
      setRotation(nextRotation);

      pendingUserRef.current = result.user;

      // Clear any leftover timers before scheduling new deceleration ticks
      for (const tid of timersRef.current) window.clearTimeout(tid);
      timersRef.current = [];

      // Play subtle spin clicks during deceleration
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wider text-white">
                <RotateCw className="h-5 w-5 text-[var(--accent-primary)]" />
                LUCKY WHEEL
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Satu pusingan percuma setiap 24 jam mengikut masa pelayan.
              </p>
            </div>
          </div>

          <CurrencyBar user={user} />
        </header>

        <div className="grid items-center gap-8 lg:grid-cols-12">
          {/* Wheel canvas */}
          <div className="flex flex-col items-center lg:col-span-7">
            <div className="relative flex items-center justify-center">
              {/* Top Pointer */}
              <div
                aria-hidden="true"
                className="absolute -top-3 z-20 h-0 w-0 border-l-[14px] border-r-[14px] border-t-[26px] border-l-transparent border-r-transparent border-t-[var(--accent-primary)] drop-shadow-[0_4px_10px_rgba(200,162,74,0.65)]"
              />

              {/* Outer glowing rim */}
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

            <button
              type="button"
              disabled={spinning || !canSpinNow}
              onClick={handleSpin}
              className="mt-7 flex min-w-[240px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-8 py-4 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
              {spinning ? 'MEMUTAR...' : canSpinNow ? 'PUSING SEKARANG' : `DIKUNCI · ${countdown}`}
            </button>

            {error && (
              <p role="alert" className="mt-3 text-xs text-red-300">
                {error}
              </p>
            )}
          </div>

          {/* Info & Reward reveal panel */}
          <div className="space-y-5 lg:col-span-5">
            {reward && (
              <div className="rounded-2xl border border-[var(--accent-primary)] bg-gradient-to-b from-[var(--accent-primary)]/20 to-[var(--bg-surface)] p-6 text-center animate-rise-fade">
                <Trophy className="mx-auto h-10 w-10 text-[var(--accent-primary)]" />
                <p className="mt-2 text-xs font-semibold tracking-[0.18em] text-[var(--accent-primary)]">
                  GANJARAN DIPEROLEH
                </p>
                <h2 className="mt-1 font-display text-3xl font-bold text-white">{reward.label}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Baki akaun anda telah dikemas kini secara kekal.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h2 className="font-display text-base font-bold text-white">
                Jadual Kebarangkalian
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Jumlah peluang tepat 100%, ditentukan secara rawak oleh pelayan.
              </p>

              <div className="mt-4 space-y-3 divide-y divide-white/8">
                {LUCKY_WHEEL_PROBABILITIES.map((item) => (
                  <div
                    key={item.currency}
                    className="flex items-center justify-between pt-3 first:pt-0 text-sm"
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
                  Tuntutan Seterusnya
                </span>
                <span className="font-display text-base font-bold tabular-nums text-white">
                  {canSpinNow ? 'TERSEDIA' : countdown}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                Reset tepat 24 jam selepas pusingan sebelumnya mengikut masa pelayan.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
