import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Crown,
  Gem,
  Globe,
  LetterText,
  Lock,
  LogOut,
  Monitor,
  Music,
  Package,
  Play,
  RotateCw,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Sliders,
  Sparkles,
  Star,
  Swords,
  Ticket,
  User,
  Users,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  getServerMalaysiaDateKey,
  STAR_PLAN_PRICE_LABEL,
  THEME_CATALOG,
} from '../shared/economy.ts';
import {
  ADVANCED_ROLES_INFO,
  ALL_ADVANCED_ROLES,
  BASIC_ROLES_INFO,
  type DifficultyId,
  type DisplayMode,
  type LanguageCode,
  type PublicUserProfile,
  type ThemeId,
  type UserSettings,
} from '../shared/types.ts';
import { getStrings, resolveLang, roleLabel, teamLabel } from '../shared/i18n.ts';
import { soundEngine } from '../utils/audio.ts';
import { OwnedAvatarBadge } from './AvatarBadge.tsx';
import { CurrencyBar } from './CurrencyBar.tsx';
import { BG_NIGHT_PATH, BrokenRolesLogo, RolePortrait } from './RoleArt.tsx';

function getBackdropForTheme(theme?: ThemeId, plan?: 'FREE' | 'STAR'): string {
  if (theme === 'star-eclipse' && plan === 'STAR') {
    return '/src/assets/images/theme_star_eclipse_1798700842078.jpg';
  }
  return BG_NIGHT_PATH;
}

function formatDurationLabel(totalSeconds: number, lang: LanguageCode = 'ms'): { main: string; detail: string } {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  if (safe < 60) {
    return lang === 'en'
      ? { main: `${safe} sec`, detail: 'Less than 1 minute recorded' }
      : { main: `${safe} saat`, detail: 'Kurang 1 minit direkodkan' };
  }
  const totalMinutes = Math.floor(safe / 60);
  const hours = safe / 3600;
  if (totalMinutes < 60) {
    return lang === 'en'
      ? { main: `${totalMinutes} min`, detail: `${hours.toFixed(1)} total hours` }
      : { main: `${totalMinutes} min`, detail: `${hours.toFixed(1)} jam jumlah masa` };
  }
  const wholeH = Math.floor(totalMinutes / 60);
  const remM = totalMinutes % 60;
  return lang === 'en'
    ? {
        main: `${hours.toFixed(1)} hr`,
        detail: `${wholeH} hr ${remM} min total time`,
      }
    : {
        main: `${hours.toFixed(1)} jam`,
        detail: `${wholeH} jam ${remM} minit jumlah masa`,
      };
}

function formatShortDateLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function buildRecentDateKeys(count: number): string[] {
  const now = Date.now();
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    keys.push(getServerMalaysiaDateKey(now - i * 86_400_000));
  }
  return keys;
}

const NotificationDot: React.FC<{ label?: string }> = ({ label = 'Ada ganjaran tersedia' }) => (
  <span
    aria-label={label}
    title={label}
    className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#09090e] bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]"
  />
);

// Kerangka visual bersama untuk skrin menu dan meta
const MenuShell: React.FC<{
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  theme?: ThemeId;
  plan?: 'FREE' | 'STAR';
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}> = ({ children, title, subtitle, theme, plan, onBack, rightSlot }) => {
  const backdrop = getBackdropForTheme(theme, plan);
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
        {(title || onBack || rightSlot) && (
          <header className="mb-8 flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              {onBack && (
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
              )}
              {title && (
                <div className="min-w-0">
                  <h1 className="truncate font-display text-xl font-bold tracking-wider text-white sm:text-2xl">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {subtitle}
                    </p>
                  )}
                </div>
              )}
            </div>
            {rightSlot && <div className="shrink-0">{rightSlot}</div>}
          </header>
        )}
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
};

