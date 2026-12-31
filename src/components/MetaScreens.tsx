import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Compass,
  Gem,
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
  Globe,
} from 'lucide-react';
import {
  ADVANCE_ROLES_LOCKED,
  BASIC_ROLES_INFO,
  type DifficultyId,
  type DisplayMode,
  type PublicUserProfile,
  type ThemeId,
  type UserSettings,
} from '../shared/types.ts';
import { soundEngine } from '../utils/audio.ts';
import { OwnedAvatarBadge } from './AvatarBadge.tsx';
import { CurrencyBar } from './CurrencyBar.tsx';
import { BG_NIGHT_PATH, BrokenRolesLogo, RolePortrait } from './RoleArt.tsx';

// Shared atmospheric shell for menu & meta views
const MenuShell: React.FC<{
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}> = ({ children, title, subtitle, onBack, rightSlot }) => (
  <div className="relative min-h-screen w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
    <img
      src={BG_NIGHT_PATH}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-28"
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

// ---------------- 1. MAIN MENU ----------------
export const MainMenu: React.FC<{
  user: PublicUserProfile;
  onPlay: () => void;
  onOpenShop: () => void;
  onOpenLuckyWheel: () => void;
  onOpenRoleCharacters: () => void;
  onOpenBoxes: () => void;
  onOpenAchievements: () => void;
  onOpenProfile: () => void;
  onOpenOptions: () => void;
  onOpenSettings: () => void;
}> = ({
  user,
  onPlay,
  onOpenShop,
  onOpenLuckyWheel,
  onOpenRoleCharacters,
  onOpenBoxes,
  onOpenAchievements,
  onOpenProfile,
  onOpenOptions,
  onOpenSettings,
}) => (
  <div className="relative flex min-h-screen w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
    <img
      src={BG_NIGHT_PATH}
      alt="Latar belakang dunia Werewolf"
      referrerPolicy="no-referrer"
      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
    />
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/90 via-black/62 to-black/78" />
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-transparent to-black/60" />
    <div
      className="ambient-fog pointer-events-none absolute inset-0 animate-mist"
      style={{
        background: 'radial-gradient(ellipse at 65% 35%, var(--fog-tint) 0%, transparent 60%)',
      }}
    />

    {/* Top bar with brand mark, live currency balances, and Settings */}
    <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
      <div className="flex items-center gap-3">
        <BrokenRolesLogo className="h-9 w-9 shrink-0" />
        <div className="hidden items-center gap-3 sm:flex">
          <OwnedAvatarBadge avatarId={user.selectedAvatarId} size="sm" isHuman />
          <div className="text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-white">{user.fullName}</p>
            <CurrencyBar user={user} compact />
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          soundEngine.playSfx('click');
          onOpenSettings();
        }}
        className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-2 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
      >
        <Settings className="h-4 w-4" />
        SETTINGS
      </button>
    </header>

    {/* Mobile currency bar */}
    <div className="relative z-10 px-6 pb-2 sm:hidden">
      <CurrencyBar user={user} compact />
    </div>

    {/* Centered-left Hero Title + Primary & Feature Navigation */}
    <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 pb-14 sm:px-10">
      <div className="max-w-2xl animate-rise-fade">
        <p className="mb-3 text-xs font-medium tracking-[0.22em] text-[var(--accent-primary)]">
          Versi 2.0 · Basic Roles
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
          Siapa yang boleh dipercayai apabila bulan mula berdarah? Bongkar rahsia setiap pemain,
          kumpul ganjaran dan naik taraf karakter pilihan anda.
        </p>

        {/* Primary Menu Actions */}
        <div className="mt-8 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onPlay();
            }}
            className="group flex w-full max-w-sm items-center justify-between rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-all duration-200 hover:translate-x-1 hover:bg-[var(--accent-primary-hover)]"
          >
            <span className="flex items-center gap-3">
              <Play className="h-4 w-4 fill-current" />
              PLAY
            </span>
            <span className="text-xs font-semibold opacity-75">→</span>
          </button>

          {/* Economy & Progression Tabs */}
          <div className="grid grid-cols-2 gap-2.5 sm:max-w-2xl sm:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenShop();
              }}
              className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-amber-500/40 bg-amber-950/35 px-4 py-3 text-xs font-bold tracking-wider text-amber-200 backdrop-blur-sm transition-colors hover:border-amber-400 hover:bg-amber-900/45"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-amber-400" />
              SHOP
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenLuckyWheel();
              }}
              className="relative flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-sky-500/40 bg-sky-950/35 px-4 py-3 text-xs font-bold tracking-wider text-sky-200 backdrop-blur-sm transition-colors hover:border-sky-400 hover:bg-sky-900/45"
            >
              <RotateCw className="h-3.5 w-3.5 text-sky-400" />
              LUCKY WHEEL
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenRoleCharacters();
              }}
              className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-xs font-bold tracking-wider text-emerald-200 backdrop-blur-sm transition-colors hover:border-emerald-400 hover:bg-emerald-900/45"
            >
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              ROLE CHARACTERS
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenBoxes();
              }}
              className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-purple-500/40 bg-purple-950/35 px-4 py-3 text-xs font-bold tracking-wider text-purple-200 backdrop-blur-sm transition-colors hover:border-purple-400 hover:bg-purple-900/45"
            >
              <Package className="h-3.5 w-3.5 text-purple-400" />
              BOXES
            </button>
          </div>

          {/* Secondary Utility Tabs */}
          <div className="grid grid-cols-1 gap-2.5 sm:max-w-lg sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenAchievements();
              }}
              className="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2.5 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-elevated)]"
            >
              <Award className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              ACHIEVEMENTS
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenProfile();
              }}
              className="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2.5 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-elevated)]"
            >
              <User className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              PROFILE
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenOptions();
              }}
              className="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2.5 text-xs font-semibold tracking-wider text-white backdrop-blur-sm transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-elevated)]"
            >
              <Sliders className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              OPTIONS
            </button>
          </div>
        </div>
      </div>
    </main>

    <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 px-6 py-4 text-xs text-[var(--text-muted)] sm:px-10">
      <span>@{user.username} · {user.totalGames} permainan · {user.wins} menang</span>
      <span className="tabular-nums">
        {user.achievements.filter((a) => a.unlocked).length}/3 pencapaian dibuka
      </span>
    </footer>
  </div>
);

