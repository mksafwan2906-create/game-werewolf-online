import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_BASIC_ROLES,
  AVATAR_CATALOG,
  BASE_ROLE_PROBABILITY,
  DAILY_AD_STAR_AMOUNT,
  DAILY_FREE_STAR_AMOUNT,
  FREE_AVATAR_IDS,
  GOOD_BOX_CONFIG,
  LUCKY_WHEEL_COOLDOWN_MS,
  LUCKY_WHEEL_SLICES,
  MATCH_LOSS_STARS,
  MATCH_WIN_STARS,
  ONLINE_LOSS_STARS,
  ONLINE_WIN_STARS,
  POWER_UP_DEFS,
  RARE_BOX_CONFIG,
  ROLE_LEVEL_UPGRADE_REQUIREMENTS,
  SHOP_PACKAGES,
  STARTER_GIFT,
  STARTER_GIFT_VERSION,
  getNextMalaysiaMidnightMs,
  getNextRoleProbability,
  getRoleProbabilityUpgradeStarCost,
  getServerMalaysiaDateKey,
  type BoxId,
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
  type AccountModerationState,
  type AchievementId,
  type AchievementProgress,
  type BoxOpenResult,
  type DailyClaimsState,
  type EconomyTransaction,
  type FactRewardClaimResult,
  type FactRewardPurpose,
  type FactRewardSessionView,
  type LuckyWheelStatus,
  type ModerationAppealItem,
  type PublicUserProfile,
  type RoleCharacterState,
  type RoleHistoryStats,
  type RoleId,
  type UserSettings,
  type WheelSpinResult,
} from '../src/shared/types.ts';

export interface StoredDailyClaims {
  dayKey: string;
  starFreeClaimed: boolean;
  starAdClaimed: boolean;
  rareBoxFreeClaimed: boolean;
  goodBoxFreeClaimed: boolean;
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
  totalGames: number;
  wins: number;
  losses: number;
  stars: number;
  diamonds: number;
  earnedDiamonds: number; // Diamonds obtained strictly without real money
  paidDiamonds: number; // Reserved for verified real-money purchases (cannot open random boxes)
  adsTickets: number;
  inventory: Record<PowerUpId, number>;
  roleCharacters: Record<RoleId, RoleCharacterState>;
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
  goodBoxFactProgress: number; // 0..5 banked completed Fact Reward sessions
  goodBoxFactUsedIds: string[]; // fact IDs used in current 5-session batch
  recentFactIds: string[]; // last 10 fact IDs shown
  factRewardSessions: StoredFactSession[];
  lastWheelSpinAt: number | null; // epoch ms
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
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'werewolf-store.json');

function assertSafeStorePath(): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Laluan storan data tidak sah.');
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

  // Strip removed AI voice settings cleanly
  const rawSettings = (raw.settings || {}) as Partial<UserSettings> & Record<string, unknown>;
  const settings: UserSettings = {
    theme:
      rawSettings.theme === 'moonlit-violet' || rawSettings.theme === 'ashen-gold'
        ? rawSettings.theme
        : 'obsidian-crimson',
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
  };

  const transactions: EconomyTransaction[] = Array.isArray(raw.transactions)
    ? raw.transactions.slice(0, 100)
    : [];

  const directionArrow = Math.max(0, Math.floor(raw.inventory?.directionArrow ?? 0));
  const wordClue = Math.max(0, Math.floor(raw.inventory?.wordClue ?? 0));

  const user: StoredUser = {
    id: raw.id,
    fullName: raw.fullName ?? 'Pemain',
    username: raw.username ?? 'pemain',
    usernameLower: raw.usernameLower ?? (raw.username ?? 'pemain').toLowerCase(),
    passwordHash: raw.passwordHash ?? '',
    createdAt: raw.createdAt ?? new Date().toISOString(),
    totalGames: Math.max(0, Math.floor(raw.totalGames ?? 0)),
    wins: Math.max(0, Math.floor(raw.wins ?? 0)),
    losses: Math.max(0, Math.floor(raw.losses ?? 0)),
    stars: Math.max(0, Math.floor(raw.stars ?? 0)),
    diamonds,
    earnedDiamonds,
    paidDiamonds,
    adsTickets: Math.max(0, Math.floor(raw.adsTickets ?? 0)),
    inventory: {
      directionArrow,
      wordClue,
    },
    roleCharacters: migratedRoles,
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
    ownedAvatars,
    selectedAvatarId,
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
    goodBoxFactProgress:
      typeof raw.goodBoxFactProgress === 'number' && Number.isFinite(raw.goodBoxFactProgress)
        ? Math.max(0, Math.min(GOOD_BOX_FACT_SESSIONS_REQUIRED, Math.floor(raw.goodBoxFactProgress)))
        : 0,
    goodBoxFactUsedIds: Array.isArray(raw.goodBoxFactUsedIds)
      ? raw.goodBoxFactUsedIds.filter((s): s is string => typeof s === 'string').slice(-10)
      : [],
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

  // Safe one-time starter gift migration:
  // Checks transaction history + starterGiftVersion so no account receives the gift twice
  // AND existing legacy accounts that NEVER received it DO receive it once without wiping old items!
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
    // Additive only — NEVER overwrites existing Star, Diamond, Ads Ticket, Power-Ups or cards!
    user.stars += STARTER_GIFT.stars;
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
  return { version: 3, users: [], sessions: [] };
}

