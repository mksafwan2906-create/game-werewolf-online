import React from 'react';
import {
  AlertTriangle,
  Crown,
  Eye,
  Heart,
  Link2,
  Scale,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import type { AnyRoleId } from '../shared/types.ts';
import { RolePortrait } from './RoleArt.tsx';

export type TeamVisual = 'GOOD' | 'EVIL' | 'NEUTRAL' | 'TEMPORARY' | 'SHIFTING' | 'META';

export interface BookPageMeta {
  pageNumber: number;
  title: string;
  subtitle: string;
  theme: TeamVisual;
  tocLabel: string;
  render: () => React.ReactNode;
}

const THEME_STYLES: Record<
  TeamVisual,
  { badge: string; border: string; accent: string; dot: string }
> = {
  GOOD: {
    badge: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    border: 'border-emerald-500/35',
    accent: 'text-emerald-300',
    dot: 'bg-emerald-400',
  },
  EVIL: {
    badge: 'border-red-400/50 bg-red-500/15 text-red-200',
    border: 'border-red-500/35',
    accent: 'text-red-300',
    dot: 'bg-red-400',
  },
  NEUTRAL: {
    badge: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
    border: 'border-violet-500/35',
    accent: 'text-violet-300',
    dot: 'bg-violet-400',
  },
  TEMPORARY: {
    badge: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    border: 'border-amber-500/35',
    accent: 'text-amber-300',
    dot: 'bg-amber-400',
  },
  SHIFTING: {
    badge: 'border-fuchsia-400/50 bg-gradient-to-r from-red-500/20 via-fuchsia-500/20 to-emerald-500/20 text-fuchsia-100',
    border: 'border-fuchsia-500/35',
    accent: 'text-fuchsia-300',
    dot: 'bg-fuchsia-400',
  },
  META: {
    badge: 'border-[var(--border-strong)] bg-[var(--accent-primary)]/15 text-[#f6dfa2]',
    border: 'border-[var(--border-strong)]',
    accent: 'text-[var(--accent-primary)]',
    dot: 'bg-[var(--accent-primary)]',
  },
};

const EnCallout: React.FC<{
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
      <span className={kind === 'exception' ? 'text-fuchsia-200' : 'text-amber-200'}>{title}</span>
    </div>
    <div className="space-y-2 text-sm leading-relaxed sm:text-[15px]">{children}</div>
  </div>
);

const EnRolePage: React.FC<{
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
  const t = THEME_STYLES[visual];
  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-[190px_1fr] md:items-start">
        <div className="mx-auto w-44 md:mx-0 md:w-full">
          <RolePortrait role={role} className="aspect-[3/4] w-full shadow-xl" />
          <div
            className={`mt-3 rounded-xl border px-3 py-1.5 text-center text-xs font-extrabold tracking-[0.14em] ${t.badge}`}
          >
            {teamText}
          </div>
        </div>
        <div className="space-y-4">
          <div className={`rounded-2xl border bg-black/30 p-4 sm:p-5 ${t.border}`}>
            <h3 className={`mb-2.5 text-xs font-extrabold uppercase tracking-[0.16em] ${t.accent}`}>
              YOUR ABILITY
            </h3>
            <div className="space-y-2.5 text-[15px] leading-relaxed text-[#ece7f2]">
              {abilityParagraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            {abilityBullets && abilityBullets.length > 0 && (
              <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-[#ece7f2]">
                {abilityBullets.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${t.dot}`} />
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
                {missionParagraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            )}
            {missionBullets && missionBullets.length > 0 && (
              <ul className="mt-2 space-y-2 text-[15px] leading-relaxed text-[#e6e0ee]">
                {missionBullets.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-300" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <div className={`rounded-2xl border bg-black/35 px-5 py-3.5 text-center ${t.border}`}>
        <p className={`font-display text-base font-semibold tracking-wide sm:text-lg ${t.accent}`}>
          {tagline}
        </p>
      </div>
    </div>
  );
};

// ==================== BOOK 1 (ENGLISH) — 14 PAGES ====================
export const BOOK_1_PAGES_EN: BookPageMeta[] = [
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
            Basic Mode is the core game mode of <strong className="text-[var(--accent-primary)]">WEREWOLF: THE BROKEN ROLES</strong>.
          </p>
          <p className="mt-3 text-base leading-relaxed text-[#e1dbe9]">
            In this mode, there are <strong>6 core roles</strong>:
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
              <p className="font-bold">{r.name}</p>
              <p className="mt-0.5 text-[10px] font-extrabold tracking-widest opacity-80">TEAM: {r.team}</p>
            </div>
          ))}
        </div>
        <EnCallout kind="important" title="YOUR MISSION">
          <p>Every player receives one random role.</p>
          <p>Understand your role, use your ability wisely, and help your team achieve victory!</p>
        </EnCallout>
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
            Advanced Mode is an expanded version packed with deeper strategy and new role interactions!
          </p>
          <p className="mt-3 text-base leading-relaxed text-[#e1dbe9]">
            It includes all 6 Basic Roles plus any <strong>Advanced Roles</strong> selected before the match starts (12–20 players).
          </p>
        </div>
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
              <p className="font-bold">{r.name}</p>
              <p className="mt-0.5 text-[10px] font-extrabold tracking-widest opacity-80">{r.team}</p>
            </div>
          ))}
        </div>
        <EnCallout kind="important" title="MORE ROLES, MORE SURPRISES">
          <p>Select at least 1 Advanced Role when setting up the match. Every new role reshapes how nights, votes, and victories unfold!</p>
        </EnCallout>
      </div>
    ),
  },
  {
    pageNumber: 3,
    title: 'VILLAGER',
    subtitle: 'Role Directory — Basic Role',
    theme: 'GOOD',
    tocLabel: '3. Villager',
    render: () => (
      <EnRolePage
        role="VILLAGER"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['You have no special night ability.']}
        missionBullets={[
          'Observe how every player behaves during the match.',
          'Spot suspicious players who might belong to Evil Team.',
          'Use your vote wisely to help Good Team survive and win.',
        ]}
        tagline="Your greatest weapon is your observation!"
      />
    ),
  },
  {
    pageNumber: 4,
    title: 'DETECTIVE',
    subtitle: 'Role Directory — Basic Role',
    theme: 'GOOD',
    tocLabel: '4. Detective',
    render: () => (
      <EnRolePage
        role="DETEKTIF"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['Each night, you may choose one living player to shoot.']}
        missionParagraphs={[
          'Track down and eliminate Evil threats! While Detective is alive, no Voting is held in the morning.',
          'Beware: if you accidentally shoot Joker, Joker wins immediately!',
        ]}
        tagline="One shot could change everything!"
      />
    ),
  },
  {
    pageNumber: 5,
    title: 'DOCTOR',
    subtitle: 'Role Directory — Basic Role',
    theme: 'GOOD',
    tocLabel: '5. Doctor',
    render: () => (
      <EnRolePage
        role="DOKTOR"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['Each night, choose one living player to protect from Killer’s attack.']}
        missionBullets={[
          'Keep key Good Team players alive through the night.',
          'You may protect the same ally repeatedly.',
          'In Advanced Mode, you can heal yourself only ONCE per match.',
        ]}
        tagline="A life saved is another chance to win!"
      />
    ),
  },
  {
    pageNumber: 6,
    title: 'KILLER',
    subtitle: 'Role Directory — Basic Role',
    theme: 'EVIL',
    tocLabel: '6. Killer',
    render: () => (
      <EnRolePage
        role="PEMBUNUH"
        visual="EVIL"
        teamText="TEAM: EVIL"
        abilityParagraphs={['Each night, choose one living player to eliminate.']}
        missionParagraphs={[
          'Take out threats to Evil Team and survive Voting until Evil Team reaches its victory threshold.',
        ]}
        tagline="Choose your target carefully!"
      />
    ),
  },
  {
    pageNumber: 7,
    title: 'SEER',
    subtitle: 'Role Directory — Basic Role',
    theme: 'GOOD',
    tocLabel: '7. Seer',
    render: () => (
      <EnRolePage
        role="PERAMAL"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['At night, you may skip or predict whether a player belongs to:']}
        abilityBullets={['EVIL', 'NEUTRAL (Advanced Mode)']}
        missionParagraphs={[
          'You cannot predict GOOD. If your prediction is correct, the target is eliminated! If your prediction is wrong, you are eliminated instead.',
        ]}
        tagline="Use your vision to uncover hidden threats!"
      />
    ),
  },
  {
    pageNumber: 8,
    title: 'JOKER',
    subtitle: 'Role Directory — Basic Role',
    theme: 'NEUTRAL',
    tocLabel: '8. Joker',
    render: () => (
      <EnRolePage
        role="JOKER"
        visual="NEUTRAL"
        teamText="TEAM: NEUTRAL"
        abilityParagraphs={['You win individually when:']}
        abilityBullets={[
          'Detective shoots you at night; OR',
          'You receive the highest votes and are eliminated through Voting.',
        ]}
        missionParagraphs={[
          'Act suspicious enough to trick Detective or the village without getting killed by Killer.',
        ]}
        tagline="Turn suspicion into your greatest victory!"
      />
    ),
  },
  {
    pageNumber: 9,
    title: 'GUARDIAN',
    subtitle: 'Role Directory — Advanced Role',
    theme: 'GOOD',
    tocLabel: '9. Guardian',
    render: () => (
      <EnRolePage
        role="GUARDIAN"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['Each night, place a shield on one other living player.']}
        abilityBullets={[
          'Cannot protect yourself.',
          'Cannot protect the same player two nights in a row.',
          'Blocks Killer attacks, Detective shots, and Seer predictions.',
        ]}
        missionParagraphs={['Watch out for Devil — if Devil bonds your target, your protection breaks!']}
        tagline="A timely shield defies every strike!"
      />
    ),
  },
  {
    pageNumber: 10,
    title: 'DEVIL',
    subtitle: 'Role Directory — Advanced Role',
    theme: 'EVIL',
    tocLabel: '10. Devil',
    render: () => (
      <EnRolePage
        role="DEVIL"
        visual="EVIL"
        teamText="TEAM: EVIL"
        abilityParagraphs={['Each night, bind one living player with Shadow Bond.']}
        abilityBullets={[
          'If you die, your bonded target dies with you.',
          'Exception: if your bonded target directly killed you, they survive.',
          'Bonding Guardian’s protected target shatters Guardian’s shield for that night.',
        ]}
        missionParagraphs={['Protect your allies and disrupt Good Team’s strongest defenders.']}
        tagline="Every bond carries a heavy price!"
      />
    ),
  },
  {
    pageNumber: 11,
    title: 'COPIER',
    subtitle: 'Role Directory — Advanced Role',
    theme: 'NEUTRAL',
    tocLabel: '11. Copier',
    render: () => (
      <EnRolePage
        role="COPIER"
        visual="NEUTRAL"
        teamText="TEAM: NEUTRAL"
        abilityParagraphs={['On Night 1, permanently link your fate to one living player.']}
        abilityBullets={[
          'If your chosen target dies, you die simultaneously.',
          'At match end, you win ONLY if your chosen target wins.',
          'Good Team cannot win while Copier is still alive.',
        ]}
        missionParagraphs={['Pick a survivor wisely and protect your hidden link.']}
        tagline="One choice seals two fates!"
      />
    ),
  },
  {
    pageNumber: 12,
    title: 'THE THIEF',
    subtitle: 'Role Directory — Advanced Role',
    theme: 'TEMPORARY',
    tocLabel: '12. The Thief',
    render: () => (
      <EnRolePage
        role="THIEF"
        visual="TEMPORARY"
        teamText="TEAM: TEMPORARY"
        abilityParagraphs={['On Night 1, select one player to steal their role.']}
        abilityBullets={[
          'If you pick a special role, you permanently become that role and the victim becomes a Villager.',
          'If you pick a Villager, you swap identities — they become the new The Thief and steal next!',
        ]}
        missionParagraphs={['Adapt instantly to whatever identity destiny hands you.']}
        tagline="Whose fate will you claim tonight?"
      />
    ),
  },
  {
    pageNumber: 13,
    title: 'THE JUDGE',
    subtitle: 'Role Directory — Advanced Role',
    theme: 'GOOD',
    tocLabel: '13. The Judge',
    render: () => (
      <EnRolePage
        role="JUDGE"
        visual="GOOD"
        teamText="TEAM: GOOD"
        abilityParagraphs={['Activates during Voting once Detective has been eliminated.']}
        abilityBullets={[
          'Special Verdict: eliminate an Evil player or Copier immediately. If wrong, you die instead!',
          'Decline: skip your verdict and send the village to normal Voting.',
          'Tie-Break: eliminate one tied candidate with zero risk to yourself.',
        ]}
        missionParagraphs={['Beware of judging Joker — Joker wins immediately if judged!']}
        tagline="Justice demands sharp certainty!"
      />
    ),
  },
  {
    pageNumber: 14,
    title: 'THE ENVIOUS',
    subtitle: 'Role Directory — Advanced Role',
    theme: 'SHIFTING',
    tocLabel: '14. The Envious',
    render: () => (
      <EnRolePage
        role="ENVIOUS"
        visual="SHIFTING"
        teamText="TEAM: SHIFTING"
        abilityParagraphs={['Begin in Envious State (Evil Team).']}
        abilityBullets={[
          'After surviving 3 nights in Envious State, select one living player to love.',
          'You shift immediately to Loving State (Good Team).',
          'If your loved player dies, you fall back to Envious State (Evil Team) and reset the counter.',
        ]}
        missionParagraphs={['Know which side you belong to before the final vote falls.']}
        tagline="Jealousy binds, love transforms!"
      />
    ),
  },
];

// ==================== BOOK 2 (ENGLISH) — 11 PAGES ====================
export const BOOK_2_PAGES_EN: BookPageMeta[] = [
  {
    pageNumber: 1,
    title: 'PROTECTION & ATTACKS',
    subtitle: 'Doctor & Guardian vs Killer',
    theme: 'GOOD',
    tocLabel: '1. Protection vs Attacks',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-emerald-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-emerald-300">
            <Shield className="h-4 w-4" /> Doctor Protection
          </div>
          <p>Doctor stops <strong>Killer</strong> attacks only. Doctor does not block Detective shots, Seer predictions, or Devil Shadow Bond deaths.</p>
        </div>
        <div className="rounded-2xl border border-cyan-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-cyan-300">
            <Shield className="h-4 w-4" /> Guardian Protection
          </div>
          <p>Guardian shields against <strong>Killer</strong>, <strong>Detective</strong>, and <strong>Seer</strong>. Guardian cannot protect the same player two nights in a row and cannot protect themselves.</p>
        </div>
        <EnCallout kind="important" title="IF GUARDIAN DIES">
          <p>If Guardian dies mid-night, the shield vanishes immediately. However, the previously protected player does not die simply because Guardian fell.</p>
        </EnCallout>
      </div>
    ),
  },
  {
    pageNumber: 2,
    title: 'DEVIL VS GUARDIAN',
    subtitle: 'Shadow Bond Breaks Shields',
    theme: 'EVIL',
    tocLabel: '2. Devil vs Guardian',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-red-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-red-300">
            <Link2 className="h-4 w-4" /> Shield Break Interaction
          </div>
          <p>If Devil targets the exact same player Guardian shielded that night, Devil’s Shadow Bond shatters Guardian’s protection immediately.</p>
          <p>The target is now vulnerable to Killer, Detective, and Seer for the rest of that night.</p>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 3,
    title: 'SHADOW BOND DEATHS',
    subtitle: 'Devil Cascade & Exception',
    theme: 'EVIL',
    tocLabel: '3. Shadow Bond Deaths',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-purple-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-purple-300">
            <Skull className="h-4 w-4" /> Linked Elimination
          </div>
          <p>Whenever Devil dies, the player bound by Shadow Bond dies immediately with Devil.</p>
        </div>
        <EnCallout kind="exception" title="SURVIVAL EXCEPTION">
          <p>If the bonded player directly killed Devil (for example, Detective shooting Devil or Seer predicting Devil), the bonded player survives and is freed from the bond!</p>
        </EnCallout>
      </div>
    ),
  },
  {
    pageNumber: 4,
    title: 'DETECTIVE VS JOKER',
    subtitle: 'Immediate Solo Victory',
    theme: 'NEUTRAL',
    tocLabel: '4. Detective vs Joker',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-violet-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-violet-300">
            <Swords className="h-4 w-4" /> Instant Trap Trigger
          </div>
          <p>If Detective shoots Joker and the shot is not blocked by Guardian, Joker immediately wins the match individually.</p>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 5,
    title: 'SEER PREDICTIONS',
    subtitle: 'Correct, Wrong & Blocked',
    theme: 'GOOD',
    tocLabel: '5. Seer Predictions',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-violet-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-violet-300">
            <Eye className="h-4 w-4" /> Prediction Resolution
          </div>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><strong>Correct prediction:</strong> the target is eliminated immediately.</li>
            <li><strong>Wrong prediction:</strong> Seer is eliminated immediately.</li>
            <li><strong>Blocked by Guardian:</strong> both Seer and target survive with no penalty.</li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 6,
    title: 'THE THIEF EXCHANGES',
    subtitle: 'Role Theft & Villager Swap',
    theme: 'TEMPORARY',
    tocLabel: '6. The Thief Exchanges',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-amber-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-amber-300">
            <Users className="h-4 w-4" /> Two Possible Outcomes
          </div>
          <p><strong>Special Role Target:</strong> The Thief permanently steals the target’s role and the original holder becomes a Villager.</p>
          <p><strong>Villager Target:</strong> Both players exchange roles. The original Villager becomes the new The Thief and immediately steals next — there is never more than one The Thief.</p>
        </div>
        <EnCallout kind="important" title="SECRECY DURING MATCH">
          <p>The Thief’s steal report stays hidden from uninvolved players during the active match and unlocks in full inside the post-game Game Reports archive.</p>
        </EnCallout>
      </div>
    ),
  },
  {
    pageNumber: 7,
    title: 'COPIER FATE LINK',
    subtitle: 'Shared Death & Victory',
    theme: 'NEUTRAL',
    tocLabel: '7. Copier Fate Link',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-violet-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-violet-300">
            <Sparkles className="h-4 w-4" /> Permanent Mirror
          </div>
          <p>If Copier’s chosen target dies by any cause (night kill, shot, prediction, bond, or vote), Copier dies simultaneously.</p>
          <p>Good Team cannot win while Copier remains alive, even if all Evil players are dead.</p>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 8,
    title: 'THE JUDGE & VOTING',
    subtitle: 'Special Verdict & Tie-Break',
    theme: 'GOOD',
    tocLabel: '8. The Judge & Voting',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-emerald-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-emerald-300">
            <Scale className="h-4 w-4" /> Two Powers
          </div>
          <p><strong>Special Verdict:</strong> valid on Evil or Copier. Invalid verdict eliminates Judge instead. Judging Joker grants Joker an instant win!</p>
          <p><strong>Tie-Break:</strong> when Voting ends in a tie, Judge chooses one tied candidate to eliminate with no risk to Judge.</p>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 9,
    title: 'THE ENVIOUS STATES',
    subtitle: 'Shifting Allegiance',
    theme: 'SHIFTING',
    tocLabel: '9. The Envious States',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-fuchsia-500/35 bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-fuchsia-300">
            <Heart className="h-4 w-4" /> State Cycle
          </div>
          <p>The Envious begins in <strong>Envious State (Evil Team)</strong>. After 3 nights, they choose one loved player and enter <strong>Loving State (Good Team)</strong>.</p>
          <p>If that loved player dies, The Envious reverts immediately back to <strong>Envious State (Evil Team)</strong> and starts counting 3 nights again.</p>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 10,
    title: 'MID-NIGHT DEATHS',
    subtitle: 'Immediate Turn Interruption',
    theme: 'META',
    tocLabel: '10. Mid-Night Deaths',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-[var(--border-strong)] bg-black/30 p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-amber-300">
            <Skull className="h-4 w-4" /> Real-Time Resolution
          </div>
          <p>Actions resolve sequentially as soon as their step completes:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>If Killer kills Detective (and Doctor does not save Detective), Detective is dead immediately and their turn is skipped!</li>
            <li>Dead roles can never submit or execute night actions later that same night.</li>
            <li>Other living roles continue their scheduled turns normally.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-amber-400/25 bg-black/30 p-5 space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-amber-300">Official Night Action Order</p>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-[#ece7f2] list-decimal pl-5">
            <li>The Thief (Night 1 only)</li>
            <li>Guardian</li>
            <li>Devil</li>
            <li>Killer</li>
            <li>Doctor</li>
            <li>Detective</li>
            <li>Seer</li>
            <li>The Envious (after Seer)</li>
            <li>Copier (Night 1 only)</li>
            <li>Morning Results</li>
          </ol>
        </div>
      </div>
    ),
  },
  {
    pageNumber: 11,
    title: 'OFFICIAL WIN CONDITIONS',
    subtitle: 'Basic & Advanced Mode Rules',
    theme: 'META',
    tocLabel: '11. Win Conditions',
    render: () => (
      <div className="space-y-4 text-sm sm:text-[15px] leading-relaxed text-[#ece7f2]">
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-emerald-300">
            <Crown className="h-4 w-4" /> Good Team Victory
          </div>
          <p>Every living Evil player AND Copier must be eliminated. Joker does NOT need to be eliminated.</p>
        </div>
        <div className="rounded-2xl border border-red-500/35 bg-red-950/20 p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-red-300">
            <Skull className="h-4 w-4" /> Evil Team Victory
          </div>
          <p><strong>2 living Evil:</strong> Evil wins when 4 players remain alive.</p>
          <p><strong>1 living Evil:</strong> Evil wins when 3 players remain alive.</p>
        </div>
        <EnCallout kind="exception" title="NEUTRAL VICTORIES">
          <p><strong>Copier:</strong> shares victory or defeat with their chosen target.</p>
          <p><strong>Joker:</strong> wins individually when shot by Detective or eliminated by highest votes (or Judge verdict).</p>
        </EnCallout>
      </div>
    ),
  },
];
