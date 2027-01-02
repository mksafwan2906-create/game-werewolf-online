import React from 'react';
import { ArrowLeft, Shield, Sparkles, Users, Swords } from 'lucide-react';
import type { LanguageCode } from '../shared/types.ts';

interface OnlineModeMenuProps {
  lang: LanguageCode;
  onSelectBasic: () => void;
  onSelectAdvanced: () => void;
  onBack: () => void;
}

export const OnlineModeMenu: React.FC<OnlineModeMenuProps> = ({
  lang,
  onSelectBasic,
  onSelectAdvanced,
  onBack,
}) => {
  const isEn = lang === 'en';

  return (
    <div className="min-h-screen bg-[#07070c] text-stone-100 px-4 py-8 md:py-12">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-stone-900/90 border border-stone-800 hover:border-amber-500/40 text-stone-300 hover:text-stone-100 text-sm transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {isEn ? 'Back' : 'Kembali'}
          </button>
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-amber-300/90">
            <Users className="w-4 h-4" />
            {isEn ? 'Online Multiplayer' : 'Mod Dalam Talian'}
          </div>
        </div>

        <div className="text-center space-y-3">
          <h1 className="font-display text-3xl md:text-5xl font-semibold tracking-wider text-amber-100">
            {isEn ? 'Choose Online Mode' : 'Pilih Mod Dalam Talian'}
          </h1>
          <p className="text-sm md:text-base text-stone-400 max-w-2xl mx-auto">
            {isEn
              ? 'Play real-time multiplayer with dual-channel living/dead chat and voice communication.'
              : 'Main berbilang pemain secara masa nyata dengan sembang hidup/mati dua saluran dan komunikasi suara.'}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* BASIC ROLES */}
          <button
            type="button"
            onClick={onSelectBasic}
            className="group text-left rounded-2xl border border-stone-800 hover:border-amber-500/60 bg-gradient-to-b from-stone-900/90 to-[#0c0d14] p-7 transition-all duration-200 hover:-translate-y-0.5 shadow-xl cursor-pointer flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
                <Shield className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-[0.2em] text-amber-400/90 font-semibold">
                  {isEn ? '6 Classic Roles · 6–12 Players' : '6 Peranan Klasik · 6–12 Pemain'}
                </div>
                <h2 className="font-display text-2xl font-semibold text-stone-100 group-hover:text-amber-200 transition">
                  {isEn ? 'BASIC ROLES' : 'PERANAN ASAS'}
                </h2>
                <p className="text-sm text-stone-400 leading-relaxed">
                  {isEn
                    ? 'Villager, Detective, Doctor, Killer, Seer & Joker. Synchronised with the latest Offline Basic rules, immediate death resolution, and team prediction.'
                    : 'Penduduk, Detektif, Doktor, Pembunuh, Peramal & Joker. Diselaraskan dengan peraturan Asas terkini, kematian serta-merta dan ramalan pasukan.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-stone-800/80 text-sm">
              <span className="text-stone-400">
                {isEn ? 'Win Reward: +10 Stars' : 'Ganjaran Menang: +10 Bintang'}
              </span>
              <span className="font-semibold text-amber-300 group-hover:translate-x-1 transition">
                {isEn ? 'Enter →' : 'Masuk →'}
              </span>
            </div>
          </button>

          {/* ADVANCED ROLES */}
          <button
            type="button"
            onClick={onSelectAdvanced}
            className="group text-left rounded-2xl border border-violet-500/30 hover:border-violet-400/80 bg-gradient-to-b from-violet-950/35 to-[#0c0d14] p-7 transition-all duration-200 hover:-translate-y-0.5 shadow-xl cursor-pointer flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-[0.2em] text-violet-300 font-semibold">
                  {isEn ? 'Up to 12 Roles · 7–20 Players' : 'Hingga 12 Peranan · 7–20 Pemain'}
                </div>
                <h2 className="font-display text-2xl font-semibold text-stone-100 group-hover:text-violet-200 transition">
                  {isEn ? 'ADVANCED ROLES' : 'PERANAN LANJUTAN'}
                </h2>
                <p className="text-sm text-stone-400 leading-relaxed">
                  {isEn
                    ? 'Add Guardian, Devil, Copier, The Thief, The Judge & The Envious. Card owners unlock higher assignment odds when creating or joining rooms.'
                    : 'Tambah Guardian, Devil, Copier, The Thief, The Judge & The Envious. Pemilik kad mendapat peluang peranan lebih tinggi semasa bermain.'}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-4 border-t border-violet-900/50 text-xs">
              <div className="flex items-center gap-1.5 text-amber-200/90">
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isEn
                    ? 'Free Plan Win: 30★+10◆ (Creator) · 20★+5◆ (Player)'
                    : 'Menang Pelan Percuma: 30★+10◆ (Pencipta) · 20★+5◆ (Peserta)'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-stone-400">
                  {isEn ? 'Join or Create Room' : 'Sertai atau Cipta Bilik'}
                </span>
                <span className="font-semibold text-violet-300 group-hover:translate-x-1 transition">
                  {isEn ? 'Enter →' : 'Masuk →'}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
