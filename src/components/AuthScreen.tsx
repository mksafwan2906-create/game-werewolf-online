import React, { useState } from 'react';
import { Eye, EyeOff, Lock, RotateCcw, Server, User, UserPlus } from 'lucide-react';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
import {
  getServerBaseUrl,
  isUsingCustomServer,
  setServerBaseUrl,
} from '../utils/serverConfig.ts';
import type { LanguageCode, PublicUserProfile } from '../shared/types.ts';
import { getStrings, resolveLang } from '../shared/i18n.ts';
import { BG_NIGHT_PATH, BrokenRolesLogo } from './RoleArt.tsx';

interface AuthScreenProps {
  onAuthenticated: (user: PublicUserProfile) => void;
  lang?: LanguageCode;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated, lang: langProp }) => {
  const lang = resolveLang(langProp);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  // Default to Sign Up for new users visiting for the first time, with easy switch to Log In
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customServerUrl, setCustomServerUrl] = useState<string>(() =>
    isUsingCustomServer() ? getServerBaseUrl() : '',
  );

  const handleResetServer = () => {
    soundEngine.playSfx('click');
    setServerBaseUrl('');
    setCustomServerUrl('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    soundEngine.playSfx('click');

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setError(
          isEn
            ? 'Please enter your full name (at least 2 characters).'
            : 'Sila masukkan nama penuh anda (minimum 2 aksara).',
        );
        return;
      }
      if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username.trim())) {
        setError(
          isEn
            ? 'Username must be 3–24 characters (letters, numbers, dot, hyphen, or underscore).'
            : 'Username mestilah 3 hingga 24 aksara (huruf, nombor, titik, sengkang atau garis bawah).',
        );
        return;
      }
      if (password.length < 6) {
        setError(
          isEn
            ? 'Password must be at least 6 characters.'
            : 'Password mestilah sekurang-kurangnya 6 aksara.',
        );
        return;
      }
    } else if (!username.trim() || !password) {
      setError(
        isEn
          ? 'Please enter your username and password.'
          : 'Sila masukkan username dan password anda.',
      );
      return;
    }

    setLoading(true);
    try {
      const user =
        mode === 'signup'
          ? await api.signup({
              fullName: fullName.trim(),
              username: username.trim(),
              password,
            })
          : await api.login({
              username: username.trim(),
              password,
            });
      soundEngine.unlockAndStartMusic();
      soundEngine.playSfx('night');
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pengesahan gagal. Sila cuba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-stretch bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Left atmospheric hero panel (visible on desktop) */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden lg:flex">
        <img
          src={BG_NIGHT_PATH}
          alt="Kampung gelap di bawah bulan merah"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-[var(--bg-canvas)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/40" />

        <div className="relative z-10 flex items-center gap-3 p-10">
          <BrokenRolesLogo className="h-11 w-11" />
          <span className="font-display text-sm font-semibold tracking-[0.2em] text-[var(--accent-primary)]">
            THE BROKEN ROLES
          </span>
        </div>

        <div className="relative z-10 max-w-lg p-10 pb-14">
          <p className="mb-3 text-xs tracking-[0.18em] text-[var(--accent-primary)]">
            Misteri · Strategi · Pengkhianatan
          </p>
          <h1
            className="font-display text-4xl font-bold leading-tight text-white xl:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            WEREWOLF:
            <br />
            THE BROKEN ROLES
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#cfc9d8]">
            Enam peranan rahsia. Satu kampung yang dihantui bayangan malam. Bongkar identiti
            Pembunuh sebelum kegelapan menelan semua — atau perdaya seluruh kampung sebagai Joker.
          </p>
          <div className="mt-7 flex items-center gap-3 text-xs text-[#a8a1b5]">
            <span>6–10 Pemain</span>
            <span aria-hidden="true">·</span>
            <span>Mod Offline + BOT</span>
            <span aria-hidden="true">·</span>
            <span>Rekod Kekal</span>
          </div>
        </div>
      </div>

      {/* Right authentication panel */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-6 py-10 sm:px-12">
        {/* Subtle mobile/tablet background */}
        <div className="pointer-events-none absolute inset-0 lg:hidden">
          <img
            src={BG_NIGHT_PATH}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-20"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[var(--bg-canvas)]/70 via-[var(--bg-canvas)]/90 to-[var(--bg-canvas)]" />
        </div>

        <div className="relative z-10 w-full max-w-md animate-rise-fade">
          {/* Mobile branding */}
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <BrokenRolesLogo className="mb-3 h-14 w-14" />
            <h1 className="font-display text-2xl font-bold tracking-wider text-white">
              WEREWOLF: THE BROKEN ROLES
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Permainan misteri dan strategi dark fantasy
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-semibold text-white">
                {mode === 'signup'
                  ? isEn
                    ? 'Create New Account'
                    : 'Daftar Akaun Baharu'
                  : isEn
                  ? 'Account Log In'
                  : 'Log Masuk Akaun'}
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                {mode === 'signup'
                  ? isEn
                    ? 'Create your account to save achievements, Stars, and statistics.'
                    : 'Cipta akaun anda untuk menyimpan pencapaian, Star dan statistik.'
                  : isEn
                  ? 'Enter your username and password to continue your progress.'
                  : 'Masukkan username dan password anda untuk menyambung rekod permainan.'}
              </p>
            </div>

            {customServerUrl && (
              <div
                role="status"
                className="mb-5 rounded-lg border border-amber-500/40 bg-amber-950/35 px-3.5 py-3 text-xs text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <Server className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-amber-200">
                      Pelayan tersuai sedang aktif
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-amber-100/80">
                      {customServerUrl}
                    </p>
                    <button
                      type="button"
                      onClick={handleResetServer}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset ke Pelayan Lalai
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Mode switcher */}
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-black/40 p-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  setMode('signup');
                  setError(null);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold tracking-wider transition-colors ${
                  mode === 'signup'
                    ? 'bg-[var(--accent-primary)] text-[#0a0a0f]'
                    : 'text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {s.registerTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSfx('click');
                  setMode('login');
                  setError(null);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold tracking-wider transition-colors ${
                  mode === 'login'
                    ? 'bg-[var(--accent-primary)] text-[#0a0a0f]'
                    : 'text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {s.loginTab}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {s.fullNameLabel}
                  </label>
                  <div className="relative">
                    <UserPlus className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      id="auth-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Ahmad Danial"
                      maxLength={60}
                      autoComplete="name"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#0c0c13] py-2.5 pr-3.5 pl-10 text-sm text-white placeholder-[var(--text-muted)] outline-none transition-colors focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-username"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="auth-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: danial_99"
                    maxLength={24}
                    autoComplete="username"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#0c0c13] py-2.5 pr-3.5 pl-10 text-sm text-white placeholder-[var(--text-muted)] outline-none transition-colors focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Minimum 6 aksara' : 'Masukkan password anda'}
                    maxLength={100}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#0c0c13] py-2.5 pr-10 pl-10 text-sm text-white placeholder-[var(--text-muted)] outline-none transition-colors focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Papar password'}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-[var(--text-muted)] transition-colors hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs leading-relaxed text-red-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full rounded-lg bg-[var(--accent-primary)] px-4 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] transition-all hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading
                  ? isEn
                    ? 'PROCESSING...'
                    : 'MEMPROSES...'
                  : mode === 'signup'
                  ? s.registerBtn
                  : s.loginBtn}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
              {s.authTagline}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
