import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_ADVANCED_ROLE_IDS,
  ALL_BASIC_ROLES,
  ALL_DAILY_TASKS,
  AVATAR_CATALOG,
  BASE_ROLE_PROBABILITY,
  DAILY_AD_STAR_AMOUNT,
  FREE_ADVANCED_ROLES,
  DAILY_DIAMOND_TASKS,
  DAILY_FREE_STAR_AMOUNT,
  DAILY_STAR_TASKS,
  DIAMOND_TASKS_BONUS_TICKETS,
  FREE_AVATAR_IDS,
  FREE_THEME_IDS,
  GOOD_BOX_CONFIG,
  LEGEND_BOX_AVATAR_IDS,
  LEGEND_BOX_CONFIG,
  LUCKY_WHEEL_COOLDOWN_MS,
  LUCKY_WHEEL_SLICES,
  LUCKY_WHEEL_TICKET_COST,
  MATCH_LOSS_STARS,
  MATCH_WIN_STARS,
  ONLINE_ADV_FREE_CREATOR_WIN_DIAMONDS,
  ONLINE_ADV_FREE_CREATOR_WIN_STARS,
  ONLINE_ADV_FREE_PARTICIPANT_WIN_DIAMONDS,
  ONLINE_ADV_FREE_PARTICIPANT_WIN_STARS,
  ONLINE_LOSS_STARS,
  ONLINE_WIN_STARS,
  POWER_UP_DEFS,
  RARE_BOX_CONFIG,
  ROLE_LEVEL_UPGRADE_REQUIREMENTS,
  SHOP_PACKAGES,
  STARTER_GIFT,
  STARTER_GIFT_VERSION,
  STAR_PLAN_AVATAR_IDS,
  STAR_PLAN_BENEFITS,
  STAR_PLAN_THEME_IDS,
  getNextMalaysiaMidnightMs,
  getNextRoleProbability,
  getPlanBoxResetMs,
  getRoleProbabilityUpgradeStarCost,
  getServerMalaysiaDateKey,
  type BoxId,
  type DailyTaskMetric,
  type PlanId,
  type PowerUpId,
  type RoleLevel,
} from '../src/shared/economy.ts';
import {
  FACT_REWARD_DURATION_SECONDS,
  GOOD_BOX_FACT_SESSIONS_REQUIRED,
  INTERESTING_FACTS,
  getFactById,
} from '../src/shared/facts.ts';
import {
  ACHIEVEMENT_DEFS,
  ADVANCED_ROLES_INFO,
  type AccountModerationState,
  type AchievementId,
  type AchievementProgress,
  type AdvancedRoleCardReward,
  type AdvancedRoleCharacterState,
  type AdvancedRoleId,
  type AnyRoleId,
  type BoxHistoryEntry,
  type BoxOpenResult,
  type DailyClaimsState,
  type DailyTasksState,
  type EconomyTransaction,
  type FactRewardClaimResult,
  type FactRewardPurpose,
  type FactRewardSessionView,
  type LanguageCode,
  type LuckyWheelStatus,
  type ModerationAppealItem,
  type NotificationDots,
  type PublicUserProfile,
  type RoleCharacterState,
  type RoleHistoryStats,
  type RoleId,
  type TaskProgressItem,
  type ThemeId,
  type UserSettings,
  type WheelHistoryEntry,
  type WheelSpinResult,
} from '../src/shared/types.ts';

export interface StoredDailyClaims {
  dayKey: string;
  starFreeClaimed: boolean;
  starAdClaimed: boolean;
  rareBoxFreeClaimed: boolean;
  goodBoxFreeClaimed: boolean;
}

export interface StoredDailyTasks {
  dayKey: string;
  counters: Record<DailyTaskMetric, number>;
  claimedIds: string[];
  diamondBonusClaimed: boolean;
}

export interface StoredFactSession {
  id: string;
  purpose: FactRewardPurpose;
  factId: string;
  startedAtMs: number;
  durationSeconds: number;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  completedAtMs: number | null;
  consumed: boolean;
}

export interface StoredUser {
  id: string;
  fullName: string;
  username: string;
  usernameLower: string;
  passwordHash: string; // format: scrypt$<saltHex>$<hashHex>
  createdAt: string;
  plan: PlanId;
  planSelected: boolean;
  starPlanSource: 'PROTOTYPE' | null;
  starPlanActivatedAt: string | null;
  starPlanGrantClaimed: boolean;
  totalGames: number;
  wins: number;
  losses: number;
  stars: number;
  totalStarsEarned: number;
  diamonds: number;
  earnedDiamonds: number; // Diamond diperoleh tanpa wang sebenar
  totalDiamondsEarned: number;
  paidDiamonds: number;
  adsTickets: number;
  totalPlaytimeSeconds: number;
  activeDays: string[];
  playtimeByDay: Record<string, number>;
  lastHeartbeatAtMs: number | null;
  inventory: Record<PowerUpId, number>;
  roleCharacters: Record<RoleId, RoleCharacterState>;
  advancedRoleCharacters: Record<AdvancedRoleId, AdvancedRoleCharacterState>;
  roleHistory: RoleHistoryStats;
  moderation: AccountModerationState & {
    lastViolationMessage?: string | null;
    violationLog?: Array<{
      id: string;
      message: string;
      reason: string;
      warningNumber: number;
      createdAt: string;
    }>;
  };
  ownedAvatars: string[];
  selectedAvatarId: string;
  starterGiftGranted: boolean;
  starterGiftVersion: number;
  dailyClaims: StoredDailyClaims;
  dailyTasks: StoredDailyTasks;
  rareBoxLastFreeAt: number | null;
  rareBoxBonusClaims: number;
  goodBoxLastFreeAt: number | null;
  goodBoxFactProgress: number; // 0..5 sesi Fact Reward
  goodBoxFactUsedIds: string[];
  goodBoxAdvCounter: number; // 0..9 pembukaan Kotak Good berjaya sejak jaminan terakhir
  legendsBoxAdvCounter: number; // 0..4 pembukaan Kotak Legends berjaya sejak jaminan terakhir
  boxHistory: BoxHistoryEntry[];
  recentFactIds: string[];
  factRewardSessions: StoredFactSession[];
  lastWheelSpinAt: number | null; // epoch ms
  bonusWheelSpins: number;
  wheelHistory: WheelHistoryEntry[];
  processedGameIds: string[];
  idempotencyKeys: string[];
  transactions: EconomyTransaction[];
  winsByTeam: {
    good: number;
    evil: number;
    neutral: number;
  };
  unlockedAchievements: Partial<Record<AchievementId, string>>;
  hasSeenIntroTutorial: boolean;
  hasSeenGuidebook: boolean;
  settings: UserSettings;
}

export interface StoredSessionToken {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoreSchema {
  version: number;
  users: StoredUser[];
  sessions: StoredSessionToken[];
}

const DEFAULT_SETTINGS: UserSettings = {
  theme: 'obsidian-crimson',
  musicEnabled: true,
  musicVolume: 45,
  sfxEnabled: true,
  sfxVolume: 75,
  displayMode: 'full',
  language: null,
};

const STORE_SCHEMA_VERSION = 5;

function getDataDir(): string {
  const configured = process.env.WEREWOLF_DATA_DIR?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), 'data');
}

function getStorePath(): string {
  const dataDir = getDataDir();
  const storePath = path.resolve(dataDir, 'werewolf-store.json');
  if (!storePath.startsWith(dataDir + path.sep)) {
    throw new Error('Laluan storan data tidak sah.');
  }
  return storePath;
}

function getBackupsDir(): string {
  const dataDir = getDataDir();
  const backupsDir = path.resolve(dataDir, 'backups');
  if (!backupsDir.startsWith(dataDir + path.sep)) {
    throw new Error('Laluan folder sandaran tidak sah.');
  }
  return backupsDir;
}

function backupStoreFile(tag: string): string | null {
  try {
    const storePath = getStorePath();
    if (!fs.existsSync(storePath)) return null;
    const backupsDir = getBackupsDir();
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }
    const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'backup';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.resolve(backupsDir, `werewolf-store-${safeTag}-${stamp}.json`);
    if (!backupPath.startsWith(backupsDir + path.sep)) return null;
    fs.copyFileSync(storePath, backupPath);
    return backupPath;
  } catch {
    return null;
  }
}

function defaultRoleCharacters(starterCards: number): Record<RoleId, RoleCharacterState> {
  const out = {} as Record<RoleId, RoleCharacterState>;
  for (const r of ALL_BASIC_ROLES) {
    out[r] = {
      level: 1,
      cards: starterCards,
      probability: BASE_ROLE_PROBABILITY,
    };
  }
  return out;
}

function defaultAdvancedRoleCharacters(options?: {
  unlockAll?: boolean;
}): Record<AdvancedRoleId, AdvancedRoleCharacterState> {
  const out = {} as Record<AdvancedRoleId, AdvancedRoleCharacterState>;
  for (const r of ALL_ADVANCED_ROLE_IDS) {
    const isFree = FREE_ADVANCED_ROLES.includes(r);
    const unlocked = Boolean(options?.unlockAll || isFree);
    out[r] = {
      unlocked,
      level: 1,
      cards: unlocked ? 1 : 0,
      probability: BASE_ROLE_PROBABILITY,
    };
  }
  return out;
}

export function getUnlockedAdvancedRoles(
  user: Pick<StoredUser, 'advancedRoleCharacters'>,
): AdvancedRoleId[] {
  return ALL_ADVANCED_ROLE_IDS.filter((r) => Boolean(user.advancedRoleCharacters?.[r]?.unlocked));
}

export function getMissingAdvancedRolesForUser(
  user: Pick<StoredUser, 'advancedRoleCharacters'>,
  selectedRoles: AdvancedRoleId[],
): AdvancedRoleId[] {
  return selectedRoles.filter((r) => !user.advancedRoleCharacters?.[r]?.unlocked);
}

function defaultRoleHistory(): RoleHistoryStats {
  const counts = {} as Record<RoleId, number>;
  for (const r of ALL_BASIC_ROLES) {
    counts[r] = 0;
  }
  return { totalEligibleGames: 0, counts };
}

function defaultModeration(): StoredUser['moderation'] {
  return {
    warnings: 0,
    banned: false,
    banReason: null,
    bannedAt: null,
    appeals: [],
    lastViolationMessage: null,
    violationLog: [],
  };
}

function emptyDailyClaims(dayKey = getServerMalaysiaDateKey()): StoredDailyClaims {
  return {
    dayKey,
    starFreeClaimed: false,
    starAdClaimed: false,
    rareBoxFreeClaimed: false,
    goodBoxFreeClaimed: false,
  };
}

function emptyDailyTasks(dayKey = getServerMalaysiaDateKey()): StoredDailyTasks {
  return {
    dayKey,
    counters: {
      LOGIN: 1,
      GAMES_PLAYED: 0,
      GAMES_WON: 0,
      FACT_COMPLETED: 0,
      WHEEL_SPUN: 0,
      BOX_OPENED: 0,
    },
    claimedIds: [],
    diamondBonusClaimed: false,
  };
}

function ensureCurrentDayTasks(user: StoredUser, nowMs = Date.now()): StoredDailyTasks {
  const todayKey = getServerMalaysiaDateKey(nowMs);
  if (!user.dailyTasks || user.dailyTasks.dayKey !== todayKey) {
    user.dailyTasks = emptyDailyTasks(todayKey);
  }
  if (!user.dailyTasks.counters) {
    user.dailyTasks.counters = {
      LOGIN: 1,
      GAMES_PLAYED: 0,
      GAMES_WON: 0,
      FACT_COMPLETED: 0,
      WHEEL_SPUN: 0,
      BOX_OPENED: 0,
    };
  }
  if ((user.dailyTasks.counters.LOGIN ?? 0) < 1) {
    user.dailyTasks.counters.LOGIN = 1;
  }
  if (!Array.isArray(user.dailyTasks.claimedIds)) {
    user.dailyTasks.claimedIds = [];
  }
  return user.dailyTasks;
}

function incrementTaskMetric(
  user: StoredUser,
  metric: DailyTaskMetric,
  delta = 1,
  nowMs = Date.now(),
): void {
  const t = ensureCurrentDayTasks(user, nowMs);
  t.counters[metric] = Math.max(0, (t.counters[metric] ?? 0) + delta);
}

function recordActiveDay(user: StoredUser, nowMs = Date.now()): void {
  const todayKey = getServerMalaysiaDateKey(nowMs);
  if (!Array.isArray(user.activeDays)) user.activeDays = [];
  if (!user.activeDays.includes(todayKey)) {
    user.activeDays.push(todayKey);
    if (user.activeDays.length > 365) {
      user.activeDays = user.activeDays.slice(-365);
    }
  }
}

function isBoxFreeReady(lastClaimAt: number | null, plan: PlanId, boxId: 'RARE' | 'GOOD', nowMs: number): boolean {
  if (lastClaimAt === null) return true;
  const resetMs = getPlanBoxResetMs(plan, boxId);
  return nowMs >= lastClaimAt + resetMs;
}

function ensureCurrentDayClaims(user: StoredUser, nowMs = Date.now()): StoredDailyClaims {
  const todayKey = getServerMalaysiaDateKey(nowMs);
  if (!user.dailyClaims || user.dailyClaims.dayKey !== todayKey) {
    user.dailyClaims = emptyDailyClaims(todayKey);
  }
  return user.dailyClaims;
}

