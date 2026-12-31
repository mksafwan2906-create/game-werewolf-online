import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Gem, Star, Ticket, Sparkles } from 'lucide-react';
import { DIAMOND_TASKS_BONUS_TICKETS } from '../shared/economy.ts';
import type { PublicUserProfile, TaskProgressItem } from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { CurrencyBar } from './CurrencyBar.tsx';

interface TasksScreenProps {
  user: PublicUserProfile;
  onUserUpdated: (user: PublicUserProfile) => void;
  onBack: () => void;
  onOpenShop: () => void;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TasksScreen({ user, onUserUpdated, onBack, onOpenShop }: TasksScreenProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const tasks = user.tasks;
  const starDoneCount = tasks.starTasks.filter((t) => t.completed).length;
  const diamondDoneCount = tasks.diamondTasks.filter((t) => t.completed).length;

  async function handleClaimTask(task: TaskProgressItem) {
    if (busyId || !task.completed || task.claimed) return;
    setBusyId(task.id);
    setFeedback(null);
    try {
      const res = await api.claimTask(task.id);
      onUserUpdated(res.user);
      setFeedback({ kind: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menuntut ganjaran tugasan.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleClaimDiamondBonus() {
    if (busyId || !tasks.diamondAllCompleted || tasks.diamondBonusTicketClaimed) return;
    setBusyId('DIAMOND_BONUS');
    setFeedback(null);
    try {
      const res = await api.claimDiamondBonus();
      onUserUpdated(res.user);
      setFeedback({ kind: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menuntut bonus Tiket Iklan.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function renderTaskCard(task: TaskProgressItem) {
    const pct = Math.min(100, Math.round((task.progress / Math.max(1, task.target)) * 100));
    const isStar = task.group === 'STAR';
    const claimable = task.completed && !task.claimed;

    return (
      <div
        key={task.id}
        className={`flex flex-col justify-between gap-4 rounded-lg border p-4 transition sm:flex-row sm:items-center ${
          claimable
            ? 'border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/10'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/95'
        }`}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
              {task.title}
            </h3>
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                isStar ? 'text-[#fde047]' : 'text-[#7dd3fc]'
              }`}
            >
              {isStar ? <Star className="h-3.5 w-3.5" /> : <Gem className="h-3.5 w-3.5" />}
              +{isStar ? `${task.rewardStars} Star` : `${task.rewardDiamonds} Diamond`}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{task.description}</p>
          <div className="space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isStar ? 'bg-[#eab308]' : 'bg-[#38bdf8]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              Kemajuan: {task.progress}/{task.target}
            </p>
          </div>
        </div>

        <div className="shrink-0 sm:w-36">
          {task.claimed ? (
            <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-[#10b981]/30 bg-[#10b981]/10 px-3 text-xs font-semibold text-[#6ee7b7]">
              <CheckCircle2 className="h-4 w-4" />
              Dituntut
            </div>
          ) : claimable ? (
            <button
              type="button"
              disabled={busyId === task.id}
              onClick={() => handleClaimTask(task)}
              className={`min-h-[42px] w-full cursor-pointer rounded-md px-3 text-xs font-bold uppercase tracking-[0.12em] transition disabled:opacity-50 ${
                isStar
                  ? 'bg-[#eab308] text-[#090703] hover:bg-[#facc15]'
                  : 'bg-[#38bdf8] text-[#06121f] hover:bg-[#7dd3fc]'
              }`}
            >
              {busyId === task.id ? 'Memproses...' : 'Tuntut'}
            </button>
          ) : (
            <div className="flex min-h-[42px] items-center justify-center rounded-md border border-white/10 bg-white/5 px-3 text-xs font-semibold text-[var(--text-muted)]">
              Belum Selesai
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-black/30 px-4 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <CurrencyBar user={user} compact />
          <button
            type="button"
            onClick={onOpenShop}
            className="min-h-9 rounded-md border border-amber-500/40 bg-amber-950/35 px-3 text-xs font-semibold text-amber-200 transition hover:border-amber-400 hover:bg-amber-900/45"
          >
            Kedai
          </button>
        </div>
      </div>

      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-primary)]">
            Pusat Misi Harian
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[var(--text-primary)]">
            Tugasan Harian
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Selesaikan Tugasan Star dan Tugasan Diamond setiap hari sebelum masa reset tengah malam (waktu Malaysia).
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-black/35 px-3.5 py-2 text-xs text-[var(--text-secondary)] tabular-nums">
          <Clock className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>Reset seterusnya: {formatCountdown(tasks.nextResetAt, nowMs)}</span>
        </div>
      </header>

      {feedback && (
        <div
          className={`mb-5 rounded-md border px-4 py-3 text-xs ${
            feedback.kind === 'ok'
              ? 'border-[#10b981]/40 bg-[#10b981]/10 text-[#a7f3d0]'
              : 'border-[#ef4444]/40 bg-[#ef4444]/10 text-[#fca5a5]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Bahagian 1: Tugasan Diamond (3 Tugasan × 3 DM + Bonus 1 Tiket Iklan) */}
      <section className="mb-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#bae6fd]">
            <Gem className="h-5 w-5 text-[#38bdf8]" />
            Tugasan Diamond
          </h2>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            {diamondDoneCount}/{tasks.diamondTasks.length} Selesai · Setiap tugasan memberi tepat +3 Diamond
          </span>
        </div>

        <div className="rounded-lg border border-[#38bdf8]/35 bg-gradient-to-r from-[#0e2236]/80 via-[#15182d]/80 to-[#1f1332]/80 p-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#c084fc]/40 bg-[#c084fc]/15 text-[#e9d5ff]">
                <Ticket className="h-5 w-5" />
              </div>
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-[#e9d5ff]" />
                  Bonus Lengkapkan Semua 3 Tugasan Diamond
                </h3>
                <p className="mt-0.5 text-xs text-[#cbd5e1]">
                  Terima bonus tepat <strong className="text-[#e9d5ff]">+{DIAMOND_TASKS_BONUS_TICKETS} Tiket Iklan</strong> sekali sehari selepas ketiga-tiga tugasan selesai ({diamondDoneCount}/3).
                </p>
              </div>
            </div>

            <div className="shrink-0 sm:w-44">
              {tasks.diamondBonusTicketClaimed ? (
                <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-[#10b981]/35 bg-[#10b981]/15 px-3 text-xs font-semibold text-[#6ee7b7]">
                  <CheckCircle2 className="h-4 w-4" />
                  Bonus Dituntut
                </div>
              ) : tasks.diamondAllCompleted ? (
                <button
                  type="button"
                  disabled={busyId === 'DIAMOND_BONUS'}
                  onClick={handleClaimDiamondBonus}
                  className="min-h-[42px] w-full cursor-pointer rounded-md bg-[#a855f7] px-3 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-[#c084fc] disabled:opacity-50"
                >
                  {busyId === 'DIAMOND_BONUS' ? 'Memproses...' : 'Tuntut +1 Tiket'}
                </button>
              ) : (
                <div className="flex min-h-[42px] items-center justify-center rounded-md border border-white/15 bg-black/25 px-3 text-xs text-[#cbd5e1] tabular-nums">
                  {diamondDoneCount}/3 Selesai
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3">{tasks.diamondTasks.map(renderTaskCard)}</div>
      </section>

      {/* Bahagian 2: Tugasan Star Harian (5 Tugasan) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#fef08a]">
            <Star className="h-5 w-5 text-[#eab308]" />
            Tugasan Star Harian
          </h2>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            {starDoneCount}/{tasks.starTasks.length} Selesai · Ganjaran meningkat mengikut kesukaran
          </span>
        </div>

        <div className="space-y-3">{tasks.starTasks.map(renderTaskCard)}</div>
      </section>
    </div>
  );
}
