import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  HeartHandshake,
  Info,
  Link2,
  Lock,
  Repeat2,
  Shield,
  Skull,
  SkipForward,
  Sparkles,
  Trophy,
  Vote,
} from 'lucide-react';
import type { GameReportSection, LanguageCode, ReportEventKind } from '../shared/types';
import { getStrings } from '../shared/i18n';

interface GameReportArchiveProps {
  sections: GameReportSection[];
  lang: LanguageCode;
  locked?: boolean;
  compact?: boolean;
  title?: string;
}

function getKindMeta(kind: ReportEventKind) {
  switch (kind) {
    case 'KILL':
      return {
        icon: Skull,
        cls: 'border-rose-400/35 bg-rose-500/12 text-rose-100',
        iconCls: 'text-rose-300 bg-rose-500/20',
      };
    case 'SAVE':
      return {
        icon: Shield,
        cls: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-100',
        iconCls: 'text-emerald-300 bg-emerald-500/20',
      };
    case 'BLOCK':
      return {
        icon: Shield,
        cls: 'border-cyan-400/35 bg-cyan-500/12 text-cyan-100',
        iconCls: 'text-cyan-300 bg-cyan-500/20',
      };
    case 'SHOT':
      return {
        icon: Crosshair,
        cls: 'border-amber-400/35 bg-amber-500/12 text-amber-100',
        iconCls: 'text-amber-300 bg-amber-500/20',
      };
    case 'PREDICT':
      return {
        icon: Eye,
        cls: 'border-violet-400/35 bg-violet-500/12 text-violet-100',
        iconCls: 'text-violet-300 bg-violet-500/20',
      };
    case 'TRANSFORM':
      return {
        icon: Repeat2,
        cls: 'border-fuchsia-400/35 bg-fuchsia-500/12 text-fuchsia-100',
        iconCls: 'text-fuchsia-300 bg-fuchsia-500/20',
      };
    case 'BOND':
      return {
        icon: Link2,
        cls: 'border-purple-400/35 bg-purple-500/12 text-purple-100',
        iconCls: 'text-purple-300 bg-purple-500/20',
      };
    case 'COPY':
      return {
        icon: Sparkles,
        cls: 'border-indigo-400/35 bg-indigo-500/12 text-indigo-100',
        iconCls: 'text-indigo-300 bg-indigo-500/20',
      };
    case 'ENVIOUS':
      return {
        icon: HeartHandshake,
        cls: 'border-pink-400/35 bg-pink-500/12 text-pink-100',
        iconCls: 'text-pink-300 bg-pink-500/20',
      };
    case 'VOTE':
      return {
        icon: Vote,
        cls: 'border-orange-400/35 bg-orange-500/12 text-orange-100',
        iconCls: 'text-orange-300 bg-orange-500/20',
      };
    case 'SKIP':
      return {
        icon: SkipForward,
        cls: 'border-slate-500/35 bg-slate-500/12 text-slate-200',
        iconCls: 'text-slate-300 bg-slate-500/20',
      };
    case 'VICTORY':
      return {
        icon: Trophy,
        cls: 'border-amber-300/60 bg-gradient-to-r from-amber-500/20 to-yellow-500/10 text-amber-100',
        iconCls: 'text-amber-200 bg-amber-500/25',
      };
    default:
      return {
        icon: Info,
        cls: 'border-white/15 bg-white/[0.04] text-slate-100',
        iconCls: 'text-slate-200 bg-white/10',
      };
  }
}

export function GameReportArchive({
  sections,
  lang,
  locked = false,
  compact = false,
  title,
}: GameReportArchiveProps) {
  const s = getStrings(lang);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const toggle = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={`font-serif font-bold tracking-wide text-amber-200 ${
            compact ? 'text-sm' : 'text-lg'
          }`}
        >
          {title ?? (locked ? (lang === 'en' ? 'Current Night Report' : 'Laporan Malam Semasa') : s.gameReportsTab)}
        </h3>
        {locked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-200">
            <Lock className="h-3 w-3" />
            {s.currentNightOnlyBadge}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">
            <Trophy className="h-3 w-3" />
            {s.fullArchiveUnlocked}
          </span>
        )}
      </div>

      {locked && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-500/5 px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">
          <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-300" />
          <span>{s.lockedPreviousNights}</span>
        </div>
      )}

      {sections.length === 0 || sections.every((sec) => sec.events.length === 0) ? (
        <div className="rounded-xl border border-white/10 bg-black/25 px-4 py-5 text-center text-xs text-slate-300/75">
          {s.noReportsYet}
        </div>
      ) : (
        <div className={compact ? 'space-y-2' : 'space-y-3'}>
          {sections.map((section) => {
            if (section.events.length === 0) return null;
            const isCollapsed = Boolean(collapsed[section.key]);
            const heading = lang === 'en' ? section.titleEn : section.titleMs;

            return (
              <div
                key={section.key}
                className="rounded-2xl border border-amber-400/15 bg-[#0b0d1a]/80 overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => toggle(section.key)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white/[0.03] hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amber-300" />
                    <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-amber-200">
                      {heading}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      ({section.events.length})
                    </span>
                  </div>
                  {isCollapsed ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {!isCollapsed && (
                  <div className={`p-3 space-y-2 ${compact ? 'text-[11px]' : 'text-xs'}`}>
                    {section.events.map((ev) => {
                      const meta = getKindMeta(ev.kind);
                      const Icon = meta.icon;
                      const body = lang === 'en' ? ev.textEn : ev.textMs;
                      return (
                        <div
                          key={ev.id}
                          className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 leading-relaxed transition-all ${meta.cls}`}
                        >
                          <div
                            className={`mt-0.5 h-6 w-6 shrink-0 rounded-lg flex items-center justify-center ${meta.iconCls}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <span className="flex-1 font-medium">{body}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
