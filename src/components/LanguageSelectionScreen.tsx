import React, { useState } from 'react';
import { Check, ChevronRight, Globe2, Sparkles } from 'lucide-react';
import type { LanguageCode } from '../shared/types';

interface LanguageSelectionScreenProps {
  initialLanguage?: LanguageCode | null;
  saving?: boolean;
  onSelect: (lang: LanguageCode) => void;
}

export function LanguageSelectionScreen({
  initialLanguage = null,
  saving = false,
  onSelect,
}: LanguageSelectionScreenProps) {
  const [selected, setSelected] = useState<LanguageCode | null>(initialLanguage ?? null);

  const options: Array<{
    code: LanguageCode;
    title: string;
    nativeSub: string;
    badge: string;
    description: string;
  }> = [
    {
      code: 'ms',
      title: 'Bahasa Melayu',
      nativeSub: 'Malay',
      badge: 'BM',
      description:
        'Bahasa Melayu semula jadi dengan istilah permainan utama dikekalkan dalam Bahasa Inggeris.',
    },
    {
      code: 'en',
      title: 'English',
      nativeSub: 'Pure English',
      badge: 'EN',
      description:
        'Full English experience across all menus, roles, guidebooks, actions, and match reports.',
    },
  ];

  const handleConfirm = () => {
    if (!selected || saving) return;
    onSelect(selected);
  };

  return (
    <div className="min-h-screen w-full bg-[#070711] text-amber-50 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Atmospheric Moonlit Backdrop */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(124,58,237,0.22),transparent_55%),radial-gradient(circle_at_bottom,rgba(245,158,11,0.12),transparent_55%)]" />
      <div className="pointer-events-none fixed inset-0 opacity-20 bg-[radial-gradient(#fde68a_1px,transparent_1px)] [background-size:28px_28px]" />

      <div className="relative z-10 w-full max-w-2xl rounded-3xl border border-amber-400/25 bg-[#0e0f1d]/90 backdrop-blur-xl shadow-2xl shadow-black/70 overflow-hidden">
        <div className="px-6 py-7 sm:px-9 sm:py-8 border-b border-amber-400/15 bg-gradient-to-b from-amber-500/10 to-transparent text-center">
          <div className="mx-auto mb-3 h-14 w-14 rounded-2xl border border-amber-300/35 bg-amber-400/15 flex items-center justify-center shadow-lg shadow-amber-500/10">
            <Globe2 className="h-7 w-7 text-amber-200" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-300/80 mb-1.5">
            WEREWOLF: THE BROKEN ROLES
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold font-serif tracking-wide text-amber-100">
            {selected === 'en'
              ? 'Choose Your Language'
              : selected === 'ms'
              ? 'Pilih Bahasa Anda'
              : 'Pilih Bahasa / Choose Language'}
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-300/85 max-w-md mx-auto leading-relaxed">
            {selected === 'en'
              ? 'Select your preferred language before entering the village. You can change this anytime in Options.'
              : selected === 'ms'
              ? 'Pilih bahasa pilihan anda sebelum memasuki kampung. Anda boleh menukarnya bila-bila masa di menu Tetapan.'
              : 'Sila pilih satu bahasa sebelum meneruskan. / Please select one language before continuing.'}
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {options.map((opt) => {
              const isSelected = selected === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setSelected(opt.code)}
                  className={`group relative rounded-2xl border p-5 text-left transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'border-amber-300 bg-amber-400/12 shadow-lg shadow-amber-500/15 ring-2 ring-amber-300/35'
                      : 'border-white/10 bg-white/[0.03] hover:border-amber-300/40 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center text-sm font-black tracking-wider border transition-colors ${
                        isSelected
                          ? 'border-amber-200 bg-amber-300 text-[#140e06]'
                          : 'border-white/15 bg-black/35 text-amber-200 group-hover:border-amber-300/50'
                      }`}
                    >
                      {opt.badge}
                    </div>
                    <div
                      className={`h-6 w-6 rounded-full border flex items-center justify-center transition-all ${
                        isSelected
                          ? 'border-amber-300 bg-amber-300 text-[#140e06]'
                          : 'border-white/20 bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </div>
                  </div>
                  <div className="text-lg font-bold text-amber-50">{opt.title}</div>
                  <div className="text-[11px] uppercase tracking-wider text-amber-300/75 font-semibold mb-2">
                    {opt.nativeSub}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300/85">{opt.description}</p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={!selected || saving}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 text-[#171005] font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 hover:brightness-105 active:scale-[0.99] transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {saving
                ? selected === 'en'
                  ? 'Saving...'
                  : 'Menyimpan...'
                : selected === 'en'
                ? 'Continue with English'
                : selected === 'ms'
                ? 'Teruskan dengan Bahasa Melayu'
                : 'Teruskan / Continue'}
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