function normalizeUserRecord(raw: Partial<StoredUser> & { id: string }): {
  user: StoredUser;
  didMigrate: boolean;
} {
  let didMigrate = false;
  const migratedRoles = defaultRoleCharacters(0);
  if (raw.roleCharacters && typeof raw.roleCharacters === 'object') {
    for (const r of ALL_BASIC_ROLES) {
      const existing = raw.roleCharacters[r];
      if (existing) {
        const lvl: RoleLevel = existing.level === 2 ? 2 : existing.level === 3 ? 3 : 1;
        const maxProb = lvl === 3 ? 50 : lvl === 2 ? 40 : 30;
        const prob =
          typeof existing.probability === 'number' && Number.isFinite(existing.probability)
            ? Math.max(BASE_ROLE_PROBABILITY, Math.min(maxProb, existing.probability))
            : BASE_ROLE_PROBABILITY;
        const cards =
          typeof existing.cards === 'number' && Number.isFinite(existing.cards)
            ? Math.max(0, Math.floor(existing.cards))
            : 0;
        migratedRoles[r] = { level: lvl, cards, probability: prob };
      }
    }
  }

  const ownedSet = new Set<string>([
    ...FREE_AVATAR_IDS,
    ...(Array.isArray(raw.ownedAvatars)
      ? raw.ownedAvatars.filter((id): id is string => typeof id === 'string')
      : []),
  ]);
  const ownedAvatars = [...ownedSet];
  const selectedAvatarId =
    typeof raw.selectedAvatarId === 'string' && ownedSet.has(raw.selectedAvatarId)
      ? raw.selectedAvatarId
      : FREE_AVATAR_IDS[0];

  const diamonds =
    typeof raw.diamonds === 'number' && Number.isFinite(raw.diamonds)
      ? Math.max(0, Math.floor(raw.diamonds))
      : 0;
  const paidDiamonds =
    typeof raw.paidDiamonds === 'number' && Number.isFinite(raw.paidDiamonds)
      ? Math.max(0, Math.min(diamonds, Math.floor(raw.paidDiamonds)))
      : 0;
  const earnedDiamonds =
    typeof raw.earnedDiamonds === 'number' && Number.isFinite(raw.earnedDiamonds)
      ? Math.max(0, Math.min(diamonds, Math.floor(raw.earnedDiamonds)))
      : Math.max(0, diamonds - paidDiamonds);

  const allAllowedThemes = new Set<string>([...FREE_THEME_IDS, ...STAR_PLAN_THEME_IDS]);
  const plan: PlanId = raw.plan === 'STAR' ? 'STAR' : 'FREE';
  const rawSettings = (raw.settings || {}) as Partial<UserSettings> & Record<string, unknown>;
  const rawTheme = typeof rawSettings.theme === 'string' && allAllowedThemes.has(rawSettings.theme)
    ? (rawSettings.theme as ThemeId)
    : 'obsidian-crimson';
  const safeTheme: ThemeId =
    STAR_PLAN_THEME_IDS.includes(rawTheme) && plan !== 'STAR' ? 'obsidian-crimson' : rawTheme;

  const settings: UserSettings = {
    theme: safeTheme,
    musicEnabled:
      typeof rawSettings.musicEnabled === 'boolean' ? rawSettings.musicEnabled : true,
    musicVolume:
      typeof rawSettings.musicVolume === 'number' && Number.isFinite(rawSettings.musicVolume)
        ? Math.max(0, Math.min(100, Math.round(rawSettings.musicVolume)))
        : 45,
    sfxEnabled: typeof rawSettings.sfxEnabled === 'boolean' ? rawSettings.sfxEnabled : true,
    sfxVolume:
      typeof rawSettings.sfxVolume === 'number' && Number.isFinite(rawSettings.sfxVolume)
        ? Math.max(0, Math.min(100, Math.round(rawSettings.sfxVolume)))
        : 75,
    displayMode: rawSettings.displayMode === 'compact' ? 'compact' : 'full',
    language:
      rawSettings.language === 'ms' || rawSettings.language === 'en'
        ? (rawSettings.language as LanguageCode)
        : null,
  };

  const transactions: EconomyTransaction[] = Array.isArray(raw.transactions)
    ? raw.transactions.slice(0, 100)
    : [];

  const directionArrow = Math.max(0, Math.floor(raw.inventory?.directionArrow ?? 0));
  const wordClue = Math.max(0, Math.floor(raw.inventory?.wordClue ?? 0));
  const stars = Math.max(0, Math.floor(raw.stars ?? 0));

  const txStarsSum = transactions.reduce(
    (sum, t) => sum + ((t?.deltas?.stars ?? 0) > 0 ? Math.floor(t.deltas.stars ?? 0) : 0),
    0,
  );
  const txDiamondsSum = transactions.reduce(
    (sum, t) => sum + ((t?.deltas?.diamonds ?? 0) > 0 ? Math.floor(t.deltas.diamonds ?? 0) : 0),
    0,
  );

  const totalStarsEarned =
    typeof raw.totalStarsEarned === 'number' && Number.isFinite(raw.totalStarsEarned)
      ? Math.max(stars, Math.floor(raw.totalStarsEarned))
      : Math.max(stars, txStarsSum);

  const totalDiamondsEarned =
    typeof raw.totalDiamondsEarned === 'number' && Number.isFinite(raw.totalDiamondsEarned)
      ? Math.max(earnedDiamonds, Math.floor(raw.totalDiamondsEarned))
      : Math.max(earnedDiamonds, txDiamondsSum);

  const todayKey = getServerMalaysiaDateKey();
  const createdKey =
    typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
      ? getServerMalaysiaDateKey(Date.parse(raw.createdAt))
      : todayKey;

  const activeDaysSet = new Set<string>(
    Array.isArray(raw.activeDays)
      ? raw.activeDays.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
      : [createdKey],
  );
  if (activeDaysSet.size === 0) activeDaysSet.add(todayKey);

  const playtimeByDay: Record<string, number> = {};
  if (raw.playtimeByDay && typeof raw.playtimeByDay === 'object') {
    for (const [k, v] of Object.entries(raw.playtimeByDay)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        playtimeByDay[k] = Math.floor(v);
      }
    }
  }

  // Akaun lama tanpa medan `planSelected` kekal terus ke menu utama (`true`)
  const planSelected = typeof raw.planSelected === 'boolean' ? raw.planSelected : true;
  if (raw.planSelected === undefined) didMigrate = true;

  // Pastikan avatar Pelan Star dibuka jika akaun sudah memiliki Pelan Star
  if (plan === 'STAR') {
    for (const aid of STAR_PLAN_AVATAR_IDS) ownedSet.add(aid);
  }
  const finalOwnedAvatars = [...ownedSet];

  // Migrasi kad Peranan Lanjutan (Guardian percuma; 5 lagi dikunci kecuali dimiliki atau Pelan Star)
  const hasRawAdv = Boolean(raw.advancedRoleCharacters && typeof raw.advancedRoleCharacters === 'object');
  if (!hasRawAdv) didMigrate = true;
  const migratedAdvancedRoles = defaultAdvancedRoleCharacters();
  for (const r of ALL_ADVANCED_ROLE_IDS) {
    const isFree = FREE_ADVANCED_ROLES.includes(r);
    const existing = hasRawAdv ? raw.advancedRoleCharacters?.[r] : undefined;
    if (existing) {
      const lvl: RoleLevel = existing.level === 2 ? 2 : existing.level === 3 ? 3 : 1;
      const maxProb = lvl === 3 ? 50 : lvl === 2 ? 40 : 30;
      const prob =
        typeof existing.probability === 'number' && Number.isFinite(existing.probability)
          ? Math.max(BASE_ROLE_PROBABILITY, Math.min(maxProb, existing.probability))
          : BASE_ROLE_PROBABILITY;
      const rawCards =
        typeof existing.cards === 'number' && Number.isFinite(existing.cards)
          ? Math.max(0, Math.floor(existing.cards))
          : 0;
      const alreadyUnlocked = Boolean(existing.unlocked) || rawCards > 0 || isFree || plan === 'STAR';
      const needsFreeSeed = isFree && !existing.unlocked && rawCards === 0 && lvl === 1;
      const needsStarSeed = plan === 'STAR' && !existing.unlocked && rawCards === 0 && lvl === 1;
      const finalCards = needsFreeSeed || needsStarSeed ? Math.max(1, rawCards) : rawCards;
      if (alreadyUnlocked !== Boolean(existing.unlocked) || finalCards !== rawCards) {
        didMigrate = true;
      }
      migratedAdvancedRoles[r] = {
        unlocked: alreadyUnlocked,
        level: lvl,
        cards: finalCards,
        probability: prob,
      };
    } else {
      const unlocked = isFree || plan === 'STAR';
      migratedAdvancedRoles[r] = {
        unlocked,
        level: 1,
        cards: unlocked ? 1 : 0,
        probability: BASE_ROLE_PROBABILITY,
      };
      didMigrate = true;
    }
  }

  if (raw.goodBoxAdvCounter === undefined || raw.legendsBoxAdvCounter === undefined) {
    didMigrate = true;
  }
  const goodBoxAdvCounter =
    typeof raw.goodBoxAdvCounter === 'number' && Number.isFinite(raw.goodBoxAdvCounter)
      ? Math.max(0, Math.min(GOOD_BOX_CONFIG.advancedRoleGuaranteeEvery - 1, Math.floor(raw.goodBoxAdvCounter)))
      : 0;
  const legendsBoxAdvCounter =
    typeof raw.legendsBoxAdvCounter === 'number' && Number.isFinite(raw.legendsBoxAdvCounter)
      ? Math.max(0, Math.min(LEGEND_BOX_CONFIG.advancedRoleGuaranteeEvery - 1, Math.floor(raw.legendsBoxAdvCounter)))
      : 0;

  const user: StoredUser = {
    id: raw.id,
    fullName: raw.fullName ?? 'Pemain',
    username: raw.username ?? 'pemain',
    usernameLower: raw.usernameLower ?? (raw.username ?? 'pemain').toLowerCase(),
    passwordHash: raw.passwordHash ?? '',
    createdAt: raw.createdAt ?? new Date().toISOString(),
    plan,
    planSelected,
    starPlanSource: raw.starPlanSource === 'PROTOTYPE' ? 'PROTOTYPE' : null,
    starPlanActivatedAt: typeof raw.starPlanActivatedAt === 'string' ? raw.starPlanActivatedAt : null,
    starPlanGrantClaimed: Boolean(raw.starPlanGrantClaimed),
    totalGames: Math.max(0, Math.floor(raw.totalGames ?? 0)),
    wins: Math.max(0, Math.floor(raw.wins ?? 0)),
    losses: Math.max(0, Math.floor(raw.losses ?? 0)),
    stars,
    totalStarsEarned,
    diamonds,
    earnedDiamonds,
    totalDiamondsEarned,
    paidDiamonds,
    adsTickets: Math.max(0, Math.floor(raw.adsTickets ?? 0)),
    totalPlaytimeSeconds:
      typeof raw.totalPlaytimeSeconds === 'number' && Number.isFinite(raw.totalPlaytimeSeconds)
        ? Math.max(0, Math.floor(raw.totalPlaytimeSeconds))
        : 0,
    activeDays: [...activeDaysSet].sort().slice(-365),
    playtimeByDay,
    lastHeartbeatAtMs: null,
    inventory: {
      directionArrow,
      wordClue,
    },
    roleCharacters: migratedRoles,
    advancedRoleCharacters: migratedAdvancedRoles,
    roleHistory: (() => {
      const rh = defaultRoleHistory();
      if (raw.roleHistory && typeof raw.roleHistory === 'object') {
        rh.totalEligibleGames = Math.max(0, Math.floor(raw.roleHistory.totalEligibleGames ?? 0));
        for (const r of ALL_BASIC_ROLES) {
          rh.counts[r] = Math.max(0, Math.floor(raw.roleHistory.counts?.[r] ?? 0));
        }
      }
      return rh;
    })(),
    moderation: (() => {
      const m = raw.moderation;
      if (!m || typeof m !== 'object') return defaultModeration();
      const appeals: ModerationAppealItem[] = Array.isArray(m.appeals)
        ? m.appeals
            .filter(
              (a): a is ModerationAppealItem =>
                Boolean(a) && typeof a.id === 'string' && typeof a.reason === 'string',
            )
            .slice(-10)
        : [];
      const violationLog = Array.isArray(m.violationLog)
        ? m.violationLog
            .filter(
              (v) =>
                Boolean(v) && typeof v.id === 'string' && typeof v.message === 'string',
            )
            .slice(-20)
        : [];
      return {
        warnings: Math.max(0, Math.min(3, Math.floor(m.warnings ?? 0))),
        banned: Boolean(m.banned),
        banReason: typeof m.banReason === 'string' ? m.banReason : null,
        bannedAt: typeof m.bannedAt === 'string' ? m.bannedAt : null,
        appeals,
        lastViolationMessage:
          typeof m.lastViolationMessage === 'string' ? m.lastViolationMessage : null,
        violationLog,
      };
    })(),
    ownedAvatars: finalOwnedAvatars,
    selectedAvatarId: ownedSet.has(selectedAvatarId) ? selectedAvatarId : FREE_AVATAR_IDS[0],
    starterGiftGranted: Boolean(raw.starterGiftGranted),
    starterGiftVersion:
      typeof raw.starterGiftVersion === 'number' && Number.isFinite(raw.starterGiftVersion)
        ? Math.max(0, Math.floor(raw.starterGiftVersion))
        : 0,
    dailyClaims:
      raw.dailyClaims && typeof raw.dailyClaims.dayKey === 'string'
        ? {
            dayKey: raw.dailyClaims.dayKey,
            starFreeClaimed: Boolean(raw.dailyClaims.starFreeClaimed),
            starAdClaimed: Boolean(raw.dailyClaims.starAdClaimed),
            rareBoxFreeClaimed: Boolean(raw.dailyClaims.rareBoxFreeClaimed),
            goodBoxFreeClaimed: Boolean(raw.dailyClaims.goodBoxFreeClaimed),
          }
        : emptyDailyClaims(),
    dailyTasks:
      raw.dailyTasks && typeof raw.dailyTasks.dayKey === 'string'
        ? {
            dayKey: raw.dailyTasks.dayKey,
            counters: {
              LOGIN: Math.max(1, Math.floor(raw.dailyTasks.counters?.LOGIN ?? 1)),
              GAMES_PLAYED: Math.max(0, Math.floor(raw.dailyTasks.counters?.GAMES_PLAYED ?? 0)),
              GAMES_WON: Math.max(0, Math.floor(raw.dailyTasks.counters?.GAMES_WON ?? 0)),
              FACT_COMPLETED: Math.max(0, Math.floor(raw.dailyTasks.counters?.FACT_COMPLETED ?? 0)),
              WHEEL_SPUN: Math.max(0, Math.floor(raw.dailyTasks.counters?.WHEEL_SPUN ?? 0)),
              BOX_OPENED: Math.max(0, Math.floor(raw.dailyTasks.counters?.BOX_OPENED ?? 0)),
            },
            claimedIds: Array.isArray(raw.dailyTasks.claimedIds)
              ? raw.dailyTasks.claimedIds.filter((s): s is string => typeof s === 'string')
              : [],
            diamondBonusClaimed: Boolean(raw.dailyTasks.diamondBonusClaimed),
          }
        : emptyDailyTasks(todayKey),
    rareBoxLastFreeAt:
      typeof raw.rareBoxLastFreeAt === 'number' && Number.isFinite(raw.rareBoxLastFreeAt)
        ? raw.rareBoxLastFreeAt
        : null,
    rareBoxBonusClaims:
      typeof raw.rareBoxBonusClaims === 'number' && Number.isFinite(raw.rareBoxBonusClaims)
        ? Math.max(0, Math.floor(raw.rareBoxBonusClaims))
        : 0,
    goodBoxLastFreeAt:
      typeof raw.goodBoxLastFreeAt === 'number' && Number.isFinite(raw.goodBoxLastFreeAt)
        ? raw.goodBoxLastFreeAt
        : null,
    goodBoxFactProgress:
      typeof raw.goodBoxFactProgress === 'number' && Number.isFinite(raw.goodBoxFactProgress)
        ? Math.max(0, Math.min(GOOD_BOX_FACT_SESSIONS_REQUIRED, Math.floor(raw.goodBoxFactProgress)))
        : 0,
    goodBoxFactUsedIds: Array.isArray(raw.goodBoxFactUsedIds)
      ? raw.goodBoxFactUsedIds.filter((s): s is string => typeof s === 'string').slice(-10)
      : [],
    goodBoxAdvCounter,
    legendsBoxAdvCounter,
    boxHistory: Array.isArray(raw.boxHistory) ? raw.boxHistory.slice(0, 30) : [],
    recentFactIds: Array.isArray(raw.recentFactIds)
      ? raw.recentFactIds.filter((s): s is string => typeof s === 'string').slice(-12)
      : [],
    factRewardSessions: Array.isArray(raw.factRewardSessions)
      ? raw.factRewardSessions
          .filter(
            (s): s is StoredFactSession =>
              Boolean(s) && typeof s.id === 'string' && typeof s.factId === 'string',
          )
          .slice(-40)
      : [],
    lastWheelSpinAt:
      typeof raw.lastWheelSpinAt === 'number' && Number.isFinite(raw.lastWheelSpinAt)
        ? raw.lastWheelSpinAt
        : null,
    bonusWheelSpins:
      typeof raw.bonusWheelSpins === 'number' && Number.isFinite(raw.bonusWheelSpins)
        ? Math.max(0, Math.floor(raw.bonusWheelSpins))
        : 0,
    wheelHistory: Array.isArray(raw.wheelHistory) ? raw.wheelHistory.slice(0, 30) : [],
    processedGameIds: Array.isArray(raw.processedGameIds) ? raw.processedGameIds.slice(-200) : [],
    idempotencyKeys: Array.isArray(raw.idempotencyKeys) ? raw.idempotencyKeys.slice(-200) : [],
    transactions,
    winsByTeam: {
      good: Math.max(0, Math.floor(raw.winsByTeam?.good ?? 0)),
      evil: Math.max(0, Math.floor(raw.winsByTeam?.evil ?? 0)),
      neutral: Math.max(0, Math.floor(raw.winsByTeam?.neutral ?? 0)),
    },
    unlockedAchievements: raw.unlockedAchievements ?? {},
    hasSeenIntroTutorial: Boolean(raw.hasSeenIntroTutorial),
    hasSeenGuidebook: Boolean(raw.hasSeenGuidebook),
    settings,
  };

  // Migrasi hadiah permulaan sekali sahaja (tambahan sahaja, tidak pernah memadam data lama)
  const hasStarterTx = user.transactions.some((tx) => tx.type === 'STARTER_GIFT');
  const totalRoleCards = ALL_BASIC_ROLES.reduce((sum, r) => sum + user.roleCharacters[r].cards, 0);
  const hasUsedStarterItems = user.transactions.some((tx) =>
    [
      'POWERUP_USE',
      'ROLE_LEVEL_UPGRADE',
      'BOX_GOOD_FREE',
      'BOX_GOOD_DIAMOND',
      'BOX_GOOD_TICKET',
      'BOX_GOOD_FACT',
    ].includes(tx.type),
  );
  const hasVersionedGrant = user.starterGiftVersion >= STARTER_GIFT_VERSION;
  const legacyMissingAllStarter =
    raw.starterGiftGranted === undefined ||
    (!hasStarterTx &&
      !hasVersionedGrant &&
      user.inventory.directionArrow === 0 &&
      user.inventory.wordClue === 0 &&
      totalRoleCards === 0 &&
      !hasUsedStarterItems);

  if (!hasStarterTx && !hasVersionedGrant && legacyMissingAllStarter) {
    user.stars += STARTER_GIFT.stars;
    user.totalStarsEarned += STARTER_GIFT.stars;
    user.inventory.directionArrow += STARTER_GIFT.directionArrow;
    user.inventory.wordClue += STARTER_GIFT.wordClue;
    for (const r of ALL_BASIC_ROLES) {
      user.roleCharacters[r].cards += STARTER_GIFT.roleCardsEach;
    }
    user.starterGiftGranted = true;
    user.starterGiftVersion = STARTER_GIFT_VERSION;
    logTx(
      user,
      'STARTER_GIFT',
      'Hadiah permulaan pemain: +10 Star, +2 Direction Arrow, +2 Word Clue, dan 6 kad Basic Role.',
      { stars: STARTER_GIFT.stars, diamonds: 0, adsTickets: 0 },
    );
    didMigrate = true;
  } else if (
    (hasStarterTx || (raw.starterGiftGranted === true && !legacyMissingAllStarter)) &&
    user.starterGiftVersion < STARTER_GIFT_VERSION
  ) {
    user.starterGiftGranted = true;
    user.starterGiftVersion = STARTER_GIFT_VERSION;
    didMigrate = true;
  }

  return { user, didMigrate };
}

