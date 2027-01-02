import type { AdvancedRoleId, RoleId, ThemeId } from './types.ts';

export type CurrencyId = 'STAR' | 'DIAMOND' | 'ADS_TICKET';

export type PowerUpId = 'directionArrow' | 'wordClue';

export type BoxId = 'RARE' | 'GOOD' | 'LEGENDS';

export type RoleLevel = 1 | 2 | 3;

export type PlanId = 'FREE' | 'STAR';

export type AvatarRarity = 'COMMON' | 'GOOD' | 'RARE' | 'LEGEND' | 'MYTHIC' | 'STAR_PLAN';

export const MATCH_WIN_STARS = 3; // Mod Luar Talian
export const MATCH_LOSS_STARS = 0; // Mod Luar Talian
export const ONLINE_WIN_STARS = 10; // Mod Dalam Talian (Basic & Star Plan)
export const ONLINE_LOSS_STARS = 0; // Mod Dalam Talian
export const ONLINE_ADV_FREE_CREATOR_WIN_STARS = 30;
export const ONLINE_ADV_FREE_CREATOR_WIN_DIAMONDS = 10;
export const ONLINE_ADV_FREE_PARTICIPANT_WIN_STARS = 20;
export const ONLINE_ADV_FREE_PARTICIPANT_WIN_DIAMONDS = 5;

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

export const FREE_ADVANCED_ROLES: AdvancedRoleId[] = ['GUARDIAN'];

export const ALL_ADVANCED_ROLE_IDS: AdvancedRoleId[] = [
  'GUARDIAN',
  'DEVIL',
  'COPIER',
  'THIEF',
  'JUDGE',
  'ENVIOUS',
];

export const ADVANCED_ROLE_LOCKED_HINT_MS =
  'Kad ini belum dimiliki. Buka Kotak Good atau Kotak Legends untuk mendapatkannya!';
export const ADVANCED_ROLE_LOCKED_HINT_EN =
  'This card is not owned yet. Open a Good Box or Legends Box to obtain it!';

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

/**
 * Mengira kebarangkalian sebenar yang dinormalkan (jumlah tepat 100%)
 * sepadan dengan logik pemberat (weighted assignment) di pelayan.
 */
