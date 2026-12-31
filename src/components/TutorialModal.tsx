import React, { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { soundEngine } from '../utils/audio.ts';
import { BASIC_ROLES_INFO } from '../shared/types.ts';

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
      'Good Team — Menang apabila Pembunuh berjaya disingkirkan.',
      'Evil Team — Menang apabila jumlah pemain hidup tinggal 3 orang termasuk Pembunuh.',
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
    body: 'Peranan lanjutan seperti Guardian, Devil dan Copier sedang dirancang untuk kemas kini akan datang.',
    bullets: [
      'Status semasa: COMING SOON (terkunci dalam versi 1.0).',
      'Fokus versi ini adalah memastikan Basic Roles berfungsi dengan seimbang dan tepat.',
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
    subtitle: 'Halaman 7 daripada 8',
    body: 'Permainan tamat serta-merta apabila salah satu syarat berikut dipenuhi:',
    bullets: [
      'Good Team menang jika Pembunuh disingkirkan (ditembak, diramal betul, atau diundi keluar).',
      'Evil Team menang jika jumlah pemain hidup menjadi 3 orang termasuk Pembunuh.',
      'Joker menang serta-merta jika ditembak Detektif atau mendapat undian tertinggi.',
    ],
  },
  {
    title: 'Fungsi Butang Dalam Permainan',
    subtitle: 'Halaman 8 daripada 8',
    body: 'Rujukan pantas kawalan semasa permainan berlangsung:',
    bullets: [
      'Ikon Buku (Guidebook) — Buka semula panduan ini pada bila-bila masa.',
      'Panel Peranan Saya — Semak kuasa rahsia peranan anda sendiri.',
      'Exit — Keluar ke menu utama (hanya progres pusingan semasa dipadamkan; akaun & bintang kekal selamat).',
    ],
  },
];

interface TutorialModalProps {
  variant: 'intro' | 'guidebook';
  onFinish: () => void;
  onClose?: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({ variant, onFinish, onClose }) => {
  const slides = variant === 'intro' ? INTRO_TUTORIAL_SLIDES : GUIDEBOOK_PAGES;
  const [index, setIndex] = useState(0);
  const current = slides[index];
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
              {variant === 'intro' ? 'TUTORIAL PENGENALAN' : 'BUKU PANDUAN PERMAINAN'}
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
            {variant === 'intro' ? 'LANGKAU TUTORIAL' : 'LANGKAU PANDUAN'}
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleBack}
              disabled={isFirst}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold tracking-wider text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {variant === 'intro' ? 'SEBELUM' : 'HALAMAN SEBELUM'}
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)]"
            >
              {isLast
                ? 'SELESAI'
                : variant === 'intro'
                ? 'SETERUSNYA'
                : 'HALAMAN SETERUSNYA'}
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