// ---------------- 1. MENU UTAMA ----------------
export const MainMenu: React.FC<{
  user: PublicUserProfile;
  lang?: LanguageCode;
  onPlay: () => void;
  onOpenShop: () => void;
  onOpenLuckyWheel: () => void;
  onOpenRoleCharacters: () => void;
  onOpenBoxes: () => void;
  onOpenTasks: () => void;
  onOpenProfile: () => void;
  onOpenOptions: () => void;
  onOpenSettings: () => void;
  onOpenStarPlan: () => void;
  onOpenBook: (book: 'ROLES' | 'INTERACTIONS') => void;
}> = ({
  user,
  lang: langProp,
  onPlay,
  onOpenShop,
  onOpenLuckyWheel,
  onOpenRoleCharacters,
  onOpenBoxes,
  onOpenTasks,
  onOpenProfile,
  onOpenOptions,
  onOpenSettings,
  onOpenStarPlan,
  onOpenBook,
}) => {
  const lang = resolveLang(langProp ?? user.settings.language);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const backdrop = getBackdropForTheme(user.settings.theme, user.plan);
  const completedTasksCount =
    user.tasks.starTasks.filter((t) => t.claimed).length +
    user.tasks.diamondTasks.filter((t) => t.claimed).length;
  const totalTasksCount = user.tasks.starTasks.length + user.tasks.diamondTasks.length;

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <img
        src={backdrop}
        alt="Latar belakang dunia Werewolf"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-52"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/90 via-black/62 to-black/78" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-transparent to-black/60" />
      <div
        className="ambient-fog pointer-events-none absolute inset-0 animate-mist"
        style={{
          background: 'radial-gradient(ellipse at 65% 35%, var(--fog-tint) 0%, transparent 60%)',
        }}
      />

      {/* Bar atas: identiti, baki mata wang, Pelan Star & Tetapan */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
        <div className="flex items-center gap-3">
          <BrokenRolesLogo className="h-9 w-9 shrink-0" />
          <div className="hidden items-center gap-3 sm:flex">
            <OwnedAvatarBadge avatarId={user.selectedAvatarId} size="sm" isHuman />
            <div className="text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-white">{user.fullName}</p>
                {user.plan === 'STAR' && (
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">
                    <Crown className="h-2.5 w-2.5" />
                    STAR
                  </span>
                )}
              </div>
              <CurrencyBar user={user} compact />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onOpenStarPlan();
            }}
            className={`flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold tracking-wider backdrop-blur-sm transition-colors ${
              user.plan === 'STAR'
                ? 'border-amber-400/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-amber-500/40 bg-amber-950/35 text-amber-200 hover:border-amber-400 hover:bg-amber-900/45'
            }`}
          >
            <Crown className="h-3.5 w-3.5 text-amber-400" />
            {user.plan === 'STAR' ? s.starPlanBtn : s.upgradeBtn}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onOpenSettings();
            }}
            className="flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-2 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
          >
            <Settings className="h-4 w-4" />
            {s.settingsBtn}
          </button>
        </div>
      </header>

      {/* Bar mata wang mudah alih */}
      <div className="relative z-10 px-6 pb-2 sm:hidden">
        <CurrencyBar user={user} compact />
      </div>

      {/* Tajuk utama dan navigasi */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 pb-14 sm:px-10">
        <div className="max-w-2xl animate-rise-fade">
          <p className="mb-3 text-xs font-medium tracking-[0.22em] text-[var(--accent-primary)]">
            {isEn ? 'Version 2.0 · Basic & Advanced Modes' : 'Versi 2.0 · Basic & Advanced Mode'}
          </p>
          <h1
            className="font-display text-4xl font-bold leading-[1.08] tracking-[0.06em] text-white sm:text-6xl"
            style={{ textWrap: 'balance' }}
          >
            WEREWOLF:
            <br />
            <span className="text-[var(--accent-primary)]">THE BROKEN ROLES</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-[#cfc9d8]">
            {s.menuSubtitle}
          </p>

          {/* Tindakan utama */}
          <div className="mt-8 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onPlay();
              }}
              className="group flex min-h-13 w-full max-w-sm items-center justify-between rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-all duration-200 hover:translate-x-1 hover:bg-[var(--accent-primary-hover)]"
            >
              <span className="flex items-center gap-3">
                <Play className="h-4 w-4 fill-current" />
                {s.playBtn}
              </span>
              <span className="text-xs font-semibold opacity-75">→</span>
            </button>

            {/* Navigasi ekonomi & ganjaran */}
            <div className="grid grid-cols-2 gap-2.5 sm:max-w-2xl sm:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenShop();
                }}
                className="flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-amber-500/40 bg-amber-950/35 px-4 py-3 text-xs font-bold tracking-wider text-amber-200 backdrop-blur-sm transition-colors hover:border-amber-400 hover:bg-amber-900/45"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-amber-400" />
                {s.shopBtn}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenLuckyWheel();
                }}
                className="relative flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-sky-500/40 bg-sky-950/35 px-4 py-3 text-xs font-bold tracking-wider text-sky-200 backdrop-blur-sm transition-colors hover:border-sky-400 hover:bg-sky-900/45"
              >
                <RotateCw className="h-3.5 w-3.5 text-sky-400" />
                {s.wheelBtn}
                {user.notifications?.luckyWheel && (
                  <NotificationDot label={isEn ? 'Free spin or bonus available' : 'Putaran percuma atau bonus tersedia'} />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenRoleCharacters();
                }}
                className="flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-xs font-bold tracking-wider text-emerald-200 backdrop-blur-sm transition-colors hover:border-emerald-400 hover:bg-emerald-900/45"
              >
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                {s.rolesBtn}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenBoxes();
                }}
                className="relative flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-purple-500/40 bg-purple-950/35 px-4 py-3 text-xs font-bold tracking-wider text-purple-200 backdrop-blur-sm transition-colors hover:border-purple-400 hover:bg-purple-900/45"
              >
                <Package className="h-3.5 w-3.5 text-purple-400" />
                {s.boxesBtn}
                {user.notifications?.boxes && (
                  <NotificationDot label={isEn ? 'Free or bonus box ready' : 'Kotak percuma atau bonus sedia dituntut'} />
                )}
              </button>
            </div>

            {/* Navigasi utiliti sekunder */}
            <div className="grid grid-cols-1 gap-2.5 sm:max-w-lg sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenTasks();
                }}
                className="relative flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2.5 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-elevated)]"
              >
                <ClipboardList className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                {s.tasksBtn}
                {user.notifications?.tasks && (
                  <NotificationDot label={isEn ? 'Task reward ready to claim' : 'Ada ganjaran tugasan sedia dituntut'} />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenProfile();
                }}
                className="flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2.5 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-elevated)]"
              >
                <User className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                {s.profileBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenOptions();
                }}
                className="flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2.5 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-elevated)]"
              >
                <Sliders className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                {s.optionsBtn}
              </button>
            </div>

            {/* Dua Buku Panduan Rasmi di Menu Utama */}
            <div className="grid grid-cols-1 gap-2.5 sm:max-w-2xl sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenBook('ROLES');
                }}
                className="flex min-h-12 items-center gap-3 rounded-xl border border-amber-400/45 bg-gradient-to-r from-amber-950/55 to-[#17120c]/85 px-4 py-2.5 text-left backdrop-blur-sm transition-all hover:border-amber-300 hover:bg-amber-900/45"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15">
                  <BookOpen className="h-4 w-4 text-amber-300" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-extrabold tracking-wider text-amber-200">
                    {s.book1Title}
                  </span>
                  <span className="block truncate text-[11px] text-[#d6cbb3]">
                    {s.book1Sub}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenBook('INTERACTIONS');
                }}
                className="flex min-h-12 items-center gap-3 rounded-xl border border-red-400/45 bg-gradient-to-r from-red-950/55 to-[#190e12]/85 px-4 py-2.5 text-left backdrop-blur-sm transition-all hover:border-red-300 hover:bg-red-900/45"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-400/40 bg-red-500/15">
                  <BookMarked className="h-4 w-4 text-red-300" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-extrabold tracking-wider text-red-200">
                    {s.book2Title}
                  </span>
                  <span className="block truncate text-[11px] text-[#ddc4ca]">
                    {s.book2Sub}
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 px-6 py-4 text-xs text-[var(--text-muted)] sm:px-10">
        <span>
          @{user.username} · {user.plan === 'STAR' ? (isEn ? 'Star Plan' : 'Pelan Star') : (isEn ? 'Free Plan' : 'Pelan Percuma')} ·{' '}
          {user.totalGames} {s.footerMatches} · {user.wins} {s.footerWins}
        </span>
        <span className="tabular-nums">
          {completedTasksCount}/{totalTasksCount} {s.footerTasksClaimed}
        </span>
      </footer>
    </div>
  );
};

