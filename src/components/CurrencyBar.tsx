import React from 'react';
import { Gem, Star, Ticket } from 'lucide-react';
import type { PublicUserProfile } from '../shared/types.ts';

export const CurrencyBar: React.FC<{
  user: Pick<PublicUserProfile, 'stars' | 'diamonds' | 'adsTickets'>;
  compact?: boolean;
}> = ({ user, compact = false }) => (
  <div
    aria-label="Baki mata wang"
    className={`flex flex-wrap items-center ${compact ? 'gap-3 text-xs' : 'gap-4 text-sm'}`}
  >
    <div className="flex items-center gap-1.5 text-amber-300" title="Star">
      <Star className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} fill-amber-400 text-amber-400`} />
      <span className="font-semibold tabular-nums">{user.stars}</span>
      {!compact && <span className="text-xs text-amber-200/75">Star</span>}
    </div>
    <span aria-hidden="true" className="text-white/15">·</span>
    <div className="flex items-center gap-1.5 text-sky-300" title="Diamond">
      <Gem className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} text-sky-400`} />
      <span className="font-semibold tabular-nums">{user.diamonds}</span>
      {!compact && <span className="text-xs text-sky-200/75">Diamond</span>}
    </div>
    <span aria-hidden="true" className="text-white/15">·</span>
    <div className="flex items-center gap-1.5 text-purple-300" title="Tiket Iklan">
      <Ticket className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} text-purple-400`} />
      <span className="font-semibold tabular-nums">{user.adsTickets}</span>
      {!compact && <span className="text-xs text-purple-200/75">Tiket</span>}
    </div>
  </div>
);

export function formatCountdown(targetMs: number | null, serverOffsetMs: number, nowLocalMs: number): string {
  if (!targetMs) return 'Sedia';
  const remaining = Math.max(0, targetMs - (nowLocalMs + serverOffsetMs));
  if (remaining <= 0) return 'Sedia';
  const totalSec = Math.ceil(remaining / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