function emptyStore(): StoreSchema {
  return { version: STORE_SCHEMA_VERSION, users: [], sessions: [] };
}

let memoryStore: StoreSchema | null = null;
let loadedStorePath: string | null = null;

/**
 * Kosongkan cache memori pelayan (untuk ujian mula semula/migrasi).
 * Tidak memadam data cakera.
 */
export function resetStoreCacheForTest(): void {
  memoryStore = null;
  loadedStorePath = null;
}

function ensureStoreLoaded(): StoreSchema {
  const dataDir = getDataDir();
  const storePath = getStorePath();
  if (memoryStore && loadedStorePath === storePath) return memoryStore;
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(storePath)) {
    memoryStore = emptyStore();
    loadedStorePath = storePath;
    persistStore();
    return memoryStore;
  }
  let parsed: StoreSchema;
  try {
    const raw = fs.readFileSync(storePath, 'utf-8');
    parsed = JSON.parse(raw) as StoreSchema;
  } catch (err) {
    const backup = backupStoreFile('corrupt');
    console.error(
      `[store] Ralat membaca fail storan akaun (${storePath}). Sandaran disimpan di: ${backup ?? 'gagal'}.`,
      err,
    );
    throw new Error('Fail storan akaun tidak dapat dibaca. Data asal telah disandarkan dan tidak ditimpa.');
  }

  if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.sessions)) {
    const backup = backupStoreFile('invalid-schema');
    console.error(
      `[store] Skema storan tidak sah (${storePath}). Sandaran disimpan di: ${backup ?? 'gagal'}.`,
    );
    throw new Error('Skema fail storan akaun tidak sah. Data asal telah disandarkan dan tidak ditimpa.');
  }

  const prevVersion = typeof parsed.version === 'number' ? parsed.version : 1;
  const now = Date.now();
  let anyMigrated = false;
  const normalizedUsers = parsed.users.map((u) => {
    const res = normalizeUserRecord(u);
    if (res.didMigrate) anyMigrated = true;
    return res.user;
  });
  const validSessions = parsed.sessions.filter((s) => Date.parse(s.expiresAt) > now);
  const needsPersist = anyMigrated || prevVersion < STORE_SCHEMA_VERSION;
  if (needsPersist && prevVersion < STORE_SCHEMA_VERSION) {
    backupStoreFile(`pre-v${prevVersion}`);
  }
  memoryStore = { version: STORE_SCHEMA_VERSION, users: normalizedUsers, sessions: validSessions };
  loadedStorePath = storePath;
  if (needsPersist) {
    persistStore();
  }
  return memoryStore;
}