// ---------------- 2. PEMILIHAN MOD ----------------
export const ModeSelection: React.FC<{
  theme?: ThemeId;
  plan?: 'FREE' | 'STAR';
  lang?: LanguageCode;
  onBack: () => void;
  onSelectOffline: () => void;
  onSelectOnline: () => void;
  onOpenTutorial: () => void;
}> = ({ theme, plan, lang: langProp, onBack, onSelectOffline, onSelectOnline, onOpenTutorial }) => {
  const lang = resolveLang(langProp);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  return (
    <MenuShell
      title={s.modeTitle}
      subtitle={s.modeSub}
      theme={theme}
      plan={plan}
      onBack={onBack}
      rightSlot={
        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onOpenTutorial();
          }}
          className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-2 text-xs font-semibold tracking-wider text-[var(--accent-primary)] transition-colors hover:border-[var(--accent-primary)]"
        >
          <BookOpen className="h-4 w-4" />
          TUTORIAL
        </button>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onSelectOffline();
          }}
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-left transition-all duration-200 hover:-translate-y-1 hover:bg-[var(--bg-surface-elevated)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <WifiOff className="h-7 w-7 text-[var(--accent-primary)]" />
              <span className="text-xs font-semibold tracking-[0.14em] text-[var(--accent-primary)]">
                {isEn ? 'AVAILABLE' : 'TERSEDIA'}
              </span>
            </div>
            <h2 className="mt-6 font-display text-2xl font-bold text-white">{s.offlineTitle}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {isEn
                ? 'Play against smart bots in Basic Mode (6–10 players) or Advanced Mode (12–20 players). Choose EASY, NORMAL, or HARD difficulty and earn +3 Stars per win.'
                : 'Bermain menentang BOT pintar dalam Basic Mode (6–10 pemain) atau Advanced Mode (12–20 pemain). Pilih tahap kesukaran MUDAH, BIASA atau SUKAR dan kumpul +3 Star bagi setiap kemenangan.'}
            </p>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-semibold tracking-wider text-[var(--accent-primary)]">
            <span>{isEn ? 'SELECT THIS MODE' : 'PILIH MOD INI'}</span>
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onSelectOnline();
          }}
          className="group flex flex-col justify-between rounded-2xl border border-emerald-500/50 bg-[var(--bg-surface)] p-8 text-left transition-all duration-200 hover:-translate-y-1 hover:border-emerald-400 hover:bg-[var(--bg-surface-elevated)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <Globe className="h-7 w-7 text-emerald-400" />
              <span className="text-xs font-semibold tracking-[0.14em] text-emerald-400">
                {isEn ? 'AVAILABLE · LIVE' : 'TERSEDIA · LANGSUNG'}
              </span>
            </div>
            <h2 className="mt-6 font-display text-2xl font-bold text-white">{s.onlineTitle}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {isEn
                ? 'Play live with real players online (Normal 1 Killer / Crazy 2 Killers). Supports 6–12 player rooms, human + bot mixes, isolated alive/dead chat, and +10 Stars per victory!'
                : 'Bermain secara langsung bersama pemain sebenar melalui internet (Normal 1 Killer / Crazy 2 Killer). Sokong bilik 6–12 pemain, manusia + BOT, sembang hidup/mati terasing & ganjaran +10 Star setiap kemenangan!'}
            </p>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-emerald-500/20 pt-4 text-xs font-semibold tracking-wider text-emerald-300">
            <span>{isEn ? 'ENTER ONLINE LOBBY' : 'MASUK LOBI ONLINE'}</span>
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </div>
        </button>
      </div>
    </MenuShell>
  );
};

