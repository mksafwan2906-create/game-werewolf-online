import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Leaf,
  Loader2,
  LogOut,
  Orbit,
  PawPrint,
  ScrollText,
  X,
} from 'lucide-react';
import type { FactRewardClaimResult, FactRewardSessionView } from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';

interface FactRewardModalProps {
  session: FactRewardSessionView;
  onClaimed: (result: FactRewardClaimResult) => void;
  onCancelled: (message: string) => void;
}

const CategoryEmblem: React.FC<{ category: string; accentHex: string }> = ({
  category,
  accentHex,
}) => {
  const iconProps = { className: 'h-12 w-12', style: { color: accentHex } };
  switch (category) {
    case 'ANGKASA':
      return <Orbit {...iconProps} />;
    case 'HAIWAN':
      return <PawPrint {...iconProps} />;
    case 'SEJARAH':
      return <ScrollText {...iconProps} />;
    case 'SAINS':
      return <Atom {...iconProps} />;
    case 'TEKNOLOGI':
      return <Cpu {...iconProps} />;
    case 'ALAM':
      return <Leaf {...iconProps} />;
    case 'PSIKOLOGI':
      return <Brain {...iconProps} />;
    case 'MISTERI':
    default:
      return <Compass {...iconProps} />;
  }
};

export const FactRewardModal: React.FC<FactRewardModalProps> = ({
  session,
  onClaimed,
  onCancelled,
}) => {
  // Align local ticking with server clock so countdown matches server validation strictly
  const mountLocalMsRef = useRef<number>(Date.now());
  const serverDeltaRef = useRef<number>(session.serverNow - mountLocalMsRef.current);
  const [nowLocalMs, setNowLocalMs] = useState<number>(() => Date.now());
  const [claiming, setClaiming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowLocalMs(Date.now());
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  const totalMs = session.durationSeconds * 1000;
  const approxServerNow = nowLocalMs + serverDeltaRef.current;
  const elapsedMs = Math.max(0, approxServerNow - session.startedAtMs);
  const remainingMs = Math.max(0, totalMs - elapsedMs);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressRatio = Math.min(1, elapsedMs / totalMs);
  const isReady = remainingMs <= 0;

  const rewardLabel = useMemo(() => {
    if (session.purpose === 'DAILY_STAR') return 'Ganjaran: +30 Star Tambahan';
    if (session.purpose === 'RARE_BOX') return 'Ganjaran: Buka 1 Rare Box';
    return `Ganjaran: Sesi ${session.goodBoxProgress + 1}/${session.goodBoxRequired} Good Box`;
  }, [session.purpose, session.goodBoxProgress, session.goodBoxRequired]);

  const handleCancel = async () => {
    if (claiming || cancelling) return;
    soundEngine.playSfx('click');
    setCancelling(true);
    try {
      await api.cancelFactReward(session.sessionId);
    } catch {
      // Ignore network hiccup on cancel — server won't reward uncompleted session
    } finally {
      setCancelling(false);
      onCancelled('Sesi bacaan dibatalkan. Tiada ganjaran diberikan.');
    }
  };

  const handleClaim = async () => {
    if (!isReady || claiming || cancelling) return;
    soundEngine.playSfx('click');
    setClaiming(true);
    setError(null);
    try {
      const result = await api.claimFactReward(session.sessionId);
      soundEngine.playSfx(result.boxResult ? 'boxOpen' : 'reward');
      onClaimed(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menuntut ganjaran.');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-y-auto bg-[#07070c]/98 p-5 text-[var(--text-primary)] backdrop-blur-md sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fact-reward-title"
    >
      {/* Subtle category-tinted ambient halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          background: `radial-gradient(ellipse at 50% 25%, ${session.fact.accentHex} 0%, transparent 62%)`,
        }}
      />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/50"
            style={{ color: session.fact.accentHex }}
          >
            <BookOpen className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-xs font-bold tracking-[0.18em] text-[var(--accent-primary)] sm:text-sm">
              FACT REWARD — {session.durationSeconds} SECONDS
            </p>
            <p className="truncate text-xs text-[var(--text-secondary)]">{rewardLabel}</p>
          </div>
        </div>

        <button
          type="button"
          disabled={claiming || cancelling}
          onClick={handleCancel}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/35 px-3 text-xs font-semibold text-red-200 transition-colors hover:bg-red-900/55 disabled:opacity-50"
          aria-label="Keluar dan batal bacaan"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{cancelling ? 'MEMBATALKAN...' : 'KELUAR'}</span>
          <X className="h-3.5 w-3.5 sm:hidden" />
        </button>
      </header>

      {/* Main Fact Reading Card */}
      <main className="relative z-10 mx-auto my-8 w-full max-w-2xl">
        <div className="rounded-3xl border border-white/12 bg-[var(--bg-surface)]/95 p-7 shadow-2xl sm:p-10">
          {/* Status + Category Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className="rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wider uppercase"
              style={{
                borderColor: `${session.fact.accentHex}55`,
                color: session.fact.accentHex,
                backgroundColor: `${session.fact.accentHex}14`,
              }}
            >
              {session.fact.categoryLabel}
            </span>

            <span
              className={`flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] ${
                isReady ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {isReady ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  SELESAI
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4" />
                  BACAAN SEDANG BERLANGSUNG
                </>
              )}
            </span>
          </div>

          {/* Illustration Emblem */}
          <div className="my-7 flex justify-center">
            <div
              className="relative flex h-28 w-28 items-center justify-center rounded-full border bg-black/45 shadow-lg"
              style={{
                borderColor: `${session.fact.accentHex}55`,
                boxShadow: `0 0 42px ${session.fact.accentHex}24`,
              }}
            >
              <CategoryEmblem
                category={session.fact.category}
                accentHex={session.fact.accentHex}
              />
            </div>
          </div>

          {/* Heading & Fact Content */}
          <div className="text-center">
            <p className="font-display text-xs font-bold tracking-[0.22em] text-[var(--accent-primary)]">
              FAKTA MENARIK
            </p>
            <h2
              id="fact-reward-title"
              className="mt-2 font-display text-2xl font-bold leading-snug text-white sm:text-3xl"
            >
              {session.fact.title}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[#e6e0ee] sm:text-lg">
              {session.fact.content}
            </p>
          </div>

          {/* Progress Bar & Live 30s Timer */}
          <div className="mt-8 rounded-2xl border border-white/10 bg-black/40 p-5">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                {isReady ? 'Tempoh bacaan lengkap!' : 'Sila baca fakta ini sehingga selesai'}
              </span>
              <span className="font-display text-base font-bold tabular-nums text-white">
                {isReady ? '0s' : `${remainingSec}s`}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full origin-left rounded-full transition-transform duration-200 ease-linear"
                style={{
                  transform: `scaleX(${progressRatio})`,
                  backgroundColor: isReady ? '#34d399' : session.fact.accentHex,
                }}
              />
            </div>

            {session.purpose === 'GOOD_BOX' && (
              <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-muted)]">Kemajuan Good Box</span>
                <span className="font-semibold tabular-nums text-[var(--accent-primary)]">
                  SESI {session.goodBoxProgress + 1}/{session.goodBoxRequired}
                </span>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-500/45 bg-red-950/40 px-4 py-2.5 text-center text-xs text-red-200"
            >
              {error}
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={claiming || cancelling}
              onClick={handleCancel}
              className="rounded-xl border border-white/20 bg-black/35 px-5 py-3.5 text-xs font-semibold tracking-[0.14em] text-[var(--text-secondary)] transition-colors hover:border-red-400/50 hover:text-white disabled:opacity-50"
            >
              {cancelling ? 'MEMBATALKAN...' : 'BATAL'}
            </button>
            <button
              type="button"
              disabled={!isReady || claiming || cancelling}
              onClick={handleClaim}
              className="flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3.5 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:bg-white/12 disabled:text-[var(--text-muted)]"
            >
              {claiming && <Loader2 className="h-4 w-4 animate-spin" />}
              {claiming
                ? 'MENGESAHKAN...'
                : isReady
                ? 'CLAIM REWARD'
                : `MENUNGGU... (${remainingSec}s)`}
            </button>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-2xl text-center text-xs text-[var(--text-muted)]">
        Tempoh bacaan disahkan oleh pelayan. Jika anda keluar sebelum pemasa tamat, sesi ini
        dibatalkan dan tiada ganjaran diberikan.
      </footer>
    </div>
  );
};
