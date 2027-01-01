import React, { useEffect, useState } from 'react';
import type { LanguageCode } from '../shared/types.ts';
import { resolveLang } from '../shared/i18n.ts';
import { BG_NIGHT_PATH, BrokenRolesLogo } from './RoleArt.tsx';

interface LoadingScreenProps {
  mode?: 'boot' | 'game';
  lang?: LanguageCode;
  statusText?: string;
  onComplete?: () => void;
}

const BOOT_MESSAGES_MS = [
  { at: 0, text: 'LOADING SCREEN...' },
  { at: 45, text: 'MENYEDIAKAN DUNIA PERMAINAN...' },
  { at: 85, text: 'HAMPIR SEDIA...' },
];

const BOOT_MESSAGES_EN = [
  { at: 0, text: 'LOADING GAME...' },
  { at: 45, text: 'PREPARING RAVENCREST VILLAGE...' },
  { at: 85, text: 'ALMOST READY...' },
];

const GAME_MESSAGES_MS = [
  { at: 0, text: 'MENYEDIAKAN PERMAINAN...' },
  { at: 28, text: 'MENYEDIAKAN PEMAIN DAN BOT...' },
  { at: 58, text: 'MENGAGIHKAN ROLE SECARA RAHSIA...' },
  { at: 84, text: 'MENGESAHKAN SEMUA ROLE...' },
];

const GAME_MESSAGES_EN = [
  { at: 0, text: 'PREPARING MATCH...' },
  { at: 28, text: 'SETTING UP PLAYERS AND BOTS...' },
  { at: 58, text: 'ASSIGNING ROLES SECRETLY...' },
  { at: 84, text: 'VERIFYING ALL ROLES...' },
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  mode = 'boot',
  lang: langProp,
  statusText,
  onComplete,
}) => {
  const lang = resolveLang(langProp);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = mode === 'game' ? 1850 : 1550;
    let rafId = 0;
    let doneTimer = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (elapsed < duration) {
        rafId = requestAnimationFrame(tick);
      } else if (onComplete) {
        doneTimer = window.setTimeout(onComplete, 200);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (doneTimer) window.clearTimeout(doneTimer);
    };
  }, [mode, onComplete]);

  const stages =
    mode === 'game'
      ? lang === 'en'
        ? GAME_MESSAGES_EN
        : GAME_MESSAGES_MS
      : lang === 'en'
      ? BOOT_MESSAGES_EN
      : BOOT_MESSAGES_MS;
  const derivedText =
    statusText ||
    [...stages].reverse().find((s) => progress >= s.at)?.text ||
    (mode === 'game'
      ? lang === 'en'
        ? 'PREPARING MATCH...'
        : 'MENYEDIAKAN PERMAINAN...'
      : lang === 'en'
      ? 'LOADING GAME...'
      : 'LOADING SCREEN...');

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[var(--bg-canvas)] px-6">
      <img
        src={BG_NIGHT_PATH}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-38"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/82 via-[#09090e]/74 to-black/92" />

      <div
        className="pointer-events-none absolute h-80 w-80 rounded-full animate-moon-glow"
        style={{
          background: 'radial-gradient(circle, var(--moon-glow) 0%, transparent 70%)',
        }}
      />

      <div
        className="ambient-fog pointer-events-none absolute inset-0 animate-mist"
        style={{
          background: 'radial-gradient(ellipse at 50% 65%, var(--fog-tint) 0%, transparent 65%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        <div className="relative mb-6 flex h-28 w-28 items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-dashed border-[var(--accent-primary)]/45 animate-slow-spin" />
          <BrokenRolesLogo className="h-20 w-20" />
        </div>

        <h1 className="font-display text-3xl font-bold tracking-[0.12em] text-white sm:text-4xl">
          WEREWOLF
        </h1>
        <p className="mt-1 font-display text-sm tracking-[0.26em] text-[var(--accent-primary)]">
          THE BROKEN ROLES
        </p>

        <div className="mt-10 w-full max-w-xs">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full origin-left rounded-full bg-gradient-to-r from-[var(--accent-danger)] via-[var(--accent-primary)] to-[var(--accent-primary-hover)] transition-transform duration-100"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs tracking-[0.12em] text-[var(--text-secondary)]">
            <span className="truncate">{derivedText}</span>
            <span className="shrink-0 tabular-nums text-[var(--accent-primary)]">{progress}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
