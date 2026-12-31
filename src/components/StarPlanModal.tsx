import { useState, type FormEvent } from 'react';
import { Crown, Check, Lock, X, Sparkles, Clock } from 'lucide-react';
import { STAR_PLAN_BENEFITS, STAR_PLAN_PRICE_LABEL } from '../shared/economy.ts';
import type { PublicUserProfile } from '../shared/types.ts';
import { api } from '../utils/api.ts';

interface StarPlanModalProps {
  user: PublicUserProfile;
  onClose: () => void;
  onActivated: (updatedUser: PublicUserProfile, message: string) => void;
}

const BENEFIT_LIST = [
  `+${STAR_PLAN_BENEFITS.stars.toLocaleString()} Star serta-merta`,
  `+${STAR_PLAN_BENEFITS.diamonds} Diamond (diperoleh)`,
  `+${STAR_PLAN_BENEFITS.adsTickets} Tiket Iklan`,
  `+${STAR_PLAN_BENEFITS.luckyWheelSpins} Pusingan Bonus Roda Bertuah`,
  `+${STAR_PLAN_BENEFITS.directionArrow} Direction Arrow & +${STAR_PLAN_BENEFITS.wordClue} Word Clue`,
  '+1 Kad bagi semua 6 Peranan Asas (jumlah 6 kad)',
  `+${STAR_PLAN_BENEFITS.rareBoxClaims} Tuntutan Bonus Kotak Rare`,
  'Buka Avatar Eksklusif Pelan Star',
  'Buka 3 Tema Latar Eksklusif Pelan Star',
  `Reset Pantas Kotak Rare: setiap ${STAR_PLAN_BENEFITS.rareBoxResetHours} jam`,
  `Reset Pantas Kotak Good: setiap ${STAR_PLAN_BENEFITS.goodBoxResetHours} jam`,
];

export function StarPlanModal({ user, onClose, onActivated }: StarPlanModalProps) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isStarActive = user.plan === 'STAR';

  async function handleActivate(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.activateStarPlanPrototype(code.trim());
      setSuccess(res.message);
      setCode('');
      onActivated(res.user, res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan Pelan Star.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="star-plan-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-rise-fade flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-[#facc15]/50 bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] bg-gradient-to-r from-[#2c210b]/90 via-[#1a1326]/90 to-[#0e0b14] px-5 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#fde047]">
              <Crown className="h-4 w-4" />
              <span>WEREWOLF: THE BROKEN ROLES</span>
            </div>
            <h2
              id="star-plan-modal-title"
              className="font-display mt-1 text-2xl font-bold text-[#fef3c7]"
            >
              Pelan Star — Akses Prototaip
            </h2>
            <p className="mt-1 text-xs text-[#e5dcc5]">
              Harga biasa: <strong className="text-[#fde047]">{STAR_PLAN_PRICE_LABEL}</strong> (bukan langganan bulanan).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pelan Star"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-black/30 text-[var(--text-secondary)] transition hover:border-[#facc15]/60 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {isStarActive ? (
            <div className="rounded-md border border-[#10b981]/40 bg-[#10b981]/10 p-4 text-sm text-[#a7f3d0]">
              <div className="flex items-center gap-2 font-semibold text-[#6ee7b7]">
                <Sparkles className="h-4 w-4" />
                Pelan Star Telah Aktif Secara Kekal
              </div>
              <p className="mt-1 text-xs text-[#d1fae5]/90">
                Akaun anda telah menikmati semua keistimewaan Pelan Star termasuk reset pantas Kotak Rare (1 jam) dan Kotak Good (5 jam), avatar eksklusif serta 3 tema latar khas.
              </p>
              {user.starPlanActivatedAt && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#a7f3d0]/80 tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  Diaktifkan: {new Date(user.starPlanActivatedAt).toLocaleString('ms-MY')}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-[#facc15]/30 bg-[#facc15]/8 p-3.5 text-xs leading-relaxed text-[#fef08a]">
              <strong>Mod Akses Prototaip:</strong> Pembayaran dalam talian sebenar dimatikan buat masa ini. Masukkan kod akses prototaip yang disahkan oleh pelayan untuk membuka Pelan Star secara kekal pada akaun ini.
            </div>
          )}

          <div>
            <h3 className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              Semua Manfaat Pelan Star (Sekali Pemberian Kekal)
            </h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {BENEFIT_LIST.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-md border border-[var(--border-subtle)] bg-black/25 px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fde047]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {!isStarActive && (
            <form onSubmit={handleActivate} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <label
                htmlFor="star-plan-prototype-code"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]"
              >
                <Lock className="h-3.5 w-3.5 text-[#fde047]" />
                Kod Akses Prototaip
              </label>
              <input
                id="star-plan-prototype-code"
                type="password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Masukkan kod akses Pelan Star..."
                autoComplete="off"
                className="min-h-[44px] w-full rounded-md border border-[var(--border-subtle)] bg-black/40 px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#facc15] focus:outline-none"
              />

              {error && (
                <p className="rounded-md border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {error}
                </p>
              )}
              {success && (
                <p className="rounded-md border border-[#10b981]/40 bg-[#10b981]/10 px-3 py-2 text-xs text-[#6ee7b7]">
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || !code.trim()}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-[#facc15]/70 bg-gradient-to-r from-[#b45309] via-[#d97706] to-[#ca8a04] px-4 text-xs font-bold uppercase tracking-[0.16em] text-[#0b0803] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Crown className="h-4 w-4" />
                {busy ? 'Mengesahkan Kod...' : 'Aktifkan Pelan Star'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
