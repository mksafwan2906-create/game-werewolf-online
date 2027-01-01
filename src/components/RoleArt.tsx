import React, { useState } from 'react';
import { ALL_ROLES_INFO, type AnyRoleId } from '../shared/types.ts';

export const BG_NIGHT_PATH = '/src/assets/images/bg_moonlit_village_1798636951063.jpg';
export const BG_DAY_PATH = '/src/assets/images/bg_day_dusk_1798636951323.jpg';

// Original custom emblem mark for WEREWOLF: THE BROKEN ROLES
export const BrokenRolesLogo: React.FC<{ className?: string }> = ({ className = 'w-14 h-14' }) => (
  <svg
    viewBox="0 0 80 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Outer fractured crescent ring */}
    <path
      d="M40 8C22.33 8 8 22.33 8 40c0 12.2 6.82 22.8 16.86 28.22"
      stroke="var(--accent-primary)"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M55.14 11.78C65.18 17.2 72 27.8 72 40c0 17.67-14.33 32-32 32"
      stroke="var(--accent-danger-soft)"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeDasharray="6 4"
    />
    {/* Eclipse moon */}
    <circle cx="40" cy="40" r="20" fill="#13131b" stroke="rgba(242,238,231,0.22)" strokeWidth="1.2" />
    {/* Fractured blade/claw slash across the moon */}
    <path
      d="M27 54L38 36L42 42L54 22"
      stroke="var(--accent-primary)"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Subtle crimson star point */}
    <circle cx="40" cy="18" r="2.2" fill="var(--accent-danger-soft)" />
    <circle cx="29" cy="30" r="1.4" fill="rgba(242,238,231,0.6)" />
    <circle cx="51" cy="50" r="1.4" fill="rgba(242,238,231,0.6)" />
  </svg>
);

const RoleFallbackSvg: React.FC<{ role: AnyRoleId }> = ({ role }) => {
  if (role === 'JOKER') {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#231136] via-[#130d1e] to-[#09090e]">
        <svg viewBox="0 0 160 160" className="h-32 w-32" aria-hidden="true">
          <circle cx="80" cy="80" r="64" fill="none" stroke="rgba(167,139,250,0.28)" strokeWidth="1.5" strokeDasharray="5 5" />
          {/* Stylized split harlequin mask */}
          <path
            d="M44 74C44 50 60 40 80 40C100 40 116 50 116 74C116 98 100 120 80 124C60 120 44 98 44 74Z"
            fill="#1b132b"
            stroke="#c4b5fd"
            strokeWidth="2"
          />
          <path d="M80 40V124" stroke="#c8a24a" strokeWidth="1.6" strokeDasharray="3 3" />
          <path d="M55 68L68 62L63 75Z" fill="#c8a24a" />
          <path d="M105 68L92 62L97 75Z" fill="#dc2626" />
          <path d="M58 96C66 106 94 106 102 96" stroke="#c4b5fd" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          {/* Crown tips */}
          <path d="M48 48L38 28L62 42L80 18L98 42L122 28L112 48" stroke="#c8a24a" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
          <circle cx="38" cy="27" r="3" fill="#c8a24a" />
          <circle cx="80" cy="17" r="3.5" fill="#dc2626" />
          <circle cx="122" cy="27" r="3" fill="#a78bfa" />
        </svg>
      </div>
    );
  }

  // Default Villager (and fallback for others if image fails)
  return (
    <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1b2029] via-[#12141c] to-[#09090e]">
      <svg viewBox="0 0 160 160" className="h-32 w-32" aria-hidden="true">
        <circle cx="80" cy="80" r="64" fill="none" stroke="rgba(200,162,74,0.28)" strokeWidth="1.5" />
        {/* Warm village lantern emblem */}
        <path d="M68 42H92L98 54H62L68 42Z" fill="#23222b" stroke="#c8a24a" strokeWidth="2" />
        <path d="M62 54L56 104H104L98 54H62Z" fill="rgba(200,162,74,0.14)" stroke="#c8a24a" strokeWidth="2" />
        <path d="M50 104H110L104 118H56L50 104Z" fill="#23222b" stroke="#c8a24a" strokeWidth="2" />
        <ellipse cx="80" cy="80" rx="9" ry="15" fill="#f3d27a" opacity="0.88" />
        <ellipse cx="80" cy="83" rx="4.5" ry="8" fill="#fff7dc" />
        <path d="M80 26V42" stroke="#c8a24a" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="80" cy="24" r="4" fill="none" stroke="#c8a24a" strokeWidth="2" />
      </svg>
    </div>
  );
};