// ---------------- 3. PEMILIHAN PERANAN ----------------
export const RoleSelection: React.FC<{
  theme?: ThemeId;
  plan?: 'FREE' | 'STAR';
  lang?: LanguageCode;
  onBack: () => void;
  onSelectBasic: () => void;
  onSelectAdvanced: () => void;
}> = ({ theme, plan, lang: langProp, onBack, onSelectBasic, onSelectAdvanced }) => {
  const lang = resolveLang(langProp);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  return (
    <MenuShell
      title={s.roleSelectTitle}
      subtitle={s.roleSelectSub}
      theme={theme}
      plan={plan}
      onBack={onBack}
    >
      <div className="grid gap-6 md:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onSelectBasic();
          }}
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-left transition-all duration-200 hover:-translate-y-1 hover:bg-[var(--bg-surface-elevated)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <Shield className="h-7 w-7 text-[var(--accent-primary)]" />
              <span className="text-xs font-semibold tracking-[0.14em] text-[var(--accent-primary)]">
                {isEn ? 'AVAILABLE · 6–10 PLAYERS' : 'TERSEDIA · 6–10 PEMAIN'}
              </span>
            </div>
            <h2 className="mt-6 font-display text-2xl font-bold text-white">{s.basicModeTitle}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {s.basicModeDesc}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2 text-xs text-[#d6d0df]">
              <span>· Killer ({teamLabel('EVIL', lang)})</span>
              <span>· Doctor ({teamLabel('GOOD', lang)})</span>
              <span>· Detective ({teamLabel('GOOD', lang)})</span>
              <span>· Seer ({teamLabel('GOOD', lang)})</span>
              <span>· Villager ({teamLabel('GOOD', lang)})</span>
              <span>· Joker ({teamLabel('NEUTRAL', lang)})</span>
            </div>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-semibold tracking-wider text-[var(--accent-primary)]">
            <span>{isEn ? 'CONTINUE TO SETUP' : 'TERUSKAN KE PERSEDIAAN'}</span>
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onSelectAdvanced();
          }}
          className="group flex flex-col justify-between rounded-2xl border border-amber-500/50 bg-[var(--bg-surface)] p-8 text-left transition-all duration-200 hover:-translate-y-1 hover:border-amber-400 hover:bg-[var(--bg-surface-elevated)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <Swords className="h-7 w-7 text-amber-400" />
              <span className="text-xs font-semibold tracking-[0.14em] text-amber-300">
                {isEn ? 'AVAILABLE · 12–20 PLAYERS' : 'TERSEDIA · 12–20 PEMAIN'}
              </span>
            </div>
            <h2 className="mt-6 font-display text-2xl font-bold text-white">{s.advancedModeTitle}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {s.advancedModeDesc}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2 text-xs text-[#e6dfd1]">
              {ALL_ADVANCED_ROLES.map((roleId) => {
                const role = ADVANCED_ROLES_INFO[roleId];
                return (
                  <span key={role.id} className="truncate">
                    · {roleLabel(role.id, lang)} ({teamLabel(role.team, lang)})
                  </span>
                );
              })}
            </div>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-amber-500/20 pt-4 text-xs font-semibold tracking-wider text-amber-300">
            <span>{isEn ? 'SELECT ROLES & START' : 'PILIH ROLE & MULA'}</span>
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </div>
        </button>
      </div>
    </MenuShell>
  );
};

