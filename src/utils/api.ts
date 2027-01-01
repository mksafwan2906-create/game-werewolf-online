import type { BoxId, PowerUpId } from '../shared/economy.ts';
import type {
  AdvancedRoleId,
  AnyRoleId,
  BoxOpenResult,
  ClientGameState,
  DifficultyId,
  FactRewardClaimResult,
  FactRewardPurpose,
  FactRewardSessionView,
  PowerUpClueItem,
  PublicUserProfile,
  RoleId,
  UserSettings,
  WheelSpinResult,
} from '../shared/types.ts';
import type {
  OnlineRoomCreateInput,
  OnlineRoomSnapshot,
  OnlineRoomSummary,
  ServerInfoResponse,
} from '../shared/onlineTypes.ts';
import {
  buildApiUrl,
  getEffectiveServerOrigin,
  isUsingCustomServer,
} from './serverConfig.ts';

// Token stays ONLY in JS memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function hasAuthToken(): boolean {
  return Boolean(inMemoryToken);
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(buildApiUrl(url), {
      ...options,
      headers,
    });
  } catch {
    if (isUsingCustomServer()) {
      throw new Error(
        `Tidak dapat menghubungi pelayan tersuai (${getEffectiveServerOrigin()}). Tekan "Reset ke Pelayan Lalai" di skrin ini untuk kembali ke pelayan asal.`,
      );
    }
    throw new Error(
      'Gagal menyambung ke pelayan. Sila semak sambungan internet anda dan cuba lagi.',
    );
  }

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Permintaan gagal. Sila cuba lagi.');
  }
  return data;
}