export const RolePortrait: React.FC<{
  role: AnyRoleId;
  className?: string;
}> = ({ role, className = 'h-48 w-full' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = ALL_ROLES_INFO[role];

  if (!meta?.imagePath || imgFailed) {
    return (
      <div className={`overflow-hidden rounded-xl border border-white/10 ${className}`}>
        <RoleFallbackSvg role={role} />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-xl border border-white/10 bg-[#12121a] ${className}`}>
      <img
        src={meta.imagePath}
        alt={`Ilustrasi peranan ${meta.name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover object-top"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
    </div>
  );
};

// 10 distinct stylized gothic monogram/crest avatars for players in the village
const AVATAR_PALETTES = [
  { bg: 'from-[#2a171c] to-[#110b0e]', ring: 'rgba(220,38,38,0.45)', glyph: '#f2b8b8' },
  { bg: 'from-[#1f1831] to-[#0f0c18]', ring: 'rgba(139,92,246,0.45)', glyph: '#d5c7fa' },
  { bg: 'from-[#252014] to-[#100e0a]', ring: 'rgba(200,162,74,0.45)', glyph: '#f0dba4' },
  { bg: 'from-[#152228] to-[#0b1114]', ring: 'rgba(94,154,180,0.45)', glyph: '#bfe0ee' },
  { bg: 'from-[#1e221b] to-[#0e110d]', ring: 'rgba(130,170,120,0.45)', glyph: '#cde0c8' },
  { bg: 'from-[#2a1d19] to-[#120d0c]', ring: 'rgba(210,125,95,0.45)', glyph: '#f2cbbd' },
  { bg: 'from-[#221928] to-[#100c14]', ring: 'rgba(180,120,210,0.45)', glyph: '#e3c7f2' },
  { bg: 'from-[#1c1d24] to-[#0c0d11]', ring: 'rgba(165,172,196,0.45)', glyph: '#d8dceb' },
  { bg: 'from-[#261a20] to-[#110b0e]', ring: 'rgba(205,95,130,0.45)', glyph: '#f0c0d0' },
  { bg: 'from-[#222019] to-[#0f0e0b]', ring: 'rgba(195,175,110,0.45)', glyph: '#eae0be' },
];

export const PlayerAvatar: React.FC<{
  name: string;
  index: number;
  alive: boolean;
  isHuman?: boolean;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, index, alive, isHuman = false, size = 'md' }) => {
  const pal = AVATAR_PALETTES[Math.abs(index) % AVATAR_PALETTES.length];
  const initial = (name.trim()[0] || '?').toUpperCase();
  const dims =
    size === 'sm' ? 'h-9 w-9 text-sm' : size === 'lg' ? 'h-14 w-14 text-xl' : 'h-11 w-11 text-base';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-display font-semibold ${pal.bg} ${dims} ${
        alive ? '' : 'grayscale opacity-50'
      }`}
      style={{
        boxShadow: isHuman
          ? `0 0 0 2px var(--accent-primary)`
          : `0 0 0 1px ${pal.ring}`,
        color: pal.glyph,
      }}
    >
      <span>{initial}</span>
      {!alive && (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-lg font-bold text-red-400"
        >
          ×
        </span>
      )}
    </div>
  );
};
