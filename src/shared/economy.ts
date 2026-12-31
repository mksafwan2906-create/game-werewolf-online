import type { RoleId } from './types.ts';

export type CurrencyId = 'STAR' | 'DIAMOND' | 'ADS_TICKET';

export type PowerUpId = 'directionArrow' | 'wordClue';

export type BoxId = 'RARE' | 'GOOD' | 'LEGENDS';

export type RoleLevel = 1 | 2 | 3;

export const MATCH_WIN_STARS = 3; // Offline Mode
export const MATCH_LOSS_STARS = 0; // Offline Mode
export const ONLINE_WIN_STARS = 10; // Online Mode
export const ONLINE_LOSS_STARS = 0; // Online Mode

export const BASE_ROLE_PROBABILITY = 16.5;
export const FIRST_UPGRADE_PROBABILITY = 20;
export const PROBABILITY_STEP = 2;

export const ROLE_LEVEL_PROBABILITY_CAP: Record<RoleLevel, number> = {
  1: 30,
  2: 40,
  3: 50,
};

export const ROLE_LEVEL_UPGRADE_REQUIREMENTS: Record<
  1 | 2,
  { cardsRequired: number; diamondsRequired: number; nextLevel: RoleLevel }
> = {
  1: { cardsRequired: 2, diamondsRequired: 10, nextLevel: 2 },
  2: { cardsRequired: 3, diamondsRequired: 20, nextLevel: 3 },
};

export const ALL_BASIC_ROLES: RoleId[] = [
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
  'VILLAGER',
  'JOKER',
];

export function getNextRoleProbability(current: number, level: RoleLevel): number | null {
  const cap = ROLE_LEVEL_PROBABILITY_CAP[level];
  if (current >= cap) return null;
  if (current < FIRST_UPGRADE_PROBABILITY) return FIRST_UPGRADE_PROBABILITY;
  return Math.min(cap, Math.round((current + PROBABILITY_STEP) * 10) / 10);
}

export function getRoleProbabilityUpgradeStarCost(current: number, level: RoleLevel): number | null {
  const next = getNextRoleProbability(current, level);
  if (next === null) return null;
  if (current < FIRST_UPGRADE_PROBABILITY) return 20;
  // Level 1 (20->30): 25, 30, 35, 40, 45
  if (next <= 30) {
    const stepIdx = Math.round((next - 22) / 2);
    return 25 + Math.max(0, stepIdx) * 5;
  }
  // Level 2 (30->40): 55, 65, 75, 85, 95
  if (next <= 40) {
    const stepIdx = Math.round((next - 32) / 2);
    return 55 + Math.max(0, stepIdx) * 10;
  }
  // Level 3 (40->50): 110, 125, 140, 155, 170
  const stepIdx = Math.round((next - 42) / 2);
  return 110 + Math.max(0, stepIdx) * 15;
}

// --- SHOP PACKAGES ---
export interface ShopPackageDef {
  id: string;
  category: 'STAR' | 'DIAMOND' | 'ADS_TICKET';
  rewardCurrency: CurrencyId;
  rewardAmount: number;
  priceType: 'DIAMOND' | 'MYR';
  priceValue: number;
  priceLabel: string;
  title: string;
  description: string;
}