let memoryStore: StoreSchema | null = null;

function ensureStoreLoaded(): StoreSchema {
  if (memoryStore) return memoryStore;
  assertSafeStorePath();
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    memoryStore = emptyStore();
    persistStore();
    return memoryStore;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoreSchema;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.sessions)) {
      memoryStore = emptyStore();
    } else {
      const now = Date.now();
      let anyMigrated = false;
      const normalizedUsers = parsed.users.map((u) => {
        const res = normalizeUserRecord(u);
        if (res.didMigrate) anyMigrated = true;
        return res.user;
      });
      const validSessions = parsed.sessions.filter((s) => Date.parse(s.expiresAt) > now);
      const needsPersist = anyMigrated || (parsed.version ?? 1) < 3;
      memoryStore = { version: 3, users: normalizedUsers, sessions: validSessions };
      if (needsPersist) {
        persistStore();
      }
    }
  } catch {
    memoryStore = emptyStore();
  }
  return memoryStore;
}

function persistStore(): void {
  assertSafeStorePath();
  if (!memoryStore) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = path.resolve(DATA_DIR, `werewolf-store.${process.pid}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Laluan fail sementara tidak sah.');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(memoryStore, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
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

function addEarnedDiamonds(user: StoredUser, amount: number): void {
  const clean = Math.max(0, Math.floor(amount));
  user.diamonds += clean;
  user.earnedDiamonds += clean;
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

function buildDailyClaimsView(user: StoredUser, nowMs = Date.now()): DailyClaimsState {
  const c = ensureCurrentDayClaims(user, nowMs);
  return {
    dayKey: c.dayKey,
    starFreeClaimed: c.starFreeClaimed,
    starAdClaimed: c.starAdClaimed,
    rareBoxFreeClaimed: c.rareBoxFreeClaimed,
    goodBoxFreeClaimed: c.goodBoxFreeClaimed,
    goodBoxFactProgress: user.goodBoxFactProgress,
    goodBoxFactRequired: GOOD_BOX_FACT_SESSIONS_REQUIRED,
    nextDailyResetAt: getNextMalaysiaMidnightMs(nowMs),
  };
}

function buildWheelStatusView(user: StoredUser, nowMs = Date.now()): LuckyWheelStatus {
  const last = user.lastWheelSpinAt;
  const next = last !== null ? last + LUCKY_WHEEL_COOLDOWN_MS : null;
  const canSpin = next === null || nowMs >= next;
  return {
    canSpin,
    lastSpinAt: last,
    nextSpinAt: canSpin ? null : next,
    serverNow: nowMs,
  };
}

export function toPublicProfile(user: StoredUser): PublicUserProfile {
  const nowMs = Date.now();
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    createdAt: user.createdAt,
    totalGames: user.totalGames,
    wins: user.wins,
    losses: user.losses,
    stars: user.stars,
    diamonds: user.diamonds,
    earnedDiamonds: user.earnedDiamonds,
    adsTickets: user.adsTickets,
    inventory: { ...user.inventory },
    roleCharacters: ALL_BASIC_ROLES.reduce((acc, r) => {
      acc[r] = { ...user.roleCharacters[r] };
      return acc;
    }, {} as Record<RoleId, RoleCharacterState>),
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
    dailyClaims: buildDailyClaimsView(user, nowMs),
    luckyWheel: buildWheelStatusView(user, nowMs),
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

  // Brand-new account receives starter gift EXACTLY ONCE
  const user: StoredUser = {
    id: crypto.randomUUID(),
    fullName: cleanName,
    username: cleanUsername,
    usernameLower,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
    totalGames: 0,
    wins: 0,
    losses: 0,
    stars: STARTER_GIFT.stars,
    diamonds: STARTER_GIFT.diamonds,
    earnedDiamonds: STARTER_GIFT.diamonds,
    paidDiamonds: 0,
    adsTickets: STARTER_GIFT.adsTickets,
    inventory: {
      directionArrow: STARTER_GIFT.directionArrow,
      wordClue: STARTER_GIFT.wordClue,
    },
    roleCharacters: defaultRoleCharacters(STARTER_GIFT.roleCardsEach),
    roleHistory: defaultRoleHistory(),
    moderation: defaultModeration(),
    ownedAvatars: [...FREE_AVATAR_IDS],
    selectedAvatarId: FREE_AVATAR_IDS[0],
    starterGiftGranted: true,
    starterGiftVersion: STARTER_GIFT_VERSION,
    dailyClaims: emptyDailyClaims(),
    goodBoxFactProgress: 0,
    goodBoxFactUsedIds: [],
    recentFactIds: [],
    factRewardSessions: [],
    lastWheelSpinAt: null,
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

export function updateUserSettings(userId: string, partial: Partial<UserSettings>): StoredUser | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  const allowedThemes = new Set(['obsidian-crimson', 'moonlit-violet', 'ashen-gold']);
  const allowedDisplay = new Set(['full', 'compact']);

  if (partial.theme && allowedThemes.has(partial.theme)) {
    user.settings.theme = partial.theme;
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

  persistStore();
  return user;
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
  payload: { gameId: string; won: boolean; winningTeam: 'GOOD' | 'EVIL' | 'JOKER' },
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
  if (payload.won) {
    user.wins += 1;
    user.stars += starsEarned;
    if (payload.winningTeam === 'GOOD') user.winsByTeam.good += 1;
    if (payload.winningTeam === 'EVIL') user.winsByTeam.evil += 1;
    if (payload.winningTeam === 'JOKER') user.winsByTeam.neutral += 1;
    logTx(user, 'MATCH_WIN', 'Ganjaran kemenangan Offline Mode.', { stars: starsEarned });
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

  user.diamonds -= pkg.priceValue;
  // Deduct earnedDiamonds first if spent on non-box currency exchange
  const fromEarned = Math.min(user.earnedDiamonds, pkg.priceValue);
  user.earnedDiamonds -= fromEarned;
  const remaining = pkg.priceValue - fromEarned;
  if (remaining > 0) {
    user.paidDiamonds = Math.max(0, user.paidDiamonds - remaining);
  }

  user.stars += pkg.rewardAmount;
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

// --- LUCKY WHEEL (SERVER TIME 24H, EXACT 50% STAR / 30% DIAMOND / 20% ADS TICKET) ---
export function spinLuckyWheel(
  userId: string,
  idempotencyKey?: string,
): { ok: true; result: WheelSpinResult } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  const nowMs = Date.now();
  if (user.lastWheelSpinAt !== null && nowMs < user.lastWheelSpinAt + LUCKY_WHEEL_COOLDOWN_MS) {
    return {
      ok: false,
      status: 429,
      error: 'Pusingan percuma harian sudah digunakan. Sila tunggu reset tepat 24 jam.',
    };
  }

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Pusingan sedang diproses.' };
  }

  // Exact probability roll: 0..49 Star (50%), 50..79 Diamond (30%), 80..99 Ads Ticket (20%)
  const roll = crypto.randomInt(0, 100);
  const targetCurrency = roll < 50 ? 'STAR' : roll < 80 ? 'DIAMOND' : 'ADS_TICKET';
  const candidates = LUCKY_WHEEL_SLICES.filter((s) => s.rewardCurrency === targetCurrency);
  const slice = candidates[crypto.randomInt(0, candidates.length)];

  user.lastWheelSpinAt = nowMs;
  const deltas: EconomyTransaction['deltas'] = {};
  if (slice.rewardCurrency === 'STAR') {
    user.stars += slice.amount;
    deltas.stars = slice.amount;
  } else if (slice.rewardCurrency === 'DIAMOND') {
    addEarnedDiamonds(user, slice.amount);
    deltas.diamonds = slice.amount;
  } else {
    user.adsTickets += slice.amount;
    deltas.adsTickets = slice.amount;
  }

  logTx(user, 'WHEEL_SPIN', `Lucky Wheel: memperoleh ${slice.label}.`, deltas);
  persistStore();

  return {
    ok: true,
    result: {
      sliceIndex: slice.index,
      rewardCurrency: slice.rewardCurrency,
      amount: slice.amount,
      label: slice.label,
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
    user.stars += DAILY_FREE_STAR_AMOUNT;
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
      error: 'Anda tidak mempunyai Ads Ticket yang mencukupi.',
    };
  }

  user.adsTickets -= 1;
  claims.starAdClaimed = true;
  user.stars += DAILY_AD_STAR_AMOUNT;
  logTx(
    user,
    'DAILY_STAR_TICKET',
    `Tuntutan harian tambahan (1 Ads Ticket): +${DAILY_AD_STAR_AMOUNT} Star.`,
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

// --- SHARED BOX ROLL HELPERS ---
function rollRareBoxReward(
  user: StoredUser,
  method: 'FREE' | 'ADS_TICKET' | 'FACT_REWARD',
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

  user.stars += stars;
  if (diamonds > 0) addEarnedDiamonds(user, diamonds);
  if (adsTickets > 0) user.adsTickets += adsTickets;

  const txType: EconomyTransaction['type'] =
    method === 'FREE'
      ? 'BOX_RARE_FREE'
      : method === 'FACT_REWARD'
      ? 'BOX_RARE_FACT'
      : 'BOX_RARE_TICKET';

  logTx(
    user,
    txType,
    `Membuka Rare Box (${method}): +${stars} Star${diamonds > 0 ? `, +${diamonds} Diamond` : ''}${adsTickets > 0 ? `, +${adsTickets} Tiket` : ''}.`,
    {
      stars,
      diamonds: diamonds || undefined,
      adsTickets: (adsTickets - (method === 'ADS_TICKET' ? 1 : 0)) || undefined,
    },
  );
  persistStore();

  return {
    boxId: 'RARE',
    method,
    rewards: { stars, diamonds, adsTickets, roleCard: null },
    user: toPublicProfile(user),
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

  user.stars += stars;
  addEarnedDiamonds(user, diamonds);
  user.roleCharacters[roleCard].cards += 1;
  if (adsTickets > 0) user.adsTickets += adsTickets;

  const txType: EconomyTransaction['type'] =
    method === 'FREE'
      ? 'BOX_GOOD_FREE'
      : method === 'DIAMOND'
      ? 'BOX_GOOD_DIAMOND'
      : method === 'FACT_REWARD'
      ? 'BOX_GOOD_FACT'
      : 'BOX_GOOD_TICKET';

  logTx(
    user,
    txType,
    `Membuka Good Box (${method}): +${stars} Star, +${diamonds} Diamond, +1 Kad ${roleCard}${adsTickets > 0 ? `, +${adsTickets} Tiket` : ''}.`,
    {
      stars,
      diamonds: diamonds - (method === 'DIAMOND' ? GOOD_BOX_CONFIG.diamondCostAfterFree : 0),
      adsTickets:
        adsTickets - (method === 'ADS_TICKET' ? GOOD_BOX_CONFIG.adsTicketCostAfterFree : 0) ||
        undefined,
    },
  );
  persistStore();

  return {
    boxId: 'GOOD',
    method,
    rewards: { stars, diamonds, adsTickets, roleCard },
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
    user.stars += DAILY_AD_STAR_AMOUNT;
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

  if (session.purpose === 'RARE_BOX') {
    const boxResult = rollRareBoxReward(user, 'FACT_REWARD');
    return {
      ok: true,
      result: {
        purpose: 'RARE_BOX',
        boxResult,
        message: 'Tahniah! Sesi bacaan disahkan dan Rare Box berjaya dibuka.',
        user: boxResult.user,
      },
    };
  }

  // GOOD_BOX: increment banked session counter (0 -> 5)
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
    `Sesi Fact Reward Good Box (${user.goodBoxFactProgress}/${GOOD_BOX_FACT_SESSIONS_REQUIRED}): ${factTitle}.`,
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
        ? 'Tahniah! Semua 5/5 sesi selesai. Butang OPEN GOOD BOX kini aktif!'
        : `Sesi ${user.goodBoxFactProgress}/${GOOD_BOX_FACT_SESSIONS_REQUIRED} selesai dan direkodkan!`,
      user: toPublicProfile(user),
    },
  };
}

// --- BOX SYSTEM (RARE / GOOD / LEGENDS LOCKED) ---
export function openRewardBox(
  userId: string,
  boxId: BoxId,
  method: 'FREE' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD',
  idempotencyKey?: string,
): { ok: true; result: BoxOpenResult } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };

  if (boxId === 'LEGENDS') {
    return {
      ok: false,
      status: 403,
      error: 'Legends Box belum tersedia — COMING SOON.',
    };
  }

  const claims = ensureCurrentDayClaims(user, Date.now());

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: false, status: 409, error: 'Pembukaan kotak telah diproses.' };
  }

  if (boxId === 'RARE') {
    if (method === 'FACT_REWARD') {
      return {
        ok: false,
        status: 400,
        error: 'Untuk membuka Rare Box melalui Fact Reward, sila lengkapkan sesi bacaan 30 saat terlebih dahulu.',
      };
    }
    if (method === 'FREE') {
      if (claims.rareBoxFreeClaimed) {
        return {
          ok: false,
          status: 409,
          error: 'Rare Box percuma hari ini telah dituntut. Gunakan Fact Reward 30 saat atau 1 Ads Ticket.',
        };
      }
      claims.rareBoxFreeClaimed = true;
    } else if (method === 'ADS_TICKET') {
      if (user.adsTickets < RARE_BOX_CONFIG.adsTicketCostAfterFree) {
        return {
          ok: false,
          status: 400,
          error: 'Ads Ticket tidak mencukupi untuk membuka Rare Box.',
        };
      }
      user.adsTickets -= RARE_BOX_CONFIG.adsTicketCostAfterFree;
    } else {
      return {
        ok: false,
        status: 400,
        error: 'Rare Box tidak menyokong pembelian menggunakan Diamond.',
      };
    }

    return {
      ok: true,
      result: rollRareBoxReward(user, method),
    };
  }

  // GOOD BOX
  if (method === 'FREE') {
    if (claims.goodBoxFreeClaimed) {
      return {
        ok: false,
        status: 409,
        error: 'Good Box percuma hari ini telah dituntut. Gunakan 100 Diamond (diperoleh), 5 sesi Fact Reward atau 5 Ads Ticket.',
      };
    }
    claims.goodBoxFreeClaimed = true;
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
    // Policy safeguard: disallow real-money-purchased Diamonds on random boxes
    if (user.earnedDiamonds < GOOD_BOX_CONFIG.diamondCostAfterFree) {
      return {
        ok: false,
        status: 400,
        error: `Diamond yang diperoleh secara percuma tidak mencukupi (perlukan ${GOOD_BOX_CONFIG.diamondCostAfterFree} Diamond).`,
      };
    }
    user.diamonds -= GOOD_BOX_CONFIG.diamondCostAfterFree;
    user.earnedDiamonds -= GOOD_BOX_CONFIG.diamondCostAfterFree;
  } else if (method === 'ADS_TICKET') {
    if (user.adsTickets < GOOD_BOX_CONFIG.adsTicketCostAfterFree) {
      return {
        ok: false,
        status: 400,
        error: `Ads Ticket tidak mencukupi (perlukan ${GOOD_BOX_CONFIG.adsTicketCostAfterFree} Ads Ticket).`,
      };
    }
    user.adsTickets -= GOOD_BOX_CONFIG.adsTicketCostAfterFree;
  }

  return {
    ok: true,
    result: rollGoodBoxReward(user, method),
  };
}

// --- ROLE CHARACTERS UPGRADES ---
export function upgradeRoleProbability(
  userId: string,
  roleId: RoleId,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; newProbability: number; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };
  if (!ALL_BASIC_ROLES.includes(roleId)) {
    return { ok: false, status: 400, error: 'Role tidak sah atau belum dibuka.' };
  }

  const state = user.roleCharacters[roleId];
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
    `Menaik taraf kebarangkalian ${roleId} kepada ${nextProb}%.`,
    { stars: -starCost },
  );
  persistStore();

  return {
    ok: true,
    user,
    newProbability: nextProb,
    message: `Peluang mendapatkan ${roleId} meningkat kepada ${nextProb}%!`,
  };
}

export function upgradeRoleLevel(
  userId: string,
  roleId: RoleId,
  idempotencyKey?: string,
): { ok: true; user: StoredUser; newLevel: RoleLevel; message: string } | { ok: false; status: number; error: string } {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, status: 404, error: 'Akaun tidak ditemui.' };
  if (!ALL_BASIC_ROLES.includes(roleId)) {
    return { ok: false, status: 400, error: 'Role tidak sah atau belum dibuka.' };
  }

  const state = user.roleCharacters[roleId];
  if (state.level === 3) {
    return { ok: false, status: 400, error: 'Role ini sudah berada pada Level maksimum (Level 3).' };
  }

  const upgradeKey: 1 | 2 = state.level === 1 ? 1 : 2;
  const req = ROLE_LEVEL_UPGRADE_REQUIREMENTS[upgradeKey];
  if (state.cards < req.cardsRequired) {
    return {
      ok: false,
      status: 400,
      error: `Kad ${roleId} tidak mencukupi (${state.cards}/${req.cardsRequired} kad).`,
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
    `Menaik taraf ${roleId} ke Level ${req.nextLevel} (-${req.cardsRequired} kad, -${req.diamondsRequired} Diamond).`,
    { diamonds: -req.diamondsRequired },
  );
  persistStore();

  return {
    ok: true,
    user,
    newLevel: req.nextLevel,
    message: `Tahniah! ${roleId} berjaya dinaik taraf ke Level ${req.nextLevel}! Had kebarangkalian baharu dibuka.`,
  };
}

// --- AVATAR SHOP ---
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

  if (!checkAndRecordIdempotency(user, idempotencyKey)) {
    return { ok: true, user, message: 'Pembelian sedang diproses.' };
  }

  if (user.stars < avatar.starPrice) {
    return {
      ok: false,
      status: 400,
      error: `Star tidak mencukupi. Anda perlukan ${avatar.starPrice} Star untuk ${avatar.name}.`,
    };
  }

  user.stars -= avatar.starPrice;
  user.ownedAvatars.push(avatarId);
  user.selectedAvatarId = avatarId;
  logTx(user, 'AVATAR_BUY', `Membeli avatar ${avatar.name}.`, { stars: -avatar.starPrice });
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

// --- ONLINE MODE MATCH REWARD (+10 Star win, 0 Star loss, deduplicated per matchId) ---
export function recordOnlineGameOutcome(
  userId: string,
  payload: { matchId: string; won: boolean; winningTeam: 'GOOD' | 'EVIL' | 'JOKER' },
): { user: StoredUser; starsEarned: number; newlyUnlocked: AchievementProgress[]; duplicate: boolean } | null {
  const store = ensureStoreLoaded();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  const key = `online:${payload.matchId}`;
  if (user.processedGameIds.includes(key)) {
    return {
      user,
      starsEarned: 0,
      newlyUnlocked: [],
      duplicate: true,
    };
  }

  user.processedGameIds.push(key);
  if (user.processedGameIds.length > 200) {
    user.processedGameIds = user.processedGameIds.slice(-200);
  }

  const starsEarned = payload.won ? ONLINE_WIN_STARS : ONLINE_LOSS_STARS;
  user.totalGames += 1;
  if (payload.won) {
    user.wins += 1;
    user.stars += starsEarned;
    if (payload.winningTeam === 'GOOD') user.winsByTeam.good += 1;
    if (payload.winningTeam === 'EVIL') user.winsByTeam.evil += 1;
    if (payload.winningTeam === 'JOKER') user.winsByTeam.neutral += 1;
    logTx(user, 'ONLINE_MATCH_WIN', 'Ganjaran kemenangan Online Mode.', { stars: starsEarned });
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

