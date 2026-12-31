import { X, Shield, Skull, Sparkles, MapPin, HeartHandshake, AlertTriangle, Swords, Trophy, BookOpen, Compass, Zap } from 'lucide-react';
import { BASIC_ROLES_INFO, type RoleId } from '../shared/types.ts';
import { ROLE_LORE_ENTRIES } from '../shared/roleLore.ts';
import { RolePortrait } from './RoleArt.tsx';

interface RoleLoreModalProps {
  roleId: RoleId;
  actualProbability?: number;
  level?: number;
  cards?: number;
  onClose: () => void;
}

export function RoleLoreModal({
  roleId,
  actualProbability,
  level,
  cards,
  onClose,
}: RoleLoreModalProps) {
  const lore = ROLE_LORE_ENTRIES[roleId];
  const meta = BASIC_ROLES_INFO[roleId];

  const toneClass =
    lore.teamTone === 'EVIL'
      ? 'text-[#f87171]'
      : lore.teamTone === 'NEUTRAL'
      ? 'text-[#c084fc]'
      : 'text-[#6ee7b7]';

  const TeamIcon =
    lore.teamTone === 'EVIL' ? Skull : lore.teamTone === 'NEUTRAL' ? Sparkles : Shield;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-lore-title"
      onClick={onClose}
    >
      <div
        className="animate-rise-fade relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pengepala */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] bg-black/30 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <div className="w-16 shrink-0 overflow-hidden rounded-md border border-[var(--border-subtle)] sm:w-20">
              <RolePortrait role={roleId} className="h-16 w-16 sm:h-20 sm:w-20" />
            </div>
            <div className="min-w-0">
              <div className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] ${toneClass}`}>
                <TeamIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{lore.teamLabel}</span>
              </div>
              <h2
                id="role-lore-title"
                className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                {lore.roleName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                <span>Giliran Malam: {meta.nightOrderLabel}</span>
                {typeof level === 'number' && <span>Tahap {level}</span>}
                {typeof cards === 'number' && <span>{cards} Kad</span>}
                {typeof actualProbability === 'number' && (
                  <span className="text-[var(--accent-primary)]">
                    Peluang Sebenar: {actualProbability.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup maklumat karakter"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-white/5 text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Kandungan 13 Bahagian */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-[var(--text-secondary)] sm:px-6">
          <section className="space-y-1.5 border-b border-[var(--border-subtle)] pb-4">
            <h3 className="font-display flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              <BookOpen className="h-4 w-4" />
              Cerita Karakter
            </h3>
            <p className="text-[var(--text-primary)]">{lore.characterStory}</p>
          </section>

          <section className="grid gap-4 border-b border-[var(--border-subtle)] pb-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <h3 className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                Latar Belakang &amp; Sejarah
              </h3>
              <p>{lore.backgroundHistory}</p>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <h3 className="font-display flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                  <MapPin className="h-3.5 w-3.5" />
                  Tempat Tinggal
                </h3>
                <p>{lore.residence}</p>
              </div>
              <div className="space-y-1">
                <h3 className="font-display flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                  <HeartHandshake className="h-3.5 w-3.5" />
                  Personaliti
                </h3>
                <p>{lore.personality}</p>
              </div>
            </div>
          </section>

          <section className="space-y-1.5 border-b border-[var(--border-subtle)] pb-4">
            <h3 className="font-display flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              <Zap className="h-4 w-4" />
              Kebolehan Khas
            </h3>
            <p className="text-[var(--text-primary)]">{lore.specialAbilities}</p>
          </section>

          <section className="grid gap-4 border-b border-[var(--border-subtle)] pb-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-md border border-[#10b981]/25 bg-[#10b981]/5 p-3.5">
              <h3 className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#6ee7b7]">
                Kelebihan
              </h3>
              <ul className="space-y-1.5 pl-4 text-xs text-[var(--text-primary)] list-disc">
                {lore.strengths.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 rounded-md border border-[#f87171]/25 bg-[#f87171]/5 p-3.5">
              <h3 className="font-display flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#fca5a5]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Kelemahan
              </h3>
              <ul className="space-y-1.5 pl-4 text-xs text-[var(--text-primary)] list-disc">
                {lore.weaknesses.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="grid gap-4 border-b border-[var(--border-subtle)] pb-4 sm:grid-cols-2">
            <div className="space-y-2">
              <h3 className="font-display flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                <Compass className="h-3.5 w-3.5" />
                Cara Bermain
              </h3>
              <ol className="space-y-1.5 pl-4 text-xs list-decimal">
                {lore.howToPlay.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="space-y-2">
              <h3 className="font-display flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                <Swords className="h-3.5 w-3.5" />
                Strategi Permainan
              </h3>
              <ul className="space-y-1.5 pl-4 text-xs list-disc">
                {lore.strategies.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="space-y-1.5 rounded-md border border-[var(--border-strong)] bg-black/25 p-4">
            <h3 className="font-display flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              <Trophy className="h-4 w-4" />
              Syarat Kemenangan
            </h3>
            <p className="text-[var(--text-primary)]">{lore.winningConditions}</p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              Interaksi Khas
            </h3>
            <ul className="space-y-1.5 pl-4 text-xs list-disc">
              {lore.specialInteractions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[var(--border-subtle)] bg-black/25 px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] cursor-pointer rounded-md border border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/15 px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)] hover:text-[#09090e]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