export const SHOP_PACKAGES: ShopPackageDef[] = [
  // A. BUY STAR
  {
    id: 'star_100_diamond',
    category: 'STAR',
    rewardCurrency: 'STAR',
    rewardAmount: 100,
    priceType: 'DIAMOND',
    priceValue: 30,
    priceLabel: '30 Diamond',
    title: '100 Star',
    description: 'Tukar 30 Diamond untuk memperoleh 100 Star serta-merta.',
  },
  {
    id: 'star_200_rm5',
    category: 'STAR',
    rewardCurrency: 'STAR',
    rewardAmount: 200,
    priceType: 'MYR',
    priceValue: 5,
    priceLabel: 'RM5',
    title: '200 Star',
    description: 'Pakej wang sebenar. Memerlukan pengesahan pembayaran rasmi.',
  },
  {
    id: 'star_500_rm8',
    category: 'STAR',
    rewardCurrency: 'STAR',
    rewardAmount: 500,
    priceType: 'MYR',
    priceValue: 8,
    priceLabel: 'RM8',
    title: '500 Star',
    description: 'Pakej nilai terbaik. Memerlukan pengesahan pembayaran rasmi.',
  },

  // B. BUY DIAMOND
  {
    id: 'diamond_50_rm3',
    category: 'DIAMOND',
    rewardCurrency: 'DIAMOND',
    rewardAmount: 50,
    priceType: 'MYR',
    priceValue: 3,
    priceLabel: 'RM3',
    title: '50 Diamond',
    description: 'Gunakan untuk membeli Star dan menaik taraf level Role Characters.',
  },
  {
    id: 'diamond_100_rm5',
    category: 'DIAMOND',
    rewardCurrency: 'DIAMOND',
    rewardAmount: 100,
    priceType: 'MYR',
    priceValue: 5,
    priceLabel: 'RM5',
    title: '100 Diamond',
    description: 'Pek Diamond sederhana untuk menaik taraf karakter pilihan anda.',
  },
  {
    id: 'diamond_500_rm10',
    category: 'DIAMOND',
    rewardCurrency: 'DIAMOND',
    rewardAmount: 500,
    priceType: 'MYR',
    priceValue: 10,
    priceLabel: 'RM10',
    title: '500 Diamond',
    description: 'Pek besar Diamond dengan penjimatan maksimum.',
  },

  // C. BUY ADS TICKET
  {
    id: 'ticket_3_rm2',
    category: 'ADS_TICKET',
    rewardCurrency: 'ADS_TICKET',
    rewardAmount: 3,
    priceType: 'MYR',
    priceValue: 2,
    priceLabel: 'RM2',
    title: '3 Ads Ticket',
    description: 'Gantikan tontonan iklan bagi tuntutan ganjaran yang disokong.',
  },
  {
    id: 'ticket_10_rm7',
    category: 'ADS_TICKET',
    rewardCurrency: 'ADS_TICKET',
    rewardAmount: 10,
    priceType: 'MYR',
    priceValue: 7,
    priceLabel: 'RM7',
    title: '10 Ads Ticket',
    description: 'Simpanan tiket iklan untuk tuntutan harian dan kotak ganjaran.',
  },
  {
    id: 'ticket_15_rm10',
    category: 'ADS_TICKET',
    rewardCurrency: 'ADS_TICKET',
    rewardAmount: 15,
    priceType: 'MYR',
    priceValue: 10,
    priceLabel: 'RM10',
    title: '15 Ads Ticket',
    description: 'Pek tiket terbesar untuk menggantikan lebih banyak iklan.',
  },
];

// --- POWER-UPS (ALL > 50 STAR) ---
export interface PowerUpDef {
  id: PowerUpId;
  name: string;
  shortDesc: string;
  starPrice: number;
}

export const POWER_UP_DEFS: Record<PowerUpId, PowerUpDef> = {
  directionArrow: {
    id: 'directionArrow',
    name: 'Direction Arrow',
    shortDesc:
      'Penunjuk panah ajaib yang memberikan petunjuk arah umum sasaran (Utara, Selatan, Timur, Barat dan penjuru) tanpa mendedahkan identiti role.',
    starPrice: 80,
  },
  wordClue: {
    id: 'wordClue',
    name: 'Word Clue',
    shortDesc:
      'Mendedahkan satu huruf unik daripada nama sasaran misteri setiap kali digunakan tanpa mengulang huruf atau menunjukkan nama penuh.',
    starPrice: 60,
  },
};

export const COMPASS_DIRECTIONS_MY = [
  'Utara',
  'Timur Laut',
  'Timur',
  'Tenggara',
  'Selatan',
  'Barat Daya',
  'Barat',
  'Barat Laut',
] as const;

// --- DAILY STAR CLAIM ---
export const DAILY_FREE_STAR_AMOUNT = 30;
export const DAILY_AD_STAR_AMOUNT = 30;
export const DAILY_AD_DURATION_SECONDS = 30;

// --- LUCKY WHEEL (EXACTLY 100%: STAR 50%, DIAMOND 30%, ADS TICKET 20%) ---
export interface WheelSliceDef {
  index: number;
  rewardCurrency: CurrencyId;
  amount: number;
  label: string;
  color: string;
  accent: string;
}