// ---------------- 2. MODE SELECTION ----------------
export const ModeSelection: React.FC<{
  onBack: () => void;
  onSelectOffline: () => void;
  onSelectOnline: () => void;
  onOpenTutorial: () => void;
}> = ({ onBack, onSelectOffline, onSelectOnline, onOpenTutorial }) => (
  <MenuShell
    title="PILIH MOD PERMAINAN"
    subtitle="Tentukan cara anda ingin memasuki dunia WEREWOLF: THE BROKEN ROLES."
    onBack={onBack}
    rightSlot={
      <button
        type="button"
        onClick={() => {
          soundEngine.playSfx('click');
          onOpenTutorial();
        }}
        className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-2 text-xs font-semibold tracking-wider text-[var(--accent-primary)] transition-colors hover:border-[var(--accent-primary)]"
      >
        <BookOpen className="h-4 w-4" />
        TUTORIAL
      </button>
    }
  >
    <div className="grid gap-6 md:grid-cols-2">
      {/* Offline Mode - Available */}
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
              AVAILABLE
            </span>
          </div>
          <h2 className="mt-6 font-display text-2xl font-bold text-white">OFFLINE MODE</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Bermain menentang 5 hingga 9 BOT pintar dengan logik strategi yang diprogramkan. Pilih
            tahap kesukaran EASY, NORMAL atau HARD dan kumpulkan +3 Star bagi setiap kemenangan.
          </p>
        </div>
        <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-semibold tracking-wider text-[var(--accent-primary)]">
          <span>PILIH MOD INI</span>
          <span className="transition-transform group-hover:translate-x-1">→</span>
        </div>
      </button>

      {/* Online Mode - AVAILABLE (Real WebSocket Multiplayer!) */}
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
              AVAILABLE · LIVE
            </span>
          </div>
          <h2 className="mt-6 font-display text-2xl font-bold text-white">ONLINE MODE</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Bermain secara langsung bersama pemain sebenar melalui internet (Normal 1 Killer / Crazy 2 Killers). Sokong bilik 6–12 pemain, Manusia + Bot, Alive/Dead Chat & ganjaran +10 Star bagi setiap kemenangan!
          </p>
        </div>
        <div className="mt-8 flex items-center justify-between border-t border-emerald-500/20 pt-4 text-xs font-semibold tracking-wider text-emerald-300">
          <span>MASUK LOBI ONLINE</span>
          <span className="transition-transform group-hover:translate-x-1">→</span>
        </div>
      </button>
    </div>
  </MenuShell>
);

