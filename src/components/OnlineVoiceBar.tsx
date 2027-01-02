import React, { useEffect, useState } from 'react';
import { Mic, MicOff, PhoneCall, PhoneOff, Volume2, AlertTriangle, Radio } from 'lucide-react';
import type { OnlineVoiceParticipant, OnlineVoicePermissions } from '../shared/onlineTypes.ts';
import type { LanguageCode } from '../shared/types.ts';
import { voiceManager, type VoiceManagerSnapshot } from '../utils/voiceManager.ts';

interface OnlineVoiceBarProps {
  lang: LanguageCode;
  mySeatId: string;
  permissions: OnlineVoicePermissions;
  participants: OnlineVoiceParticipant[];
}

export const OnlineVoiceBar: React.FC<OnlineVoiceBarProps> = ({
  lang,
  mySeatId,
  permissions,
  participants,
}) => {
  const isEn = lang === 'en';
  const [voice, setVoice] = useState<VoiceManagerSnapshot>(() => voiceManager.getSnapshot());

  useEffect(() => {
    voiceManager.updatePermissionsFromSnapshot(mySeatId, permissions);
  }, [mySeatId, permissions]);

  useEffect(() => {
    return voiceManager.subscribe(setVoice);
  }, []);

  const audienceLabel = (() => {
    if (permissions.channel === 'LOBBY') {
      return isEn ? 'Lobby Voice (All)' : 'Suara Lobi (Semua)';
    }
    if (permissions.channel === 'ALIVE') {
      return isEn ? 'Living Voice (Living Only)' : 'Suara Hidup (Hidup Sahaja)';
    }
    return isEn
      ? 'Dead Voice (Speak: Dead · Listen: Living & Dead)'
      : 'Suara Mati (Cakap: Mati · Dengar: Hidup & Mati)';
  })();

  const statusColor =
    voice.status === 'CONNECTED'
      ? 'text-emerald-300'
      : voice.status === 'CONNECTING'
        ? 'text-amber-300'
        : voice.status === 'ERROR'
          ? 'text-rose-300'
          : 'text-stone-400';

  const statusLabel = (() => {
    if (voice.status === 'CONNECTED') return isEn ? 'Connected' : 'Bersambung';
    if (voice.status === 'CONNECTING') return isEn ? 'Connecting...' : 'Menyambung...';
    if (voice.status === 'ERROR') return isEn ? 'Mic Error' : 'Ralat Mikrofon';
    return isEn ? 'Off' : 'Dimatikan';
  })();

  return (
    <div className="rounded-xl border border-stone-800 bg-stone-950/80 px-3.5 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Radio
            className={`w-4 h-4 shrink-0 ${
              voice.joined ? 'text-emerald-400 animate-pulse' : 'text-stone-500'
            }`}
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-stone-200 truncate">{audienceLabel}</div>
            <div className={`text-[11px] flex items-center gap-1.5 ${statusColor}`}>
              <span>{statusLabel}</span>
              {voice.joined && (
                <>
                  <span>·</span>
                  <span>
                    {participants.length} {isEn ? 'in voice' : 'dalam suara'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {voice.joined ? (
            <>
              <button
                type="button"
                onClick={() => voiceManager.toggleMute()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  voice.muted
                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-200 hover:bg-rose-900/60'
                    : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200 hover:bg-emerald-900/60'
                }`}
              >
                {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {voice.muted ? (isEn ? 'Unmute' : 'Buka Mic') : isEn ? 'Mute' : 'Bisu'}
              </button>
              <button
                type="button"
                onClick={() => voiceManager.leave()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-stone-900 border border-stone-700 hover:border-rose-500/50 text-stone-200 transition cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                {isEn ? 'Leave' : 'Keluar'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void voiceManager.join()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/20 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-600/30 transition cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              {isEn ? 'Join Voice' : 'Sertai Suara'}
            </button>
          )}
        </div>
      </div>

      {voice.error && (
        <div className="flex items-start gap-2 rounded-lg bg-rose-950/50 border border-rose-500/30 px-2.5 py-1.5 text-[11px] text-rose-200">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{voice.error}</span>
        </div>
      )}

      {participants.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {participants.map((p) => {
            const isSpeaking =
              (p.seatId === mySeatId ? voice.speaking : voice.speakingSeatIds.includes(p.seatId)) ||
              p.speaking;
            return (
              <div
                key={p.seatId}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border ${
                  isSpeaking
                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                    : p.channel === 'DEAD'
                      ? 'border-violet-500/30 bg-violet-950/40 text-violet-200'
                      : 'border-stone-800 bg-stone-900/70 text-stone-300'
                }`}
              >
                {p.muted ? (
                  <MicOff className="w-3 h-3 text-rose-400" />
                ) : (
                  <Volume2
                    className={`w-3 h-3 ${isSpeaking ? 'text-emerald-300' : 'text-stone-400'}`}
                  />
                )}
                <span className="max-w-[110px] truncate">{p.name}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
