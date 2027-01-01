import React, { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { soundEngine } from '../utils/audio.ts';
import {
  ADVANCED_ROLES_INFO,
  ALL_ADVANCED_ROLES,
  BASIC_ROLES_INFO,
  type LanguageCode,
} from '../shared/types.ts';
import { getStrings, resolveLang } from '../shared/i18n.ts';
import { ADVANCED_ROLE_LORE_ENTRIES } from '../shared/roleLore.ts';

interface TutorialSlide {
  title: string;
  subtitle: string;
  body: string;
  bullets?: string[];
}

const INTRO_TUTORIAL_SLIDES: TutorialSlide[] = [
  {
    title: 'Apakah WEREWOLF: THE BROKEN ROLES?',
    subtitle: 'Langkah 1 daripada 8',
    body: 'Sebuah permainan misteri, strategi dan pengkhianatan berlatar dunia fantasi gelap. Anda akan menerima satu peranan rahsia dan perlu berinteraksi bersama BOT untuk menewaskan ancaman tersembunyi.',
  },
  {
    title: 'Good Team, Evil Team & Neutral Team',
    subtitle: 'Langkah 2 daripada 8',
    body: 'Setiap pemain tergolong dalam salah satu daripada tiga pasukan utama dengan matlamat berbeza.',
    bullets: [
      'Good Team — Menang hanya apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
      'Evil Team — 2 Evil hidup: menang bila 4 pemain tinggal hidup. 1 Evil hidup: menang bila 3 pemain tinggal hidup.',
      'Neutral Team (Joker) — Menang secara individu jika ditembak Detektif atau mendapat undian tertinggi.',
    ],
  },
  {
    title: 'Basic Roles',
    subtitle: 'Langkah 3 daripada 8',
    body: 'Dalam versi pertama ini, terdapat enam peranan asas yang boleh dimainkan:',
    bullets: [
      'Pembunuh (Evil) — Menyerang seorang pemain setiap malam.',
      'Doktor (Good) — Menyelamatkan seorang pemain daripada serangan Pembunuh.',
      'Detektif (Good) — Menembak suspek pada waktu malam; selagi hidup tiada undian pagi.',
      'Peramal (Good) — Boleh meneka Pembunuh sekali pada waktu malam; salah bermakna tersingkir.',
      'Villager (Good) — Penduduk kampung yang memerhati dan mengundi.',
      'Joker (Neutral) — Cuba membuat diri disyaki supaya ditembak Detektif atau diundi keluar.',
    ],
  },
  {
    title: 'Advance Roles',
    subtitle: 'Langkah 4 daripada 8',
    body: 'Mod Lanjutan (12–20 pemain) kini tersedia dalam Mod Luar Talian dengan 6 Peranan Lanjutan baharu yang boleh dipilih:',
    bullets: [
      'Guardian, Devil, Copier, The Thief, The Judge & The Envious.',
      'Pilih 1 hingga 6 Peranan Lanjutan bagi setiap perlawanan dengan kebarangkalian awal sama rata (1/N).',
    ],
  },
  {
    title: 'Mod Luar Talian',
    subtitle: 'Langkah 5 daripada 8',
    body: 'Mod yang tersedia sekarang untuk bermain menentang BOT pintar dengan tiga tahap kesukaran: MUDAH, BIASA dan SUKAR. Semua keputusan BOT diprogramkan secara adil berdasarkan maklumat awam.',
  },
  {
    title: 'Mod Dalam Talian',
    subtitle: 'Langkah 6 daripada 8',
    body: 'Mod berbilang pemain secara langsung bersama rakan dan pemain sebenar kini aktif sepenuhnya!',
    bullets: [
      'Sokong bilik 6 hingga 12 pemain termasuk gabungan Manusia + Bot dengan masa tindakan semula jadi.',
      'Pilih Mod Biasa (1 Pembunuh) atau Mod Crazy (2 Pembunuh) dengan sembang hidup dan mati terasing.',
      'Tempoh perbincangan 90 saat, tempoh undian 30 saat serta pilihan Langkau Undian (Skip Vote).',
    ],
  },
  {
    title: 'Cara Memulakan Permainan',
    subtitle: 'Langkah 7 daripada 8',
    body: 'Langkah mudah untuk memulakan pusingan pertama anda:',
    bullets: [
      'Pilih MOD LUAR TALIAN atau MOD DALAM TALIAN.',
      'Tetapkan jumlah pemain dan tahap kesukaran BOT (atau cipta / sertai bilik melalui kod).',
      'Tekan CIPTA PERMAINAN — Host akan mengagihkan peranan secara rawak mengikut pemberat peranan akaun anda.',
    ],
  },
  {
    title: 'Fungsi Butang Menu Utama',
    subtitle: 'Langkah 8 daripada 8',
    body: 'Kenali setiap menu supaya anda mudah menavigasi permainan:',
    bullets: [
      'MAIN — Memulakan permainan baharu Luar Talian atau Dalam Talian.',
      'KEDAI, RODA BERTUAH & KOTAK — Kumpul Star, Diamond, Tiket Iklan, Kad Peranan dan Avatar eksklusif.',
      'TUGASAN — Lengkapkan 5 Tugasan Star dan 3 Tugasan Diamond harian untuk ganjaran tambahan.',
      'PROFIL — Menyemak statistik penuh, carta aktiviti harian, pelan akaun dan inventori anda.',
      'PILIHAN & TETAPAN — Menukar tema latar, mengawal muzik/bunyi, membuka panduan atau Log Keluar.',
    ],
  },
];

const GUIDEBOOK_PAGES: TutorialSlide[] = [
  {
    title: 'Cara Bermain',
    subtitle: 'Halaman 1 daripada 8',
    body: 'Permainan bergerak dalam kitaran Malam dan Pagi sehingga satu pasukan memenuhi syarat kemenangan. Anda hanya boleh melihat peranan anda sendiri sehingga permainan tamat.',
  },
  {
    title: 'Senarai Peranan (Basic Roles)',
    subtitle: 'Halaman 2 daripada 8',
    body: 'Enam peranan asas yang wujud dalam setiap pusingan (pemain tambahan menjadi Villager):',
    bullets: Object.values(BASIC_ROLES_INFO).map((r) => `${r.name} (${r.teamLabel}): ${r.shortDesc}`),
  },
  {
    title: 'Perbezaan Good, Evil & Neutral',
    subtitle: 'Halaman 3 daripada 8',
    body: 'Setiap pasukan tidak boleh bekerjasama merentas matlamat:',
    bullets: [
      'Good Team terdiri daripada Doktor, Detektif, Peramal dan Villager.',
      'Evil Team terdiri daripada seorang Pembunuh sahaja.',
      'Neutral Team ialah Joker yang hanya memikirkan kemenangan tunggalnya sendiri.',
    ],
  },
  {
    title: 'Urutan Malam',
    subtitle: 'Halaman 4 daripada 8',
    body: 'Host memproses tindakan malam mengikut urutan rasmi berikut:',
    bullets: [
      '1. Pembunuh memilih seorang mangsa untuk diserang.',
      '2. Doktor memilih seorang pemain untuk diselamatkan.',
      '3. Detektif memilih seorang pemain untuk ditembak.',
      '4. Peramal ditanya sama ada mahu membuat ramalan atau tidak.',
      '5. Host menyelesaikan semua tindakan dan mengumumkan keputusan pagi.',
    ],
  },
  {
    title: 'Sistem Pagi',
    subtitle: 'Halaman 5 daripada 8',
    body: 'Host akan mengumumkan serangan, penyelamatan atau penyingkiran yang berlaku. Peranan sebenar pemain yang tersingkir TIDAK didedahkan sehingga permainan tamat. Pemain tersingkir boleh terus menonton sebagai penonton.',
  },
  {
    title: 'Sistem Undian (Voting)',
    subtitle: 'Halaman 6 daripada 8',
    body: 'Undian pagi hanya dijalankan apabila Detektif sudah tiada:',
    bullets: [
      'Jika Detektif masih hidup → Tiada undian pagi; terus ke malam seterusnya.',
      'Jika Detektif telah mati → Semua pemain hidup memberi 1 undi.',
      'Undian tertinggi tersingkir. Jika seri, undian dibatalkan dan tiada siapa tersingkir.',
    ],
  },
  {
    title: 'Syarat Kemenangan',
    subtitle: 'Halaman 7 daripada 16',
    body: 'Permainan tamat serta-merta apabila salah satu syarat berikut dipenuhi:',
    bullets: [
      'Good Team menang hanya apabila semua pemain Evil Team DAN Copier telah disingkirkan (Joker tidak perlu disingkirkan).',
      'Evil Team (2 Evil hidup) menang apabila tepat 4 pemain tinggal hidup (2 Evil + 2 pemain Good/Neutral).',
      'Evil Team (1 Evil hidup) menang apabila tepat 3 pemain tinggal hidup (1 Evil + 2 pemain Good/Neutral).',
      'Copier mengikut keputusan menang/kalah serta kematian pemain yang dipilihnya.',
      'Joker menang serta-merta jika ditembak Detektif atau mendapat undian tertinggi.',
    ],
  },
  {
    title: 'Fungsi Butang Dalam Permainan',
    subtitle: 'Halaman 8 daripada 16',
    body: 'Rujukan pantas kawalan semasa permainan berlangsung:',
    bullets: [
      'Ikon Buku (Guidebook) — Buka semula panduan ini pada bila-bila masa.',
      'Panel Peranan Saya — Semak kuasa rahsia peranan anda sendiri.',
      'Exit — Keluar ke menu utama (hanya progres pusingan semasa dipadamkan; akaun & bintang kekal selamat).',
    ],
  },
  {
    title: 'ADVANCED ROLES GUIDE — Pengenalan Mod Lanjutan',
    subtitle: 'Halaman 9 daripada 16',
    body: 'Mod Lanjutan menyokong 12 hingga 20 pemain (1 pemain + 11 hingga 19 BOT). Semua 6 Peranan Asas wajib dimasukkan dan pemain memilih 1 hingga 6 Peranan Lanjutan unik. Slot selebihnya diisi dengan salinan Villager.',
    bullets: [
      'Kebarangkalian awal pemain manusia adalah SAMA RATA mengikut bilangan jenis peranan berbeza (1/N), tanpa mengira sejarah permainan atau bilangan salinan Villager.',
      'Doktor boleh menyelamatkan diri sendiri SEKALI sahaja sepanjang perlawanan.',
      'Peramal (Mod Lanjutan) meramal pasukan sasaran: EVIL atau NEUTRAL.',
    ],
  },
  {
    title: 'ADVANCED ROLES GUIDE — Urutan Malam Rasmi (9 Langkah)',
    subtitle: 'Halaman 10 daripada 16',
    body: 'Host memproses semua tindakan malam mengikut urutan rasmi berikut sebelum membuka fasa Pagi:',
    bullets: [
      '1. The Thief (Malam 1 sahaja)',
      '2. Guardian',
      '3. Devil (Shadow Bond)',
      '4. Pembunuh (Killer)',
      '5. Doktor (Doctor)',
      '6. Detektif (Detective)',
      '7. Peramal (Seer — pilih EVIL atau NEUTRAL)',
      '8. The Envious (selepas Seer; memilih pemain selepas 3 malam)',
      '9. Copier (Malam 1 sahaja)',
    ],
  },
  ...ALL_ADVANCED_ROLES.map((roleId, idx) => {
    const info = ADVANCED_ROLES_INFO[roleId];
    const lore = ADVANCED_ROLE_LORE_ENTRIES[roleId];
    return {
      title: `ADVANCED ROLES GUIDE — ${info.name}`,
      subtitle: `Halaman ${11 + idx} daripada 16`,
      body: `${info.teamLabel} · ${info.nightOrderLabel}. ${lore.specialAbilities}`,
      bullets: [
        `Syarat Menang: ${lore.winningConditions}`,
        `Sekatan: ${lore.restrictions.join(' ')}`,
        ...lore.specialInteractions.slice(0, 3),
      ],
    };
  }),
];

const INTRO_TUTORIAL_SLIDES_EN: TutorialSlide[] = [
  {
    title: 'What is WEREWOLF: THE BROKEN ROLES?',
    subtitle: 'Step 1 of 4',
    body: 'A dark fantasy mystery and strategy game. Receive a secret role, survive the night actions, read role-based reports, and lead your team to victory.',
  },
  {
    title: 'Good Team, Evil Team & Neutral',
    subtitle: 'Step 2 of 4',
    body: 'Victory conditions apply across both Basic Mode and Advanced Mode:',
    bullets: [
      'Good Team wins only when every living Evil player and Copier are eliminated. Joker does not need to be eliminated.',
      'Evil Team: 2 living Evil wins at 4 alive players; 1 living Evil wins at 3 alive players.',
      'Copier follows the victory or defeat of their chosen target. Joker wins individually if shot by Detective or voted out.',
    ],
  },
  {
    title: 'Night Resolution & Role Reports',
    subtitle: 'Step 3 of 4',
    body: 'Deaths resolve immediately during the night. Players killed before their turn cannot act and are marked SKIPPED. Active night reports show the current night only; the full archive unlocks inside GAME REPORTS after the match ends.',
  },
  {
    title: 'Two Official Guidebooks',
    subtitle: 'Step 4 of 4',
    body: 'Open Book 1 (Main Role Guidebook) and Book 2 (Special Interaction) anytime from the Main Menu or in-game HUD. Switch between Bahasa Melayu and English anytime in Options.',
  },
];

interface TutorialModalProps {
  variant: 'intro' | 'guidebook';
  lang?: LanguageCode;
  onFinish: () => void;
  onClose?: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({
  variant,
  lang: langProp,
  onFinish,
  onClose,
}) => {
  const lang = resolveLang(langProp);
  const s = getStrings(lang);
  const isEn = lang === 'en';
  const slides =
    variant === 'intro'
      ? isEn
        ? INTRO_TUTORIAL_SLIDES_EN
        : INTRO_TUTORIAL_SLIDES
      : GUIDEBOOK_PAGES;
  const [index, setIndex] = useState(0);
  const current = slides[index] ?? slides[0];
  const isFirst = index === 0;
  const isLast = index === slides.length - 1;

  const handleNext = () => {
    soundEngine.playSfx('click');
    if (isLast) {
      onFinish();
    } else {
      setIndex((i) => i + 1);
    }
  };

  const handleBack = () => {
    soundEngine.playSfx('click');
    if (!isFirst) setIndex((i) => i - 1);
  };

  const handleSkip = () => {
    soundEngine.playSfx('click');
    onFinish();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      <div className="relative flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl animate-rise-fade">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-2.5 text-[var(--accent-primary)]">
            <BookOpen className="h-4 w-4" />
            <span className="font-display text-sm font-semibold tracking-[0.14em]">
              {variant === 'intro'
                ? isEn
                  ? 'INTRO TUTORIAL'
                  : 'TUTORIAL PENGENALAN'
                : isEn
                ? 'GAME GUIDEBOOK'
                : 'BUKU PANDUAN PERMAINAN'}
            </span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onClose();
              }}
              aria-label="Tutup panduan"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Content body */}
        <div className="min-h-[260px] px-6 py-7 sm:px-8">
          <p className="text-xs font-medium tracking-wider text-[var(--accent-primary)]">
            {current.subtitle}
          </p>
          <h2 id="guide-modal-title" className="mt-2 font-display text-2xl font-bold text-white">
            {current.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            {current.body}
          </p>
          {current.bullets && (
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#dfd9e6]">
              {current.bullets.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5 pb-4">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setIndex(i);
              }}
              aria-label={`Pergi ke halaman ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                i === index
                  ? 'w-6 bg-[var(--accent-primary)]'
                  : 'w-1.5 bg-white/20 hover:bg-white/40'
              }`}
            />
          ))}
        </div>

        {/* Controls footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-black/25 px-6 py-4">
          <button
            type="button"
            onClick={handleSkip}
            className="whitespace-nowrap text-xs font-semibold tracking-wider text-[var(--text-secondary)] transition-colors hover:text-white"
          >
            {isEn ? 'SKIP TUTORIAL' : variant === 'intro' ? 'LANGKAU TUTORIAL' : 'LANGKAU PANDUAN'}
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleBack}
              disabled={isFirst}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold tracking-wider text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {s.previousPage}
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)]"
            >
              {isLast ? (isEn ? 'DONE' : 'SELESAI') : s.nextPage}
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