// 10 equal 36-degree slices: 5 Star (50%), 3 Diamond (30%), 2 Ads Ticket (20%)
export const LUCKY_WHEEL_SLICES: WheelSliceDef[] = [
  { index: 0, rewardCurrency: 'STAR', amount: 15, label: '15 Star', color: '#2b2210', accent: '#d4af37' },
  { index: 1, rewardCurrency: 'DIAMOND', amount: 3, label: '3 Diamond', color: '#0f2238', accent: '#60a5fa' },
  { index: 2, rewardCurrency: 'STAR', amount: 20, label: '20 Star', color: '#221c0e', accent: '#f5d87a' },
  { index: 3, rewardCurrency: 'ADS_TICKET', amount: 1, label: '1 Tiket', color: '#231438', accent: '#c084fc' },
  { index: 4, rewardCurrency: 'STAR', amount: 10, label: '10 Star', color: '#2b2210', accent: '#d4af37' },
  { index: 5, rewardCurrency: 'DIAMOND', amount: 5, label: '5 Diamond', color: '#132a45', accent: '#38bdf8' },
  { index: 6, rewardCurrency: 'STAR', amount: 25, label: '25 Star', color: '#221c0e', accent: '#f5d87a' },
  { index: 7, rewardCurrency: 'ADS_TICKET', amount: 2, label: '2 Tiket', color: '#2a1842', accent: '#a855f7' },
  { index: 8, rewardCurrency: 'STAR', amount: 30, label: '30 Star', color: '#2b2210', accent: '#eab308' },
  { index: 9, rewardCurrency: 'DIAMOND', amount: 8, label: '8 Diamond', color: '#0f2238', accent: '#60a5fa' },
];

export const LUCKY_WHEEL_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const LUCKY_WHEEL_PROBABILITIES = [
  { currency: 'STAR' as CurrencyId, label: 'Star', probability: 50 },
  { currency: 'DIAMOND' as CurrencyId, label: 'Diamond', probability: 30 },
  { currency: 'ADS_TICKET' as CurrencyId, label: 'Ads Ticket', probability: 20 },
];

// --- BOX SYSTEM ---
export const RARE_BOX_CONFIG = {
  id: 'RARE' as BoxId,
  name: 'Rare Box',
  starMin: 10,
  starMax: 30,
  diamondChancePercent: 15,
  diamondMin: 2,
  diamondMax: 8,
  adsTicketChancePercent: 5,
  adsTicketAmount: 1,
  adsTicketCostAfterFree: 1,
};

export const GOOD_BOX_CONFIG = {
  id: 'GOOD' as BoxId,
  name: 'Good Box',
  starMin: 25,
  starMax: 60,
  roleCardChancePercent: 100,
  diamondMin: 1,
  diamondMax: 15,
  adsTicketChancePercent: 10,
  adsTicketAmount: 1,
  diamondCostAfterFree: 100,
  adsRequiredAfterFree: 5,
  adsTicketCostAfterFree: 5,
};

// --- STARTER GIFT (NEW ACCOUNTS & ELIGIBLE UNMIGRATED LEGACY ACCOUNTS, ONCE ONLY) ---
export const STARTER_GIFT_VERSION = 1;
export const STARTER_GIFT = {
  stars: 10,
  diamonds: 0,
  adsTickets: 0,
  directionArrow: 2,
  wordClue: 2,
  roleCardsEach: 1,
};

// --- AVATAR SHOP ---
export interface AvatarDef {
  id: string;
  name: string;
  description: string;
  starPrice: number; // 0 = percuma
  bgClass: string;
  ringColor: string;
  glyphColor: string;
  symbol: 'moon' | 'wolf' | 'crown' | 'shield' | 'flame' | 'eye' | 'skull' | 'lantern' | 'dagger' | 'star';
  avatarIndex: number;
}