function persistStore(): void {
  const dataDir = getDataDir();
  const storePath = getStorePath();
  if (!memoryStore) return;
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const tmpPath = path.resolve(dataDir, `werewolf-store.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(dataDir + path.sep)) {
    throw new Error('Laluan fail sementara tidak sah.');
  }
  const payload = JSON.stringify(memoryStore, null, 2);
  const fd = fs.openSync(tmpPath, 'w', 0o600);
  try {
    fs.writeFileSync(fd, payload, 'utf-8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, storePath);
}

function logTx(
  user: StoredUser,
  type: EconomyTransaction['type'],
  description: string,
  deltas: EconomyTransaction['deltas'],
): void {
  user.transactions.unshift({
    id: crypto.randomUUID(),
    type,
    description,
    deltas,
    createdAt: new Date().toISOString(),
  });
  if (user.transactions.length > 100) {
    user.transactions = user.transactions.slice(0, 100);
  }
}

function checkAndRecordIdempotency(user: StoredUser, key?: string): boolean {
  if (!key || typeof key !== 'string') return true;
  const clean = key.trim().slice(0, 120);
  if (!clean) return true;
  if (user.idempotencyKeys.includes(clean)) return false;
  user.idempotencyKeys.push(clean);
  if (user.idempotencyKeys.length > 200) {
    user.idempotencyKeys = user.idempotencyKeys.slice(-200);
  }
  return true;
}

function addStars(user: StoredUser, amount: number): void {
  const clean = Math.max(0, Math.floor(amount));
  user.stars += clean;
  user.totalStarsEarned = (user.totalStarsEarned ?? 0) + clean;
}

function addEarnedDiamonds(user: StoredUser, amount: number): void {
  const clean = Math.max(0, Math.floor(amount));
  user.diamonds += clean;
  user.earnedDiamonds += clean;
  user.totalDiamondsEarned = (user.totalDiamondsEarned ?? 0) + clean;
}

function deductTotalDiamonds(user: StoredUser, amount: number): boolean {
  const clean = Math.max(0, Math.floor(amount));
  if (user.diamonds < clean) return false;
  user.diamonds -= clean;
  const fromEarned = Math.min(user.earnedDiamonds, clean);
  user.earnedDiamonds -= fromEarned;
  const remaining = clean - fromEarned;
  if (remaining > 0) {
    user.paidDiamonds = Math.max(0, user.paidDiamonds - remaining);
  }
  return true;
}

function recordWheelHistory(
  user: StoredUser,
  entry: Omit<WheelHistoryEntry, 'id' | 'createdAt'>,
): void {
  if (!Array.isArray(user.wheelHistory)) user.wheelHistory = [];
  user.wheelHistory.unshift({
    id: crypto.randomUUID(),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (user.wheelHistory.length > 30) {
    user.wheelHistory = user.wheelHistory.slice(0, 30);
  }
}

function recordBoxHistory(
  user: StoredUser,
  entry: Omit<BoxHistoryEntry, 'id' | 'createdAt'>,
): void {
  if (!Array.isArray(user.boxHistory)) user.boxHistory = [];
  user.boxHistory.unshift({
    id: crypto.randomUUID(),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (user.boxHistory.length > 30) {
    user.boxHistory = user.boxHistory.slice(0, 30);
  }
}

// Secure password hashing using Node crypto.scrypt with random 16-byte salt
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function computeAchievements(user: StoredUser): AchievementProgress[] {
  return ACHIEVEMENT_DEFS.map((def) => {
    let progress = 0;
    if (def.id === 'guardian_of_the_village') {
      progress = Math.min(user.winsByTeam.good, def.target);
    } else if (def.id === 'the_perfect_trick') {
      progress = Math.min(user.winsByTeam.neutral, def.target);
    } else if (def.id === 'night_hunter') {
      progress = Math.min(user.winsByTeam.evil, def.target);
    }
    const unlockedAt = user.unlockedAchievements[def.id] ?? null;
    const unlocked = Boolean(unlockedAt) || progress >= def.target;
    return {
      id: def.id,
      name: def.name,
      description: def.description,
      target: def.target,
      progress,
      unlocked,
      unlockedAt,
    };
  });
}

function buildDailyTasksView(user: StoredUser, nowMs = Date.now()): DailyTasksState {
  const t = ensureCurrentDayTasks(user, nowMs);
  const mapList = (defs: typeof DAILY_STAR_TASKS): TaskProgressItem[] =>
    defs.map((def) => {
      const progress = Math.min(def.target, t.counters[def.metric] ?? 0);
      const completed = progress >= def.target;
      const claimed = t.claimedIds.includes(def.id);
      return {
        id: def.id,
        group: def.group,
        title: def.title,
        description: def.description,
        target: def.target,
        progress,
        completed,
        claimed,
        rewardStars: def.rewardStars,
        rewardDiamonds: def.rewardDiamonds,
      };
    });
  const starTasks = mapList(DAILY_STAR_TASKS);
  const diamondTasks = mapList(DAILY_DIAMOND_TASKS);
  const diamondAllCompleted = diamondTasks.every((task) => task.completed);
  return {
    dayKey: t.dayKey,
    nextResetAt: getNextMalaysiaMidnightMs(nowMs),
    starTasks,
    diamondTasks,
    diamondAllCompleted,
    diamondBonusTicketClaimed: Boolean(t.diamondBonusClaimed),
  };
}

function buildDailyClaimsView(user: StoredUser, nowMs = Date.now()): DailyClaimsState {
  const c = ensureCurrentDayClaims(user, nowMs);
  const rareResetMs = getPlanBoxResetMs(user.plan, 'RARE');
  const goodResetMs = getPlanBoxResetMs(user.plan, 'GOOD');
  const rareReady = isBoxFreeReady(user.rareBoxLastFreeAt, user.plan, 'RARE', nowMs);
  const goodReady = isBoxFreeReady(user.goodBoxLastFreeAt, user.plan, 'GOOD', nowMs);
  return {
    dayKey: c.dayKey,
    starFreeClaimed: c.starFreeClaimed,
    starAdClaimed: c.starAdClaimed,
    rareBoxFreeClaimed: !rareReady,
    rareBoxNextFreeAt: rareReady || user.rareBoxLastFreeAt === null ? null : user.rareBoxLastFreeAt + rareResetMs,
    rareBoxBonusClaims: user.rareBoxBonusClaims ?? 0,
    goodBoxFreeClaimed: !goodReady,
    goodBoxNextFreeAt: goodReady || user.goodBoxLastFreeAt === null ? null : user.goodBoxLastFreeAt + goodResetMs,
    goodBoxFactProgress: user.goodBoxFactProgress,
    goodBoxFactRequired: GOOD_BOX_FACT_SESSIONS_REQUIRED,
    goodBoxAdvCounter: user.goodBoxAdvCounter ?? 0,
    goodBoxAdvGuaranteeEvery: GOOD_BOX_CONFIG.advancedRoleGuaranteeEvery,
    legendsBoxAdvCounter: user.legendsBoxAdvCounter ?? 0,
    legendsBoxAdvGuaranteeEvery: LEGEND_BOX_CONFIG.advancedRoleGuaranteeEvery,
    nextDailyResetAt: getNextMalaysiaMidnightMs(nowMs),
    boxHistory: Array.isArray(user.boxHistory) ? user.boxHistory.slice(0, 12) : [],
    serverNow: nowMs,
  };
}

function buildWheelStatusView(user: StoredUser, nowMs = Date.now()): LuckyWheelStatus {
  const last = user.lastWheelSpinAt;
  const next = last !== null ? last + LUCKY_WHEEL_COOLDOWN_MS : null;
  const canSpin = next === null || nowMs >= next;
  return {
    canSpin,
    bonusSpins: user.bonusWheelSpins ?? 0,
    lastSpinAt: last,
    nextSpinAt: canSpin ? null : next,
    serverNow: nowMs,
    history: Array.isArray(user.wheelHistory) ? user.wheelHistory.slice(0, 12) : [],
  };
}

function buildNotifications(
  dailyClaims: DailyClaimsState,
  wheel: LuckyWheelStatus,
  tasks: DailyTasksState,
): NotificationDots {
  const luckyWheel = wheel.canSpin || wheel.bonusSpins > 0;
  const rareBox = !dailyClaims.rareBoxFreeClaimed || dailyClaims.rareBoxBonusClaims > 0;
  const goodBox =
    !dailyClaims.goodBoxFreeClaimed ||
    dailyClaims.goodBoxFactProgress >= dailyClaims.goodBoxFactRequired;
  const hasClaimableTask =
    tasks.starTasks.some((t) => t.completed && !t.claimed) ||
    tasks.diamondTasks.some((t) => t.completed && !t.claimed) ||
    (tasks.diamondAllCompleted && !tasks.diamondBonusTicketClaimed);
  return {
    luckyWheel,
    rareBox,
    goodBox,
    boxes: rareBox || goodBox,
    tasks: hasClaimableTask,
  };
}

export function toPublicProfile(user: StoredUser): PublicUserProfile {
  const nowMs = Date.now();
  const dailyClaims = buildDailyClaimsView(user, nowMs);
  const luckyWheel = buildWheelStatusView(user, nowMs);
  const tasks = buildDailyTasksView(user, nowMs);
  const notifications = buildNotifications(dailyClaims, luckyWheel, tasks);

  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    createdAt: user.createdAt,
    plan: user.plan,
    planSelected: user.planSelected,
    starPlanSource: user.starPlanSource,
    starPlanActivatedAt: user.starPlanActivatedAt,
    starPlanGrantClaimed: user.starPlanGrantClaimed,
    totalGames: user.totalGames,
    wins: user.wins,
    losses: user.losses,
    stars: user.stars,
    totalStarsEarned: user.totalStarsEarned,
    diamonds: user.diamonds,
    earnedDiamonds: user.earnedDiamonds,
    totalDiamondsEarned: user.totalDiamondsEarned,
    adsTickets: user.adsTickets,
    totalPlaytimeSeconds: user.totalPlaytimeSeconds,
    activeDays: [...(user.activeDays ?? [])],
    playtimeByDay: { ...(user.playtimeByDay ?? {}) },
    inventory: { ...user.inventory },
    roleCharacters: ALL_BASIC_ROLES.reduce((acc, r) => {
      acc[r] = { ...user.roleCharacters[r] };
      return acc;
    }, {} as Record<RoleId, RoleCharacterState>),
    advancedRoleCharacters: ALL_ADVANCED_ROLE_IDS.reduce((acc, r) => {
      acc[r] = { ...user.advancedRoleCharacters[r] };
      return acc;
    }, {} as Record<AdvancedRoleId, AdvancedRoleCharacterState>),
    unlockedAdvancedRoles: getUnlockedAdvancedRoles(user),
    goodBoxAdvCounter: user.goodBoxAdvCounter ?? 0,
    legendsBoxAdvCounter: user.legendsBoxAdvCounter ?? 0,
    roleHistory: {
      totalEligibleGames: user.roleHistory.totalEligibleGames,
      counts: ALL_BASIC_ROLES.reduce((acc, r) => {
        acc[r] = user.roleHistory.counts[r] ?? 0;
        return acc;
      }, {} as Record<RoleId, number>),
    },
    moderation: {
      warnings: user.moderation.warnings,
      banned: user.moderation.banned,
      banReason: user.moderation.banReason,
      bannedAt: user.moderation.bannedAt,
      appeals: [...user.moderation.appeals],
    },
    ownedAvatars: [...user.ownedAvatars],
    selectedAvatarId: user.selectedAvatarId,
    starterGiftGranted: user.starterGiftGranted,
    starterGiftVersion: user.starterGiftVersion,
    dailyClaims,
    luckyWheel,
    tasks,
    notifications,
    recentTransactions: user.transactions.slice(0, 20),
    winsByTeam: { ...user.winsByTeam },
    achievements: computeAchievements(user),
    hasSeenIntroTutorial: user.hasSeenIntroTutorial,
    hasSeenGuidebook: user.hasSeenGuidebook,
    settings: { ...DEFAULT_SETTINGS, ...user.settings },
  };
}

export function createUser(fullName: string, username: string, password: string): StoredUser {
  const store = ensureStoreLoaded();
  const cleanName = fullName.trim();
  const cleanUsername = username.trim();
  const usernameLower = cleanUsername.toLowerCase();

  if (store.users.some((u) => u.usernameLower === usernameLower)) {
    throw new Error('USERNAME_EXISTS');
  }

  const nowMs = Date.now();
  const todayKey = getServerMalaysiaDateKey(nowMs);

  // Akaun baharu menerima hadiah permulaan sekali & memilih pelan selepas skrin pemuatan
  const user: StoredUser = {
    id: crypto.randomUUID(),
    fullName: cleanName,
    username: cleanUsername,
    usernameLower,
    passwordHash: hashPassword(password),
    createdAt: new Date(nowMs).toISOString(),
    plan: 'FREE',
    planSelected: false,
    starPlanSource: null,
    starPlanActivatedAt: null,
    starPlanGrantClaimed: false,
    totalGames: 0,
    wins: 0,
    losses: 0,
    stars: STARTER_GIFT.stars,
    totalStarsEarned: STARTER_GIFT.stars,
    diamonds: STARTER_GIFT.diamonds,
    earnedDiamonds: STARTER_GIFT.diamonds,
    totalDiamondsEarned: STARTER_GIFT.diamonds,
    paidDiamonds: 0,
    adsTickets: STARTER_GIFT.adsTickets,
    totalPlaytimeSeconds: 0,
    activeDays: [todayKey],
    playtimeByDay: { [todayKey]: 0 },
    lastHeartbeatAtMs: nowMs,
    inventory: {
      directionArrow: STARTER_GIFT.directionArrow,
      wordClue: STARTER_GIFT.wordClue,
    },
    roleCharacters: defaultRoleCharacters(STARTER_GIFT.roleCardsEach),
    advancedRoleCharacters: defaultAdvancedRoleCharacters(),
    roleHistory: defaultRoleHistory(),
    moderation: defaultModeration(),
    ownedAvatars: [...FREE_AVATAR_IDS],
    selectedAvatarId: FREE_AVATAR_IDS[0],
    starterGiftGranted: true,
    starterGiftVersion: STARTER_GIFT_VERSION,
    dailyClaims: emptyDailyClaims(todayKey),
    dailyTasks: emptyDailyTasks(todayKey),
    rareBoxLastFreeAt: null,
    rareBoxBonusClaims: 0,
    goodBoxLastFreeAt: null,
    goodBoxFactProgress: 0,
    goodBoxFactUsedIds: [],
    goodBoxAdvCounter: 0,
    legendsBoxAdvCounter: 0,
    boxHistory: [],
    recentFactIds: [],
    factRewardSessions: [],
    lastWheelSpinAt: null,
    bonusWheelSpins: 0,
    wheelHistory: [],
    processedGameIds: [],
    idempotencyKeys: [],
    transactions: [],
    winsByTeam: { good: 0, evil: 0, neutral: 0 },
    unlockedAchievements: {},
    hasSeenIntroTutorial: false,
    hasSeenGuidebook: false,
    settings: { ...DEFAULT_SETTINGS },
  };

  logTx(
    user,
    'STARTER_GIFT',
    'Hadiah pemain baharu: 10 Star, 2 Direction Arrow, 2 Word Clue, dan 6 kad Basic Role.',
    { stars: STARTER_GIFT.stars, diamonds: 0, adsTickets: 0 },
  );

  store.users.push(user);
  persistStore();
  return user;
}

export function authenticateUser(username: string, password: string): StoredUser | null {
  const store = ensureStoreLoaded();
  const usernameLower = username.trim().toLowerCase();
  const user = store.users.find((u) => u.usernameLower === usernameLower);
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return user;
}

export function findUserById(userId: string): StoredUser | null {
  const store = ensureStoreLoaded();
  return store.users.find((u) => u.id === userId) ?? null;
}

export function createSessionToken(userId: string): string {
  const store = ensureStoreLoaded();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7);
  store.sessions.push({
    tokenHash: hashToken(rawToken),
    userId,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  });
  const userSessions = store.sessions.filter((s) => s.userId === userId);
  if (userSessions.length > 5) {
    const oldest = userSessions.slice(0, userSessions.length - 5);
    const oldestHashes = new Set(oldest.map((o) => o.tokenHash));
    store.sessions = store.sessions.filter((s) => !oldestHashes.has(s.tokenHash));
  }
  persistStore();
  return rawToken;
}

export function getUserByToken(rawToken: string): StoredUser | null {
  const store = ensureStoreLoaded();
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const session = store.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (Date.parse(session.expiresAt) <= now) {
    store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
    persistStore();
    return null;
  }
  return store.users.find((u) => u.id === session.userId) ?? null;
}

export function revokeSessionToken(rawToken: string): void {
  const store = ensureStoreLoaded();
  const tokenHash = hashToken(rawToken);
  store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
  persistStore();
}

export function updateUserSettings(userId: string, partial: Partial<UserSettings>): {
  ok: true;
  user: StoredUser;
} | {
  ok: false;
  status: number;
  error: string;
} {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const allowedDisplay = new Set(['full', 'compact']);

  if (partial.theme) {
    if (STAR_PLAN_THEME_IDS.includes(partial.theme) && user.plan !== 'STAR') {
      return {
        ok: false,
        status: 403,
        error: 'Tema eksklusif ini hanya tersedia untuk pemilik Pelan Star.',
      };
    }
    if (FREE_THEME_IDS.includes(partial.theme) || (STAR_PLAN_THEME_IDS.includes(partial.theme) && user.plan === 'STAR')) {
      user.settings.theme = partial.theme;
    }
  }
  if (typeof partial.musicEnabled === 'boolean') {
    user.settings.musicEnabled = partial.musicEnabled;
  }
  if (typeof partial.musicVolume === 'number' && Number.isFinite(partial.musicVolume)) {
    user.settings.musicVolume = Math.max(0, Math.min(100, Math.round(partial.musicVolume)));
  }
  if (typeof partial.sfxEnabled === 'boolean') {
    user.settings.sfxEnabled = partial.sfxEnabled;
  }
  if (typeof partial.sfxVolume === 'number' && Number.isFinite(partial.sfxVolume)) {
    user.settings.sfxVolume = Math.max(0, Math.min(100, Math.round(partial.sfxVolume)));
  }
  if (partial.displayMode && allowedDisplay.has(partial.displayMode)) {
    user.settings.displayMode = partial.displayMode;
  }
  if (partial.language === 'ms' || partial.language === 'en') {
    user.settings.language = partial.language;
  }

  persistStore();
  return { ok: true, user };
}

// --- MASA PENGGUNAAN & HARI AKTIF (HEARTBEAT PELAYAN) ---
export function recordUserHeartbeat(userId: string): StoredUser | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  const nowMs = Date.now();
  const todayKey = getServerMalaysiaDateKey(nowMs);
  recordActiveDay(user, nowMs);
  ensureCurrentDayTasks(user, nowMs);

  const prevMs = user.lastHeartbeatAtMs;
  if (typeof prevMs === 'number' && Number.isFinite(prevMs) && nowMs > prevMs) {
    const elapsedSec = Math.floor((nowMs - prevMs) / 1000);
    // Had maksimum 60 saat setiap degupan jantung; abaikan jurang > 180s (tab tidak aktif)
    if (elapsedSec > 0 && elapsedSec <= 180) {
      const creditSec = Math.min(60, elapsedSec);
      user.totalPlaytimeSeconds = (user.totalPlaytimeSeconds ?? 0) + creditSec;
      if (!user.playtimeByDay) user.playtimeByDay = {};
      user.playtimeByDay[todayKey] = (user.playtimeByDay[todayKey] ?? 0) + creditSec;
    }
  }
  user.lastHeartbeatAtMs = nowMs;
  persistStore();
  return user;
}

// --- PELAN STAR (MOD AKSES PROTOTAIP DENGAN RAHSIA PELAYAN) ---
const starCodeAttempts = new Map<string, { count: number; lockedUntil: number }>();

export function getStarPlanPrototypeStatus(): {
  prototypeConfigured: boolean;
  priceLabel: string;
  benefits: typeof STAR_PLAN_BENEFITS;
} {
  const secret = process.env.STAR_PLAN_PROTOTYPE_CODE?.trim() ?? '';
  return {
    prototypeConfigured: secret.length > 0,
    priceLabel: 'RM10 sekali bayar',
    benefits: STAR_PLAN_BENEFITS,
  };
}

export function selectFreePlan(userId: string): StoredUser | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  user.planSelected = true;
  persistStore();
  return user;
}

function timingSafeStringMatch(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function activateStarPlanPrototype(
  userId: string,
  submittedCode: string,
): { ok: true; user: StoredUser; alreadyActive: boolean; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  if (user.plan === 'STAR') {
    user.planSelected = true;
    persistStore();
    return {
      ok: true,
      user,
      alreadyActive: true,
      message: 'Pelan Star sudah aktif pada akaun anda secara kekal.',
    };
  }

  const secret = process.env.STAR_PLAN_PROTOTYPE_CODE?.trim() ?? '';
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error:
        'Kod akses prototaip belum ditetapkan pada pelayan. Sila tetapkan pemboleh ubah rahsia STAR_PLAN_PROTOTYPE_CODE dalam panel Secrets.',
    };
  }

  const nowMs = Date.now();
  const tracker = starCodeAttempts.get(userId);
  if (tracker && tracker.lockedUntil > nowMs) {
    const secs = Math.ceil((tracker.lockedUntil - nowMs) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Terlalu banyak percubaan gagal. Sila cuba lagi dalam ${secs} saat.`,
    };
  }

  const cleanInput = typeof submittedCode === 'string' ? submittedCode.trim() : '';
  if (!cleanInput || !timingSafeStringMatch(cleanInput, secret)) {
    const nextCount = (tracker && tracker.lockedUntil <= nowMs ? tracker.count : 0) + 1;
    const lockedUntil = nextCount >= 5 ? nowMs + 60_000 : 0;
    starCodeAttempts.set(userId, { count: nextCount >= 5 ? 0 : nextCount, lockedUntil });
    return {
      ok: false,
      status: 403,
      error:
        lockedUntil > 0
          ? 'Kod akses tidak sah sebanyak 5 kali. Sila tunggu 60 saat sebelum mencuba semula.'
          : 'Kod akses tidak sah. Sila semak semula kod prototaip anda.',
    };
  }

  starCodeAttempts.delete(userId);
  user.plan = 'STAR';
  user.planSelected = true;
  user.starPlanSource = 'PROTOTYPE';
  user.starPlanActivatedAt = new Date(nowMs).toISOString();

  // Beri semua manfaat Pelan Star TEPAT SEKALI bagi setiap akaun
  if (!user.starPlanGrantClaimed) {
    addStars(user, STAR_PLAN_BENEFITS.stars);
    addEarnedDiamonds(user, STAR_PLAN_BENEFITS.diamonds);
    user.adsTickets += STAR_PLAN_BENEFITS.adsTickets;
    user.bonusWheelSpins = (user.bonusWheelSpins ?? 0) + STAR_PLAN_BENEFITS.luckyWheelSpins;
    user.inventory.directionArrow = (user.inventory.directionArrow ?? 0) + STAR_PLAN_BENEFITS.directionArrow;
    user.inventory.wordClue = (user.inventory.wordClue ?? 0) + STAR_PLAN_BENEFITS.wordClue;
    for (const r of ALL_BASIC_ROLES) {
      user.roleCharacters[r].cards += STAR_PLAN_BENEFITS.roleCardsEach;
    }
    // Pelan Star: buka kunci semua 6 Advanced Role dengan tepat 1 salinan setiap satu
    // (tiada kad pendua naik taraf tambahan & tiada naik taraf tahap/kebarangkalian percuma)
    for (const r of ALL_ADVANCED_ROLE_IDS) {
      const adv = user.advancedRoleCharacters[r];
      if (!adv.unlocked) {
        adv.unlocked = true;
        adv.cards = Math.max(STAR_PLAN_BENEFITS.advancedRoleCardsEach, adv.cards);
      } else if (adv.level === 1 && adv.cards < STAR_PLAN_BENEFITS.advancedRoleCardsEach) {
        adv.cards = STAR_PLAN_BENEFITS.advancedRoleCardsEach;
      }
    }
    user.rareBoxBonusClaims = (user.rareBoxBonusClaims ?? 0) + STAR_PLAN_BENEFITS.rareBoxClaims;
    for (const aid of STAR_PLAN_AVATAR_IDS) {
      if (!user.ownedAvatars.includes(aid)) {
        user.ownedAvatars.push(aid);
      }
    }
    user.starPlanGrantClaimed = true;
    logTx(
      user,
      'STAR_PLAN_GRANT',
      'Pengaktifan Pelan Star (Akses Prototaip): +1,000 Star, +30 Diamond, +5 Tiket, +5 Pusingan Roda, +3 setiap Kuasa Khas, +6 Kad Basic Role, semua 6 Advanced Role dibuka (1 salinan setiap satu), +3 Tuntutan Kotak Rare, Avatar & Tema Eksklusif.',
      {
        stars: STAR_PLAN_BENEFITS.stars,
        diamonds: STAR_PLAN_BENEFITS.diamonds,
        adsTickets: STAR_PLAN_BENEFITS.adsTickets,
      },
    );
  }

  persistStore();
  return {
    ok: true,
    user,
    alreadyActive: false,
    message: 'Tahniah! Pelan Star telah diaktifkan secara kekal dan semua manfaat telah dimasukkan ke akaun anda.',
  };
}

