import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type { BoxId, PowerUpId } from './src/shared/economy.ts';
import type {
  AdvancedRoleId,
  AnyRoleId,
  DifficultyId,
  FactRewardPurpose,
  RoleId,
  UserSettings,
} from './src/shared/types.ts';
import {
  attachOnlineWebSocket,
  createOnlineRoomForUser,
  getLanAddresses,
  getOnlineRoomLookupByCode,
  getServerInfo,
  joinOnlineRoomByCode,
  joinOnlineRoomById,
  listPublicOnlineRooms,
} from './server/onlineManager.ts';
import {
  advanceFromMorning,
  advanceFromVoteResult,
  advanceNightTurnStep,
  createGameSession,
  deleteGameForUser,
  getActiveGameForUser,
  getGameByIdForUser,
  projectClientGameState,
  startNightPhase,
  submitHumanNightAction,
  submitHumanVote,
  usePowerUpInGame,
} from './server/gameEngine.ts';
import {
  ADV_MAX_PLAYERS,
  ADV_MIN_PLAYERS,
  advanceAdvancedFromMorning,
  advanceAdvancedFromVoteResult,
  advanceAdvancedNightTurnStep,
  createAdvancedGameSession,
  deleteAdvancedGameForUser,
  getActiveAdvancedGameForUser,
  getAdvancedGameByIdForUser,
  isValidAdvancedRoleId,
  projectAdvancedClientGameState,
  startAdvancedNightPhase,
  submitAdvancedHumanNightAction,
  submitAdvancedHumanVote,
  submitJudgeAction,
  usePowerUpInAdvancedGame,
} from './server/advancedGameEngine.ts';
import {
  activateStarPlanPrototype,
  authenticateUser,
  buyAvatar,
  buyPowerUp,
  cancelFactRewardSession,
  claimDailyStar,
  claimDailyTask,
  claimDiamondBonusTicket,
  claimFactRewardSession,
  createSessionToken,
  createUser,
  equipAvatar,
  getMissingAdvancedRolesForUser,
  getStarPlanPrototypeStatus,
  getUserByToken,
  markUserTutorialSeen,
  openRewardBox,
  purchaseShopPackage,
  recordUserHeartbeat,
  revokeSessionToken,
  selectFreePlan,
  spinLuckyWheel,
  startFactRewardSession,
  submitModerationAppeal,
  toPublicProfile,
  updateUserSettings,
  upgradeRoleLevel,
  upgradeRoleProbability,
  type StoredUser,
} from './server/store.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length >= 20 ? token : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Pengesahan diperlukan. Sila Log In semula.' });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesi tamat tempoh atau tidak sah. Sila Log In semula.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function extractIdempotencyKey(req: Request): string | undefined {
  const h = req.headers['x-idempotency-key'];
  if (typeof h === 'string' && h.trim()) return h.trim();
  if (typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()) {
    return req.body.idempotencyKey.trim();
  }
  return undefined;
}

function isValidDifficulty(val: unknown): val is DifficultyId {
  return val === 'EASY' || val === 'NORMAL' || val === 'HARD';
}

function isValidPowerUpId(val: unknown): val is PowerUpId {
  return val === 'directionArrow' || val === 'wordClue';
}

function isValidBoxId(val: unknown): val is BoxId {
  return val === 'RARE' || val === 'GOOD' || val === 'LEGENDS';
}

function isValidRoleId(val: unknown): val is RoleId {
  return (
    val === 'PEMBUNUH' ||
    val === 'DOKTOR' ||
    val === 'DETEKTIF' ||
    val === 'PERAMAL' ||
    val === 'VILLAGER' ||
    val === 'JOKER'
  );
}

function isValidAnyRoleId(val: unknown): val is AnyRoleId {
  return isValidRoleId(val) || isValidAdvancedRoleId(val);
}