export const AVATAR_CATALOG: AvatarDef[] = [
  {
    id: 'classic_0',
    name: 'Lentera Desa',
    description: 'Avatar asas pengembara kampung waktu senja.',
    starPrice: 0,
    bgClass: 'from-[#2a171c] to-[#110b0e]',
    ringColor: 'rgba(200,162,74,0.45)',
    glyphColor: '#f0dba4',
    symbol: 'lantern',
    avatarIndex: 0,
  },
  {
    id: 'classic_1',
    name: 'Perisai Kelabu',
    description: 'Avatar asas pelindung malam kampung.',
    starPrice: 0,
    bgClass: 'from-[#1f1831] to-[#0f0c18]',
    ringColor: 'rgba(139,92,246,0.45)',
    glyphColor: '#d5c7fa',
    symbol: 'shield',
    avatarIndex: 1,
  },
  {
    id: 'classic_2',
    name: 'Bulan Separuh',
    description: 'Avatar asas saksi bayangan rembulan.',
    starPrice: 0,
    bgClass: 'from-[#152228] to-[#0b1114]',
    ringColor: 'rgba(94,154,180,0.45)',
    glyphColor: '#bfe0ee',
    symbol: 'moon',
    avatarIndex: 2,
  },
  {
    id: 'classic_3',
    name: 'Bintang Pudar',
    description: 'Avatar asas pemikir tenang di meja undian.',
    starPrice: 0,
    bgClass: 'from-[#252014] to-[#100e0a]',
    ringColor: 'rgba(200,162,74,0.4)',
    glyphColor: '#eae0be',
    symbol: 'star',
    avatarIndex: 3,
  },
  {
    id: 'shop_blood_wolf',
    name: 'Taring Merah',
    description: 'Lambang pemburu malam yang tidak pernah tidur.',
    starPrice: 25,
    bgClass: 'from-[#421118] to-[#160709]',
    ringColor: 'rgba(220,38,38,0.65)',
    glyphColor: '#fca5a5',
    symbol: 'wolf',
    avatarIndex: 4,
  },
  {
    id: 'shop_mystic_eye',
    name: 'Mata Ramalan',
    description: 'Simbol penglihatan tajam menembusi kabus rahsia.',
    starPrice: 40,
    bgClass: 'from-[#2c1648] to-[#0e071a]',
    ringColor: 'rgba(167,139,250,0.7)',
    glyphColor: '#ddd6fe',
    symbol: 'eye',
    avatarIndex: 5,
  },
  {
    id: 'shop_silver_dagger',
    name: 'Belati Perak',
    description: 'Senjata sunyi bagi mereka yang bertindak tanpa jejak.',
    starPrice: 60,
    bgClass: 'from-[#1a2433] to-[#090d14]',
    ringColor: 'rgba(96,165,250,0.65)',
    glyphColor: '#bfdbfe',
    symbol: 'dagger',
    avatarIndex: 6,
  },
  {
    id: 'shop_ashen_flame',
    name: 'Api Senja',
    description: 'Nyalaan emas yang menerangi perbincangan genting.',
    starPrice: 80,
    bgClass: 'from-[#3d230d] to-[#140b04]',
    ringColor: 'rgba(245,158,11,0.7)',
    glyphColor: '#fde68a',
    symbol: 'flame',
    avatarIndex: 7,
  },
  {
    id: 'shop_reaper_skull',
    name: 'Mahkota Tengkorak',
    description: 'Avatar gelap eksklusif buat penguasa strategi malam.',
    starPrice: 110,
    bgClass: 'from-[#30101d] to-[#0b0609]',
    ringColor: 'rgba(244,63,94,0.75)',
    glyphColor: '#fecdd3',
    symbol: 'skull',
    avatarIndex: 8,
  },
  {
    id: 'shop_broken_crown',
    name: 'Raja Retak',
    description: 'Koleksi tertinggi bagi legenda WEREWOLF: THE BROKEN ROLES.',
    starPrice: 150,
    bgClass: 'from-[#3d3110] to-[#120e05]',
    ringColor: 'rgba(250,204,21,0.8)',
    glyphColor: '#fef08a',
    symbol: 'crown',
    avatarIndex: 9,
  },
];

export const FREE_AVATAR_IDS = AVATAR_CATALOG.filter((a) => a.starPrice === 0).map((a) => a.id);

export function getServerMalaysiaDateKey(nowMs: number = Date.now()): string {
  // Asia/Kuala_Lumpur is fixed UTC+8 with no DST
  const myt = new Date(nowMs + 8 * 60 * 60 * 1000);
  const y = myt.getUTCFullYear();
  const m = String(myt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(myt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNextMalaysiaMidnightMs(nowMs: number = Date.now()): number {
  const offset = 8 * 60 * 60 * 1000;
  const mytNow = nowMs + offset;
  const dayMs = 24 * 60 * 60 * 1000;
  const nextMidnightMyt = (Math.floor(mytNow / dayMs) + 1) * dayMs;
  return nextMidnightMyt - offset;
}