export function markUserTutorialSeen(
  userId: string,
  field: 'hasSeenIntroTutorial' | 'hasSeenGuidebook',
  value = true,
): StoredUser | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  user[field] = value;
  persistStore();
  return user;
}

// Offline Mode match reward: EXACTLY +3 Star on win, 0 Star on loss, deduplicated by gameId!
export function recordGameOutcome(
  userId: string,
  payload: { gameId: string; won: boolean; winningTeam: 'GOOD' | 'EVIL' | 'JOKER' | 'COPIER' },
): { user: StoredUser; starsEarned: number; newlyUnlocked: AchievementProgress[]; duplicate: boolean } | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  if (user.processedGameIds.includes(payload.gameId)) {
    return {
      user,
      starsEarned: 0,
      newlyUnlocked: [],
      duplicate: true,
    };
  }

  user.processedGameIds.push(payload.gameId);
  if (user.processedGameIds.length > 200) {
    user.processedGameIds = user.processedGameIds.slice(-200);
  }

  const starsEarned = payload.won ? MATCH_WIN_STARS : MATCH_LOSS_STARS;

  user.totalGames += 1;
  incrementTaskMetric(user, 'GAMES_PLAYED', 1);
  if (payload.won) {
    user.wins += 1;
    addStars(user, starsEarned);
    incrementTaskMetric(user, 'GAMES_WON', 1);
    if (payload.winningTeam === 'GOOD') user.winsByTeam.good += 1;
    if (payload.winningTeam === 'EVIL') user.winsByTeam.evil += 1;
    if (payload.winningTeam === 'JOKER' || payload.winningTeam === 'COPIER') {
      user.winsByTeam.neutral += 1;
    }
    logTx(user, 'MATCH_WIN', 'Ganjaran kemenangan Mod Luar Talian.', { stars: starsEarned });
  } else {
    user.losses += 1;
  }

  const newlyUnlocked: AchievementProgress[] = [];
  const nowIso = new Date().toISOString();

  for (const def of ACHIEVEMENT_DEFS) {
    if (user.unlockedAchievements[def.id]) continue;
    let progress = 0;
    if (def.id === 'guardian_of_the_village') progress = user.winsByTeam.good;
    if (def.id === 'the_perfect_trick') progress = user.winsByTeam.neutral;
    if (def.id === 'night_hunter') progress = user.winsByTeam.evil;

    if (progress >= def.target) {
      user.unlockedAchievements[def.id] = nowIso;
      newlyUnlocked.push({
        id: def.id,
        name: def.name,
        description: def.description,
        target: def.target,
        progress: def.target,
        unlocked: true,
        unlockedAt: nowIso,
      });
    }
  }

  persistStore();
  return { user, starsEarned, newlyUnlocked, duplicate: false };
}

// --- SHOP: DIAMOND-BASED PACKAGES ONLY (RM PACKS REQUIRE REAL PAYMENT GATEWAY) ---
export function purchaseShopPackage(
  userId: string,
  packageId: string,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const pkg = SHOP_PACKAGES.find((p) => p.id === packageId);
  if (!pkg) return { ok: false, status: 400, error: 'Pakej kedai tidak sah.' };

  if (pkg.priceType === 'MYR') {
    return {
      ok: false,
      status: 503,
      error:
        'Pembelian wang sebenar memerlukan sambungan gerbang pembayaran rasmi (contoh: Stripe / Billplz / ToyyibPay). Tiada caj dibuat dan mata wang tidak ditambah.',
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: true, user, message: 'Transaksi telah diproses sebelum ini.' };
  }

  if (user.diamonds < pkg.priceValue) {
    return {
      ok: false,
      status: 400,
      error: `Diamond tidak mencukupi. Anda perlukan ${pkg.priceValue} Diamond.`,
    };
  }

  deductTotalDiamonds(user, pkg.priceValue);
  addStars(user, pkg.rewardAmount);
  logTx(
    user,
    'SHOP_BUY',
    `Tukar ${pkg.priceValue} Diamond kepada ${pkg.rewardAmount} Star.`,
    { stars: pkg.rewardAmount, diamonds: -pkg.priceValue },
  );
  persistStore();
  return {
    ok: true,
    user,
    message: `Berjaya membeli ${pkg.title} menggunakan ${pkg.priceLabel}!`,
  };
}

// --- POWER-UPS ---
export function buyPowerUp(
  userId: string,
  powerUpId: PowerUpId,
  quantity: number,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const def = POWER_UP_DEFS[powerUpId];
  if (!def) return { ok: false, status: 400, error: 'Power-up tidak sah.' };

  const qty = Math.max(1, Math.min(10, Math.floor(quantity || 1)));
  const totalCost = def.starPrice * qty;

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: true, user, message: 'Pembelian telah diproses.' };
  }

  if (user.stars < totalCost) {
    return {
      ok: false,
      status: 400,
      error: `Star tidak mencukupi. Anda perlukan ${totalCost} Star untuk ${qty}× ${def.name}.`,
    };
  }

  user.stars -= totalCost;
  user.inventory[powerUpId] = (user.inventory[powerUpId] ?? 0) + qty;
  logTx(user, 'POWERUP_BUY', `Membeli ${qty}× ${def.name}.`, { stars: -totalCost });
  persistStore();

  return {
    ok: true,
    user,
    message: `Berjaya membeli ${qty}× ${def.name} (${totalCost} Star).`,
  };
}

export function consumePowerUp(
  userId: string,
  powerUpId: PowerUpId,
  note: string,
): { ok: true; user: StoredUser } | { ok: false; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'Akaun tidak ditemui.' };

  const owned = user.inventory[powerUpId] ?? 0;
  if (owned <= 0) {
    return { ok: false, error: `Anda tidak memiliki ${POWER_UP_DEFS[powerUpId].name}.` };
  }

  user.inventory[powerUpId] = owned - 1;
  logTx(user, 'POWERUP_USE', note, {});
  persistStore();
  return { ok: true, user };
}

// --- RODA BERTUAH (MASA PELAYAN 24 JAM, BONUS SPIN & TIKET IKLAN) ---
export function spinLuckyWheel(
  userId: string,
  method: 'FREE' | 'BONUS' | 'ADS_TICKET' = 'FREE',
  idempotencyKey?: string,
): { ok: true; result: WheelSpinResult } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const nowMs = Date.now();
  const freeReady =
    user.lastWheelSpinAt === null || nowMs >= user.lastWheelSpinAt + LUCKY_WHEEL_COOLDOWN_MS;

  if (method === 'FREE' && !freeReady) {
    return {
      ok: false,
      status: 429,
      error: 'Pusingan percuma harian sudah digunakan. Gunakan Pusingan Bonus, Fact Reward 30 saat atau 1 Tiket Iklan.',
    };
  }
  if (method === 'BONUS' && (user.bonusWheelSpins ?? 0) < 1) {
    return {
      ok: false,
      status: 400,
      error: 'Anda tidak mempunyai pusingan bonus yang mencukupi.',
    };
  }
  if (method === 'ADS_TICKET' && user.adsTickets < LUCKY_WHEEL_TICKET_COST) {
    return {
      ok: false,
      status: 400,
      error: `Tiket Iklan tidak mencukupi (perlukan ${LUCKY_WHEEL_TICKET_COST} tiket).`,
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Pusingan sedang diproses.' };
  }

  // Potong sumber pusingan secara atomik
  if (method === 'FREE') {
    user.lastWheelSpinAt = nowMs;
  } else if (method === 'BONUS') {
    user.bonusWheelSpins = Math.max(0, (user.bonusWheelSpins ?? 0) - 1);
  } else {
    user.adsTickets -= LUCKY_WHEEL_TICKET_COST;
  }

  // Kebarangkalian tepat: 0..49 Star (50%), 50..79 Diamond (30%), 80..99 Tiket Iklan (20%)
  const roll = crypto.randomInt(0, 100);
  const targetCurrency = roll < 50 ? 'STAR' : roll < 80 ? 'DIAMOND' : 'ADS_TICKET';
  const candidates = LUCKY_WHEEL_SLICES.filter((s) => s.rewardCurrency === targetCurrency);
  const slice = candidates[crypto.randomInt(0, candidates.length)];

  const deltas: EconomyTransaction['deltas'] = {};
  if (slice.rewardCurrency === 'STAR') {
    addStars(user, slice.amount);
    deltas.stars = slice.amount;
  } else if (slice.rewardCurrency === 'DIAMOND') {
    addEarnedDiamonds(user, slice.amount);
    deltas.diamonds = slice.amount;
  } else {
    user.adsTickets += slice.amount;
    deltas.adsTickets = slice.amount;
  }

  incrementTaskMetric(user, 'WHEEL_SPUN', 1, nowMs);
  recordWheelHistory(user, {
    rewardCurrency: slice.rewardCurrency,
    amount: slice.amount,
    label: slice.label,
    method,
  });

  const methodLabel =
    method === 'FREE' ? 'Percuma' : method === 'BONUS' ? 'Bonus' : 'Tiket Iklan';
  logTx(user, 'WHEEL_SPIN', `Roda Bertuah (${methodLabel}): memperoleh ${slice.label}.`, deltas);
  persistStore();

  return {
    ok: true,
    result: {
      sliceIndex: slice.index,
      rewardCurrency: slice.rewardCurrency,
      amount: slice.amount,
      label: slice.label,
      method,
      user: toPublicProfile(user),
    },
  };
}