// ---------------- 3. ROLE SELECTION ----------------
export const RoleSelection: React.FC<{
  onBack: () => void;
  onSelectBasic: () => void;
}> = ({ onBack, onSelectBasic }) => (
  <MenuShell
    title="OFFLINE MODE — PILIH PERANAN"
    subtitle="Pilih set peranan yang ingin dimainkan dalam pusingan ini."
    onBack={onBack}
  >
    <div className="grid gap-6 md:grid-cols-2">
      {/* Basic Roles - Available */}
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
              AVAILABLE
            </span>
          </div>
          <h2 className="mt-6 font-display text-2xl font-bold text-white">BASIC ROLES</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Enam peranan klasik yang seimbang untuk permainan penuh debaran: Pembunuh, Doktor,
            Detektif, Peramal, Villager dan Joker.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2 text-xs text-[#d6d0df]">
            <span>· Pembunuh (Evil)</span>
            <span>· Doktor (Good)</span>
            <span>· Detektif (Good)</span>
            <span>· Peramal (Good)</span>
            <span>· Villager (Good)</span>
            <span>· Joker (Neutral)</span>
          </div>
        </div>
        <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-semibold tracking-wider text-[var(--accent-primary)]">
          <span>TERUSKAN KE TETAPAN</span>
          <span className="transition-transform group-hover:translate-x-1">→</span>
        </div>
      </button>

      {/* Advance Roles - Locked */}
      <div
        aria-disabled="true"
        className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[var(--bg-surface)]/55 p-8 text-left opacity-70"
      >
        <div>
          <div className="flex items-center justify-between">
            <Swords className="h-7 w-7 text-[var(--text-muted)]" />
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5" />
              COMING SOON
            </span>
          </div>
          <h2 className="mt-6 font-display text-2xl font-bold text-[#a49fb0]">ADVANCE ROLES</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Set peranan lanjutan dengan kuasa baharu yang lebih kompleks. Dikunci buat masa ini.
          </p>
          <div className="mt-5 space-y-2 border-t border-white/5 pt-4">
            {ADVANCE_ROLES_LOCKED.map((role) => (
              <div
                key={role.id}
                className="flex items-center justify-between text-xs text-[var(--text-muted)]"
              >
                <span className="flex items-center gap-2">
                  <Lock className="h-3 w-3" />
                  {role.name} · {role.team}
                </span>
                <span>{role.status}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-8 border-t border-white/5 pt-4 text-xs tracking-wider text-[var(--text-muted)]">
          Akan diperkenalkan dalam versi hadapan
        </div>
      </div>
    </div>
  </MenuShell>
);

// ---------------- 4. GAME SETUP ----------------
export const GameSetup: React.FC<{
  onBack: () => void;
  onCreateGame: (totalPlayers: number, difficulty: DifficultyId) => Promise<void>;
  creating: boolean;
  error: string | null;
}> = ({ onBack, onCreateGame, creating, error }) => {
  const [totalPlayers, setTotalPlayers] = useState(6);
  const [difficulty, setDifficulty] = useState<DifficultyId>('NORMAL');

  const botCount = totalPlayers - 1;
  const villagerCount = Math.max(1, totalPlayers - 5);

  const difficulties: Array<{ id: DifficultyId; label: string; desc: string }> = [
    {
      id: 'EASY',
      label: 'EASY',
      desc: 'BOT lebih mudah diperdaya dan kadang-kadang membuat kesilapan rawak.',
    },
    {
      id: 'NORMAL',
      label: 'NORMAL',
      desc: 'BOT membuat keputusan seimbang dan mula mengesyaki berdasarkan kejadian pagi.',
    },
    {
      id: 'HARD',
      label: 'HARD',
      desc: 'BOT lebih strategik, tajam memerhati dan mencabar tetapi masih boleh ditewaskan.',
    },
  ];

  return (
    <MenuShell
      title="TETAPAN PERMAINAN BAHARU"
      subtitle="Tetapkan jumlah pemain dan tahap kebijaksanaan BOT sebelum Host mengagihkan peranan."
      onBack={onBack}
    >
      <div className="grid gap-8 lg:grid-cols-5">
        {/* Left: Controls */}
        <div className="space-y-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 lg:col-span-3">
          {/* Player count slider */}
          <div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Jumlah Pemain</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Minimum 6 dan maksimum 10 pemain termasuk anda.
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
              {[6, 7, 8, 9, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    setTotalPlayers(num);
                  }}
                  className={`flex-1 rounded-lg border py-2.5 text-sm font-semibold tabular-nums transition-colors ${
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

          {/* Difficulty selector */}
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
            disabled={creating}
            onClick={() => {
              soundEngine.playSfx('night');
              onCreateGame(totalPlayers, difficulty);
            }}
            className="w-full rounded-xl bg-[var(--accent-primary)] px-6 py-4 text-sm font-bold tracking-[0.16em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            {creating ? 'MENGAGIHKAN PERANAN...' : 'CREATE GAME'}
          </button>
        </div>

        {/* Right: Role distribution preview */}
        <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 lg:col-span-2">
          <h2 className="font-display text-lg font-semibold text-white">Agihan Basic Roles</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Host akan mengagihkan semua peranan ini secara rawak. Anda tidak boleh memilih peranan sendiri.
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
                    <p className="text-sm font-semibold text-white">{info.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{info.teamLabel}</p>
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

// ---------------- 5. ACHIEVEMENTS ----------------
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
      title="ACHIEVEMENTS"
      subtitle="Tiga pencapaian rasmi yang disimpan secara kekal dalam akaun anda."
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
                    {ach.unlocked ? 'UNLOCKED' : 'LOCKED'}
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

      {/* Coming soon locked card */}
      <div className="mt-6 flex items-center justify-center gap-3 rounded-2xl border border-dashed border-white/15 bg-[var(--bg-surface)]/50 px-6 py-8 text-center">
        <Lock className="h-4 w-4 text-[var(--text-muted)]" />
        <span className="font-display text-sm font-semibold tracking-[0.16em] text-[var(--text-muted)]">
          MORE ACHIEVEMENTS — COMING SOON
        </span>
      </div>
    </MenuShell>
  );
};

// ---------------- 6. PROFILE ----------------
export const ProfileScreen: React.FC<{
  user: PublicUserProfile;
  onBack: () => void;
  onLogout: () => void;
  onOpenAvatarShop: () => void;
}> = ({ user, onBack, onLogout, onOpenAvatarShop }) => {
  const winRate = user.totalGames > 0 ? Math.round((user.wins / user.totalGames) * 100) : 0;
  const unlockedList = user.achievements.filter((a) => a.unlocked);

  return (
    <MenuShell
      title="PROFIL PEMAIN"
      subtitle="Semua rekod, mata wang, avatar dan inventori disimpan secara kekal dalam akaun anda."
      onBack={onBack}
      rightSlot={
        <button
          type="button"
          onClick={() => {
            soundEngine.playSfx('click');
            onLogout();
          }}
          className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2 text-xs font-semibold tracking-wider text-red-200 transition-colors hover:bg-red-900/50"
        >
          <LogOut className="h-3.5 w-3.5" />
          LOG OUT
        </button>
      }
    >
      <div className="space-y-6">
        {/* Identity & Currency banner */}
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7">
          <div className="flex items-center gap-5">
            <OwnedAvatarBadge avatarId={user.selectedAvatarId} size="xl" isHuman />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">{user.fullName}</h2>
              <p className="text-sm text-[var(--text-secondary)]">@{user.username}</p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  onOpenAvatarShop();
                }}
                className="mt-2 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Tukar atau beli avatar →
              </button>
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

        {/* Core Stats Row */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: 'Jumlah Permainan', value: user.totalGames },
            { label: 'Jumlah Kemenangan', value: user.wins },
            { label: 'Jumlah Kekalahan', value: user.losses },
            { label: 'Kadar Menang', value: `${winRate}%` },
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

        {/* Inventory & Recent Transactions */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h3 className="font-display text-base font-semibold text-white">Inventori Power-Ups</h3>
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
                <span className="text-[var(--text-secondary)]">Jumlah Kad Basic Role</span>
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
                <span className="text-[var(--text-secondary)]">Good Team</span>
                <span className="font-semibold tabular-nums text-white">
                  {user.winsByTeam.good}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-[var(--text-secondary)]">Evil Team (Pembunuh)</span>
                <span className="font-semibold tabular-nums text-white">
                  {user.winsByTeam.evil}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3">
                <span className="text-[var(--text-secondary)]">Neutral Team (Joker)</span>
                <span className="font-semibold tabular-nums text-white">
                  {user.winsByTeam.neutral}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Achievements & Recent Transactions */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h3 className="font-display text-base font-semibold text-white">
              Achievement Diperoleh ({unlockedList.length}/3)
            </h3>
            {unlockedList.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
                Belum ada pencapaian dibuka. Mulakan permainan Offline Mode untuk mula membuka
                Guardian of the Village, The Perfect Trick atau Night Hunter.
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

// ---------------- 7. SETTINGS & OPTIONS ----------------
export const SettingsScreen: React.FC<{
  modeLabel: 'OPTIONS' | 'SETTINGS';
  settings: UserSettings;
  onBack: () => void;
  onUpdateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  onOpenTutorial: () => void;
  onOpenGuidebook: () => void;
  onLogout: () => void;
}> = ({
  modeLabel,
  settings,
  onBack,
  onUpdateSettings,
  onOpenTutorial,
  onOpenGuidebook,
  onLogout,
}) => {
  const [saving, setSaving] = useState(false);

  const apply = async (partial: Partial<UserSettings>) => {
    setSaving(true);
    try {
      await onUpdateSettings(partial);
    } finally {
      setSaving(false);
    }
  };

  const themes: Array<{ id: ThemeId; name: string; swatch: string }> = [
    { id: 'obsidian-crimson', name: 'Obsidian Crimson', swatch: '#b91c1c' },
    { id: 'moonlit-violet', name: 'Moonlit Violet', swatch: '#7c3aed' },
    { id: 'ashen-gold', name: 'Ashen Gold', swatch: '#d4af37' },
  ];

  const displays: Array<{ id: DisplayMode; name: string; desc: string }> = [
    { id: 'full', name: 'Paparan Penuh', desc: 'Atmosfera penuh dengan kabus dan pencahayaan.' },
    { id: 'compact', name: 'Paparan Ringkas', desc: 'Kurangkan kesan kabus untuk prestasi lancar.' },
  ];

  return (
    <MenuShell
      title={modeLabel}
      subtitle="Sesuaikan suasana visual, muzik, kesan bunyi dan panduan permainan."
      onBack={onBack}
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Theme selector */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Tema & Suasana Latar Belakang
            </h2>
            {saving && <span className="text-xs text-[var(--accent-primary)]">Menyimpan...</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {themes.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    apply({ theme: t.id });
                  }}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] bg-white/8'
                      : 'border-[var(--border-subtle)] bg-black/25 hover:border-white/25'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span className="text-xs font-semibold text-white">{t.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Audio controls */}
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="font-display text-base font-semibold text-white">Audio</h2>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm text-white">
                <Music className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>Muzik Latar</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  apply({ musicEnabled: !settings.musicEnabled });
                }}
                className={`rounded-md border px-3 py-1 text-xs font-semibold transition-colors ${
                  settings.musicEnabled
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#0a0a0f]'
                    : 'border-white/15 bg-black/30 text-[var(--text-secondary)]'
                }`}
              >
                {settings.musicEnabled ? 'HIDUP' : 'SENYAP'}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                value={settings.musicVolume}
                onChange={(e) => apply({ musicVolume: Number(e.target.value) })}
                aria-label="Kelantangan muzik latar"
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
                <span>Kesan Bunyi</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !settings.sfxEnabled;
                  apply({ sfxEnabled: next });
                  if (next) soundEngine.playSfx('save');
                }}
                className={`rounded-md border px-3 py-1 text-xs font-semibold transition-colors ${
                  settings.sfxEnabled
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#0a0a0f]'
                    : 'border-white/15 bg-black/30 text-[var(--text-secondary)]'
                }`}
              >
                {settings.sfxEnabled ? 'HIDUP' : 'SENYAP'}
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
                aria-label="Kelantangan kesan bunyi"
                className="w-full accent-[var(--accent-primary)]"
              />
              <span className="w-10 text-right text-xs tabular-nums text-[var(--text-secondary)]">
                {settings.sfxVolume}%
              </span>
            </div>
          </div>

        </section>

        {/* Display mode */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="mb-4 flex items-center gap-2 text-white">
            <Monitor className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="font-display text-base font-semibold">Pilihan Paparan</h2>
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

        {/* Tutorial & Account */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenTutorial();
              }}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-black/30 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[var(--accent-primary)]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              BUKA TUTORIAL
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onOpenGuidebook();
              }}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-black/30 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[var(--accent-primary)]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              GUIDEBOOK
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onLogout();
            }}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-950/35 px-4 py-2.5 text-xs font-semibold tracking-wider text-red-200 transition-colors hover:bg-red-900/55"
          >
            <LogOut className="h-3.5 w-3.5" />
            LOG OUT
          </button>
        </section>
      </div>
    </MenuShell>
  );
};