export const api = {
  async signup(payload: { fullName: string; username: string; password: string }) {
    const data = await requestJson<{ token: string; user: PublicUserProfile }>(
      '/api/auth/signup',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    setAuthToken(data.token);
    return data.user;
  },

  async login(payload: { username: string; password: string }) {
    const data = await requestJson<{ token: string; user: PublicUserProfile }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    setAuthToken(data.token);
    return data.user;
  },

  async logout() {
    if (inMemoryToken) {
      await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    setAuthToken(null);
  },

  async getProfile() {
    const data = await requestJson<{ user: PublicUserProfile }>('/api/profile');
    return data.user;
  },

  async updateSettings(settings: Partial<UserSettings>) {
    const data = await requestJson<{ user: PublicUserProfile }>('/api/profile/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    return data.user;
  },

  async sendHeartbeat() {
    return requestJson<{
      totalPlaytimeSeconds: number;
      activeDaysCount: number;
      activeDays: string[];
      playtimeByDay: Record<string, number>;
    }>('/api/profile/heartbeat', { method: 'POST' });
  },

  async getPlanStatus() {
    return requestJson<{
      prototypeConfigured: boolean;
      priceLabel: string;
      benefits: {
        stars: number;
        diamonds: number;
        adsTickets: number;
        luckyWheelSpins: number;
        directionArrow: number;
        wordClue: number;
        roleCardsEach: number;
        rareBoxClaims: number;
        rareBoxResetHours: number;
        goodBoxResetHours: number;
      };
    }>('/api/plan/status');
  },

  async selectFreePlan() {
    const data = await requestJson<{ user: PublicUserProfile }>('/api/plan/select-free', {
      method: 'POST',
    });
    return data.user;
  },

  async activateStarPlanPrototype(code: string) {
    return requestJson<{ message: string; alreadyActive: boolean; user: PublicUserProfile }>(
      '/api/plan/activate-prototype',
      {
        method: 'POST',
        body: JSON.stringify({ code }),
      },
    );
  },

  async claimTask(taskId: string) {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/tasks/claim', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('task') },
      body: JSON.stringify({ taskId }),
    });
  },

  async claimDiamondBonus() {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/tasks/diamond-bonus', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('tbonus') },
    });
  },

  async markTutorialSeen(kind: 'intro' | 'guidebook') {
    const data = await requestJson<{ user: PublicUserProfile }>('/api/profile/tutorial', {
      method: 'POST',
      body: JSON.stringify({ kind }),
    });
    return data.user;
  },

  // --- Economy ---
  async purchaseShopPackage(packageId: string) {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/shop/purchase', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('shop') },
      body: JSON.stringify({ packageId }),
    });
  },

  async buyPowerUp(powerUpId: PowerUpId, quantity = 1) {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/shop/powerup', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('pwr') },
      body: JSON.stringify({ powerUpId, quantity }),
    });
  },

  async claimDailyStar(slot: 'FREE' | 'AD_TICKET' | 'REWARDED_AD') {
    return requestJson<{ message: string; amount: number; user: PublicUserProfile }>(
      '/api/daily/star',
      {
        method: 'POST',
        headers: { 'X-Idempotency-Key': makeIdempotencyKey('daily') },
        body: JSON.stringify({ slot }),
      },
    );
  },

  async startFactReward(purpose: FactRewardPurpose) {
    const data = await requestJson<{ session: FactRewardSessionView }>('/api/fact-reward/start', {
      method: 'POST',
      body: JSON.stringify({ purpose }),
    });
    return data.session;
  },

  async cancelFactReward(sessionId: string) {
    return requestJson<{ ok: boolean; user: PublicUserProfile }>('/api/fact-reward/cancel', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    });
  },

  async claimFactReward(sessionId: string) {
    return requestJson<FactRewardClaimResult>('/api/fact-reward/claim', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('fact') },
      body: JSON.stringify({ sessionId }),
    });
  },

  async spinLuckyWheel(method: 'FREE' | 'BONUS' | 'ADS_TICKET' = 'FREE') {
    return requestJson<WheelSpinResult>('/api/wheel/spin', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('wheel') },
      body: JSON.stringify({ method }),
    });
  },

  async openBox(
    boxId: BoxId,
    method: 'FREE' | 'BONUS' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD',
  ) {
    return requestJson<BoxOpenResult>('/api/boxes/open', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('box') },
      body: JSON.stringify({ boxId, method }),
    });
  },

  async upgradeRoleProbability(roleId: AnyRoleId) {
    return requestJson<{ message: string; newProbability: number; user: PublicUserProfile }>(
      '/api/roles/upgrade-probability',
      {
        method: 'POST',
        headers: { 'X-Idempotency-Key': makeIdempotencyKey('rprob') },
        body: JSON.stringify({ roleId }),
      },
    );
  },

  async upgradeRoleLevel(roleId: AnyRoleId) {
    return requestJson<{ message: string; newLevel: 1 | 2 | 3; user: PublicUserProfile }>(
      '/api/roles/upgrade-level',
      {
        method: 'POST',
        headers: { 'X-Idempotency-Key': makeIdempotencyKey('rlvl') },
        body: JSON.stringify({ roleId }),
      },
    );
  },

  async buyAvatar(avatarId: string) {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/avatars/buy', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': makeIdempotencyKey('avt') },
      body: JSON.stringify({ avatarId }),
    });
  },

  async equipAvatar(avatarId: string) {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/avatars/equip', {
      method: 'POST',
      body: JSON.stringify({ avatarId }),
    });
  },

  // --- Game ---
  async createGame(totalPlayers: number, difficulty: DifficultyId) {
    const data = await requestJson<{ game: ClientGameState }>('/api/game/create', {
      method: 'POST',
      body: JSON.stringify({ mode: 'BASIC', totalPlayers, difficulty }),
    });
    return data.game;
  },

  async createAdvancedGame(
    totalPlayers: number,
    difficulty: DifficultyId,
    selectedAdvancedRoles: AdvancedRoleId[],
  ) {
    const data = await requestJson<{ game: ClientGameState }>('/api/game/create', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'ADVANCED',
        totalPlayers,
        difficulty,
        selectedAdvancedRoles,
      }),
    });
    return data.game;
  },

  async startNight(gameId: string) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/start-night`,
      { method: 'POST' },
    );
    return data.game;
  },

  async usePowerUp(gameId: string, powerUpId: PowerUpId) {
    return requestJson<{
      clue: PowerUpClueItem;
      user: PublicUserProfile;
      game: ClientGameState;
    }>(`/api/game/${encodeURIComponent(gameId)}/powerup`, {
      method: 'POST',
      body: JSON.stringify({ powerUpId }),
    });
  },

  async submitNightAction(
    gameId: string,
    payload: { skip?: boolean; targetId?: string | null; predictedTeam?: 'EVIL' | 'NEUTRAL' | null },
  ) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/night-action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return data.game;
  },

  async advanceNightStep(gameId: string) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/night-step`,
      { method: 'POST' },
    );
    return data.game;
  },

  async advanceMorning(gameId: string) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/advance-morning`,
      { method: 'POST' },
    );
    return data.game;
  },

  async submitJudgeAction(
    gameId: string,
    payload: { action: 'DECLINE' | 'JUDGE' | 'TIEBREAK'; targetId?: string | null },
  ) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/judge-action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return data.game;
  },

  async submitVote(gameId: string, targetId: string | null) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ targetId }),
      },
    );
    return data.game;
  },

  async advanceVoteResult(gameId: string) {
    const data = await requestJson<{ game: ClientGameState }>(
      `/api/game/${encodeURIComponent(gameId)}/advance-vote-result`,
      { method: 'POST' },
    );
    return data.game;
  },

  async abandonGame(gameId: string) {
    await requestJson<{ ok: boolean }>(`/api/game/${encodeURIComponent(gameId)}`, {
      method: 'DELETE',
    });
  },

  // --- Online Multiplayer & Moderation ---
  async getServerInfo() {
    return requestJson<ServerInfoResponse>('/api/server-info');
  },

  async listOnlineRooms() {
    const data = await requestJson<{ rooms: OnlineRoomSummary[] }>('/api/online/rooms');
    return data.rooms;
  },

  async createOnlineRoom(input: OnlineRoomCreateInput) {
    const data = await requestJson<{ snapshot: OnlineRoomSnapshot }>('/api/online/rooms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.snapshot;
  },

  async joinOnlineRoom(roomId: string) {
    const data = await requestJson<{ snapshot: OnlineRoomSnapshot }>(
      `/api/online/rooms/${encodeURIComponent(roomId.trim())}/join`,
      { method: 'POST' },
    );
    return data.snapshot;
  },

  async joinOnlineRoomByCode(code: string) {
    const normalized = code.trim().toUpperCase().replace(/[\s\-_]+/g, '');
    const data = await requestJson<{ snapshot: OnlineRoomSnapshot }>(
      '/api/online/rooms/join-code',
      {
        method: 'POST',
        body: JSON.stringify({ code: normalized }),
      },
    );
    return data.snapshot;
  },

  async lookupOnlineRoomByCode(code: string) {
    const normalized = code.trim().toUpperCase().replace(/[\s\-_]+/g, '');
    const data = await requestJson<{ room: OnlineRoomSummary }>(
      `/api/online/rooms/code/${encodeURIComponent(normalized)}`,
    );
    return data.room;
  },

  async submitModerationAppeal(reason: string) {
    return requestJson<{ message: string; user: PublicUserProfile }>('/api/moderation/appeal', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};