export function getNormalizedRoleProbabilities(
  roleWeights: Record<RoleId, { probability: number } | number>,
  availableRoles: RoleId[] = ALL_BASIC_ROLES,
): Record<RoleId, number> {
  const result = {} as Record<RoleId, number>;
  for (const r of ALL_BASIC_ROLES) result[r] = 0;

  const unique = [...new Set(availableRoles.filter((r) => ALL_BASIC_ROLES.includes(r)))];
  if (unique.length === 0) return result;

  const weights = unique.map((r) => {
    const entry = roleWeights[r];
    const val = typeof entry === 'number' ? entry : entry?.probability;
    return Math.max(1, typeof val === 'number' && Number.isFinite(val) ? val : BASE_ROLE_PROBABILITY);
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let running = 0;
  for (let i = 0; i < unique.length; i += 1) {
    const r = unique[i];
    if (i === unique.length - 1) {
      result[r] = Math.max(0, Math.round((100 - running) * 10) / 10);
    } else {
      const pct = Math.round(((weights[i] / totalWeight) * 100) * 10) / 10;
      result[r] = pct;
      running += pct;
    }
  }
  return result;
}

/**
 * Mengira kebarangkalian sebenar yang dinormalkan (jumlah tepat 100%)
 * untuk koleksi Advanced Role menggunakan rumus pemberat yang sama dengan Basic Role.
 */
export function getNormalizedAdvancedRoleProbabilities(
  roleWeights: Record<AdvancedRoleId, { probability: number } | number>,
  availableRoles: AdvancedRoleId[] = ALL_ADVANCED_ROLE_IDS,
): Record<AdvancedRoleId, number> {
  const result = {} as Record<AdvancedRoleId, number>;
  for (const r of ALL_ADVANCED_ROLE_IDS) result[r] = 0;

  const unique = [...new Set(availableRoles.filter((r) => ALL_ADVANCED_ROLE_IDS.includes(r)))];
  if (unique.length === 0) return result;

  const weights = unique.map((r) => {
    const entry = roleWeights[r];
    const val = typeof entry === 'number' ? entry : entry?.probability;
    return Math.max(1, typeof val === 'number' && Number.isFinite(val) ? val : BASE_ROLE_PROBABILITY);
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let running = 0;
  for (let i = 0; i < unique.length; i += 1) {
    const r = unique[i];
    if (i === unique.length - 1) {
      result[r] = Math.max(0, Math.round((100 - running) * 10) / 10);
    } else {
      const pct = Math.round(((weights[i] / totalWeight) * 100) * 10) / 10;
      result[r] = pct;
      running += pct;
    }
  }
  return result;
}

// --- PELAN STAR (MOD AKSES PROTOTAIP) ---
export const STAR_PLAN_PRICE_LABEL = 'RM10 sekali bayar';
export const STAR_PLAN_BENEFITS = {
  stars: 1000,
  diamonds: 30,
  adsTickets: 5,
  luckyWheelSpins: 5,
  directionArrow: 3,
  wordClue: 3,
  roleCardsEach: 1, // Semua 6 Basic Roles
  advancedRoleCardsEach: 1, // Buka kunci semua 6 Advanced Roles (1 salinan setiap satu, tiada pendua tambahan / naik taraf percuma)
  rareBoxClaims: 3,
  rareBoxResetHours: 1,
  goodBoxResetHours: 5,
};

export const FREE_PLAN_RESET_MS = {
  rareBox: 24 * 60 * 60 * 1000,
  goodBox: 24 * 60 * 60 * 1000,
};

export const STAR_PLAN_RESET_MS = {
  rareBox: 1 * 60 * 60 * 1000,
  goodBox: 5 * 60 * 60 * 1000,
};

export function getPlanBoxResetMs(plan: PlanId, boxId: 'RARE' | 'GOOD'): number {
  if (plan === 'STAR') {
    return boxId === 'RARE' ? STAR_PLAN_RESET_MS.rareBox : STAR_PLAN_RESET_MS.goodBox;
  }
  return boxId === 'RARE' ? FREE_PLAN_RESET_MS.rareBox : FREE_PLAN_RESET_MS.goodBox;
}

// --- KATALOG TEMA LATAR ---
export interface ThemeDef {
  id: ThemeId;
  name: string;
  description: string;
  swatch: string;
  exclusivePlan: PlanId | null;
  imagePath: string | null;
}

export const THEME_CATALOG: ThemeDef[] = [
  {
    id: 'obsidian-crimson',
    name: 'Obsidian Crimson',
    description: 'Gelap mistik dengan aura merah darah klasik.',
    swatch: 'from-[#09080c] via-[#341118] to-[#b91c1c]',
    exclusivePlan: null,
    imagePath: null,
  },
  {
    id: 'moonlit-violet',
    name: 'Moonlit Violet',
    description: 'Langit ungu rembulan yang tenang dan penuh teka-teki.',
    swatch: 'from-[#0a0812] via-[#261a44] to-[#7c3aed]',
    exclusivePlan: null,
    imagePath: null,
  },
  {
    id: 'ashen-gold',
    name: 'Ashen Gold',
    description: 'Nuansa emas kusam dan arang purba bernuansa diraja.',
    swatch: 'from-[#0a0907] via-[#302412] to-[#c8a24a]',
    exclusivePlan: null,
    imagePath: null,
  },
  {
    id: 'star-eclipse',
    name: 'Gerhana Bintang Emas',
    description: 'Tema khas Pelan Star dengan ilustrasi istana gerhana emas.',
    swatch: 'from-[#0d0914] via-[#4a2e16] to-[#facc15]',
    exclusivePlan: 'STAR',
    imagePath: '/src/assets/images/theme_star_eclipse_1798700842078.jpg',
  },
  {
    id: 'astral-throne',
    name: 'Takhta Astral',
    description: 'Gabungan nilam angkasa, perak bintang dan bayang malam.',
    swatch: 'from-[#050816] via-[#1b2448] to-[#eab308]',
    exclusivePlan: 'STAR',
    imagePath: null,
  },
  {
    id: 'crimson-sovereign',
    name: 'Maharaja Merah Emas',
    description: 'Tema eksklusif obsidian delima dengan aksen emas berkilau.',
    swatch: 'from-[#100408] via-[#4d0f1e] to-[#f59e0b]',
    exclusivePlan: 'STAR',
    imagePath: null,
  },
];

export const FREE_THEME_IDS: ThemeId[] = THEME_CATALOG.filter((t) => !t.exclusivePlan).map((t) => t.id);
export const STAR_PLAN_THEME_IDS: ThemeId[] = THEME_CATALOG.filter((t) => t.exclusivePlan === 'STAR').map((t) => t.id);

// --- PAKEJ KEDAI ---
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
    description: 'Pakej wang sebenar (mod pratonton — belum disambung gerbang pembayaran).',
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
    description: 'Pakej nilai terbaik (mod pratonton — belum disambung gerbang pembayaran).',
  },
  {
    id: 'diamond_50_rm3',
    category: 'DIAMOND',
    rewardCurrency: 'DIAMOND',
    rewardAmount: 50,
    priceType: 'MYR',
    priceValue: 3,
    priceLabel: 'RM3',
    title: '50 Diamond',
    description: 'Gunakan untuk menaik taraf peranan, membeli avatar atau membuka Kotak Legenda.',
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
  {
    id: 'ticket_3_rm2',
    category: 'ADS_TICKET',
    rewardCurrency: 'ADS_TICKET',
    rewardAmount: 3,
    priceType: 'MYR',
    priceValue: 2,
    priceLabel: 'RM2',
    title: '3 Tiket Iklan',
    description: 'Gantikan tontonan fakta/iklan bagi tuntutan ganjaran yang disokong.',
  },
  {
    id: 'ticket_10_rm7',
    category: 'ADS_TICKET',
    rewardCurrency: 'ADS_TICKET',
    rewardAmount: 10,
    priceType: 'MYR',
    priceValue: 7,
    priceLabel: 'RM7',
    title: '10 Tiket Iklan',
    description: 'Simpanan tiket iklan untuk tuntutan harian, roda dan kotak ganjaran.',
  },
  {
    id: 'ticket_15_rm10',
    category: 'ADS_TICKET',
    rewardCurrency: 'ADS_TICKET',
    rewardAmount: 15,
    priceType: 'MYR',
    priceValue: 10,
    priceLabel: 'RM10',
    title: '15 Tiket Iklan',
    description: 'Pek tiket terbesar untuk menggantikan lebih banyak sesi.',
  },
];

// --- KUASA KHAS (POWER-UPS) ---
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
      'Penunjuk panah ajaib yang memberikan petunjuk arah umum sasaran (Utara, Selatan, Timur, Barat dan penjuru) tanpa mendedahkan identiti peranan.',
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

// --- TUNTUTAN STAR HARIAN ---
export const DAILY_FREE_STAR_AMOUNT = 30;
export const DAILY_AD_STAR_AMOUNT = 30;
export const DAILY_AD_DURATION_SECONDS = 30;

// --- RODA BERTUAH (50% STAR, 30% DIAMOND, 20% TIKET IKLAN) ---
export interface WheelSliceDef {
  index: number;
  rewardCurrency: CurrencyId;
  amount: number;
  label: string;
  color: string;
  accent: string;
}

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
export const LUCKY_WHEEL_TICKET_COST = 1;

export const LUCKY_WHEEL_PROBABILITIES = [
  { currency: 'STAR' as CurrencyId, label: 'Star (10–30)', probability: 50 },
  { currency: 'DIAMOND' as CurrencyId, label: 'Diamond (3–8)', probability: 30 },
  { currency: 'ADS_TICKET' as CurrencyId, label: 'Tiket Iklan (1–2)', probability: 20 },
];

// --- SISTEM KOTAK ---
export const RARE_BOX_CONFIG = {
  id: 'RARE' as BoxId,
  name: 'Kotak Rare',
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
  name: 'Kotak Good',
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
  advancedRoleCardChancePercent: 5,
  advancedRoleGuaranteeEvery: 10,
};

export const LEGEND_BOX_CONFIG = {
  id: 'LEGENDS' as BoxId,
  name: 'Kotak Legenda',
  diamondCost: 200,
  starMin: 50,
  starMax: 100,
  diamondMin: 5,
  diamondMax: 20,
  roleCardsCount: 2,
  adsTicketChancePercent: 20,
  adsTicketAmount: 1,
  legendAvatarChancePercent: 5,
  duplicateAvatarBonusDiamonds: 100,
  advancedRoleCardChancePercent: 10,
  advancedRoleGuaranteeEvery: 5,
};

// --- HADIAH PERMULAAN ---
export const STARTER_GIFT_VERSION = 1;
export const STARTER_GIFT = {
  stars: 10,
  diamonds: 0,
  adsTickets: 0,
  directionArrow: 2,
  wordClue: 2,
  roleCardsEach: 1,
};

// --- KATALOG AVATAR (RARITY & HARGA) ---
export interface AvatarDef {
  id: string;
  name: string;
  description: string;
  rarity: AvatarRarity;
  diamondPrice: number; // 0 jika percuma / kotak / pelan
  starPrice: number; // dikekalkan 0 untuk keserasian jenis lama
  obtainMethod: 'FREE' | 'SHOP_DIAMOND' | 'LEGEND_BOX' | 'STAR_PLAN';
  imagePath: string | null;
  bgClass: string;
  ringColor: string;
  glyphColor: string;
  symbol: 'moon' | 'wolf' | 'crown' | 'shield' | 'flame' | 'eye' | 'skull' | 'lantern' | 'dagger' | 'star';
  avatarIndex: number;
}

export const AVATAR_RARITY_LABELS: Record<AvatarRarity, { label: string; textClass: string; borderClass: string }> = {
  COMMON: { label: 'Biasa', textClass: 'text-[#d8d0c4]', borderClass: 'border-white/25' },
  GOOD: { label: 'Baik', textClass: 'text-[#7dd3fc]', borderClass: 'border-[#38bdf8]/45' },
  RARE: { label: 'Rare', textClass: 'text-[#c4b5fd]', borderClass: 'border-[#a78bfa]/55' },
  LEGEND: { label: 'Legenda', textClass: 'text-[#fde047]', borderClass: 'border-[#eab308]/70' },
  MYTHIC: { label: 'Mitos', textClass: 'text-[#fda4af]', borderClass: 'border-[#f43f5e]/75' },
  STAR_PLAN: { label: 'Pelan Star', textClass: 'text-[#fef08a]', borderClass: 'border-[#facc15]/80' },
};

export const AVATAR_CATALOG: AvatarDef[] = [
  // BIASA (PERCUMA)
  {
    id: 'classic_0',
    name: 'Lentera Desa',
    description: 'Avatar asas pengembara kampung waktu senja.',
    rarity: 'COMMON',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'FREE',
    imagePath: null,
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
    rarity: 'COMMON',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'FREE',
    imagePath: null,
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
    rarity: 'COMMON',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'FREE',
    imagePath: null,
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
    rarity: 'COMMON',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'FREE',
    imagePath: null,
    bgClass: 'from-[#252014] to-[#100e0a]',
    ringColor: 'rgba(200,162,74,0.4)',
    glyphColor: '#eae0be',
    symbol: 'star',
    avatarIndex: 3,
  },
  // BAIK (BOLEH DIBELI DENGAN DIAMOND <= 100)
  {
    id: 'good_pelindung_lentera',
    name: 'Pelindung Lentera',
    description: 'Pengawal senyap berjubah nilam dengan lentera perak pemandu jalan.',
    rarity: 'GOOD',
    diamondPrice: 50,
    starPrice: 0,
    obtainMethod: 'SHOP_DIAMOND',
    imagePath: '/src/assets/images/avatar_good_lentera_1798700840283.jpg',
    bgClass: 'from-[#122638] to-[#08101a]',
    ringColor: 'rgba(56,189,248,0.65)',
    glyphColor: '#bae6fd',
    symbol: 'lantern',
    avatarIndex: 4,
  },
  {
    id: 'shop_blood_wolf',
    name: 'Taring Merah',
    description: 'Lambang pemburu malam yang tidak pernah tidur.',
    rarity: 'GOOD',
    diamondPrice: 40,
    starPrice: 0,
    obtainMethod: 'SHOP_DIAMOND',
    imagePath: null,
    bgClass: 'from-[#421118] to-[#160709]',
    ringColor: 'rgba(56,189,248,0.55)',
    glyphColor: '#fca5a5',
    symbol: 'wolf',
    avatarIndex: 5,
  },
  {
    id: 'shop_silver_dagger',
    name: 'Belati Perak',
    description: 'Senjata sunyi bagi mereka yang bertindak tanpa jejak.',
    rarity: 'GOOD',
    diamondPrice: 60,
    starPrice: 0,
    obtainMethod: 'SHOP_DIAMOND',
    imagePath: null,
    bgClass: 'from-[#1a2433] to-[#090d14]',
    ringColor: 'rgba(96,165,250,0.65)',
    glyphColor: '#bfdbfe',
    symbol: 'dagger',
    avatarIndex: 6,
  },
  // RARE (BOLEH DIBELI DENGAN DIAMOND <= 100)
  {
    id: 'rare_pemburu_bulan',
    name: 'Pemburu Bulan Perak',
    description: 'Pemburu elit berzirah ungu perak yang memburu di bawah cahaya rembulan.',
    rarity: 'RARE',
    diamondPrice: 95,
    starPrice: 0,
    obtainMethod: 'SHOP_DIAMOND',
    imagePath: '/src/assets/images/avatar_rare_pemburu_1798700841123.jpg',
    bgClass: 'from-[#281642] to-[#0d0718]',
    ringColor: 'rgba(167,139,250,0.75)',
    glyphColor: '#ddd6fe',
    symbol: 'wolf',
    avatarIndex: 7,
  },
  {
    id: 'shop_mystic_eye',
    name: 'Mata Ramalan',
    description: 'Simbol penglihatan tajam menembusi kabus rahsia.',
    rarity: 'RARE',
    diamondPrice: 80,
    starPrice: 0,
    obtainMethod: 'SHOP_DIAMOND',
    imagePath: null,
    bgClass: 'from-[#2c1648] to-[#0e071a]',
    ringColor: 'rgba(167,139,250,0.7)',
    glyphColor: '#ddd6fe',
    symbol: 'eye',
    avatarIndex: 8,
  },
  {
    id: 'shop_ashen_flame',
    name: 'Api Senja',
    description: 'Nyalaan emas yang menerangi perbincangan genting.',
    rarity: 'RARE',
    diamondPrice: 100,
    starPrice: 0,
    obtainMethod: 'SHOP_DIAMOND',
    imagePath: null,
    bgClass: 'from-[#3d230d] to-[#140b04]',
    ringColor: 'rgba(192,132,252,0.7)',
    glyphColor: '#fde68a',
    symbol: 'flame',
    avatarIndex: 9,
  },
  // LEGENDA (KOTAK LEGENDA SAHAJA)
  {
    id: 'legend_raja_darah',
    name: 'Raja Bulan Darah',
    description: 'Penguasa purba yang hanya muncul daripada Kotak Legenda.',
    rarity: 'LEGEND',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'LEGEND_BOX',
    imagePath: '/src/assets/images/avatar_legend_raja_1798700840895.jpg',
    bgClass: 'from-[#451218] to-[#140608]',
    ringColor: 'rgba(234,179,8,0.85)',
    glyphColor: '#fef08a',
    symbol: 'crown',
    avatarIndex: 10,
  },
  {
    id: 'shop_reaper_skull',
    name: 'Mahkota Tengkorak',
    description: 'Lambang penguasa strategi malam — eksklusif daripada Kotak Legenda.',
    rarity: 'LEGEND',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'LEGEND_BOX',
    imagePath: null,
    bgClass: 'from-[#30101d] to-[#0b0609]',
    ringColor: 'rgba(234,179,8,0.8)',
    glyphColor: '#fecdd3',
    symbol: 'skull',
    avatarIndex: 11,
  },
  // MITOS (KOTAK LEGENDA SAHAJA)
  {
    id: 'mythic_serigala_abadi',
    name: 'Serigala Kegelapan Abadi',
    description: 'Makhluk mitos berapi ungu emas — koleksi tertinggi Kotak Legenda.',
    rarity: 'MYTHIC',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'LEGEND_BOX',
    imagePath: '/src/assets/images/avatar_mythic_serigala_1798700840207.jpg',
    bgClass: 'from-[#360d2d] to-[#09040b]',
    ringColor: 'rgba(244,63,94,0.9)',
    glyphColor: '#fda4af',
    symbol: 'wolf',
    avatarIndex: 12,
  },
  {
    id: 'shop_broken_crown',
    name: 'Raja Retak',
    description: 'Koleksi mitos tertinggi WEREWOLF: THE BROKEN ROLES daripada Kotak Legenda.',
    rarity: 'MYTHIC',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'LEGEND_BOX',
    imagePath: null,
    bgClass: 'from-[#3d3110] to-[#120e05]',
    ringColor: 'rgba(244,63,94,0.85)',
    glyphColor: '#fef08a',
    symbol: 'crown',
    avatarIndex: 13,
  },
  // EKSKLUSIF PELAN STAR
  {
    id: 'star_permaisuri_emas',
    name: 'Permaisuri Bintang Emas',
    description: 'Avatar diraja eksklusif bagi pemilik Pelan Star sahaja.',
    rarity: 'STAR_PLAN',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'STAR_PLAN',
    imagePath: '/src/assets/images/avatar_star_permaisuri_1798700840816.jpg',
    bgClass: 'from-[#3c2a12] to-[#120c05]',
    ringColor: 'rgba(250,204,21,0.9)',
    glyphColor: '#fef08a',
    symbol: 'crown',
    avatarIndex: 14,
  },
  {
    id: 'star_lambang_cakerawala',
    name: 'Lambang Cakerawala',
    description: 'Emblem bintang suci eksklusif bagi pemilik Pelan Star.',
    rarity: 'STAR_PLAN',
    diamondPrice: 0,
    starPrice: 0,
    obtainMethod: 'STAR_PLAN',
    imagePath: null,
    bgClass: 'from-[#2e2348] to-[#0f0b18]',
    ringColor: 'rgba(250,204,21,0.85)',
    glyphColor: '#fde047',
    symbol: 'star',
    avatarIndex: 15,
  },
];

export const FREE_AVATAR_IDS = AVATAR_CATALOG.filter((a) => a.obtainMethod === 'FREE').map((a) => a.id);
export const STAR_PLAN_AVATAR_IDS = AVATAR_CATALOG.filter((a) => a.obtainMethod === 'STAR_PLAN').map((a) => a.id);
export const LEGEND_BOX_AVATAR_IDS = AVATAR_CATALOG.filter((a) => a.obtainMethod === 'LEGEND_BOX').map((a) => a.id);

// --- DEFINISI TUGASAN HARIAN ---
export type DailyTaskMetric =
  | 'LOGIN'
  | 'GAMES_PLAYED'
  | 'GAMES_WON'
  | 'FACT_COMPLETED'
  | 'WHEEL_SPUN'
  | 'BOX_OPENED';

export interface DailyTaskDef {
  id: string;
  group: 'STAR' | 'DIAMOND';
  title: string;
  description: string;
  metric: DailyTaskMetric;
  target: number;
  rewardStars: number;
  rewardDiamonds: number;
}

// Tepat 5 Tugasan Star Harian (ganjaran meningkat mengikut kesukaran)
export const DAILY_STAR_TASKS: DailyTaskDef[] = [
  {
    id: 'star_login',
    group: 'STAR',
    title: 'Daftar Masuk Harian',
    description: 'Log masuk ke dalam permainan hari ini.',
    metric: 'LOGIN',
    target: 1,
    rewardStars: 10,
    rewardDiamonds: 0,
  },
  {
    id: 'star_wheel',
    group: 'STAR',
    title: 'Putar Roda Bertuah',
    description: 'Lakukan sekurang-kurangnya 1 pusingan Roda Bertuah.',
    metric: 'WHEEL_SPUN',
    target: 1,
    rewardStars: 15,
    rewardDiamonds: 0,
  },
  {
    id: 'star_play_1',
    group: 'STAR',
    title: 'Perlawanan Pertama',
    description: 'Tamatkan 1 perlawanan (Luar Talian atau Dalam Talian).',
    metric: 'GAMES_PLAYED',
    target: 1,
    rewardStars: 20,
    rewardDiamonds: 0,
  },
  {
    id: 'star_box_1',
    group: 'STAR',
    title: 'Pembuka Peti Misteri',
    description: 'Buka 1 kotak ganjaran apa sahaja hari ini.',
    metric: 'BOX_OPENED',
    target: 1,
    rewardStars: 30,
    rewardDiamonds: 0,
  },
  {
    id: 'star_win_2',
    group: 'STAR',
    title: 'Juara Kampung',
    description: 'Menangi 2 perlawanan hari ini.',
    metric: 'GAMES_WON',
    target: 2,
    rewardStars: 50,
    rewardDiamonds: 0,
  },
];

// Tepat 3 Tugasan Diamond (masing-masing TEPAT +3 Diamond, bonus +1 Tiket Iklan apabila semua selesai)
export const DAILY_DIAMOND_TASKS: DailyTaskDef[] = [
  {
    id: 'dm_fact_1',
    group: 'DIAMOND',
    title: 'Pencari Ilmu',
    description: 'Lengkapkan 1 sesi bacaan Fakta 30 saat hari ini.',
    metric: 'FACT_COMPLETED',
    target: 1,
    rewardStars: 0,
    rewardDiamonds: 3,
  },
  {
    id: 'dm_play_2',
    group: 'DIAMOND',
    title: 'Pejuang Malam',
    description: 'Tamatkan 2 perlawanan hari ini.',
    metric: 'GAMES_PLAYED',
    target: 2,
    rewardStars: 0,
    rewardDiamonds: 3,
  },
  {
    id: 'dm_win_1',
    group: 'DIAMOND',
    title: 'Kemenangan Bergaya',
    description: 'Catat 1 kemenangan hari ini.',
    metric: 'GAMES_WON',
    target: 1,
    rewardStars: 0,
    rewardDiamonds: 3,
  },
];

export const ALL_DAILY_TASKS: DailyTaskDef[] = [...DAILY_STAR_TASKS, ...DAILY_DIAMOND_TASKS];
export const DIAMOND_TASKS_BONUS_TICKETS = 1;

export function getServerMalaysiaDateKey(nowMs: number = Date.now()): string {
  // Asia/Kuala_Lumpur ialah UTC+8 tetap tanpa DST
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