// --- DAILY STAR CLAIM ---
export function claimDailyStar(
  userId: string,
  slot: 'FREE' | 'AD_TICKET' | 'REWARDED_AD',
  idempotencyKey?: string,
): { ok: true; user: StoredUser; amount: number; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const claims = ensureCurrentDayClaims(user, Date.now());

  if (slot === 'REWARDED_AD') {
    return {
      ok: false,
      status: 400,
      error:
        'Sila guna sistem FACT REWARD — 30 SECONDS (butang BACA FAKTA) untuk membuka ganjaran Star tambahan ini.',
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Tuntutan telah diproses.' };
  }

  if (slot === 'FREE') {
    if (claims.starFreeClaimed) {
      return {
        ok: false,
        status: 409,
        error: 'Ganjaran Star percuma hari ini telah dituntut. Sila tunggu reset harian.',
      };
    }
    claims.starFreeClaimed = true;
    addStars(user, DAILY_FREE_STAR_AMOUNT);
    logTx(user, 'DAILY_STAR_FREE', `Tuntutan harian percuma: +${DAILY_FREE_STAR_AMOUNT} Star.`, {
      stars: DAILY_FREE_STAR_AMOUNT,
    });
    persistStore();
    return {
      ok: true,
      user,
      amount: DAILY_FREE_STAR_AMOUNT,
      message: `Tahniah! Anda menerima +${DAILY_FREE_STAR_AMOUNT} Star percuma.`,
    };
  }

  // AD_TICKET replaces the 30-second Fact Reward session for slot 2
  if (claims.starAdClaimed) {
    return {
      ok: false,
      status: 409,
      error: 'Ganjaran Star tambahan hari ini telah dituntut. Sila tunggu reset harian.',
    };
  }
  if (user.adsTickets < 1) {
    return {
      ok: false,
      status: 400,
      error: 'Anda tidak mempunyai Tiket Iklan yang mencukupi.',
    };
  }

  user.adsTickets -= 1;
  claims.starAdClaimed = true;
  addStars(user, DAILY_AD_STAR_AMOUNT);
  logTx(
    user,
    'DAILY_STAR_TICKET',
    `Tuntutan harian tambahan (1 Tiket Iklan): +${DAILY_AD_STAR_AMOUNT} Star.`,
    { stars: DAILY_AD_STAR_AMOUNT, adsTickets: -1 },
  );
  persistStore();
  return {
    ok: true,
    user,
    amount: DAILY_AD_STAR_AMOUNT,
    message: `Berjaya menebus +${DAILY_AD_STAR_AMOUNT} Star menggunakan 1 Ads Ticket!`,
  };
}

// --- FUNGSI ROLL KOTAK KONGSI ---
function rollRareBoxReward(
  user: StoredUser,
  method: 'FREE' | 'BONUS' | 'ADS_TICKET' | 'FACT_REWARD',
): BoxOpenResult {
  const stars = crypto.randomInt(RARE_BOX_CONFIG.starMin, RARE_BOX_CONFIG.starMax + 1);
  const diamonds =
    crypto.randomInt(0, 100) < RARE_BOX_CONFIG.diamondChancePercent
      ? crypto.randomInt(RARE_BOX_CONFIG.diamondMin, RARE_BOX_CONFIG.diamondMax + 1)
      : 0;
  const adsTickets =
    crypto.randomInt(0, 100) < RARE_BOX_CONFIG.adsTicketChancePercent
      ? RARE_BOX_CONFIG.adsTicketAmount
      : 0;

  addStars(user, stars);
  if (diamonds > 0) addEarnedDiamonds(user, diamonds);
  if (adsTickets > 0) user.adsTickets += adsTickets;
  incrementTaskMetric(user, 'BOX_OPENED', 1);

  const summary = `+${stars} Star${diamonds > 0 ? `, +${diamonds} Diamond` : ''}${adsTickets > 0 ? `, +${adsTickets} Tiket` : ''}`;
  recordBoxHistory(user, { boxId: 'RARE', method, summary });

  const txType: EconomyTransaction['type'] =
    method === 'FREE'
      ? 'BOX_RARE_FREE'
      : method === 'BONUS'
      ? 'BOX_RARE_BONUS'
      : method === 'FACT_REWARD'
      ? 'BOX_RARE_FACT'
      : 'BOX_RARE_TICKET';

  logTx(user, txType, `Membuka Kotak Rare (${method}): ${summary}.`, {
    stars,
    diamonds: diamonds || undefined,
    adsTickets: (adsTickets - (method === 'ADS_TICKET' ? 1 : 0)) || undefined,
  });
  persistStore();

  return {
    boxId: 'RARE',
    method,
    rewards: { stars, diamonds, adsTickets, roleCard: null },
    user: toPublicProfile(user),
  };
}

/**
 * Fungsi tulen untuk mengira langkah pembukaan Kotak Good / Legends bagi Kad Advanced Role.
 * - Pembukaan ke-`guaranteeEvery`: dijamin 1 kad rawak, reset kaunter ke 0, abaikan roll rawak (maks 1 kad).
 * - Pembukaan biasa: roll `chancePercent`%. Kemenangan rawak TIDAK reset atau membatalkan jaminan!
 */
export function evaluateAdvancedDropStep(
  currentCounter: number,
  guaranteeEvery: number,
  chancePercent: number,
  roll0To99: number,
  roleIndex0To5: number,
): { nextCounter: number; awardedRoleId: AdvancedRoleId | null; isGuaranteed: boolean } {
  const safeCurrent = Math.max(0, Math.floor(currentCounter));
  const incremented = safeCurrent + 1;
  const safeRoleIndex = ((Math.floor(roleIndex0To5) % ALL_ADVANCED_ROLE_IDS.length) + ALL_ADVANCED_ROLE_IDS.length) % ALL_ADVANCED_ROLE_IDS.length;

  if (incremented >= guaranteeEvery) {
    return {
      nextCounter: 0,
      awardedRoleId: ALL_ADVANCED_ROLE_IDS[safeRoleIndex],
      isGuaranteed: true,
    };
  }

  const wonRandom = roll0To99 < chancePercent;
  return {
    nextCounter: incremented,
    awardedRoleId: wonRandom ? ALL_ADVANCED_ROLE_IDS[safeRoleIndex] : null,
    isGuaranteed: false,
  };
}

function applyAdvancedRoleCardDrop(
  user: StoredUser,
  boxType: 'GOOD' | 'LEGENDS',
): AdvancedRoleCardReward | null {
  const isGood = boxType === 'GOOD';
  const guaranteeEvery = isGood
    ? GOOD_BOX_CONFIG.advancedRoleGuaranteeEvery
    : LEGEND_BOX_CONFIG.advancedRoleGuaranteeEvery;
  const chancePercent = isGood
    ? GOOD_BOX_CONFIG.advancedRoleCardChancePercent
    : LEGEND_BOX_CONFIG.advancedRoleCardChancePercent;
  const currentCounter = isGood ? user.goodBoxAdvCounter ?? 0 : user.legendsBoxAdvCounter ?? 0;

  const step = evaluateAdvancedDropStep(
    currentCounter,
    guaranteeEvery,
    chancePercent,
    crypto.randomInt(0, 100),
    crypto.randomInt(0, ALL_ADVANCED_ROLE_IDS.length),
  );

  if (isGood) {
    user.goodBoxAdvCounter = step.nextCounter;
  } else {
    user.legendsBoxAdvCounter = step.nextCounter;
  }

  if (!step.awardedRoleId) return null;

  const state = user.advancedRoleCharacters[step.awardedRoleId];
  const wasUnlocked = Boolean(state.unlocked);
  if (!wasUnlocked) {
    state.unlocked = true;
    state.cards = Math.max(1, state.cards + 1);
  } else {
    state.cards += 1;
  }

  return {
    roleId: step.awardedRoleId,
    roleName: ADVANCED_ROLES_INFO[step.awardedRoleId].name,
    isNewUnlock: !wasUnlocked,
    isDuplicate: wasUnlocked,
    isGuaranteed: step.isGuaranteed,
    newCardCount: state.cards,
  };
}

function rollGoodBoxReward(
  user: StoredUser,
  method: 'FREE' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD',
): BoxOpenResult {
  const stars = crypto.randomInt(GOOD_BOX_CONFIG.starMin, GOOD_BOX_CONFIG.starMax + 1);
  const roleCard = ALL_BASIC_ROLES[crypto.randomInt(0, ALL_BASIC_ROLES.length)];
  const diamonds = crypto.randomInt(GOOD_BOX_CONFIG.diamondMin, GOOD_BOX_CONFIG.diamondMax + 1);
  const adsTickets =
    crypto.randomInt(0, 100) < GOOD_BOX_CONFIG.adsTicketChancePercent
      ? GOOD_BOX_CONFIG.adsTicketAmount
      : 0;

  addStars(user, stars);
  addEarnedDiamonds(user, diamonds);
  user.roleCharacters[roleCard].cards += 1;
  if (adsTickets > 0) user.adsTickets += adsTickets;
  const advancedRoleCard = applyAdvancedRoleCardDrop(user, 'GOOD');
  incrementTaskMetric(user, 'BOX_OPENED', 1);

  const advSummary = advancedRoleCard
    ? `, +1 Kad Advanced ${advancedRoleCard.roleName}${advancedRoleCard.isGuaranteed ? ' (Dijamin)' : ''}`
    : '';
  const summary = `+${stars} Star, +${diamonds} Diamond, +1 Kad ${roleCard}${adsTickets > 0 ? `, +${adsTickets} Tiket` : ''}${advSummary}`;
  recordBoxHistory(user, { boxId: 'GOOD', method, summary });

  const txType: EconomyTransaction['type'] =
    method === 'FREE'
      ? 'BOX_GOOD_FREE'
      : method === 'DIAMOND'
      ? 'BOX_GOOD_DIAMOND'
      : method === 'FACT_REWARD'
      ? 'BOX_GOOD_FACT'
      : 'BOX_GOOD_TICKET';

  logTx(user, txType, `Membuka Kotak Good (${method}): ${summary}.`, {
    stars,
    diamonds: diamonds - (method === 'DIAMOND' ? GOOD_BOX_CONFIG.diamondCostAfterFree : 0),
    adsTickets:
      adsTickets - (method === 'ADS_TICKET' ? GOOD_BOX_CONFIG.adsTicketCostAfterFree : 0) ||
      undefined,
  });
  persistStore();

  return {
    boxId: 'GOOD',
    method,
    rewards: { stars, diamonds, adsTickets, roleCard, roleCards: [roleCard], advancedRoleCard },
    user: toPublicProfile(user),
  };
}

function rollLegendBoxReward(user: StoredUser): BoxOpenResult {
  // 100% ganjaran terjamin
  const stars = crypto.randomInt(LEGEND_BOX_CONFIG.starMin, LEGEND_BOX_CONFIG.starMax + 1);
  const baseDiamonds = crypto.randomInt(LEGEND_BOX_CONFIG.diamondMin, LEGEND_BOX_CONFIG.diamondMax + 1);
  const roleCards: RoleId[] = [];
  for (let i = 0; i < LEGEND_BOX_CONFIG.roleCardsCount; i += 1) {
    roleCards.push(ALL_BASIC_ROLES[crypto.randomInt(0, ALL_BASIC_ROLES.length)]);
  }

  // Roll tambahan berasingan: 20% Tiket Iklan
  const adsTickets =
    crypto.randomInt(0, 100) < LEGEND_BOX_CONFIG.adsTicketChancePercent
      ? LEGEND_BOX_CONFIG.adsTicketAmount
      : 0;

  // Roll tambahan berasingan: 5% Avatar Legenda atau lebih tinggi (tidak pernah di bawah Legenda)
  let avatarAwarded: string | null = null;
  let avatarDuplicateBonusDiamonds = 0;
  const hitAvatarRoll = crypto.randomInt(0, 100) < LEGEND_BOX_CONFIG.legendAvatarChancePercent;
  if (hitAvatarRoll && LEGEND_BOX_AVATAR_IDS.length > 0) {
    const unowned = LEGEND_BOX_AVATAR_IDS.filter((id) => !user.ownedAvatars.includes(id));
    if (unowned.length > 0) {
      avatarAwarded = unowned[crypto.randomInt(0, unowned.length)];
      user.ownedAvatars.push(avatarAwarded);
    } else {
      // Semua avatar Legenda/Mitos sudah dimiliki — tukar dengan bonus Diamond
      avatarDuplicateBonusDiamonds = LEGEND_BOX_CONFIG.duplicateAvatarBonusDiamonds;
    }
  }

  const totalDiamondsReward = baseDiamonds + avatarDuplicateBonusDiamonds;
  addStars(user, stars);
  addEarnedDiamonds(user, totalDiamondsReward);
  for (const r of roleCards) {
    user.roleCharacters[r].cards += 1;
  }
  if (adsTickets > 0) user.adsTickets += adsTickets;
  const advancedRoleCard = applyAdvancedRoleCardDrop(user, 'LEGENDS');
  incrementTaskMetric(user, 'BOX_OPENED', 1);

  const avatarName = avatarAwarded
    ? AVATAR_CATALOG.find((a) => a.id === avatarAwarded)?.name ?? avatarAwarded
    : null;
  const summaryParts = [
    `+${stars} Star`,
    `+${totalDiamondsReward} Diamond`,
    `+2 Kad (${roleCards.join(', ')})`,
  ];
  if (advancedRoleCard) {
    summaryParts.push(
      `+1 Kad Advanced ${advancedRoleCard.roleName}${advancedRoleCard.isGuaranteed ? ' (Dijamin)' : ''}`,
    );
  }
  if (adsTickets > 0) summaryParts.push(`+${adsTickets} Tiket`);
  if (avatarName) summaryParts.push(`Avatar ${avatarName}`);
  if (avatarDuplicateBonusDiamonds > 0) summaryParts.push(`+${avatarDuplicateBonusDiamonds} DM (ganti pendua)`);
  const summary = summaryParts.join(', ');

  recordBoxHistory(user, { boxId: 'LEGENDS', method: 'DIAMOND', summary });
  logTx(user, 'BOX_LEGEND_DIAMOND', `Membuka Kotak Legenda (200 Diamond): ${summary}.`, {
    stars,
    diamonds: totalDiamondsReward - LEGEND_BOX_CONFIG.diamondCost,
    adsTickets: adsTickets || undefined,
  });
  persistStore();

  return {
    boxId: 'LEGENDS',
    method: 'DIAMOND',
    rewards: {
      stars,
      diamonds: totalDiamondsReward,
      adsTickets,
      roleCard: roleCards[0] ?? null,
      roleCards,
      advancedRoleCard,
      avatarAwarded,
      avatarDuplicateBonusDiamonds,
    },
    user: toPublicProfile(user),
  };
}

// --- 30-SECOND FACT REWARD SESSION SYSTEM (SERVER-VALIDATED) ---
function pickFactForUser(user: StoredUser, purpose: FactRewardPurpose): (typeof INTERESTING_FACTS)[number] {
  const blocked = new Set<string>();
  const lastFact = user.recentFactIds[user.recentFactIds.length - 1];
  if (lastFact) blocked.add(lastFact);
  if (purpose === 'GOOD_BOX') {
    for (const id of user.goodBoxFactUsedIds) blocked.add(id);
  }
  let pool = INTERESTING_FACTS.filter((f) => !blocked.has(f.id));
  if (pool.length === 0) {
    pool = INTERESTING_FACTS.filter((f) => f.id !== lastFact);
  }
  if (pool.length === 0) {
    pool = INTERESTING_FACTS;
  }
  const chosen = pool[crypto.randomInt(0, pool.length)];
  user.recentFactIds.push(chosen.id);
  if (user.recentFactIds.length > 12) {
    user.recentFactIds = user.recentFactIds.slice(-12);
  }
  return chosen;
}

export function startFactRewardSession(
  userId: string,
  purpose: FactRewardPurpose,
): { ok: true; session: FactRewardSessionView } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const nowMs = Date.now();
  const claims = ensureCurrentDayClaims(user, nowMs);

  if (purpose === 'DAILY_STAR' && claims.starAdClaimed) {
    return {
      ok: false,
      status: 409,
      error: 'Ganjaran Star tambahan hari ini sudah selesai. Sila tunggu reset harian.',
    };
  }
  if (purpose === 'GOOD_BOX' && user.goodBoxFactProgress >= GOOD_BOX_FACT_SESSIONS_REQUIRED) {
    return {
      ok: false,
      status: 409,
      error: 'Semua 5 sesi bacaan sudah selesai! Tekan OPEN GOOD BOX untuk membuka kotak anda.',
    };
  }

  // Cancel any leftover active session for the same purpose so sessions stay clean
  for (const s of user.factRewardSessions) {
    if (s.purpose === purpose && s.status === 'ACTIVE') {
      s.status = 'CANCELLED';
    }
  }

  const fact = pickFactForUser(user, purpose);
  const newSession: StoredFactSession = {
    id: crypto.randomUUID(),
    purpose,
    factId: fact.id,
    startedAtMs: nowMs,
    durationSeconds: FACT_REWARD_DURATION_SECONDS,
    status: 'ACTIVE',
    completedAtMs: null,
    consumed: false,
  };
  user.factRewardSessions.push(newSession);
  if (user.factRewardSessions.length > 40) {
    user.factRewardSessions = user.factRewardSessions.slice(-40);
  }
  persistStore();

  return {
    ok: true,
    session: {
      sessionId: newSession.id,
      purpose,
      fact: {
        id: fact.id,
        category: fact.category,
        categoryLabel: fact.categoryLabel,
        title: fact.title,
        content: fact.content,
        accentHex: fact.accentHex,
      },
      durationSeconds: FACT_REWARD_DURATION_SECONDS,
      startedAtMs: nowMs,
      serverNow: nowMs,
      goodBoxProgress: user.goodBoxFactProgress,
      goodBoxRequired: GOOD_BOX_FACT_SESSIONS_REQUIRED,
    },
  };
}

export function cancelFactRewardSession(
  userId: string,
  sessionId: string,
): { ok: true; user: StoredUser } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const session = user.factRewardSessions.find((s) => s.id === sessionId);
  if (session && session.status === 'ACTIVE') {
    session.status = 'CANCELLED';
    persistStore();
  }
  return { ok: true, user };
}

