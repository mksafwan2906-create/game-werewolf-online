import { useState, type FormEvent } from 'react';
import { Check, Crown, Lock, Shield } from 'lucide-react';
import { STAR_PLAN_BENEFITS, STAR_PLAN_PRICE_LABEL } from '../shared/economy.ts';
import type { LanguageCode, PublicUserProfile } from '../shared/types.ts';
import { resolveLang } from '../shared/i18n.ts';
import { api } from '../utils/api.ts';

interface PlanSelectionScreenProps {
  user: PublicUserProfile;
  lang?: LanguageCode;
  onComplete: (updatedUser: PublicUserProfile, message?: string) => void;
}

export function PlanSelectionScreen({ user, lang: langProp, onComplete }: PlanSelectionScreenProps) {
  const lang = resolveLang(langProp ?? user.settings.language);
  const isEn = lang === 'en';
  const [showCodeBox, setShowCodeBox] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChooseFree() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.selectFreePlan();
      onComplete(updated, 'Pelan Percuma dipilih. Anda boleh menaik taraf ke Pelan Star pada bila-bila masa.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memilih Pelan Percuma.');
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateStar(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.activateStarPlanPrototype(code.trim());
      onComplete(res.user, res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kod akses tidak sah.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center px-4 py-10">
      <div className="mb-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-primary)]">
          {isEn ? `Welcome, ${user.username}` : `Selamat Datang, ${user.username}`}
        </p>
        <h1
          className="font-display mt-2 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl"
          style={{ textWrap: 'balance' }}
        >
          {isEn ? 'Choose Your Account Plan' : 'Pilih Pelan Akaun Anda'}
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--text-secondary)]">
          {isEn
            ? 'Choose your starting plan before entering the village. You can upgrade to the Star Plan anytime from Profile or Main Menu.'
            : 'Tetapkan pelan permulaan sebelum masuk ke kampung. Anda tetap boleh menaik taraf ke Pelan Star pada bila-bila masa dari Profil atau Main Menu.'}
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Pelan Percuma */}
        <article className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-6 shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              <Shield className="h-4 w-4 text-[var(--accent-primary)]" />
              Pelan Asas
            </div>
            <h2 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
              Pelan Percuma
            </h2>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              RM0 <span className="text-xs font-normal text-[var(--text-muted)]">selamanya</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-[var(--text-secondary)]">
              {[
                'Akses penuh Mod Luar Talian & Mod Dalam Talian',
                '4 Avatar asas percuma & 3 tema latar klasik',
                'Pratonton avatar & tema eksklusif Pelan Star',
                'Reset Kotak Rare & Kotak Good setiap 24 jam',
                'Roda Bertuah harian & semua Tugasan Harian',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6ee7b7]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleChooseFree}
            className="mt-7 min-h-[44px] w-full cursor-pointer rounded-md border border-[var(--border-strong)] bg-white/5 px-4 text-xs font-semibold uppercase tracking-[0.15em] text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/15 disabled:opacity-50"
          >
            {isEn ? 'Continue with Free Plan' : 'Teruskan dengan Pelan Percuma'}
          </button>
        </article>

        {/* Pelan Star */}
        <article className="flex flex-col justify-between rounded-lg border border-[#facc15]/60 bg-gradient-to-b from-[#241b0a] via-[#15111f] to-[var(--bg-surface)] p-6 shadow-2xl">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#fde047]">
              <Crown className="h-4 w-4" />
              Edisi Eksklusif · Akses Prototaip
            </div>
            <h2 className="font-display mt-2 text-2xl font-bold text-[#fef3c7]">
              Pelan Star
            </h2>
            <p className="mt-1 text-2xl font-bold text-[#fde047] tabular-nums">
              {STAR_PLAN_PRICE_LABEL}
            </p>
            <p className="mt-1 text-xs text-[#e5dcc5]/80">
              Pembayaran sebenar dimatikan dalam versi prototaip ini. Gunakan kod akses pelayan.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-[#f5efe0]">
              {[
                `+${STAR_PLAN_BENEFITS.stars.toLocaleString()} Star, +${STAR_PLAN_BENEFITS.diamonds} Diamond & +${STAR_PLAN_BENEFITS.adsTickets} Tiket`,
                `+${STAR_PLAN_BENEFITS.luckyWheelSpins} Pusingan Roda & +${STAR_PLAN_BENEFITS.rareBoxClaims} Bonus Kotak Rare`,
                `+${STAR_PLAN_BENEFITS.directionArrow} Direction Arrow, +${STAR_PLAN_BENEFITS.wordClue} Word Clue & +6 Kad Role`,
                'Avatar & 3 Tema Latar Eksklusif Pelan Star',
                `Reset pantas: Kotak Rare ${STAR_PLAN_BENEFITS.rareBoxResetHours} jam · Kotak Good ${STAR_PLAN_BENEFITS.goodBoxResetHours} jam`,
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#fde047]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 space-y-3">
            {!showCodeBox ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowCodeBox(true)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-[#facc15]/80 bg-gradient-to-r from-[#b45309] via-[#d97706] to-[#ca8a04] px-4 text-xs font-bold uppercase tracking-[0.15em] text-[#090703] transition hover:brightness-110"
              >
                <Crown className="h-4 w-4" />
                Aktifkan Pelan Star (Kod Prototaip)
              </button>
            ) : (
              <form onSubmit={handleActivateStar} className="space-y-2.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#fef08a]">
                  <Lock className="h-3.5 w-3.5" />
                  Kod Akses Prototaip
                </label>
                <input
                  type="password"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Masukkan kod akses..."
                  autoComplete="off"
                  className="min-h-[44px] w-full rounded-md border border-[#facc15]/45 bg-black/45 px-3.5 text-sm text-white placeholder:text-white/40 focus:border-[#facc15] focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCodeBox(false);
                      setError(null);
                    }}
                    className="min-h-[42px] cursor-pointer rounded-md border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !code.trim()}
                    className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center rounded-md bg-[#eab308] px-4 text-xs font-bold uppercase tracking-[0.12em] text-[#0a0702] hover:bg-[#facc15] disabled:opacity-50"
                  >
                    {busy ? 'Mengesahkan...' : 'Sahkan Kod'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </article>
      </div>

      {error && (
        <div className="mx-auto mt-5 w-full max-w-2xl rounded-md border border-[#ef4444]/40 bg-[#ef4444]/10 px-4 py-3 text-center text-xs text-[#fca5a5]">
          {error}
        </div>
      )}
    </div>
  );
}