// ---------------- 4. TETAPAN PERMAINAN ----------------
export const GameSetup: React.FC<{
  theme?: ThemeId;
  plan?: 'FREE' | 'STAR';
  lang?: LanguageCode;
  onBack: () => void;
  onCreateGame: (totalPlayers: number, difficulty: DifficultyId) => Promise<void>;
  creating: boolean;
  error: string | null;
}> = ({ theme, plan, lang: langProp, onBack, onCreateGame, creating, error }) => {
  const lang = resolveLang(langProp);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const [totalPlayers, setTotalPlayers] = useState(6);
  const [difficulty, setDifficulty] = useState<DifficultyId>('NORMAL');

  const botCount = totalPlayers - 1;
  const villagerCount = Math.max(1, totalPlayers - 5);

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

  return (
    <MenuShell
      title={s.setupTitle}
      subtitle={s.setupSub}
      theme={theme}
      plan={plan}
      onBack={onBack}
    >
      <div className="grid gap-8 lg:grid-cols-5">
        {/* Kiri: Kawalan */}
        <div className="space-y-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 lg:col-span-3">
          <div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">{s.totalPlayers}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {isEn ? 'Minimum 6 and maximum 10 players including you.' : 'Minimum 6 dan maksimum 10 pemain termasuk anda.'}
                </p>
              </div>
              <div className="text-right">
                <span className="font-display text-3xl font-bold tabular-nums text-[var(--accent-primary)]">
                  {totalPlayers}
                </span>
                <p className="text-xs text-[var(--text-muted)]">{isEn ? `1 you + ${botCount} bots` : `1 anda + ${botCount} BOT`}</p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2">
              {[6, 7, 8, 9, 10].map((num) => (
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
              min={6}
              max={10}
              step={1}
              value={totalPlayers}
              onChange={(e) => setTotalPlayers(Number(e.target.value))}
              aria-label="Slider jumlah pemain"
              className="mt-4 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div className="h-px bg-white/10" />

          <div>
            <h2 className="font-display text-lg font-semibold text-white">{s.botDifficulty}</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isEn
                ? 'All bots rely only on public information and fair gameplay logic.'
                : 'Semua BOT hanya menggunakan maklumat awam dan logik permainan sebenar.'}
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
            disabled={creating}
            onClick={() => {
              soundEngine.playSfx('night');
              onCreateGame(totalPlayers, difficulty);
            }}
            className="min-h-12 w-full rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            {creating ? s.creatingGame : s.createGame}
          </button>
        </div>

        {/* Kanan: Pratonton agihan peranan */}
        <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 lg:col-span-2">
          <h2 className="font-display text-lg font-semibold text-white">
            {isEn ? 'Basic Role Distribution' : 'Agihan Basic Roles'}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {isEn
              ? 'The Host secretly assigns roles using your account role weights on the server.'
              : 'Host akan mengagihkan semua role secara rawak mengikut pemberat sebenar pada pelayan.'}
          </p>

          <div className="mt-5 space-y-3 divide-y divide-white/5">
            {([
              ['PEMBUNUH', 1],
              ['DOKTOR', 1],
              ['DETEKTIF', 1],
              ['PERAMAL', 1],
              ['JOKER', 1],
              ['VILLAGER', villagerCount],
            ] as const).map(([roleId, count]) => {
              const info = BASIC_ROLES_INFO[roleId];
              return (
                <div key={roleId} className="flex items-center justify-between pt-3 first:pt-0">
                  <div>
                    <p className="text-sm font-semibold text-white">{roleLabel(roleId, lang)}</p>
                    <p className="text-xs text-[var(--text-muted)]">{teamLabel(info.team, lang)}</p>
                  </div>
                  <span className="font-display text-lg font-bold tabular-nums text-[var(--accent-primary)]">
                    ×{count}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-auto pt-6">
            <div className="grid grid-cols-4 gap-2">
              {(['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL'] as const).map((r) => (
                <RolePortrait key={r} role={r} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </MenuShell>
  );
};

// ---------------- 5. PENCAPAIAN (Dikekalkan untuk keserasian) ----------------
export const AchievementsScreen: React.FC<{
  user: PublicUserProfile;
  onBack: () => void;
}> = ({ user, onBack }) => {
  const iconFor = (id: string) => {
    if (id === 'guardian_of_the_village') return <Shield className="h-6 w-6" />;
    if (id === 'the_perfect_trick') return <Sparkles className="h-6 w-6" />;
    return <Skull className="h-6 w-6" />;
  };

  return (
    <MenuShell
      title="PENCAPAIAN"
      subtitle="Tiga pencapaian rasmi yang disimpan secara kekal dalam akaun anda."
      theme={user.settings.theme}
      plan={user.plan}
      onBack={onBack}
    >
      <div className="grid gap-5 md:grid-cols-3">
        {user.achievements.map((ach) => {
          const pct = Math.min(100, Math.round((ach.progress / ach.target) * 100));
          return (
            <div
              key={ach.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 ${
                ach.unlocked
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                      ach.unlocked
                        ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                        : 'bg-white/5 text-[var(--text-muted)]'
                    }`}
                  >
                    {iconFor(ach.id)}
                  </div>
                  <span
                    className={`text-xs font-semibold tracking-wider ${
                      ach.unlocked ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {ach.unlocked ? 'TERBUKA' : 'TERKUNCI'}
                  </span>
                </div>

                <h2 className="mt-5 font-display text-lg font-bold text-white">{ach.name}</h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {ach.description}
                </p>
              </div>

              <div className="mt-6 pt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">Kemajuan</span>
                  <span className="font-semibold tabular-nums text-white">
                    {ach.progress} / {ach.target}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-300"
                    style={{ transform: `scaleX(${pct / 100})` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </MenuShell>
  );
};

// ---------------- 6. PROFIL PEMAIN ----------------
export const ProfileScreen: React.FC<{
  user: PublicUserProfile;
  lang?: LanguageCode;
  onBack: () => void;
  onLogout: () => void;
  onOpenAvatarShop: () => void;
  onOpenStarPlan: () => void;
}> = ({ user, lang: langProp, onBack, onLogout, onOpenAvatarShop, onOpenStarPlan }) => {
  const lang = resolveLang(langProp ?? user.settings.language);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const winRate = user.totalGames > 0 ? Math.round((user.wins / user.totalGames) * 100) : 0;
  const unlockedList = user.achievements.filter((a) => a.unlocked);
  const playtimeFmt = formatDurationLabel(user.totalPlaytimeSeconds ?? 0, lang);

  // Data sebenar untuk Carta 1: Masa Penggunaan Harian (7 hari terakhir)
  const usageSeries = useMemo(() => {
    const days = buildRecentDateKeys(7);
    const items = days.map((dateKey) => {
      const secs = Math.max(0, user.playtimeByDay?.[dateKey] ?? 0);
      return {
        dateKey,
        label: formatShortDateLabel(dateKey),
        seconds: secs,
        minutes: Math.round((secs / 60) * 10) / 10,
      };
    });
    const maxSec = Math.max(60, ...items.map((x) => x.seconds));
    return { items, maxSec };
  }, [user.playtimeByDay]);

  // Data sebenar untuk Carta 2: Hari Aktif (14 hari terakhir)
  const activeSeries = useMemo(() => {
    const activeSet = new Set(user.activeDays ?? []);
    const days = buildRecentDateKeys(14);
    const items = days.map((dateKey) => ({
      dateKey,
      label: formatShortDateLabel(dateKey),
      active: activeSet.has(dateKey),
    }));
    const activeCount = items.filter((x) => x.active).length;
    return { items, activeCount };
  }, [user.activeDays]);

  return (
    <MenuShell
      title={isEn ? 'PLAYER PROFILE' : 'PROFIL PEMAIN'}
      subtitle={
        isEn
          ? 'All records, currencies, usage stats, avatars, and plan are permanently saved.'
          : 'Semua rekod, mata wang, statistik penggunaan, avatar dan pelan disimpan secara kekal.'
      }
      theme={user.settings.theme}
      plan={user.plan}
      onBack={onBack}
      rightSlot={
        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onLogout();
          }}
          className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2 text-xs font-semibold tracking-wider text-red-200 transition-colors hover:bg-red-900/50"
        >
          <LogOut className="h-3.5 w-3.5" />
          {s.logout}
        </button>
      }
    >
      <div className="space-y-6">
        {/* Identiti, pelan & mata wang */}
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7">
          <div className="flex items-center gap-5">
            <OwnedAvatarBadge avatarId={user.selectedAvatarId} size="xl" isHuman />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-2xl font-bold text-white">{user.fullName}</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold tracking-wider ${
                    user.plan === 'STAR'
                      ? 'border-amber-400/55 bg-amber-500/15 text-amber-300'
                      : 'border-white/20 bg-white/5 text-[var(--text-secondary)]'
                  }`}
                >
                  {user.plan === 'STAR' && <Crown className="h-3 w-3" />}
                  {user.plan === 'STAR' ? 'Pelan Star · Kekal' : 'Pelan Percuma'}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">@{user.username}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    onOpenAvatarShop();
                  }}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Tukar atau beli avatar →
                </button>
                <span aria-hidden="true" className="text-white/20">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    onOpenStarPlan();
                  }}
                  className="text-xs font-semibold text-amber-300 hover:underline"
                >
                  {user.plan === 'STAR'
                    ? 'Lihat manfaat Pelan Star →'
                    : `Naik Taraf Pelan Star (${STAR_PLAN_PRICE_LABEL}) →`}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-amber-500/35 bg-black/30 px-4 py-3 text-center">
              <Star className="mx-auto h-4 w-4 fill-amber-400 text-amber-400" />
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-white">
                {user.stars}
              </p>
              <p className="text-[11px] text-amber-200/80">Star</p>
            </div>
            <div className="rounded-xl border border-sky-500/35 bg-black/30 px-4 py-3 text-center">
              <Gem className="mx-auto h-4 w-4 text-sky-400" />
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-white">
                {user.diamonds}
              </p>
              <p className="text-[11px] text-sky-200/80">Diamond</p>
            </div>
            <div className="rounded-xl border border-purple-500/35 bg-black/30 px-4 py-3 text-center">
              <Ticket className="mx-auto h-4 w-4 text-purple-400" />
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-white">
                {user.adsTickets}
              </p>
              <p className="text-[11px] text-purple-200/80">Tiket</p>
            </div>
          </div>
        </div>

        {/* Statistik perlawanan */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: isEn ? 'Total Matches' : 'Jumlah Perlawanan', value: user.totalGames },
            { label: isEn ? 'Wins' : 'Kemenangan', value: user.wins },
            { label: isEn ? 'Losses' : 'Kekalahan', value: user.losses },
            { label: isEn ? 'Win Rate' : 'Kadar Menang', value: `${winRate}%` },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <p className="font-display text-2xl font-bold tabular-nums text-white">
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Statistik terkumpul ekonomi & penggunaan */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-amber-500/25 bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between text-amber-300">
              <span className="text-xs text-[var(--text-muted)]">Jumlah Star Diperoleh</span>
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-white">
              {user.totalStarsEarned ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-sky-500/25 bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between text-sky-300">
              <span className="text-xs text-[var(--text-muted)]">Jumlah Diamond Diperoleh</span>
              <Gem className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-white">
              {user.totalDiamondsEarned ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between text-emerald-300">
              <span className="text-xs text-[var(--text-muted)]">Jumlah Hari Aktif</span>
              <CalendarCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-white">
              {user.activeDays?.length ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-purple-500/25 bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between text-purple-300">
              <span className="text-xs text-[var(--text-muted)]">Jam Penggunaan Aplikasi</span>
              <Clock className="h-4 w-4 text-purple-400" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tabular-nums text-white">
              {playtimeFmt.main}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{playtimeFmt.detail}</p>
          </div>
        </div>

        {/* Dua Carta Bar Sebenar (Data akaun sebenar tanpa data rekaan) */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Carta 1: Masa Penggunaan Harian */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                  <BarChart3 className="h-4 w-4 text-sky-400" />
                  Carta Masa Penggunaan (7 Hari)
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Direkodkan secara automatik oleh pelayan dalam minit setiap hari (MYT).
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-sky-300">
                {playtimeFmt.main}
              </span>
            </div>

            <div className="mt-6 flex h-44 items-end gap-2 border-b border-white/10 pb-2">
              {usageSeries.items.map((item) => {
                const heightPct =
                  item.seconds > 0
                    ? Math.max(8, Math.round((item.seconds / usageSeries.maxSec) * 100))
                    : 3;
                const valLabel =
                  item.seconds >= 3600
                    ? `${(item.seconds / 3600).toFixed(1)}j`
                    : item.seconds >= 60
                    ? `${Math.floor(item.seconds / 60)}m`
                    : item.seconds > 0
                    ? `${item.seconds}s`
                    : '0';
                return (
                  <div
                    key={item.dateKey}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                    title={`${item.dateKey}: ${item.minutes} minit`}
                  >
                    <span className="text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
                      {valLabel}
                    </span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className={`w-full rounded-t-md transition-all duration-500 ${
                          item.seconds > 0
                            ? 'bg-gradient-to-t from-sky-700 to-sky-400'
                            : 'bg-white/10'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2 text-center text-[10px] tabular-nums text-[var(--text-muted)]">
              {usageSeries.items.map((item) => (
                <span key={item.dateKey} className="flex-1 truncate">
                  {item.label}
                </span>
              ))}
            </div>
          </div>

          {/* Carta 2: Aktiviti Hari Aktif */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                  <CalendarCheck className="h-4 w-4 text-emerald-400" />
                  Carta Hari Aktif (14 Hari)
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Bar penuh menandakan tarikh anda aktif membuka permainan (MYT).
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-emerald-300">
                {activeSeries.activeCount} / 14 hari
              </span>
            </div>

            <div className="mt-6 flex h-44 items-end gap-1.5 border-b border-white/10 pb-2">
              {activeSeries.items.map((item) => (
                <div
                  key={item.dateKey}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                  title={`${item.dateKey}: ${item.active ? 'Aktif' : 'Tiada aktiviti'}`}
                >
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-sm transition-all duration-500 ${
                        item.active
                          ? 'h-full bg-gradient-to-t from-emerald-700 to-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.25)]'
                          : 'h-[8%] bg-white/10'
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] tabular-nums text-[var(--text-muted)]">
              <span>{activeSeries.items[0]?.label}</span>
              <span>{activeSeries.items[6]?.label}</span>
              <span>{activeSeries.items[13]?.label}</span>
            </div>
          </div>
        </div>

        {/* Inventori & kemenangan pasukan */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h3 className="font-display text-base font-semibold text-white">Inventori Kuasa Khas</h3>
            <div className="mt-4 space-y-3 divide-y divide-white/5 text-sm">
              <div className="flex items-center justify-between pt-3 first:pt-0">
                <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Compass className="h-4 w-4 text-[var(--accent-primary)]" />
                  Direction Arrow
                </span>
                <span className="font-bold tabular-nums text-white">
                  {user.inventory.directionArrow}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <LetterText className="h-4 w-4 text-[var(--accent-primary)]" />
                  Word Clue
                </span>
                <span className="font-bold tabular-nums text-white">
                  {user.inventory.wordClue}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-[var(--text-secondary)]">Avatar Dimiliki</span>
                <span className="font-bold tabular-nums text-white">
                  {user.ownedAvatars.length}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-[var(--text-secondary)]">Jumlah Kad Peranan Asas</span>
                <span className="font-bold tabular-nums text-emerald-300">
                  {Object.values(user.roleCharacters).reduce((sum, rc) => sum + (rc?.cards ?? 0), 0)}{' '}
                  kad
                </span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-[11px]">
              {(Object.entries(user.roleCharacters) as Array<[keyof typeof BASIC_ROLES_INFO, { cards: number }]>).map(
                ([roleKey, rc]) => (
                  <div
                    key={roleKey}
                    className="flex items-center justify-between rounded-lg bg-black/35 px-2.5 py-1.5"
                  >
                    <span className="truncate text-[var(--text-muted)]">
                      {BASIC_ROLES_INFO[roleKey]?.name ?? roleKey}
                    </span>
                    <span className="ml-1 font-bold tabular-nums text-white">{rc.cards}</span>
                  </div>
                ),
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h3 className="font-display text-base font-semibold text-white">
              Kemenangan Mengikut Pasukan
            </h3>
            <div className="mt-4 space-y-3 divide-y divide-white/5 text-sm">
              <div className="flex items-center justify-between pt-3 first:pt-0">
                <span className="text-[var(--text-secondary)]">Pasukan Baik (Good)</span>
                <span className="font-semibold tabular-nums text-white">
                  {user.winsByTeam.good}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-[var(--text-secondary)]">Pasukan Jahat (Pembunuh)</span>
                <span className="font-semibold tabular-nums text-white">
                  {user.winsByTeam.evil}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-[var(--text-secondary)]">Pasukan Neutral (Joker)</span>
                <span className="font-semibold tabular-nums text-white">
                  {user.winsByTeam.neutral}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Pencapaian & rekod transaksi */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h3 className="font-display text-base font-semibold text-white">
              Pencapaian Diperoleh ({unlockedList.length}/3)
            </h3>
            {unlockedList.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
                Belum ada pencapaian dibuka. Teruskan bermain untuk membuka pencapaian rasmi akaun
                anda.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {unlockedList.map((a) => (
                  <div key={a.id} className="flex items-start gap-3">
                    <Award className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                    <div>
                      <p className="text-sm font-semibold text-white">{a.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{a.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h3 className="font-display text-base font-semibold text-white">
              Rekod Transaksi Terkini
            </h3>
            {user.recentTransactions.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--text-muted)]">Belum ada transaksi.</p>
            ) : (
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                {user.recentTransactions.slice(0, 8).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 last:border-b-0"
                  >
                    <span className="truncate text-[var(--text-secondary)]">{tx.description}</span>
                    <span className="shrink-0 tabular-nums text-[var(--accent-primary)]">
                      {tx.deltas.stars ? `${tx.deltas.stars > 0 ? '+' : ''}${tx.deltas.stars}★ ` : ''}
                      {tx.deltas.diamonds
                        ? `${tx.deltas.diamonds > 0 ? '+' : ''}${tx.deltas.diamonds}◆ `
                        : ''}
                      {tx.deltas.adsTickets
                        ? `${tx.deltas.adsTickets > 0 ? '+' : ''}${tx.deltas.adsTickets}T`
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </MenuShell>
  );
};

// ---------------- 7. TETAPAN & PILIHAN ----------------
export const SettingsScreen: React.FC<{
  modeLabel: string;
  user: PublicUserProfile;
  settings: UserSettings;
  lang?: LanguageCode;
  onBack: () => void;
  onUpdateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  onOpenTutorial: () => void;
  onOpenGuidebook: (book?: 'ROLES' | 'INTERACTIONS') => void;
  onOpenStarPlan: () => void;
  onLogout: () => void;
}> = ({
  modeLabel,
  user,
  settings,
  lang: langProp,
  onBack,
  onUpdateSettings,
  onOpenTutorial,
  onOpenGuidebook,
  onOpenStarPlan,
  onLogout,
}) => {
  const lang = resolveLang(langProp ?? settings.language);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const [saving, setSaving] = useState(false);

  const apply = async (partial: Partial<UserSettings>) => {
    setSaving(true);
    try {
      await onUpdateSettings(partial);
    } finally {
      setSaving(false);
    }
  };

  const displays: Array<{ id: DisplayMode; name: string; desc: string }> = [
    { id: 'full', name: s.displayFull, desc: s.displayFullDesc },
    { id: 'compact', name: s.displayCompact, desc: s.displayCompactDesc },
  ];

  const freeThemes = THEME_CATALOG.filter((t) => !t.exclusivePlan);
  const starThemes = THEME_CATALOG.filter((t) => t.exclusivePlan === 'STAR');

  return (
    <MenuShell
      title={modeLabel}
      subtitle={
        isEn
          ? 'Customize language, background theme, audio, display mode, and guidebooks.'
          : 'Sesuaikan bahasa, tema latar belakang, muzik, kesan bunyi dan panduan permainan.'
      }
      theme={settings.theme}
      plan={user.plan}
      onBack={onBack}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Bahasa Aplikasi (Bilingual Switcher) */}
        <section className="rounded-2xl border border-amber-400/35 bg-[var(--bg-surface)] p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-amber-300" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  {s.languageSectionTitle}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {s.languageSectionDesc}
                </p>
              </div>
            </div>
            {saving && (
              <span className="text-xs text-[var(--accent-primary)]">{s.langSaving}</span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  code: 'ms' as LanguageCode,
                  badge: 'BM',
                  title: 'Bahasa Melayu',
                  desc: 'Bahasa Melayu semula jadi dengan istilah permainan dalam English.',
                },
                {
                  code: 'en' as LanguageCode,
                  badge: 'EN',
                  title: 'English',
                  desc: 'Pure English experience across every screen, report, and guidebook.',
                },
              ]
            ).map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    apply({ language: opt.code });
                  }}
                  className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-amber-300 bg-amber-500/12 ring-1 ring-amber-300/35'
                      : 'border-[var(--border-subtle)] bg-black/25 hover:border-white/25'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-black tracking-wider ${
                      active
                        ? 'bg-amber-300 text-[#120d05]'
                        : 'border border-white/15 bg-black/40 text-amber-200'
                    }`}
                  >
                    {opt.badge}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{opt.title}</span>
                      {active && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-300" />
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[var(--text-muted)]">
                      {opt.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Pemilihan Tema (3 Percuma + 3 Eksklusif Pelan Star) */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                {isEn ? 'Background Themes & Atmosphere' : 'Tema & Suasana Latar Belakang'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? '3 free themes for all players and 3 exclusive themes for Star Plan owners.'
                  : '3 tema percuma untuk semua pemain dan 3 tema eksklusif untuk pemilik Pelan Star.'}
              </p>
            </div>
            {saving && (
              <span className="text-xs text-[var(--accent-primary)]">{s.langSaving}</span>
            )}
          </div>

          <p className="mb-2.5 text-xs font-semibold tracking-wider text-[var(--text-secondary)]">
            {isEn ? 'FREE THEMES' : 'TEMA PERCUMA'}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {freeThemes.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    apply({ theme: t.id });
                  }}
                  className={`flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[var(--accent-primary)] bg-white/8'
                      : 'border-[var(--border-subtle)] bg-black/25 hover:border-white/25'
                  }`}
                >
                  <div className={`h-10 w-full rounded-lg bg-gradient-to-r ${t.swatch}`} />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{t.name}</span>
                    {active && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />}
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                    {t.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="my-5 h-px bg-white/10" />

          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              {isEn ? 'STAR PLAN EXCLUSIVE THEMES' : 'TEMA EKSKLUSIF PELAN STAR'}
            </p>
            {user.plan !== 'STAR' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenStarPlan();
                }}
                className="text-xs font-semibold text-amber-300 hover:underline"
              >
                {isEn ? 'Activate Star Plan →' : 'Aktifkan Pelan Star →'}
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {starThemes.map((t) => {
              const locked = user.plan !== 'STAR';
              const active = settings.theme === t.id && !locked;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    if (locked) {
                      onOpenStarPlan();
                    } else {
                      apply({ theme: t.id });
                    }
                  }}
                  className={`group relative flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-amber-400 bg-amber-500/12'
                      : locked
                      ? 'border-amber-500/25 bg-black/30 opacity-90 hover:border-amber-400/60'
                      : 'border-amber-500/35 bg-black/25 hover:border-amber-400'
                  }`}
                >
                  <div className="relative h-14 w-full overflow-hidden rounded-lg">
                    {t.imagePath ? (
                      <img
                        src={t.imagePath}
                        alt={t.name}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${locked ? 'brightness-60' : ''}`}
                      />
                    ) : (
                      <div className={`h-full w-full bg-gradient-to-r ${t.swatch}`} />
                    )}
                    {locked && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-black/75 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                          <Lock className="h-3 w-3" />
                          {isEn ? 'Star Plan' : 'Pelan Star'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{t.name}</span>
                    {active && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                    {t.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Kawalan audio */}
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="font-display text-base font-semibold text-white">{s.audioTitle}</h2>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm text-white">
                <Music className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{s.musicLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  apply({ musicEnabled: !settings.musicEnabled });
                }}
                className={`min-h-9 rounded-md border px-3 py-1 text-xs font-semibold transition-colors ${
                  settings.musicEnabled
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#0a0a0f]'
                    : 'border-white/15 bg-black/30 text-[var(--text-secondary)]'
                }`}
              >
                {settings.musicEnabled ? (isEn ? 'ON' : 'HIDUP') : (isEn ? 'MUTE' : 'SENYAP')}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                value={settings.musicVolume}
                onChange={(e) => apply({ musicVolume: Number(e.target.value) })}
                aria-label={s.musicLabel}
                className="w-full accent-[var(--accent-primary)]"
              />
              <span className="w-10 text-right text-xs tabular-nums text-[var(--text-secondary)]">
                {settings.musicVolume}%
              </span>
            </div>
          </div>

          <div className="h-px bg-white/10" />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm text-white">
                <Volume2 className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{s.sfxLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !settings.sfxEnabled;
                  apply({ sfxEnabled: next });
                  if (next) soundEngine.playSfx('save');
                }}
                className={`min-h-9 rounded-md border px-3 py-1 text-xs font-semibold transition-colors ${
                  settings.sfxEnabled
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#0a0a0f]'
                    : 'border-white/15 bg-black/30 text-[var(--text-secondary)]'
                }`}
              >
                {settings.sfxEnabled ? (isEn ? 'ON' : 'HIDUP') : (isEn ? 'MUTE' : 'SENYAP')}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                value={settings.sfxVolume}
                onChange={(e) => apply({ sfxVolume: Number(e.target.value) })}
                onMouseUp={() => soundEngine.playSfx('click')}
                aria-label={s.sfxLabel}
                className="w-full accent-[var(--accent-primary)]"
              />
              <span className="w-10 text-right text-xs tabular-nums text-[var(--text-secondary)]">
                {settings.sfxVolume}%
              </span>
            </div>
          </div>
        </section>

        {/* Mod paparan */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="mb-4 flex items-center gap-2 text-white">
            <Monitor className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="font-display text-base font-semibold">{s.displayTitle}</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {displays.map((d) => {
              const active = settings.displayMode === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    apply({ displayMode: d.id });
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] bg-white/8'
                      : 'border-[var(--border-subtle)] bg-black/25 hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-semibold text-white">{d.name}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{d.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Panduan & akaun */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenTutorial();
              }}
              className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-black/30 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[var(--accent-primary)]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              {s.openTutorial}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenGuidebook('ROLES');
              }}
              className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-amber-500/40 bg-amber-950/25 px-4 py-2.5 text-xs font-semibold text-amber-100 transition-colors hover:border-amber-400"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-400" />
              {s.book1Short}: ROLES
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenGuidebook('INTERACTIONS');
              }}
              className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/25 px-4 py-2.5 text-xs font-semibold text-red-100 transition-colors hover:border-red-400"
            >
              <BookMarked className="h-3.5 w-3.5 text-red-400" />
              {s.book2Short}: INTERACTIONS
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onLogout();
            }}
            className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/35 px-4 py-2.5 text-xs font-semibold tracking-wider text-red-200 transition-colors hover:bg-red-900/55"
          >
            <LogOut className="h-3.5 w-3.5" />
            {s.logout}
          </button>
        </section>
      </div>
    </MenuShell>
  );
};
