import crypto from 'node:crypto';

export type BotSpeedProfile = 'fast' | 'moderate' | 'slow';

/**
 * Menjana kelewatan tindakan bot yang menyerupai kelakuan manusia secara rawak
 * dan bebas bagi setiap bot & setiap pusingan.
 * Tidak akan pernah melebihi tempoh fasa (`maxAllowedMs`).
 */
export function pickBotActionDelayMs(
  phaseDurationSeconds: number,
  options?: {
    minMs?: number;
    rng?: () => number;
  },
): { delayMs: number; profile: BotSpeedProfile } {
  const rng = options?.rng ?? (() => crypto.randomInt(0, 1_000_000) / 1_000_000);
  const totalMs = Math.max(4000, phaseDurationSeconds * 1000);
  const safetyMarginMs = Math.min(3500, Math.floor(totalMs * 0.14));
  const maxAllowedMs = Math.max(2500, totalMs - safetyMarginMs);
  const minMs = Math.max(600, Math.min(options?.minMs ?? 1200, maxAllowedMs - 800));

  const profileRoll = rng();
  let profile: BotSpeedProfile;
  let lowRatio: number;
  let highRatio: number;

  if (profileRoll < 0.3) {
    profile = 'fast';
    lowRatio = 0.08;
    highRatio = 0.28;
  } else if (profileRoll < 0.72) {
    profile = 'moderate';
    lowRatio = 0.28;
    highRatio = 0.62;
  } else {
    profile = 'slow';
    lowRatio = 0.58;
    highRatio = 0.92;
  }

  const ratio = lowRatio + rng() * (highRatio - lowRatio);
  const raw = Math.round(minMs + ratio * (maxAllowedMs - minMs));
  const clamped = Math.max(minMs, Math.min(maxAllowedMs, raw));
  return { delayMs: clamped, profile };
}

/**
 * Menjana tempoh giliran malam untuk bot tulen (tiada pemain manusia pada peranan itu)
 * supaya rentak peralihan malam terasa semula jadi dan tidak seragam.
 */
export function pickPureBotNightTurnMs(
  isDeadRole: boolean,
  rng: () => number = () => crypto.randomInt(0, 1_000_000) / 1_000_000,
): number {
  if (isDeadRole) {
    return Math.round(900 + rng() * 1100); // 0.9s - 2.0s
  }
  const profileRoll = rng();
  if (profileRoll < 0.35) {
    return Math.round(1800 + rng() * 2000); // cepat: 1.8s - 3.8s
  }
  if (profileRoll < 0.75) {
    return Math.round(3500 + rng() * 3500); // sederhana: 3.5s - 7.0s
  }
  return Math.round(6200 + rng() * 4800); // perlahan: 6.2s - 11.0s
}