export function claimFactRewardSession(
  userId: string,
  sessionId: string,
  idempotencyKey?: string,
): { ok: true; result: FactRewardClaimResult } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const session = user.factRewardSessions.find((s) => s.id === sessionId);
  if (!session) {
    return { ok: false, status: 404, error: 'Sesi bacaan fakta tidak ditemui.' };
  }
  if (session.status === 'CANCELLED') {
    return {
      ok: false,
      status: 400,
      error: 'Sesi bacaan ini telah dibatalkan. Tiada ganjaran diberikan.',
    };
  }
  if (session.status === 'COMPLETED' || session.consumed) {
    return {
      ok: false,
      status: 409,
      error: 'Sesi bacaan ini sudah digunakan dan tidak boleh dituntut dua kali.',
    };
  }

  const nowMs = Date.now();
  const requiredMs = session.durationSeconds * 1000;
  const elapsedMs = nowMs - session.startedAtMs;
  if (elapsedMs < requiredMs) {
    const remainingSec = Math.ceil((requiredMs - elapsedMs) / 1000);
    return {
      ok: false,
      status: 400,
      error: `Bacaan belum lengkap. Sila tunggu ${remainingSec} saat lagi sebelum menuntut ganjaran.`,
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Tuntutan sesi ini telah diproses.' };
  }

  const claims = ensureCurrentDayClaims(user, nowMs);

  // Mark completed & consumed BEFORE granting reward
  session.status = 'COMPLETED';
  session.completedAtMs = nowMs;
  session.consumed = true;
  incrementTaskMetric(user, 'FACT_COMPLETED', 1, nowMs);

  if (session.purpose === 'DAILY_STAR') {
    if (claims.starAdClaimed) {
      persistStore();
      return {
        ok: false,
        status: 409,
        error: 'Ganjaran Star tambahan hari ini sudah selesai.',
      };
    }
    claims.starAdClaimed = true;
    addStars(user, DAILY_AD_STAR_AMOUNT);
    logTx(
      user,
      'DAILY_STAR_FACT',
      `Tuntutan harian tambahan (Fact Reward 30s): +${DAILY_AD_STAR_AMOUNT} Star.`,
      { stars: DAILY_AD_STAR_AMOUNT },
    );
    persistStore();
    return {
      ok: true,
      result: {
        purpose: 'DAILY_STAR',
        starsEarned: DAILY_AD_STAR_AMOUNT,
        message: `Tahniah! Sesi bacaan disahkan. Anda menerima +${DAILY_AD_STAR_AMOUNT} Star!`,
        user: toPublicProfile(user),
      },
    };
  }

  if (session.purpose === 'LUCKY_WHEEL') {
    user.bonusWheelSpins = (user.bonusWheelSpins ?? 0) + 1;
    logTx(
      user,
      'WHEEL_BONUS_FACT',
      'Fact Reward 30s: +1 Pusingan Bonus Roda Bertuah.',
      {},
    );
    persistStore();
    return {
      ok: true,
      result: {
        purpose: 'LUCKY_WHEEL',
        wheelBonusAdded: 1,
        message: 'Tahniah! +1 pusingan bonus Roda Bertuah telah ditambah ke akaun anda.',
        user: toPublicProfile(user),
      },
    };
  }

  if (session.purpose === 'RARE_BOX') {
    const boxResult = rollRareBoxReward(user, 'FACT_REWARD');
    return {
      ok: true,
      result: {
        purpose: 'RARE_BOX',
        boxResult,
        message: 'Tahniah! Sesi bacaan disahkan dan Kotak Rare berjaya dibuka.',
        user: boxResult.user,
      },
    };
  }

  // GOOD_BOX: tambah kiraan sesi terkumpul (0 -> 5)
  const factTitle = getFactById(session.factId)?.title ?? 'Fakta Menarik';
  user.goodBoxFactProgress = Math.min(
    GOOD_BOX_FACT_SESSIONS_REQUIRED,
    user.goodBoxFactProgress + 1,
  );
  if (!user.goodBoxFactUsedIds.includes(session.factId)) {
    user.goodBoxFactUsedIds.push(session.factId);
  }
  logTx(
    user,
    'FACT_GOOD_BOX_SESSION',
    `Sesi Fact Reward Kotak Good (${user.goodBoxFactProgress}/${GOOD_BOX_FACT_SESSIONS_REQUIRED}): ${factTitle}.`,
    {},
  );
  persistStore();

  const ready = user.goodBoxFactProgress >= GOOD_BOX_FACT_SESSIONS_REQUIRED;
  return {
    ok: true,
    result: {
      purpose: 'GOOD_BOX',
      goodBoxProgress: user.goodBoxFactProgress,
      goodBoxRequired: GOOD_BOX_FACT_SESSIONS_REQUIRED,
      message: ready
        ? 'Tahniah! Semua 5/5 sesi selesai. Butang BUKA KOTAK GOOD kini aktif!'
        : `Sesi ${user.goodBoxFactProgress}/${GOOD_BOX_FACT_SESSIONS_REQUIRED} selesai dan direkodkan!`,
      user: toPublicProfile(user),
    },
  };
}

// --- SISTEM KOTAK (RARE / GOOD / LEGENDA) ---
export function openRewardBox(
  userId: string,
  boxId: BoxId,
  method: 'FREE' | 'BONUS' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD',
  idempotencyKey?: string,
): { ok: true; result: BoxOpenResult } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const nowMs = Date.now();
  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Pembukaan kotak telah diproses.' };
  }

  // KOTAK LEGENDA — TEPAT 200 DIAMOND, TIADA PERCUMA / IKLAN / RESET
  if (boxId === 'LEGENDS') {
    if (method !== 'DIAMOND') {
      return {
        ok: false,
        status: 400,
        error: `Kotak Legenda hanya boleh dibuka menggunakan tepat ${LEGEND_BOX_CONFIG.diamondCost} Diamond.`,
      };
    }
    if (!deductTotalDiamonds(user, LEGEND_BOX_CONFIG.diamondCost)) {
      return {
        ok: false,
        status: 400,
        error: `Diamond tidak mencukupi. Anda perlukan tepat ${LEGEND_BOX_CONFIG.diamondCost} Diamond untuk membuka Kotak Legenda.`,
      };
    }
    return {
      ok: true,
      result: rollLegendBoxReward(user),
    };
  }

  if (boxId === 'RARE') {
    if (method === 'FACT_REWARD') {
      return {
        ok: false,
        status: 400,
        error: 'Untuk membuka Kotak Rare melalui Fact Reward, sila lengkapkan sesi bacaan 30 saat terlebih dahulu.',
      };
    }
    if (method === 'FREE') {
      if (!isBoxFreeReady(user.rareBoxLastFreeAt, user.plan, 'RARE', nowMs)) {
        return {
          ok: false,
          status: 409,
          error:
            user.plan === 'STAR'
              ? 'Kotak Rare percuma sedang berehat (reset 1 jam bagi Pelan Star). Gunakan tuntutan bonus, Fact Reward atau 1 Tiket Iklan.'
              : 'Kotak Rare percuma sedang berehat (reset 24 jam). Gunakan Fact Reward 30 saat atau 1 Tiket Iklan.',
        };
      }
      user.rareBoxLastFreeAt = nowMs;
    } else if (method === 'BONUS') {
      if ((user.rareBoxBonusClaims ?? 0) < 1) {
        return {
          ok: false,
          status: 400,
          error: 'Anda tidak mempunyai tuntutan bonus Kotak Rare yang mencukupi.',
        };
      }
      user.rareBoxBonusClaims = Math.max(0, (user.rareBoxBonusClaims ?? 0) - 1);
    } else if (method === 'ADS_TICKET') {
      if (user.adsTickets < RARE_BOX_CONFIG.adsTicketCostAfterFree) {
        return {
          ok: false,
          status: 400,
          error: 'Tiket Iklan tidak mencukupi untuk membuka Kotak Rare.',
        };
      }
      user.adsTickets -= RARE_BOX_CONFIG.adsTicketCostAfterFree;
    } else {
      return {
        ok: false,
        status: 400,
        error: 'Kotak Rare tidak menyokong pembelian menggunakan Diamond.',
      };
    }

    return {
      ok: true,
      result: rollRareBoxReward(user, method),
    };
  }

  // KOTAK GOOD (reset bebas: 5 jam bagi Pelan Star, 24 jam bagi Pelan Percuma)
  if (method === 'FREE') {
    if (!isBoxFreeReady(user.goodBoxLastFreeAt, user.plan, 'GOOD', nowMs)) {
      return {
        ok: false,
        status: 409,
        error:
          user.plan === 'STAR'
            ? 'Kotak Good percuma sedang berehat (reset 5 jam bagi Pelan Star). Gunakan 100 Diamond, 5 sesi Fact Reward atau 5 Tiket Iklan.'
            : 'Kotak Good percuma sedang berehat (reset 24 jam). Gunakan 100 Diamond, 5 sesi Fact Reward atau 5 Tiket Iklan.',
      };
    }
    user.goodBoxLastFreeAt = nowMs;
  } else if (method === 'FACT_REWARD') {
    if (user.goodBoxFactProgress < GOOD_BOX_FACT_SESSIONS_REQUIRED) {
      return {
        ok: false,
        status: 400,
        error: `Sila lengkapkan semua 5 sesi Fact Reward terlebih dahulu (${user.goodBoxFactProgress}/${GOOD_BOX_FACT_SESSIONS_REQUIRED} selesai).`,
      };
    }
    user.goodBoxFactProgress = 0;
    user.goodBoxFactUsedIds = [];
  } else if (method === 'DIAMOND') {
    if (user.earnedDiamonds < GOOD_BOX_CONFIG.diamondCostAfterFree) {
      return {
        ok: false,
        status: 400,
        error: `Diamond yang diperoleh tidak mencukupi (perlukan ${GOOD_BOX_CONFIG.diamondCostAfterFree} Diamond).`,
      };
    }
    user.diamonds -= GOOD_BOX_CONFIG.diamondCostAfterFree;
    user.earnedDiamonds -= GOOD_BOX_CONFIG.diamondCostAfterFree;
  } else if (method === 'ADS_TICKET') {
    if (user.adsTickets < GOOD_BOX_CONFIG.adsTicketCostAfterFree) {
      return {
        ok: false,
        status: 400,
        error: `Tiket Iklan tidak mencukupi (perlukan ${GOOD_BOX_CONFIG.adsTicketCostAfterFree} Tiket Iklan).`,
      };
    }
    user.adsTickets -= GOOD_BOX_CONFIG.adsTicketCostAfterFree;
  } else {
    return {
      ok: false,
      status: 400,
      error: 'Kaedah pembukaan Kotak Good tidak sah.',
    };
  }

  return {
    ok: true,
    result: rollGoodBoxReward(user, method),
  };
}

// --- SISTEM TUGASAN HARIAN (5 TUGASAN STAR + 3 TUGASAN DIAMOND) ---
export function claimDailyTask(
  userId: string,
  taskId: string,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const def = ALL_DAILY_TASKS.find((t) => t.id === taskId);
  if (!def) return { ok: false, status: 400, error: 'Tugasan tidak ditemui.' };

  const nowMs = Date.now();
  const t = ensureCurrentDayTasks(user, nowMs);
  if (t.claimedIds.includes(taskId)) {
    return { ok: false, status: 409, error: 'Ganjaran tugasan ini sudah dituntut.' };
  }

  const progress = t.counters[def.metric] ?? 0;
  if (progress < def.target) {
    return {
      ok: false,
      status: 400,
      error: `Tugasan belum selesai (${progress}/${def.target}).`,
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Tuntutan sedang diproses.' };
  }

  t.claimedIds.push(taskId);
  const deltas: EconomyTransaction['deltas'] = {};
  if (def.rewardStars > 0) {
    addStars(user, def.rewardStars);
    deltas.stars = def.rewardStars;
  }
  if (def.rewardDiamonds > 0) {
    addEarnedDiamonds(user, def.rewardDiamonds);
    deltas.diamonds = def.rewardDiamonds;
  }

  const rewardText =
    def.rewardStars > 0 ? `+${def.rewardStars} Star` : `+${def.rewardDiamonds} Diamond`;
  logTx(user, 'TASK_REWARD', `Ganjaran tugasan "${def.title}": ${rewardText}.`, deltas);
  persistStore();

  return {
    ok: true,
    user,
    message: `Tahniah! Tugasan "${def.title}" selesai — anda menerima ${rewardText}.`,
  };
}

export function claimDiamondBonusTicket(
  userId: string,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const nowMs = Date.now();
  const t = ensureCurrentDayTasks(user, nowMs);
  if (t.diamondBonusClaimed) {
    return { ok: false, status: 409, error: 'Bonus Tiket Iklan hari ini sudah dituntut.' };
  }
  const allDone = DAILY_DIAMOND_TASKS.every((def) => (t.counters[def.metric] ?? 0) >= def.target);
  if (!allDone) {
    return {
      ok: false,
      status: 400,
      error: 'Selesaikan ketiga-tiga Tugasan Diamond terlebih dahulu untuk membuka bonus +1 Tiket Iklan.',
    };
  }
  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Tuntutan bonus sedang diproses.' };
  }

  t.diamondBonusClaimed = true;
  user.adsTickets += DIAMOND_TASKS_BONUS_TICKETS;
  logTx(
    user,
    'TASK_DIAMOND_BONUS',
    `Bonus melengkapkan semua 3 Tugasan Diamond: +${DIAMOND_TASKS_BONUS_TICKETS} Tiket Iklan.`,
    { adsTickets: DIAMOND_TASKS_BONUS_TICKETS },
  );
  persistStore();

  return {
    ok: true,
    user,
    message: `Tahniah! Bonus +${DIAMOND_TASKS_BONUS_TICKETS} Tiket Iklan telah dimasukkan ke akaun anda.`,
  };
}

// --- ROLE CHARACTERS UPGRADES (BASIC & ADVANCED) ---
function getRoleUpgradeTarget(
  user: StoredUser,
  roleId: AnyRoleId,
): { ok: true; state: RoleCharacterState; label: string } | { ok: false; status: number; error: string } {
  if (ALL_BASIC_ROLES.includes(roleId as RoleId)) {
    return { ok: true, state: user.roleCharacters[roleId as RoleId], label: roleId };
  }
  if (ALL_ADVANCED_ROLE_IDS.includes(roleId as AdvancedRoleId)) {
    const advId = roleId as AdvancedRoleId;
    const state = user.advancedRoleCharacters[advId];
    if (!state || !state.unlocked) {
      return {
        ok: false,
        status: 403,
        error: 'Kad Peranan Lanjutan ini belum dimiliki. Buka Kotak Good atau Kotak Legends untuk mendapatkannya!',
      };
    }
    return { ok: true, state, label: ADVANCED_ROLES_INFO[advId].name };
  }
  return { ok: false, status: 400, error: 'Role tidak sah atau belum dibuka.' };
}