function isSafeLanCorsOrigin(origin: string, reqHost?: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (reqHost && parsed.host === reqHost) return true;
    const h = parsed.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) {
      return true;
    }
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    const match172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
    if (match172) {
      const second = Number(match172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function startServer(): Promise<void> {
  const port = Number(process.env.PORT) || 3000;
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = req.headers.origin;
    if (typeof origin === 'string' && isSafeLanCorsOrigin(origin, req.headers.host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Idempotency-Key');
    }
    if (req.method === 'OPTIONS' && req.path.startsWith('/api')) {
      res.status(204).end();
      return;
    }
    next();
  });

  // --- SERVER DISCOVERY (PUBLIC FOR LAN / MULTI-DEVICE DIAGNOSTICS) ---
  app.get('/api/server-info', (_req: Request, res: Response) => {
    res.json(getServerInfo(port));
  });

  // --- AUTH ROUTES ---
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName.length < 2 || fullName.length > 60) {
      res.status(400).json({ error: 'Nama penuh mestilah antara 2 hingga 60 aksara.' });
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) {
      res.status(400).json({
        error: 'Username mestilah 3 hingga 24 aksara (huruf, nombor, titik, sengkang atau garis bawah sahaja).',
      });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'Password mestilah sekurang-kurangnya 6 aksara.' });
      return;
    }

    try {
      const user = createUser(fullName, username, password);
      const token = createSessionToken(user.id);
      res.status(201).json({
        token,
        user: toPublicProfile(user),
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'USERNAME_EXISTS') {
        res.status(409).json({ error: 'Username ini sudah didaftarkan. Sila pilih username lain atau Log In.' });
        return;
      }
      res.status(500).json({ error: 'Gagal mendaftarkan akaun. Sila cuba sebentar lagi.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Sila masukkan username dan password anda.' });
      return;
    }

    const user = authenticateUser(username, password);
    if (!user) {
      res.status(401).json({ error: 'Username atau password tidak tepat.' });
      return;
    }

    const token = createSessionToken(user.id);
    res.json({
      token,
      user: toPublicProfile(user),
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authToken) {
      revokeSessionToken(req.authToken);
    }
    res.json({ ok: true });
  });

  // --- PROFILE & SETTINGS ROUTES ---
  app.get('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: toPublicProfile(req.authUser!) });
  });

  app.patch('/api/profile/settings', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<UserSettings>;
    const updated = updateUserSettings(req.authUser!.id, {
      theme: body?.theme,
      musicEnabled: body?.musicEnabled,
      musicVolume: body?.musicVolume,
      sfxEnabled: body?.sfxEnabled,
      sfxVolume: body?.sfxVolume,
      displayMode: body?.displayMode,
      language: body?.language,
    });
    if (!updated.ok) {
      res.status(updated.status).json({ error: updated.error });
      return;
    }
    res.json({ user: toPublicProfile(updated.user) });
  });

  app.post('/api/profile/heartbeat', requireAuth, (req: AuthedRequest, res: Response) => {
    const updated = recordUserHeartbeat(req.authUser!.id);
    if (!updated) {
      res.status(404).json({ error: 'Akaun tidak ditemui.' });
      return;
    }
    res.json({
      totalPlaytimeSeconds: updated.totalPlaytimeSeconds,
      activeDaysCount: updated.activeDays.length,
      activeDays: updated.activeDays,
      playtimeByDay: updated.playtimeByDay,
    });
  });

  app.post('/api/profile/tutorial', requireAuth, (req: AuthedRequest, res: Response) => {
    const kind = req.body?.kind;
    if (kind !== 'intro' && kind !== 'guidebook') {
      res.status(400).json({ error: 'Jenis panduan tidak sah.' });
      return;
    }
    const field = kind === 'intro' ? 'hasSeenIntroTutorial' : 'hasSeenGuidebook';
    const updated = markUserTutorialSeen(req.authUser!.id, field, true);
    if (!updated) {
      res.status(404).json({ error: 'Akaun tidak ditemui.' });
      return;
    }
    res.json({ user: toPublicProfile(updated) });
  });

  // --- PELAN & AKSES PROTOTAIP ---
  app.get('/api/plan/status', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.json(getStarPlanPrototypeStatus());
  });

  app.post('/api/plan/select-free', requireAuth, (req: AuthedRequest, res: Response) => {
    const updated = selectFreePlan(req.authUser!.id);
    if (!updated) {
      res.status(404).json({ error: 'Akaun tidak ditemui.' });
      return;
    }
    res.json({ user: toPublicProfile(updated) });
  });

  app.post('/api/plan/activate-prototype', requireAuth, (req: AuthedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const outcome = activateStarPlanPrototype(req.authUser!.id, code);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({
      message: outcome.message,
      alreadyActive: outcome.alreadyActive,
      user: toPublicProfile(outcome.user),
    });
  });

  // --- TUGASAN HARIAN ---
  app.post('/api/tasks/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const taskId = typeof req.body?.taskId === 'string' ? req.body.taskId.trim() : '';
    const outcome = claimDailyTask(req.authUser!.id, taskId, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  app.post('/api/tasks/diamond-bonus', requireAuth, (req: AuthedRequest, res: Response) => {
    const outcome = claimDiamondBonusTicket(req.authUser!.id, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  // --- ECONOMY ROUTES (SERVER-AUTHORITATIVE & ANTI-CHEAT) ---
  app.post('/api/shop/purchase', requireAuth, (req: AuthedRequest, res: Response) => {
    const packageId = typeof req.body?.packageId === 'string' ? req.body.packageId : '';
    const outcome = purchaseShopPackage(req.authUser!.id, packageId, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  app.post('/api/shop/powerup', requireAuth, (req: AuthedRequest, res: Response) => {
    const powerUpId = req.body?.powerUpId;
    const quantity = Number(req.body?.quantity ?? 1);
    if (!isValidPowerUpId(powerUpId)) {
      res.status(400).json({ error: 'Power-up tidak sah.' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 10) {
      res.status(400).json({ error: 'Kuantiti tidak sah (1 hingga 10 sahaja).' });
      return;
    }
    const outcome = buyPowerUp(req.authUser!.id, powerUpId, quantity, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  app.post('/api/daily/star', requireAuth, (req: AuthedRequest, res: Response) => {
    const slot = req.body?.slot;
    if (slot !== 'FREE' && slot !== 'AD_TICKET' && slot !== 'REWARDED_AD') {
      res.status(400).json({ error: 'Pilihan tuntutan harian tidak sah.' });
      return;
    }
    const outcome = claimDailyStar(req.authUser!.id, slot, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({
      message: outcome.message,
      amount: outcome.amount,
      user: toPublicProfile(outcome.user),
    });
  });

  // --- 30-SECOND FACT REWARD ROUTES (SERVER-VALIDATED) ---
  app.post('/api/fact-reward/start', requireAuth, (req: AuthedRequest, res: Response) => {
    const purpose = req.body?.purpose;
    if (
      purpose !== 'DAILY_STAR' &&
      purpose !== 'RARE_BOX' &&
      purpose !== 'GOOD_BOX' &&
      purpose !== 'LUCKY_WHEEL'
    ) {
      res.status(400).json({ error: 'Tujuan sesi Fact Reward tidak sah.' });
      return;
    }
    const outcome = startFactRewardSession(req.authUser!.id, purpose as FactRewardPurpose);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json({ session: outcome.session });
  });

  app.post('/api/fact-reward/cancel', requireAuth, (req: AuthedRequest, res: Response) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!sessionId) {
      res.status(400).json({ error: 'ID sesi tidak sah.' });
      return;
    }
    const outcome = cancelFactRewardSession(req.authUser!.id, sessionId);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true, user: toPublicProfile(outcome.user) });
  });

  app.post('/api/fact-reward/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!sessionId) {
      res.status(400).json({ error: 'ID sesi tidak sah.' });
      return;
    }
    const outcome = claimFactRewardSession(req.authUser!.id, sessionId, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.result);
  });

  app.post('/api/wheel/spin', requireAuth, (req: AuthedRequest, res: Response) => {
    const rawMethod = req.body?.method;
    const method: 'FREE' | 'BONUS' | 'ADS_TICKET' =
      rawMethod === 'BONUS' || rawMethod === 'ADS_TICKET' ? rawMethod : 'FREE';
    const outcome = spinLuckyWheel(req.authUser!.id, method, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.result);
  });

  app.post('/api/boxes/open', requireAuth, (req: AuthedRequest, res: Response) => {
    const boxId = req.body?.boxId;
    const method = req.body?.method;
    if (!isValidBoxId(boxId)) {
      res.status(400).json({ error: 'Jenis kotak tidak sah.' });
      return;
    }
    if (
      method !== 'FREE' &&
      method !== 'BONUS' &&
      method !== 'DIAMOND' &&
      method !== 'ADS_TICKET' &&
      method !== 'FACT_REWARD'
    ) {
      res.status(400).json({ error: 'Kaedah pembukaan kotak tidak sah.' });
      return;
    }
    const outcome = openRewardBox(req.authUser!.id, boxId, method, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.result);
  });

  app.post('/api/roles/upgrade-probability', requireAuth, (req: AuthedRequest, res: Response) => {
    const roleId = req.body?.roleId;
    if (!isValidAnyRoleId(roleId)) {
      res.status(400).json({ error: 'Role tidak sah.' });
      return;
    }
    const outcome = upgradeRoleProbability(req.authUser!.id, roleId, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({
      message: outcome.message,
      newProbability: outcome.newProbability,
      user: toPublicProfile(outcome.user),
    });
  });

  app.post('/api/roles/upgrade-level', requireAuth, (req: AuthedRequest, res: Response) => {
    const roleId = req.body?.roleId;
    if (!isValidAnyRoleId(roleId)) {
      res.status(400).json({ error: 'Role tidak sah.' });
      return;
    }
    const outcome = upgradeRoleLevel(req.authUser!.id, roleId, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({
      message: outcome.message,
      newLevel: outcome.newLevel,
      user: toPublicProfile(outcome.user),
    });
  });

  app.post('/api/avatars/buy', requireAuth, (req: AuthedRequest, res: Response) => {
    const avatarId = typeof req.body?.avatarId === 'string' ? req.body.avatarId : '';
    const outcome = buyAvatar(req.authUser!.id, avatarId, extractIdempotencyKey(req));
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  app.post('/api/avatars/equip', requireAuth, (req: AuthedRequest, res: Response) => {
    const avatarId = typeof req.body?.avatarId === 'string' ? req.body.avatarId : '';
    const outcome = equipAvatar(req.authUser!.id, avatarId);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  // --- GAME ROUTES (SERVER-AUTHORITATIVE HOST: BASIC & ADVANCED MODES) ---
  app.post('/api/game/create', requireAuth, (req: AuthedRequest, res: Response) => {
    const mode = req.body?.mode === 'ADVANCED' ? 'ADVANCED' : 'BASIC';
    const totalPlayersRaw = Number(req.body?.totalPlayers);
    const difficultyRaw = req.body?.difficulty;

    if (!isValidDifficulty(difficultyRaw)) {
      res.status(400).json({ error: 'Tahap kesukaran tidak sah.' });
      return;
    }

    const displayName = req.authUser!.fullName.split(' ')[0] || req.authUser!.username;

    if (mode === 'ADVANCED') {
      if (
        !Number.isInteger(totalPlayersRaw) ||
        totalPlayersRaw < ADV_MIN_PLAYERS ||
        totalPlayersRaw > ADV_MAX_PLAYERS
      ) {
        res.status(400).json({
          error: `Jumlah pemain Mod Lanjutan mestilah antara ${ADV_MIN_PLAYERS} hingga ${ADV_MAX_PLAYERS} orang.`,
        });
        return;
      }
      const rawRoles: unknown[] = Array.isArray(req.body?.selectedAdvancedRoles)
        ? req.body.selectedAdvancedRoles
        : [];
      const validRoles = rawRoles.filter((v): v is AdvancedRoleId => isValidAdvancedRoleId(v));
      const uniqueRoles: AdvancedRoleId[] = [...new Set(validRoles)];
      if (uniqueRoles.length !== rawRoles.length || uniqueRoles.length < 1 || uniqueRoles.length > 6) {
        res.status(400).json({
          error: 'Sila pilih antara 1 hingga 6 Peranan Lanjutan yang sah tanpa pendua.',
        });
        return;
      }
      const missingRoles = getMissingAdvancedRolesForUser(req.authUser!, uniqueRoles);
      if (missingRoles.length > 0) {
        const isEn = req.authUser!.settings?.language === 'en';
        res.status(403).json({
          error: isEn
            ? `These Advanced Roles are still locked on your account: ${missingRoles.join(', ')}. Open a Good Box or Legends Box to obtain them!`
            : `Kad Peranan Lanjutan berikut belum dimiliki: ${missingRoles.join(', ')}. Buka Kotak Good atau Kotak Legends untuk mendapatkannya!`,
          lockedRoles: missingRoles,
        });
        return;
      }
      // Clear any previous Basic game owned by this user so /current stays unambiguous
      deleteGameForUser(req.authUser!.id);
      const advSession = createAdvancedGameSession(
        req.authUser!.id,
        displayName,
        totalPlayersRaw,
        difficultyRaw,
        uniqueRoles,
      );
      res.status(201).json({ game: projectAdvancedClientGameState(advSession) });
      return;
    }

    if (!Number.isFinite(totalPlayersRaw) || totalPlayersRaw < 6 || totalPlayersRaw > 10) {
      res.status(400).json({ error: 'Jumlah pemain mestilah antara 6 hingga 10 orang.' });
      return;
    }

    deleteAdvancedGameForUser(req.authUser!.id);
    const session = createGameSession(
      req.authUser!.id,
      displayName,
      totalPlayersRaw,
      difficultyRaw,
    );
    res.status(201).json({ game: projectClientGameState(session) });
  });

  app.get('/api/game/current', requireAuth, (req: AuthedRequest, res: Response) => {
    const adv = getActiveAdvancedGameForUser(req.authUser!.id);
    if (adv) {
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }
    const session = getActiveGameForUser(req.authUser!.id);
    if (!session) {
      res.json({ game: null });
      return;
    }
    res.json({ game: projectClientGameState(session) });
  });

  app.post('/api/game/:id/start-night', requireAuth, (req: AuthedRequest, res: Response) => {
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      if (adv.phase !== 'ROLE_REVEAL') {
        res.status(400).json({ error: 'Permainan sudah pun bermula.' });
        return;
      }
      startAdvancedNightPhase(adv);
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }
    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    if (session.phase !== 'ROLE_REVEAL') {
      res.status(400).json({ error: 'Permainan sudah pun bermula.' });
      return;
    }
    startNightPhase(session);
    res.json({ game: projectClientGameState(session) });
  });

  app.post('/api/game/:id/powerup', requireAuth, (req: AuthedRequest, res: Response) => {
    const powerUpId = req.body?.powerUpId;
    if (!isValidPowerUpId(powerUpId)) {
      res.status(400).json({ error: 'Power-up tidak sah.' });
      return;
    }
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      const outcome = usePowerUpInAdvancedGame(adv, powerUpId);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({
        clue: outcome.clue,
        user: outcome.user,
        game: projectAdvancedClientGameState(adv),
      });
      return;
    }
    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    const outcome = usePowerUpInGame(session, powerUpId);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({
      clue: outcome.clue,
      user: outcome.user,
      game: projectClientGameState(session),
    });
  });

  app.post('/api/game/:id/night-action', requireAuth, (req: AuthedRequest, res: Response) => {
    const skip = Boolean(req.body?.skip);
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : null;
    const predictedTeam =
      req.body?.predictedTeam === 'EVIL' || req.body?.predictedTeam === 'NEUTRAL'
        ? req.body.predictedTeam
        : null;

    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      const outcome = submitAdvancedHumanNightAction(adv, { skip, targetId, predictedTeam });
      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }

    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    const outcome = submitHumanNightAction(session, { skip, targetId });
    if (!outcome.ok) {
      res.status(400).json({ error: outcome.error });
      return;
    }
    res.json({ game: projectClientGameState(session) });
  });

  app.post('/api/game/:id/night-step', requireAuth, (req: AuthedRequest, res: Response) => {
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      if (adv.phase === 'NIGHT_ACTION') {
        advanceAdvancedNightTurnStep(adv);
      }
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }
    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    if (session.phase !== 'NIGHT_ACTION') {
      res.json({ game: projectClientGameState(session) });
      return;
    }
    advanceNightTurnStep(session);
    res.json({ game: projectClientGameState(session) });
  });

  app.post('/api/game/:id/advance-morning', requireAuth, (req: AuthedRequest, res: Response) => {
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      if (adv.phase !== 'MORNING_REPORT') {
        res.status(400).json({ error: 'Sekarang bukan fasa laporan pagi.' });
        return;
      }
      advanceAdvancedFromMorning(adv);
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }
    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    if (session.phase !== 'MORNING_REPORT') {
      res.status(400).json({ error: 'Sekarang bukan fasa laporan pagi.' });
      return;
    }
    advanceFromMorning(session);
    res.json({ game: projectClientGameState(session) });
  });

  app.post('/api/game/:id/judge-action', requireAuth, (req: AuthedRequest, res: Response) => {
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (!adv) {
      res.status(404).json({ error: 'Sesi Mod Lanjutan tidak ditemui.' });
      return;
    }
    const action = req.body?.action;
    if (action !== 'DECLINE' && action !== 'JUDGE' && action !== 'TIEBREAK') {
      res.status(400).json({ error: 'Tindakan The Judge tidak sah.' });
      return;
    }
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : null;
    const outcome = submitJudgeAction(adv, { action, targetId });
    if (!outcome.ok) {
      res.status(400).json({ error: outcome.error });
      return;
    }
    res.json({ game: projectAdvancedClientGameState(adv) });
  });

  app.post('/api/game/:id/vote', requireAuth, (req: AuthedRequest, res: Response) => {
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : null;
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      const outcome = submitAdvancedHumanVote(adv, targetId);
      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }
    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    const outcome = submitHumanVote(session, targetId);
    if (!outcome.ok) {
      res.status(400).json({ error: outcome.error });
      return;
    }
    res.json({ game: projectClientGameState(session) });
  });

  app.post('/api/game/:id/advance-vote-result', requireAuth, (req: AuthedRequest, res: Response) => {
    const adv = getAdvancedGameByIdForUser(req.params.id, req.authUser!.id);
    if (adv) {
      if (adv.phase !== 'VOTE_RESULT') {
        res.status(400).json({ error: 'Tiada keputusan undian untuk diteruskan.' });
        return;
      }
      advanceAdvancedFromVoteResult(adv);
      res.json({ game: projectAdvancedClientGameState(adv) });
      return;
    }
    const session = getGameByIdForUser(req.params.id, req.authUser!.id);
    if (!session) {
      res.status(404).json({ error: 'Sesi permainan tidak ditemui.' });
      return;
    }
    if (session.phase !== 'VOTE_RESULT') {
      res.status(400).json({ error: 'Tiada keputusan undian untuk diteruskan.' });
      return;
    }
    advanceFromVoteResult(session);
    res.json({ game: projectClientGameState(session) });
  });

  app.delete('/api/game/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    deleteGameForUser(req.authUser!.id, req.params.id);
    deleteAdvancedGameForUser(req.authUser!.id, req.params.id);
    res.json({ ok: true });
  });

  // --- ONLINE MULTIPLAYER & MODERATION APPEAL ROUTES ---
  app.get('/api/online/rooms', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ rooms: listPublicOnlineRooms() });
  });

  app.post('/api/online/rooms', requireAuth, (req: AuthedRequest, res: Response) => {
    const roomType = req.body?.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY';
    const gameMode = req.body?.gameMode === 'ADVANCED' ? 'ADVANCED' : 'BASIC';
    const maxPlayers = Number(req.body?.maxPlayers ?? (gameMode === 'ADVANCED' ? 7 : 6));
    const isPublic = req.body?.isPublic !== false;
    const selectedAdvancedRoles = Array.isArray(req.body?.selectedAdvancedRoles)
      ? req.body.selectedAdvancedRoles
      : [];
    const outcome = createOnlineRoomForUser(req.authUser!.id, {
      roomType,
      gameMode,
      maxPlayers,
      isPublic,
      selectedAdvancedRoles,
    });
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json({ snapshot: outcome.snapshot });
  });

  app.post('/api/online/rooms/join-code', requireAuth, (req: AuthedRequest, res: Response) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const outcome = joinOnlineRoomByCode(req.authUser!.id, rawCode);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ snapshot: outcome.snapshot });
  });

  app.post('/api/online/rooms/:roomId/join', requireAuth, (req: AuthedRequest, res: Response) => {
    const roomId = req.params.roomId || '';
    const outcome = joinOnlineRoomById(req.authUser!.id, roomId);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ snapshot: outcome.snapshot });
  });

  app.get('/api/online/rooms/code/:code', requireAuth, (req: AuthedRequest, res: Response) => {
    const outcome = getOnlineRoomLookupByCode(req.params.code || '');
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ room: outcome.room });
  });

  app.post('/api/moderation/appeal', requireAuth, (req: AuthedRequest, res: Response) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    const outcome = submitModerationAppeal(req.authUser!.id, reason);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ message: outcome.message, user: toPublicProfile(outcome.user) });
  });

  // Fallback for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Laluan API tidak ditemui.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Binaan produksi tidak ditemui.');
      }
    });
  }

  const httpServer = http.createServer(app);
  attachOnlineWebSocket(httpServer);
  httpServer.listen(port, '0.0.0.0', () => {
    const info = getServerInfo(port);
    console.log(
      `WEREWOLF: THE BROKEN ROLES aktif di port ${port} (HTTP + WS /ws) · Server ID: ${info.serverId}`,
    );
    const lanIps = getLanAddresses();
    if (lanIps.length > 0) {
      console.log(`Mod LAN (Wi-Fi/Hotspot): ${lanIps.map((ip) => `http://${ip}:${port}`).join(' | ')}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Gagal memulakan pelayan:', err);
  process.exit(1);
});
