import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Eye,
  Flame,
  Heart,
  Link2,
  List,
  Scale,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { AnyRoleId, LanguageCode } from '../shared/types.ts';
import { soundEngine } from '../utils/audio.ts';
import { RolePortrait } from './RoleArt.tsx';
import { BOOK_1_PAGES_EN, BOOK_2_PAGES_EN } from './guidebookEnglishPages.tsx';

export type GuidebookId = 'ROLES' | 'INTERACTIONS';

type TeamVisual = 'GOOD' | 'EVIL' | 'NEUTRAL' | 'TEMPORARY' | 'SHIFTING' | 'META';

interface TeamTheme {
  label: string;
  badgeClass: string;
  borderClass: string;
  headerBg: string;
  accentText: string;
  progressBar: string;
  bulletDot: string;
}

const TEAM_THEMES: Record<TeamVisual, TeamTheme> = {
  GOOD: {
    label: 'TEAM: GOOD',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    borderClass: 'border-emerald-500/35',
    headerBg: 'from-emerald-950/60 via-[#0f1716] to-transparent',
    accentText: 'text-emerald-300',
    progressBar: 'bg-emerald-400',
    bulletDot: 'bg-emerald-400',
  },
  EVIL: {
    label: 'TEAM: EVIL',
    badgeClass: 'border-red-400/50 bg-red-500/15 text-red-200',
    borderClass: 'border-red-500/35',
    headerBg: 'from-red-950/60 via-[#1a0f12] to-transparent',
    accentText: 'text-red-300',
    progressBar: 'bg-red-500',
  bulletDot: 'bg-red-400',
  },
  NEUTRAL: {
    label: 'TEAM: NEUTRAL',
    badgeClass: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
    borderClass: 'border-violet-500/35',
    headerBg: 'from-violet-950/60 via-[#151021] to-transparent',
    accentText: 'text-violet-300',
    progressBar: 'bg-violet-400',
    bulletDot: 'bg-violet-400',
  },
  TEMPORARY: {
    label: 'TEAM: TEMPORARY',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    borderClass: 'border-amber-500/35',
    headerBg: 'from-amber-950/60 via-[#1a150b] to-transparent',
    accentText: 'text-amber-300',
    progressBar: 'bg-amber-400',
    bulletDot: 'bg-amber-400',
  },
  SHIFTING: {
    label: 'TEAM: SHIFTING',
    badgeClass: 'border-fuchsia-400/50 bg-gradient-to-r from-red-500/20 via-fuchsia-500/20 to-emerald-500/20 text-fuchsia-100',
    borderClass: 'border-fuchsia-500/35',
    headerBg: 'from-fuchsia-950/55 via-[#181021] to-transparent',
    accentText: 'text-fuchsia-300',
    progressBar: 'bg-gradient-to-r from-red-400 via-fuchsia-400 to-emerald-400',
    bulletDot: 'bg-fuchsia-400',
  },
  META: {
    label: 'WEREWOLF: THE BROKEN ROLES',
    badgeClass: 'border-[var(--border-strong)] bg-[var(--accent-primary)]/15 text-[#f6dfa2]',
    borderClass: 'border-[var(--border-strong)]',
    headerBg: 'from-[#261e10] via-[#121118] to-transparent',
    accentText: 'text-[var(--accent-primary)]',
    progressBar: 'bg-[var(--accent-primary)]',
    bulletDot: 'bg-[var(--accent-primary)]',
  },
};

interface BookPageMeta {
  pageNumber: number;
  title: string;
  subtitle: string;
  theme: TeamVisual;
  tocLabel: string;
  render: () => React.ReactNode;
}

const CalloutBox: React.FC<{
  kind: 'important' | 'exception';
  title: string;
  children: React.ReactNode;
}> = ({ kind, title, children }) => (
  <div
    className={`rounded-2xl border p-4 sm:p-5 ${
      kind === 'exception'
        ? 'border-fuchsia-400/45 bg-fuchsia-950/30 text-fuchsia-50'
        : 'border-amber-400/45 bg-amber-950/30 text-amber-50'
    }`}
  >
    <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em]">
      {kind === 'exception' ? (
        <Sparkles className="h-4 w-4 shrink-0 text-fuchsia-300" />
      ) : (
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
      )}
      <span className={kind === 'exception' ? 'text-fuchsia-200' : 'text-amber-200'}>
        {title}
      </span>
    </div>
    <div className="space-y-2 text-sm leading-relaxed sm:text-[15px]">{children}</div>
  </div>
);