export function upgradeRoleProbability(
  userId: string,
  roleId: AnyRoleId,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; newProbability: number; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const target = getRoleUpgradeTarget(user, roleId);
  if (!target.ok) return target;
  const { state, label } = target;

  const nextProb = getNextRoleProbability(state.probability, state.level);
  const starCost = getRoleProbabilityUpgradeStarCost(state.probability, state.level);

  if (nextProb === null || starCost === null) {
    return {
      ok: false,
      status: 400,
      error: `Kebarangkalian telah mencapai had maksimum untuk Level ${state.level}. Naik taraf level terlebih dahulu.`,
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: true, user, newProbability: state.probability, message: 'Naik taraf telah diproses.' };
  }

  if (user.stars < starCost) {
    return {
      ok: false,
      status: 400,
      error: `Star tidak mencukupi. Anda perlukan ${starCost} Star.`,
    };
  }

  user.stars -= starCost;
  state.probability = nextProb;
  logTx(
    user,
    'ROLE_PROB_UPGRADE',
    `Menaik taraf kebarangkalian ${label} kepada ${nextProb}%.`,
    { stars: -starCost },
  );
  persistStore();

  return {
    ok: true,
    user,
    newProbability: nextProb,
    message: `Peluang mendapatkan ${label} meningkat kepada ${nextProb}%!`,
  };
}

export function upgradeRoleLevel(
  userId: string,
  roleId: AnyRoleId,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; newLevel: RoleLevel; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const target = getRoleUpgradeTarget(user, roleId);
  if (!target.ok) return target;
  const { state, label } = target;

  if (state.level === 3) {
    return { ok: false, status: 400, error: 'Role ini sudah berada pada Level maksimum (Level 3).' };
  }

  const upgradeKey: 1 | 2 = state.level === 1 ? 1 : 2;
  const req = ROLE_LEVEL_UPGRADE_REQUIREMENTS[upgradeKey];
  if (state.cards < req.cardsRequired) {
    return {
      ok: false,
      status: 400,
      error: `Kad ${label} tidak mencukupi (${state.cards}/${req.cardsRequired} kad).`,
    };
  }
  if (user.diamonds < req.diamondsRequired) {
    return {
      ok: false,
      status: 400,
      error: `Diamond tidak mencukupi (perlukan ${req.diamondsRequired} Diamond).`,
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: true, user, newLevel: state.level, message: 'Naik taraf telah diproses.' };
  }

  state.cards = Math.max(0, state.cards - req.cardsRequired);
  user.diamonds -= req.diamondsRequired;
  const fromEarned = Math.min(user.earnedDiamonds, req.diamondsRequired);
  user.earnedDiamonds -= fromEarned;
  const remaining = req.diamondsRequired - fromEarned;
  if (remaining > 0) user.paidDiamonds = Math.max(0, user.paidDiamonds - remaining);

  state.level = req.nextLevel;
  logTx(
    user,
    'ROLE_LEVEL_UPGRADE',
    `Menaik taraf ${label} ke Level ${req.nextLevel} (-${req.cardsRequired} kad, -${req.diamondsRequired} Diamond).`,
    { diamonds: -req.diamondsRequired },
  );
  persistStore();

  return {
    ok: true,
    user,
    newLevel: req.nextLevel,
    message: `Tahniah! ${label} berjaya dinaik taraf ke Level ${req.nextLevel}! Had kebarangkalian baharu dibuka.`,
  };
}

// --- KEDAI AVATAR (RARITY, DIAMOND <= 100, KOTAK LEGENDA, PELAN STAR) ---
export function buyAvatar(
  userId: string,
  avatarId: string,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const avatar = AVATAR_CATALOG.find((a) => a.id === avatarId);
  if (!avatar) return { ok: false, status: 400, error: 'Avatar tidak ditemui.' };

  if (user.ownedAvatars.includes(avatarId)) {
    return { ok: true, user, message: 'Avatar ini sudah menjadi milik anda.' };
  }

  if (avatar.obtainMethod === 'LEGEND_BOX') {
    return {
      ok: false,
      status: 403,
      error: `Avatar ${avatar.name} hanya boleh diperoleh melalui Kotak Legenda.`,
    };
  }
  if (avatar.obtainMethod === 'STAR_PLAN') {
    return {
      ok: false,
      status: 403,
      error: `Avatar ${avatar.name} eksklusif bagi pemilik Pelan Star sahaja.`,
    };
  }
  if (avatar.obtainMethod === 'FREE' || avatar.diamondPrice <= 0) {
    user.ownedAvatars.push(avatarId);
    user.selectedAvatarId = avatarId;
    persistStore();
    return { ok: true, user, message: `Avatar ${avatar.name} telah dibuka dan dipasang.` };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: true, user, message: 'Pembelian sedang diproses.' };
  }

  if (!deductTotalDiamonds(user, avatar.diamondPrice)) {
    return {
      ok: false,
      status: 400,
      error: `Diamond tidak mencukupi. Anda perlukan ${avatar.diamondPrice} Diamond untuk ${avatar.name}.`,
    };
  }

  user.ownedAvatars.push(avatarId);
  user.selectedAvatarId = avatarId;
  logTx(user, 'AVATAR_BUY', `Membeli avatar ${avatar.name} (${avatar.diamondPrice} Diamond).`, {
    diamonds: -avatar.diamondPrice,
  });
  persistStore();

  return {
    ok: true,
    user,
    message: `Avatar ${avatar.name} berjaya dibeli dan dipasang!`,
  };
}

export function equipAvatar(
  userId: string,
  avatarId: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const avatar = AVATAR_CATALOG.find((a) => a.id === avatarId);
  if (!avatar) return { ok: false, status: 400, error: 'Avatar tidak ditemui.' };

  if (avatar.obtainMethod === 'STAR_PLAN' && user.plan !== 'STAR') {
    return { ok: false, status: 403, error: 'Avatar ini eksklusif bagi pemilik Pelan Star.' };
  }

  if (!user.ownedAvatars.includes(avatarId)) {
    return { ok: false, status: 403, error: 'Anda belum memiliki avatar ini.' };
  }

  user.selectedAvatarId = avatarId;
  persistStore();
  return { ok: true, user, message: `Avatar ${avatar.name} sedang digunakan.` };
}

// --- WEIGHTED FAIR ROLE ASSIGNMENT (Normalized probability + Historical Deficit Tracking) ---
export function pickWeightedFairRole(
  user: StoredUser | null,
  availableRoles: RoleId[],
): RoleId {
  const uniqueAvailable = [...new Set(availableRoles.filter((r) => ALL_BASIC_ROLES.includes(r)))];
  if (uniqueAvailable.length === 0) return 'VILLAGER';
  if (uniqueAvailable.length === 1) return uniqueAvailable[0];

  if (!user) {
    return uniqueAvailable[crypto.randomInt(0, uniqueAvailable.length)];
  }

  // Step 1: Collect user's configured weights strictly for AVAILABLE roles
  const rawWeights = uniqueAvailable.map((r) =>
    Math.max(1, user.roleCharacters?.[r]?.probability ?? BASE_ROLE_PROBABILITY),
  );
  const totalRaw = rawWeights.reduce((sum, w) => sum + w, 0);

  // Step 2: Normalize to target share (sums to 1.0 over available roles)
  const normalizedShares = rawWeights.map((w) => w / totalRaw);

  // Step 3: Factor in historical deficit vs target so upgraded roles genuinely appear closer to target over time
  const totalHistory = Math.max(0, user.roleHistory?.totalEligibleGames ?? 0);
  const nextTotal = totalHistory + 1;

  const adjustedWeights = uniqueAvailable.map((r, i) => {
    const share = normalizedShares[i];
    const actualCount = user.roleHistory?.counts?.[r] ?? 0;
    const expectedCount = nextTotal * share;
    const deficit = expectedCount - actualCount; // positive => player is "due" this role
    // Smooth multiplier bounded to avoid 0% or deterministic lock while strongly honoring upgrades & fairness
    const deficitMultiplier = Math.max(0.45, Math.min(2.4, 1 + deficit * 0.45));
    return Math.max(0.01, share * deficitMultiplier);
  });

  const totalAdjusted = adjustedWeights.reduce((sum, w) => sum + w, 0);
  let roll = (crypto.randomInt(0, 1000000) / 1000000) * totalAdjusted;
  for (let i = 0; i < uniqueAvailable.length; i += 1) {
    roll -= adjustedWeights[i];
    if (roll <= 0) {
      return uniqueAvailable[i];
    }
  }
  return uniqueAvailable[uniqueAvailable.length - 1];
}

export function recordAssignedRoleHistory(userId: string, role: RoleId): void {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return;
  if (!user.roleHistory) {
    user.roleHistory = defaultRoleHistory();
  }
  user.roleHistory.totalEligibleGames += 1;
  user.roleHistory.counts[role] = (user.roleHistory.counts[role] ?? 0) + 1;
  persistStore();
}

// --- ONLINE MODE MATCH REWARD (deduplicated per matchId) ---
// - Basic Mode / Star Plan win: +10 Stars, 0 Diamonds
// - Advanced Mode + Free Plan creator win: +30 Stars, +10 Diamonds
// - Advanced Mode + Free Plan participant win: +20 Stars, +5 Diamonds
export function recordOnlineGameOutcome(
  userId: string,
  payload: {
    matchId: string;
    won: boolean;
    winningTeam: 'GOOD' | 'EVIL' | 'JOKER' | 'COPIER';
    gameMode?: 'BASIC' | 'ADVANCED';
    isRoomCreator?: boolean;
  },
): {
  user: StoredUser;
  starsEarned: number;
  diamondsEarned: number;
  newlyUnlocked: AchievementProgress[];
  duplicate: boolean;
} | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  const key = `online:${payload.matchId}`;
  if (user.processedGameIds.includes(key)) {
    return {
      user,
      starsEarned: 0,
      diamondsEarned: 0,
      newlyUnlocked: [],
      duplicate: true,
    };
  }

  user.processedGameIds.push(key);
  if (user.processedGameIds.length > 200) {
    user.processedGameIds = user.processedGameIds.slice(-200);
  }

  const isAdvFreeWin = payload.won && payload.gameMode === 'ADVANCED' && user.plan === 'FREE';
  const starsEarned = !payload.won
    ? ONLINE_LOSS_STARS
    : isAdvFreeWin
      ? payload.isRoomCreator
        ? ONLINE_ADV_FREE_CREATOR_WIN_STARS
        : ONLINE_ADV_FREE_PARTICIPANT_WIN_STARS
      : ONLINE_WIN_STARS;
  const diamondsEarned = !payload.won
    ? 0
    : isAdvFreeWin
      ? payload.isRoomCreator
        ? ONLINE_ADV_FREE_CREATOR_WIN_DIAMONDS
        : ONLINE_ADV_FREE_PARTICIPANT_WIN_DIAMONDS
      : 0;

  user.totalGames += 1;
  incrementTaskMetric(user, 'GAMES_PLAYED', 1);
  if (payload.won) {
    user.wins += 1;
    addStars(user, starsEarned);
    if (diamondsEarned > 0) {
      addEarnedDiamonds(user, diamondsEarned);
    }
    incrementTaskMetric(user, 'GAMES_WON', 1);
    if (payload.winningTeam === 'GOOD') user.winsByTeam.good += 1;
    if (payload.winningTeam === 'EVIL') user.winsByTeam.evil += 1;
    if (payload.winningTeam === 'JOKER') user.winsByTeam.neutral += 1;
    const desc = isAdvFreeWin
      ? payload.isRoomCreator
        ? 'Ganjaran kemenangan Mod Lanjutan Dalam Talian (Pencipta Bilik · Pelan Percuma).'
        : 'Ganjaran kemenangan Mod Lanjutan Dalam Talian (Peserta · Pelan Percuma).'
      : 'Ganjaran kemenangan Mod Dalam Talian.';
    logTx(user, 'ONLINE_MATCH_WIN', desc, {
      stars: starsEarned,
      ...(diamondsEarned > 0 ? { diamonds: diamondsEarned } : {}),
    });
  } else {
    user.losses += 1;
  }

  const newlyUnlocked: AchievementProgress[] = [];
  const nowIso = new Date().toISOString();
  for (const def of ACHIEVEMENT_DEFS) {
    if (user.unlockedAchievements[def.id]) continue;
    let progress = 0;
    if (def.id === 'guardian_of_the_village') progress = user.winsByTeam.good;
    if (def.id === 'the_perfect_trick') progress = user.winsByTeam.neutral;
    if (def.id === 'night_hunter') progress = user.winsByTeam.evil;
    if (progress >= def.target) {
      user.unlockedAchievements[def.id] = nowIso;
      newlyUnlocked.push({
        id: def.id,
        name: def.name,
        description: def.description,
        target: def.target,
        progress: def.target,
        unlocked: true,
        unlockedAt: nowIso,
      });
    }
  }

  persistStore();
  return { user, starsEarned, diamondsEarned, newlyUnlocked, duplicate: false };
}

// --- CHAT MODERATION VIOLATIONS (WARNING 1/3 -> 2/3 -> 3/3 + BAN) & APPEALS ---
export function recordChatViolation(
  userId: string,
  offendingMessage: string,
  reason: string,
): {
  user: StoredUser;
  warnings: number;
  banned: boolean;
  label: string;
} | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  if (!user.moderation) {
    user.moderation = defaultModeration();
  }

  const nowIso = new Date().toISOString();
  const nextWarnings = Math.min(3, user.moderation.warnings + 1);
  user.moderation.warnings = nextWarnings;
  user.moderation.lastViolationMessage = offendingMessage.slice(0, 240);
  if (!Array.isArray(user.moderation.violationLog)) {
    user.moderation.violationLog = [];
  }
  user.moderation.violationLog.push({
    id: crypto.randomUUID(),
    message: offendingMessage.slice(0, 240),
    reason,
    warningNumber: nextWarnings,
    createdAt: nowIso,
  });
  if (user.moderation.violationLog.length > 20) {
    user.moderation.violationLog = user.moderation.violationLog.slice(-20);
  }

  if (nextWarnings >= 3) {
    user.moderation.banned = true;
    user.moderation.banReason = `Akaun disekat kekal selepas 3 amaran chat: ${reason}`;
    user.moderation.bannedAt = nowIso;
  }

  persistStore();
  return {
    user,
    warnings: nextWarnings,
    banned: user.moderation.banned,
    label: `WARNING ${nextWarnings}/3`,
  };
}

export function submitModerationAppeal(
  userId: string,
  appealReason: string,
): { ok: true; user: StoredUser; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };
  if (!user.moderation?.banned) {
    return { ok: false, status: 400, error: 'Akaun anda tidak disekat.' };
  }

  const clean = appealReason.trim();
  if (clean.length < 10 || clean.length > 400) {
    return {
      ok: false,
      status: 400,
      error: 'Sila tulis sebab rayuan antara 10 hingga 400 aksara.',
    };
  }

  if (user.moderation.appeals.some((a) => a.status === 'PENDING')) {
    return {
      ok: false,
      status: 409,
      error: 'Anda sudah mempunyai satu rayuan yang sedang menunggu semakan.',
    };
  }

  user.moderation.appeals.push({
    id: crypto.randomUUID(),
    reason: clean,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  });
  persistStore();
  return {
    ok: true,
    user,
    message: 'Rayuan semakan akaun telah dihantar dan direkodkan untuk penelitian pentadbir.',
  };
}