const RoleBookPage: React.FC<{
  role: AnyRoleId;
  visual: TeamVisual;
  teamText: string;
  abilityParagraphs: string[];
  abilityBullets?: string[];
  missionParagraphs?: string[];
  missionBullets?: string[];
  tagline: string;
}> = ({
  role,
  visual,
  teamText,
  abilityParagraphs,
  abilityBullets,
  missionParagraphs,
  missionBullets,
  tagline,
}) => {
  const t = TEAM_THEMES[visual];
  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-[190px_1fr] md:items-start">
        <div className="mx-auto w-44 md:mx-0 md:w-full">
          <RolePortrait role={role} className="aspect-[3/4] w-full shadow-xl" />
          <div
            className={`mt-3 rounded-xl border px-3 py-1.5 text-center text-xs font-extrabold tracking-[0.14em] ${t.badgeClass}`}
          >
            {teamText}
          </div>
        </div>

        <div className="space-y-4">
          <div className={`rounded-2xl border bg-black/30 p-4 sm:p-5 ${t.borderClass}`}>
            <h3 className={`mb-2.5 text-xs font-extrabold uppercase tracking-[0.16em] ${t.accentText}`}>
              YOUR ABILITY
            </h3>
            <div className="space-y-2.5 text-[15px] leading-relaxed text-[#ece7f2]">
              {abilityParagraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            {abilityBullets && abilityBullets.length > 0 && (
              <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-[#ece7f2]">
                {abilityBullets.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${t.bulletDot}`} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
            <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-[0.16em] text-amber-300">
              YOUR MISSION
            </h3>
            {missionParagraphs && (
              <div className="space-y-2.5 text-[15px] leading-relaxed text-[#e6e0ee]">
                {missionParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            )}
            {missionBullets && missionBullets.length > 0 && (
              <ul className="mt-2 space-y-2 text-[15px] leading-relaxed text-[#e6e0ee]">
                {missionBullets.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-300" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className={`rounded-2xl border bg-black/35 px-5 py-3.5 text-center ${t.borderClass}`}>
        <p className={`font-display text-base font-semibold tracking-wide sm:text-lg ${t.accentText}`}>
          {tagline}
        </p>
      </div>
    </div>
  );
};

// ==================== BOOK 1: MAIN ROLE GUIDEBOOK (14 PAGES) ====================
const BOOK_1_PAGES: BookPageMeta[] = [
  {
    pageNumber: 1,
    title: 'BASIC MODE',
    subtitle: 'What Is Basic Mode?',
    theme: 'META',
    tocLabel: '1. Basic Mode',
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-[var(--border-strong)] bg-black/35 p-5">
          <p className="text-base leading-relaxed text-[#f1ecf7]">
            Basic Mode ialah mod permainan asas <strong className="text-[var(--accent-primary)]">WEREWOLF: THE BROKEN ROLES</strong>.
          </p>
          <p className="mt-3 text-base leading-relaxed text-[#e1dbe9]">
            Dalam mod ini, terdapat <strong>6 jenis role utama</strong>:
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            { name: 'Villager', team: 'GOOD', cls: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' },
            { name: 'Detective', team: 'GOOD', cls: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' },
            { name: 'Doctor', team: 'GOOD', cls: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' },
            { name: 'Killer', team: 'EVIL', cls: 'border-red-500/40 bg-red-950/30 text-red-200' },
            { name: 'Seer', team: 'GOOD', cls: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' },
            { name: 'Joker', team: 'NEUTRAL', cls: 'border-violet-500/40 bg-violet-950/30 text-violet-200' },
          ].map((r) => (
            <div key={r.name} className={`rounded-xl border p-3.5 text-center ${r.cls}`}>
              <p className="font-display text-base font-bold">{r.name}</p>
              <p className="mt-0.5 text-[11px] font-bold tracking-[0.14em] opacity-80">{r.team}</p>
            </div>
          ))}
        </div>

        <p className="text-[15px] leading-relaxed text-[#ddd7e6]">
          Setiap pemain akan menerima satu role secara rawak.
        </p>

        <CalloutBox kind="important" title="YOUR MISSION">
          <p>
            Kenali role anda, gunakan kebolehan yang tersedia dan bantu pasukan anda mencapai kemenangan!
          </p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 2,
    title: 'ADVANCED MODE',
    subtitle: 'What Is Advanced Mode?',
    theme: 'META',
    tocLabel: '2. Advanced Mode',
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-[var(--border-strong)] bg-black/35 p-5">
          <p className="text-base leading-relaxed text-[#f1ecf7]">
            Advanced Mode ialah versi permainan yang mempunyai lebih banyak role dan strategi!
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-[#e1dbe9]">
            Advanced Mode mengandungi semua <strong>6 Basic Roles</strong> serta Advanced Roles yang dipilih sebelum permainan bermula.
          </p>
        </div>

        <div>
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--accent-primary)]">
            6 Advanced Roles
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { name: 'Guardian', team: 'GOOD', cls: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' },
              { name: 'Devil', team: 'EVIL', cls: 'border-red-500/40 bg-red-950/30 text-red-200' },
              { name: 'Copier', team: 'NEUTRAL', cls: 'border-violet-500/40 bg-violet-950/30 text-violet-200' },
              { name: 'The Thief', team: 'TEMPORARY', cls: 'border-amber-500/40 bg-amber-950/30 text-amber-200' },
              { name: 'The Judge', team: 'GOOD', cls: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' },
              { name: 'The Envious', team: 'SHIFTING', cls: 'border-fuchsia-500/40 bg-fuchsia-950/30 text-fuchsia-200' },
            ].map((r) => (
              <div key={r.name} className={`rounded-xl border p-3.5 text-center ${r.cls}`}>
                <p className="font-display text-base font-bold">{r.name}</p>
                <p className="mt-0.5 text-[11px] font-bold tracking-[0.14em] opacity-80">{r.team}</p>
              </div>
            ))}
          </div>
        </div>

        <CalloutBox kind="important" title="PERSEDIAAN ADVANCED MODE">
          <p>
            Pemain boleh memilih sekurang-kurangnya satu Advanced Role ketika membuat persediaan permainan.
          </p>
          <p className="font-semibold text-amber-200">
            Lebih banyak role bermaksud lebih banyak strategi dan kejutan!
          </p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 3,
    title: 'VILLAGER',
    subtitle: 'Role Directory · Basic Role',
    theme: 'GOOD',
    tocLabel: '3. Villager',
    render: () => (
      <RoleBookPage
        role="VILLAGER"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['Anda tidak mempunyai kuasa khas pada waktu malam.']}
        missionBullets={[
          'Perhatikan tingkah laku pemain lain.',
          'Cari pemain yang disyaki sebagai Evil.',
          'Gunakan undian untuk membantu Good Team.',
        ]}
        tagline="Your greatest weapon is your observation!"
      />
    ),
  },
  {
    pageNumber: 4,
    title: 'DETECTIVE',
    subtitle: 'Role Directory · Basic Role',
    theme: 'GOOD',
    tocLabel: '4. Detective',
    render: () => (
      <RoleBookPage
        role="DETEKTIF"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['Setiap malam, anda boleh memilih seorang pemain untuk ditembak.']}
        missionParagraphs={[
          'Cari dan singkirkan Killer!',
          'Jika anda berjaya menembak Killer, Good Team akan menang serta-merta.',
        ]}
        tagline="One shot could change everything!"
      />
    ),
  },
  {
    pageNumber: 5,
    title: 'DOCTOR',
    subtitle: 'Role Directory · Basic Role',
    theme: 'GOOD',
    tocLabel: '5. Doctor',
    render: () => (
      <RoleBookPage
        role="DOKTOR"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={[
          'Setiap malam, pilih seorang pemain untuk diselamatkan daripada serangan Killer.',
        ]}
        missionParagraphs={[
          'Pastikan pemain yang dipilih terus hidup!',
          'Anda boleh menyelamatkan pemain yang sama berkali-kali.',
          'Anda juga boleh menyelamatkan diri sendiri, tetapi hanya sekali sepanjang permainan.',
        ]}
        tagline="A life saved is another chance to win!"
      />
    ),
  },
  {
    pageNumber: 6,
    title: 'KILLER',
    subtitle: 'Role Directory · Basic Role',
    theme: 'EVIL',
    tocLabel: '6. Killer',
    render: () => (
      <RoleBookPage
        role="PEMBUNUH"
        visual="EVIL"
        teamText="TEAM: EVIL"
        abilityParagraphs={['Setiap malam, pilih seorang pemain untuk dibunuh.']}
        missionParagraphs={['Singkirkan pemain lain dan bantu Evil Team mencapai kemenangan.']}
        tagline="Choose your target carefully!"
      />
    ),
  },
  {
    pageNumber: 7,
    title: 'SEER',
    subtitle: 'Role Directory · Basic Role',
    theme: 'GOOD',
    tocLabel: '7. Seer',
    render: () => (
      <RoleBookPage
        role="PERAMAL"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={[
          'Anda boleh memilih seorang pemain dan meneka sama ada pemain tersebut daripada:',
          'Anda tidak boleh meneka GOOD.',
        ]}
        abilityBullets={['EVIL', 'NEUTRAL']}
        missionParagraphs={[
          'Gunakan ramalan anda untuk menghapuskan ancaman!',
          'Jika ramalan anda betul, sasaran akan mati dan anda terselamat.',
          'Jika ramalan anda salah, anda akan mati.',
        ]}
        tagline="Trust your prediction!"
      />
    ),
  },
  {
    pageNumber: 8,
    title: 'JOKER',
    subtitle: 'Role Directory · Basic Role',
    theme: 'NEUTRAL',
    tocLabel: '8. Joker',
    render: () => (
      <RoleBookPage
        role="JOKER"
        visual="NEUTRAL"
        teamText="TEAM: NEUTRAL"
        abilityParagraphs={['Anda tidak mempunyai kuasa khas pada waktu malam.']}
        missionParagraphs={[
          'Anda mempunyai dua cara untuk menang:',
          'Joker mempunyai kemenangan sendiri yang berasingan daripada Good dan Evil.',
        ]}
        missionBullets={[
          'Detective menembak anda.',
          'Anda menerima undian tertinggi dan disingkirkan melalui voting.',
        ]}
        tagline="Make them choose you!"
      />
    ),
  },
  {
    pageNumber: 9,
    title: 'GUARDIAN',
    subtitle: 'Role Directory · Advanced Role',
    theme: 'GOOD',
    tocLabel: '9. Guardian',
    render: () => (
      <RoleBookPage
        role="GUARDIAN"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={[
          'Setiap malam, pilih seorang pemain untuk dilindungi.',
          'Pemain yang dilindungi akan mendapat perlindungan daripada ancaman tertentu pada malam tersebut.',
        ]}
        missionParagraphs={['Lindungi pemain yang anda percaya boleh membantu Good Team.']}
        tagline="Be the shield of your team!"
      />
    ),
  },
  {
    pageNumber: 10,
    title: 'DEVIL',
    subtitle: 'Role Directory · Advanced Role',
    theme: 'EVIL',
    tocLabel: '10. Devil',
    render: () => (
      <RoleBookPage
        role="DEVIL"
        visual="EVIL"
        teamText="TEAM: EVIL"
        abilityParagraphs={[
          'Setiap malam, pilih seorang pemain untuk diikat menggunakan kuasa Shadow Bond.',
        ]}
        missionParagraphs={[
          'Gunakan ikatan tersebut untuk membantu Evil Team.',
          'Nasib anda dan pemain yang diikat mempunyai hubungan istimewa.',
        ]}
        tagline="Create a bond. Control the outcome."
      />
    ),
  },
  {
    pageNumber: 11,
    title: 'COPIER',
    subtitle: 'Role Directory · Advanced Role',
    theme: 'NEUTRAL',
    tocLabel: '11. Copier',
    render: () => (
      <RoleBookPage
        role="COPIER"
        visual="NEUTRAL"
        teamText="TEAM: NEUTRAL"
        abilityParagraphs={[
          'Pada malam pertama sahaja, pilih seorang pemain untuk dicopy.',
          'Pilihan anda akan kekal sehingga permainan tamat.',
        ]}
        missionParagraphs={['Ikut perjalanan pemain yang anda copy!']}
        missionBullets={[
          'Jika pemain tersebut menang, anda menang.',
          'Jika pemain tersebut kalah, anda kalah.',
          'Jika pemain tersebut mati, anda turut mati.',
        ]}
        tagline="Their fate becomes your fate!"
      />
    ),
  },
  {
    pageNumber: 12,
    title: 'THE THIEF',
    subtitle: 'Role Directory · Advanced Role',
    theme: 'TEMPORARY',
    tocLabel: '12. The Thief',
    render: () => (
      <RoleBookPage
        role="THIEF"
        visual="TEMPORARY"
        teamText="TEAM: TEMPORARY"
        abilityParagraphs={[
          'Pada malam pertama sahaja, pilih seorang pemain untuk dicuri role-nya.',
          'Jika anda mencuri role khas, anda akan mengambil alih role, team, kuasa dan syarat kemenangan pemain tersebut.',
          'Jika anda mencuri Villager, kedua-dua role akan bertukar.',
        ]}
        missionParagraphs={['Pilih role yang boleh membantu anda memenangi permainan!']}
        tagline="Steal a role. Change your destiny!"
      />
    ),
  },
  {
    pageNumber: 13,
    title: 'THE JUDGE',
    subtitle: 'Role Directory · Advanced Role',
    theme: 'GOOD',
    tocLabel: '13. The Judge',
    render: () => (
      <RoleBookPage
        role="JUDGE"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={[
          'Selepas Detective mati, anda boleh mengambil alih fungsi khas dalam voting.',
          'Anda boleh:',
        ]}
        abilityBullets={[
          'Menggunakan penghakiman khas terhadap seorang pemain.',
          'Membantu menentukan siapa yang disingkirkan jika undian seri.',
        ]}
        missionParagraphs={['Gunakan kuasa penghakiman dengan bijak!']}
        tagline="Your judgment can change the game!"
      />
    ),
  },
  {
    pageNumber: 14,
    title: 'THE ENVIOUS',
    subtitle: 'Role Directory · Advanced Role',
    theme: 'SHIFTING',
    tocLabel: '14. The Envious',
    render: () => (
      <RoleBookPage
        role="ENVIOUS"
        visual="SHIFTING"
        teamText="TEAM: SHIFTING"
        abilityParagraphs={[
          'Anda bermula sebagai sebahagian daripada Evil Team.',
          'Selepas menghabiskan tiga malam dalam Envious State, anda boleh memilih seorang pemain yang masih hidup untuk disayangi.',
          'Anda kemudian bertukar menjadi Loving State dan menyertai Good Team.',
        ]}
        missionParagraphs={['Pastikan pilihan anda membawa anda kepada kemenangan!']}
        tagline="Your loyalty can change!"
      />
    ),
  },
];

// ==================== BOOK 2: SPECIAL INTERACTION (11 PAGES) ====================
const BOOK_2_PAGES: BookPageMeta[] = [
  {
    pageNumber: 1,
    title: "GUARDIAN'S PROTECTION",
    subtitle: 'Three Threats. One Shield.',
    theme: 'GOOD',
    tocLabel: "1. Guardian's Protection",
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-5">
          <div className="mb-3 flex items-center gap-2 text-emerald-300">
            <Shield className="h-5 w-5" />
            <p className="text-sm font-bold uppercase tracking-wider">
              Guardian boleh melindungi sasaran daripada:
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {['Killer', 'Detective', 'Seer'].map((threat) => (
              <div
                key={threat}
                className="rounded-xl border border-emerald-400/35 bg-black/35 px-4 py-3 text-center font-display text-base font-bold text-white"
              >
                {threat}
              </div>
            ))}
          </div>
          <p className="mt-4 text-[15px] leading-relaxed text-[#e6f3ef]">
            Perlindungan hanya berlangsung selama satu malam.
          </p>
        </div>

        <CalloutBox kind="important" title="IMPORTANT RULES">
          <ul className="space-y-2">
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-300" />
              <span>Guardian tidak boleh melindungi diri sendiri.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-300" />
              <span>Guardian tidak boleh memilih sasaran yang sama pada dua malam berturut-turut.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-300" />
              <span>Jika Guardian mati, perlindungan yang diberikan turut berakhir.</span>
            </li>
          </ul>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 2,
    title: 'GUARDIAN VS DEVIL',
    subtitle: 'When Two Powers Collide!',
    theme: 'EVIL',
    tocLabel: '2. Guardian vs Devil',
    render: () => (
      <div className="space-y-5">
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-500/35 bg-gradient-to-r from-emerald-950/35 via-black/45 to-red-950/40 p-5 sm:flex-row sm:gap-5">
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/40 px-4 py-2.5 text-emerald-200">
            <Shield className="h-5 w-5" />
            <span className="font-display font-bold">GUARDIAN</span>
          </div>
          <div className="flex items-center gap-2 text-amber-300">
            <Swords className="h-6 w-6" />
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-2.5 text-red-200">
            <Flame className="h-5 w-5" />
            <span className="font-display font-bold">DEVIL</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/35 p-5">
          <p className="mb-3 text-[15px] font-semibold text-white">
            Jika Guardian dan Devil memilih pemain yang sama pada malam tersebut:
          </p>
          <ul className="space-y-2.5 text-[15px] leading-relaxed text-[#eee6e9]">
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span>Shadow Bond Devil akan mengambil alih sasaran.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span>Perlindungan Guardian terhadap pemain itu terputus.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span>Pemain tersebut menjadi mangsa Devil.</span>
            </li>
          </ul>
          <p className="mt-4 text-[15px] leading-relaxed text-[#d9d0de]">
            Guardian tidak mempunyai sasaran untuk dilindungi daripada ikatan tersebut pada malam itu.
          </p>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 3,
    title: "DEVIL'S SHADOW BOND",
    subtitle: 'Two Lives. One Bond.',
    theme: 'EVIL',
    tocLabel: "3. Devil's Shadow Bond",
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-red-500/35 bg-red-950/20 p-5">
          <div className="mb-3 flex items-center gap-2 text-red-300">
            <Link2 className="h-5 w-5" />
            <p className="text-[15px] font-semibold text-white">
              Shadow Bond menghubungkan Devil dengan seorang pemain.
            </p>
          </div>
          <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.16em] text-red-300">
            WHAT HAPPENS?
          </p>
          <ul className="space-y-2 text-[15px] leading-relaxed text-[#f2e8eb]">
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span>Jika mangsa mati, Devil terselamat.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span>Jika Devil mati, mangsa turut mati.</span>
            </li>
          </ul>
        </div>

        <CalloutBox kind="exception" title="SPECIAL EXCEPTION">
          <p>
            Jika mangsa sendiri membunuh Devil secara langsung, Devil mati tetapi mangsa terselamat.
          </p>
          <p className="rounded-xl border border-fuchsia-400/25 bg-black/30 px-3.5 py-2.5 text-sm text-fuchsia-100">
            <strong>Contoh:</strong> Devil mengikat Detective, kemudian Detective menembak Devil.
          </p>
          <p>
            Kematian daripada Shadow Bond mesti diselesaikan sekali sahaja. Elakkan kematian berulang tanpa penghujung.
          </p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 4,
    title: "SEER'S PREDICTION",
    subtitle: 'Right Or Wrong?',
    theme: 'GOOD',
    tocLabel: "4. Seer's Prediction",
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-emerald-500/35 bg-black/35 p-5">
          <div className="mb-3 flex items-center gap-2 text-emerald-300">
            <Eye className="h-5 w-5" />
            <p className="text-[15px] font-semibold text-white">
              Jika sasaran tidak dilindungi Guardian:
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Ramalan Betul
              </p>
              <p className="mt-1.5 text-[15px] text-white">Sasaran mati, Seer hidup.</p>
            </div>
            <div className="rounded-xl border border-red-400/40 bg-red-950/35 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-red-300">
                Ramalan Salah
              </p>
              <p className="mt-1.5 text-[15px] text-white">Seer mati.</p>
            </div>
          </div>
          <p className="mt-4 text-[15px] leading-relaxed text-[#e1dbe9]">
            Seer boleh memilih untuk tidak membuat ramalan pada malam tersebut.
          </p>
        </div>

        <CalloutBox kind="exception" title="GUARDIAN EXCEPTION">
          <p>Jika sasaran sedang dilindungi Guardian:</p>
          <ul className="space-y-1.5">
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-fuchsia-300" />
              <span>Sasaran terselamat.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-fuchsia-300" />
              <span>Seer juga terselamat.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-fuchsia-300" />
              <span>Perkara ini berlaku sama ada ramalan betul atau salah.</span>
            </li>
          </ul>
          <p className="font-medium text-fuchsia-100">
            Perlindungan Guardian menghalang kesan ramalan terhadap kedua-dua pemain.
          </p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 5,
    title: "DOCTOR'S HEALING",
    subtitle: 'Timing Matters!',
    theme: 'GOOD',
    tocLabel: "5. Doctor's Healing",
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-white/10 bg-black/35 p-5">
          <p className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-300">
            <Clock className="h-4 w-4" />
            Susunan Tindakan Malam
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[
              { n: '1', name: 'Guardian', cls: 'border-emerald-500/35 bg-emerald-950/25' },
              { n: '2', name: 'Devil', cls: 'border-red-500/35 bg-red-950/25' },
              { n: '3', name: 'Killer', cls: 'border-red-500/45 bg-red-950/35' },
              { n: '4', name: 'Doctor', cls: 'border-amber-400/60 bg-amber-950/35 ring-1 ring-amber-400/30' },
              { n: '5', name: 'Detective', cls: 'border-emerald-500/35 bg-emerald-950/25' },
              { n: '6', name: 'Seer', cls: 'border-emerald-500/35 bg-emerald-950/25' },
            ].map((step) => (
              <div key={step.n} className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 ${step.cls}`}>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-extrabold text-white">
                  {step.n}
                </span>
                <span className="text-sm font-bold text-white">{step.name}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5 text-[15px] leading-relaxed text-[#e8f1ee]">
          <p>Doctor bertindak selepas Killer.</p>
          <p>Doctor boleh menyelamatkan sasaran daripada serangan Killer pada malam tersebut.</p>
          <p>
            Namun, Doctor bertindak sebelum Detective. Oleh itu, Doctor tidak boleh menyelamatkan pemain yang ditembak oleh Detective selepas tindakan Doctor selesai.
          </p>
        </div>

        <CalloutBox kind="important" title="HAD PENYELAMATAN DIRI">
          <p>Doctor hanya boleh menyelamatkan diri sendiri sekali sepanjang permainan.</p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 6,
    title: "THE THIEF'S TRANSFORMATION",
    subtitle: 'Steal. Transform. Play!',
    theme: 'TEMPORARY',
    tocLabel: "6. The Thief's Transformation",
    render: () => (
      <div className="space-y-5">
        <p className="text-[15px] leading-relaxed text-[#f1ecf7]">
          The Thief hanya mencuri role pada malam pertama.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-amber-400/45 bg-amber-950/25 p-5">
            <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300">
              IF YOU STEAL A SPECIAL ROLE
            </h3>
            <ul className="space-y-2 text-[15px] leading-relaxed text-[#f6efe0]">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                <span>The Thief mengambil role tersebut.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                <span>Pemilik asal menjadi Villager.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                <span>The Thief mengambil team, kebolehan dan syarat kemenangan role yang dicuri.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-white/15 bg-black/35 p-5">
            <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-sky-300">
              IF YOU STEAL A VILLAGER
            </h3>
            <ul className="space-y-2 text-[15px] leading-relaxed text-[#e6e0ee]">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-sky-300" />
                <span>The Thief menjadi Villager.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-sky-300" />
                <span>Villager yang dipilih menjadi The Thief.</span>
              </li>
            </ul>
          </div>
        </div>

        <CalloutBox kind="important" title="IMPORTANT RULES">
          <p>Tiada dua salinan Thief dihasilkan.</p>
          <p>Selepas transformasi, The Thief menggunakan kebolehan role baharunya.</p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 7,
    title: "COPIER'S CONNECTION",
    subtitle: 'One Choice. One Destiny.',
    theme: 'NEUTRAL',
    tocLabel: "7. Copier's Connection",
    render: () => (
      <div className="space-y-5">
        <div className="rounded-2xl border border-violet-500/35 bg-violet-950/20 p-5">
          <p className="mb-3 text-[15px] font-semibold text-white">
            Copier hanya boleh memilih sasaran pada malam pertama.
          </p>
          <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.14em] text-violet-300">
            Selepas itu:
          </p>
          <ul className="space-y-2 text-[15px] leading-relaxed text-[#eee7f7]">
            {[
              'Sasaran tidak boleh ditukar.',
              'Jika sasaran mati, Copier turut mati.',
              'Jika sasaran menang, Copier menang.',
              'Jika sasaran kalah, Copier kalah.',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-violet-400" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/35 p-4 sm:p-5 text-[15px] leading-relaxed text-[#e6e0ee]">
          <p>Copier juga boleh memilih Joker.</p>
          <p className="mt-1.5">
            Jika Joker menang, Copier turut menang. Jika Joker kalah, Copier turut kalah.
          </p>
        </div>

        <CalloutBox kind="important" title="IMPORTANT">
          <p>
            Copier ialah Neutral, tetapi masih dikira sebagai pemain hidup dalam pengiraan syarat kemenangan Evil.
          </p>
          <p>Good Team juga tidak boleh menang selagi Copier masih hidup.</p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 8,
    title: "THE JUDGE'S DECISION",
    subtitle: 'The Final Judgment!',
    theme: 'GOOD',
    tocLabel: "8. The Judge's Decision",
    render: () => (
      <div className="space-y-5">
        <div className="space-y-2 text-[15px] leading-relaxed text-[#e8e2f0]">
          <p>The Judge hanya mengambil alih fungsi khas selepas Detective mati.</p>
          <p>
            Semasa voting, Judge boleh memilih untuk menggunakan penghakiman atau membiarkan voting biasa berjalan.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-emerald-500/35 bg-black/35">
          <div className="border-b border-white/10 bg-emerald-950/35 px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-200">
            <Scale className="h-4 w-4" />
            IF JUDGE USES SPECIAL JUDGMENT
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm sm:text-[15px]">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3 font-bold">Target</th>
                  <th className="px-4 py-3 font-bold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-[#eee9f4]">
                <tr>
                  <td className="px-4 py-2.5 font-bold text-red-300">Evil</td>
                  <td className="px-4 py-2.5">Target mati, Judge hidup</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-violet-300">Copier</td>
                  <td className="px-4 py-2.5">Target mati, Judge hidup</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-fuchsia-300">Joker</td>
                  <td className="px-4 py-2.5">Joker menang serta-merta</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-emerald-300">Good</td>
                  <td className="px-4 py-2.5">Judge mati, target terselamat</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-zinc-300">Other invalid target</td>
                  <td className="px-4 py-2.5">Judge mati, target terselamat</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#d9d2e2]">
          Jika Judge tidak menggunakan penghakiman, voting biasa diteruskan. Judge tidak mengambil bahagian dalam undian biasa.
        </p>

        <CalloutBox kind="important" title="TIE VOTE">
          <p>Jika undian tertinggi seri, Judge menentukan siapa antara calon seri yang disingkirkan.</p>
          <p>Judge tidak mati kerana membuat keputusan tie-break.</p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 9,
    title: 'THE ENVIOUS STATES',
    subtitle: 'Love Or Envy?',
    theme: 'SHIFTING',
    tocLabel: '9. The Envious States',
    render: () => (
      <div className="space-y-5">
        <p className="text-[15px] leading-relaxed text-[#efeaf5]">
          The Envious mempunyai dua keadaan:
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-red-400/45 bg-red-950/30 p-5">
            <div className="mb-3 flex items-center gap-2 text-red-300">
              <Skull className="h-5 w-5" />
              <h3 className="font-display text-base font-bold">ENVIOUS STATE</h3>
            </div>
            <ul className="space-y-2 text-[15px] leading-relaxed text-[#f5e7ea]">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
                <span>Bermula sebagai Evil.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-400" />
                <span>Mesti melalui tiga malam dalam keadaan ini sebelum boleh memilih sasaran.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-emerald-400/45 bg-emerald-950/30 p-5">
            <div className="mb-3 flex items-center gap-2 text-emerald-300">
              <Heart className="h-5 w-5" />
              <h3 className="font-display text-base font-bold">LOVING STATE</h3>
            </div>
            <ul className="space-y-2 text-[15px] leading-relaxed text-[#e6f5f0]">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <span>Selepas tiga malam, pilih seorang pemain hidup.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <span>Bertukar menjadi Good.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <span>Jika pemain yang disayangi mati atas apa-apa sebab, The Envious kembali ke Envious State.</span>
              </li>
            </ul>
          </div>
        </div>

        <CalloutBox kind="exception" title="PERUBAHAN BERULANG">
          <p>Proses ini boleh berulang.</p>
          <p>Team The Envious pada penghujung permainan ditentukan oleh keadaan terakhirnya.</p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 10,
    title: 'NIGHT ACTION ORDER',
    subtitle: 'Who Acts First?',
    theme: 'META',
    tocLabel: '10. Night Action Order',
    render: () => (
      <div className="space-y-5">
        <p className="text-[15px] font-semibold text-white">
          Susunan tindakan Advanced Mode:
        </p>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {[
            { n: 1, label: 'The Thief', note: 'Malam pertama sahaja', cls: 'border-amber-500/40 bg-amber-950/25 text-amber-200' },
            { n: 2, label: 'Guardian', note: 'Setiap malam', cls: 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200' },
            { n: 3, label: 'Devil', note: 'Setiap malam', cls: 'border-red-500/40 bg-red-950/25 text-red-200' },
            { n: 4, label: 'Killer', note: 'Setiap malam', cls: 'border-red-500/45 bg-red-950/30 text-red-200' },
            { n: 5, label: 'Doctor', note: 'Setiap malam', cls: 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200' },
            { n: 6, label: 'Detective', note: 'Setiap malam', cls: 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200' },
            { n: 7, label: 'Seer', note: 'Setiap malam', cls: 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200' },
            { n: 8, label: 'The Envious', note: 'Setiap malam (pilih selepas 3 malam)', cls: 'border-fuchsia-500/40 bg-fuchsia-950/25 text-fuchsia-200' },
            { n: 9, label: 'Copier', note: 'Malam pertama sahaja', cls: 'border-violet-500/40 bg-violet-950/25 text-violet-200' },
            { n: 10, label: 'Morning Results', note: 'Keputusan pagi', cls: 'border-[var(--border-strong)] bg-[var(--accent-primary)]/15 text-[#f7e0a3]' },
          ].map((item) => (
            <div
              key={item.n}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${item.cls} ${
                item.n === 10 ? 'sm:col-span-2' : ''
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/40 font-display text-sm font-bold text-white">
                {item.n}
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-white sm:text-base">{item.label}</p>
                <p className="text-xs opacity-85">{item.note}</p>
              </div>
              {item.n < 10 && <ArrowRight className="ml-auto h-4 w-4 shrink-0 opacity-40" />}
            </div>
          ))}
        </div>

        <CalloutBox kind="important" title="NOTA PERANAN">
          <p>Villager dan Joker tidak mempunyai tindakan malam.</p>
          <p>The Judge hanya berfungsi dalam voting selepas Detective mati.</p>
        </CalloutBox>
      </div>
    ),
  },
  {
    pageNumber: 11,
    title: 'VICTORY CONDITIONS',
    subtitle: 'Who Wins?',
    theme: 'META',
    tocLabel: '11. Victory Conditions',
    render: () => (
      <div className="space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/25 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-300">
              <Users className="h-4 w-4" />
              GOOD TEAM
            </h3>
            <p className="mb-2 text-sm text-[#e6f3ef]">Good Team menang apabila:</p>
            <ul className="space-y-1.5 text-sm text-[#e6f3ef]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span>Semua pemain Evil telah disingkirkan.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span>Copier juga telah disingkirkan.</span>
              </li>
            </ul>
            <p className="mt-2.5 text-xs font-semibold text-emerald-200/90">
              Joker tidak perlu disingkirkan untuk Good Team menang.
            </p>
          </div>

          <div className="rounded-2xl border border-red-500/40 bg-red-950/25 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">
              <Skull className="h-4 w-4" />
              EVIL TEAM
            </h3>
            <ul className="space-y-2 text-sm text-[#f5e7ea]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                <span>Jika terdapat dua pemain Evil hidup, Evil menang apabila jumlah semua pemain hidup menjadi empat.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                <span>Jika terdapat seorang pemain Evil hidup, Evil menang apabila jumlah semua pemain hidup menjadi tiga.</span>
              </li>
            </ul>
            <p className="mt-2.5 text-xs text-red-200/90">
              Dua pemain lain boleh terdiri daripada Good dan/atau Neutral. Copier tetap dikira sebagai pemain hidup dalam pengiraan ini.
            </p>
          </div>

          <div className="rounded-2xl border border-violet-500/40 bg-violet-950/25 p-4">
            <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-violet-300">
              COPIER
            </h3>
            <p className="text-sm text-[#eee7f7]">
              Mengikut keputusan menang atau kalah pemain yang dicopy.
            </p>
          </div>

          <div className="rounded-2xl border border-fuchsia-500/40 bg-fuchsia-950/25 p-4">
            <h3 className="mb-1.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-fuchsia-300">
              <Crown className="h-4 w-4" />
              JOKER
            </h3>
            <ul className="space-y-1.5 text-sm text-[#f6e8fa]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-fuchsia-400" />
                <span>Detective menembaknya.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-fuchsia-400" />
                <span>Joker menerima undian tertinggi dan disingkirkan melalui voting.</span>
              </li>
            </ul>
          </div>
        </div>

        <CalloutBox kind="exception" title="SPECIAL VICTORY CASES">
          <p>
            <strong>Detective&apos;s Killer Shot:</strong> Jika Detective berjaya menembak Killer, Good Team menang serta-merta.
          </p>
          <p>
            <strong>Judge&apos;s Joker Judgment:</strong> Jika Judge memilih Joker melalui penghakiman khas, Joker menang serta-merta.
          </p>
        </CalloutBox>
      </div>
    ),
  },
];

interface GuidebookBooksModalProps {
  initialBook: GuidebookId;
  lang?: LanguageCode;
  onClose: () => void;
}

export const GuidebookBooksModal: React.FC<GuidebookBooksModalProps> = ({
  initialBook,
  lang = 'ms',
  onClose,
}) => {
  const [activeBook, setActiveBook] = useState<GuidebookId>(initialBook);
  const [pageIndex, setPageIndex] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  const isEn = lang === 'en';
  const pages =
    activeBook === 'ROLES'
      ? isEn
        ? BOOK_1_PAGES_EN
        : BOOK_1_PAGES
      : isEn
      ? BOOK_2_PAGES_EN
      : BOOK_2_PAGES;
  const current = pages[Math.min(pageIndex, pages.length - 1)];
  const theme = TEAM_THEMES[current.theme];
  const progressPct = Math.round(((pageIndex + 1) / pages.length) * 100);

  useEffect(() => {
    setActiveBook(initialBook);
    setPageIndex(0);
    setTocOpen(false);
  }, [initialBook]);

  useEffect(() => {
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeBook, pageIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && pageIndex < pages.length - 1) {
        soundEngine.playSfx('click');
        setPageIndex((i) => Math.min(pages.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && pageIndex > 0) {
        soundEngine.playSfx('click');
        setPageIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pageIndex, pages.length]);

  const switchBook = (book: GuidebookId) => {
    if (book === activeBook) return;
    soundEngine.playSfx('click');
    setActiveBook(book);
    setPageIndex(0);
    setTocOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={
        activeBook === 'ROLES'
          ? 'Book 1: Main Role Guidebook'
          : 'Book 2: Special Interaction'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playSfx('click');
          onClose();
        }
      }}
    >
      <div
        className={`relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border bg-[#0e0e15] shadow-2xl ${theme.borderClass}`}
      >
        {/* Top Book Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/45 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => switchBook('ROLES')}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold tracking-wider transition-all ${
                activeBook === 'ROLES'
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 shadow-sm shadow-amber-900/40'
                  : 'border-white/10 bg-white/[0.04] text-[#b9b2c5] hover:border-white/25 hover:text-white'
              }`}
            >
              <BookOpen className="h-4 w-4 text-amber-400" />
              <span className="truncate">BOOK 1: ROLE GUIDEBOOK</span>
            </button>

            <button
              type="button"
              onClick={() => switchBook('INTERACTIONS')}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold tracking-wider transition-all ${
                activeBook === 'INTERACTIONS'
                  ? 'border-red-400/70 bg-red-500/20 text-red-100 shadow-sm shadow-red-900/40'
                  : 'border-white/10 bg-white/[0.04] text-[#b9b2c5] hover:border-white/25 hover:text-white'
              }`}
            >
              <BookMarked className="h-4 w-4 text-red-400" />
              <span className="truncate">BOOK 2: SPECIAL INTERACTION</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setTocOpen((v) => !v);
              }}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                tocOpen
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
                  : 'border-white/10 bg-white/5 text-[#ccc6d6] hover:border-white/25 hover:text-white'
              }`}
              aria-label={isEn ? 'Page list' : 'Senarai halaman'}
            >
              <List className="h-4 w-4" />
              <span className="hidden sm:inline">{isEn ? 'INDEX' : 'ISI'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onClose();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-[#cfc9d9] transition-colors hover:border-white/35 hover:text-white"
              aria-label={isEn ? 'Close book' : 'Tutup buku'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Reading progress bar */}
        <div className="h-1.5 w-full bg-white/5">
          <div
            className={`h-full transition-all duration-300 ${theme.progressBar}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Page Title Banner */}
        <div
          className={`flex flex-wrap items-end justify-between gap-2 border-b border-white/10 bg-gradient-to-r px-5 py-4 sm:px-7 sm:py-5 ${theme.headerBg}`}
        >
          <div>
            <p className={`text-[11px] font-extrabold uppercase tracking-[0.2em] ${theme.accentText}`}>
              {activeBook === 'ROLES' ? 'Main Role Guidebook' : 'Special Interaction'} ·{' '}
              {isEn ? `Page ${current.pageNumber} of ${pages.length}` : `Halaman ${current.pageNumber} / ${pages.length}`}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-wide text-white sm:text-3xl">
              {current.title}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-[#cbc3d8]">{current.subtitle}</p>
          </div>

          <span
            className={`rounded-xl border px-3 py-1 text-xs font-extrabold tabular-nums tracking-wider ${theme.badgeClass}`}
          >
            {isEn ? `${progressPct}% READ` : `${progressPct}% DIBACA`}
          </span>
        </div>

        {/* Optional Quick Jump Table of Contents */}
        {tocOpen && (
          <div className="max-h-52 overflow-y-auto border-b border-white/10 bg-[#0b0b12] px-5 py-3.5 sm:px-7">
            <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              {isEn ? 'Jump to Page' : 'Lompat ke Halaman'}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {pages.map((p, idx) => (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    setPageIndex(idx);
                    setTocOpen(false);
                  }}
                  className={`truncate rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                    idx === pageIndex
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-white'
                      : 'border-white/8 bg-white/[0.03] text-[#c7c0d2] hover:border-white/25 hover:text-white'
                  }`}
                >
                  {p.tocLabel}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Scrollable Page Content */}
        <div
          ref={bodyScrollRef}
          className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6"
        >
          {current.render()}
        </div>

        {/* Bottom Navigation Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-black/45 px-4 py-3.5 sm:px-7">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={() => {
              soundEngine.playSfx('click');
              setPageIndex((i) => Math.max(0, i - 1));
            }}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold tracking-wider text-white transition-colors hover:border-white/35 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
          >
            <ChevronLeft className="h-4 w-4" />
            {isEn ? 'Previous Page' : 'Halaman Sebelum'}
          </button>

          <div className="flex flex-col items-center">
            <span className="text-xs font-extrabold tabular-nums tracking-[0.14em] text-white sm:text-sm">
              {current.pageNumber} / {pages.length}
            </span>
            <div className="mt-1 hidden items-center gap-1 sm:flex">
              {pages.map((p, idx) => (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => {
                    soundEngine.playSfx('click');
                    setPageIndex(idx);
                  }}
                  aria-label={isEn ? `Page ${p.pageNumber}` : `Halaman ${p.pageNumber}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === pageIndex ? `w-5 ${theme.progressBar}` : 'w-1.5 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={pageIndex === pages.length - 1}
            onClick={() => {
              soundEngine.playSfx('click');
              setPageIndex((i) => Math.min(pages.length - 1, i + 1));
            }}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
          >
            {isEn ? 'Next Page' : 'Halaman Seterusnya'}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
