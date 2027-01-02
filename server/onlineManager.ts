import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ALL_ADVANCED_ROLE_IDS,
  BASE_ROLE_PROBABILITY,
} from '../src/shared/economy.ts';
import { roleLabel } from '../src/shared/i18n.ts';
import {
  BOTS_ROOM_MIN_BOTS,
  BOTS_ROOM_MIN_HUMANS,
  DISCUSSION_DURATION_SECONDS,
  JUDGE_DURATION_SECONDS,
  MORNING_REPORT_SECONDS,
  NIGHT_TURN_TIMEOUT_SECONDS,
  ONLINE_ADV_MAX_PLAYERS,
  ONLINE_MAX_PLAYERS,
  ONLINE_MIN_PLAYERS,
  ROLE_REVEAL_SECONDS,
  SKIP_VOTE_ID,
  VOTE_RESULT_SECONDS,
  VOTING_DURATION_SECONDS,
  getOnlineAdvancedMinPlayers,
  getOnlineMaxAllowedHumans,
  normalizeOnlineGameMode,
  type ChatChannel,
  type OnlineChatMessage,
  type OnlineGameMode,
  type OnlineGamePhase,
  type OnlineGameResult,
  type OnlineHostLogItem,
  type OnlinePlayerView,
  type OnlineRoomCreateInput,
  type OnlineRoomSnapshot,
  type OnlineRoomStatus,
  type OnlineRoomSummary,
  type OnlineRoomType,
  type OnlineVoiceParticipant,
  type OnlineVoicePermissions,
  type ServerInfoResponse,
} from '../src/shared/onlineTypes.ts';
import type {
  AdvancedPrivateStatus,
  AdvancedRoleId,
  AnyNightSequenceRole,
  AnyRoleId,
  GameReportEvent,
  GameReportSection,
  JudgePromptState,
  MorningOutcomeKind,
  MorningRoleReportItem,
  NightActionPrompt,
  NightTurnItem,
  NightTurnStatus,
  ReportEventKind,
  TeamId,
  VoteTallyItem,
  WinnerOutcome,
} from '../src/shared/types.ts';
import { pickBotActionDelayMs, pickPureBotNightTurnMs } from './botTiming.ts';
import { moderateChatMessage } from './moderation.ts';
import {
  assignOnlineRolesWeighted,
  buildOnlineRolePool,
  buildVoicePermissionsForSeat,
  evaluateOnlineWinCondition,
  getOnlineNightSequence,
  getOnlineRolePoolError,
  getRoleDisplayLabel,
  getRoleMalayLabel,
  getRoleTeam,
  getRoleTeamLabel,
  getVoiceAudienceChannel,
  isSeatEvil,
  processOnlineDeathQueue,
  sanitizeSelectedAdvancedRoles,
  type DeathCascadeItem,
  type OwnershipCandidate,
} from './onlineRoleLogic.ts';
import {
  findUserById,
  getUserByToken,
  recordAssignedRoleHistory,
  recordChatViolation,
  recordOnlineGameOutcome,
  toPublicProfile,
} from './store.ts';

const ONLINE_BOT_NAMES = [
  'Afiq',
  'Nadia',
  'Haziq',
  'Balqis',
  'Rizal',
  'Farah',
  'Danial',
  'Sofea',
  'Irfan',
  'Aina',
  'Syafiq',
  'Maira',
  'Hakim',
  'Zara',
  'Arif',
  'Hannah',
  'Fikri',
  'Laila',
  'Imran',
  'Damia',
];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const NIGHT_META: Record<
  AnyNightSequenceRole,
  { displayLabel: string; malayName: string; instruction: string; completedNote: string }
> = {
  THIEF: {
    displayLabel: 'THIEF',
    malayName: 'The Thief',
    instruction: 'The Thief sedang memilih seorang pemain untuk mencuri peranan malam pertama.',
    completedNote: 'The Thief telah selesai membuat pilihan.',
  },
  GUARDIAN: {
    displayLabel: 'GUARDIAN',
    malayName: 'Guardian',
    instruction: 'Guardian sedang memilih seorang pemain untuk dilindungi malam ini.',
    completedNote: 'Guardian telah selesai melindungi seorang pemain.',
  },
  DEVIL: {
    displayLabel: 'DEVIL',
    malayName: 'Devil',
    instruction: 'Devil sedang mengikat seorang pemain dengan Shadow Bond.',
    completedNote: 'Devil telah selesai mengikat mangsa Shadow Bond.',
  },
  PEMBUNUH: {
    displayLabel: 'KILLER',
    malayName: 'Pembunuh',
    instruction: 'Pembunuh sedang memilih seorang mangsa dalam kegelapan malam.',
    completedNote: 'Pembunuh telah selesai membuat pilihan.',
  },
  DOKTOR: {
    displayLabel: 'DOCTOR',
    malayName: 'Doktor',
    instruction: 'Doktor sedang memilih seorang pemain untuk dilindungi malam ini.',
    completedNote: 'Doktor telah selesai membuat pilihan.',
  },
  DETEKTIF: {
    displayLabel: 'DETECTIVE',
    malayName: 'Detektif',
    instruction: 'Detektif sedang meneliti saspek untuk melepaskan tembakan.',
    completedNote: 'Detektif telah selesai membuat pilihan.',
  },
  PERAMAL: {
    displayLabel: 'SEER',
    malayName: 'Peramal',
    instruction: 'Peramal sedang memutuskan sama ada mahu membuat ramalan malam ini.',
    completedNote: 'Peramal telah selesai membuat keputusan.',
  },
  ENVIOUS: {
    displayLabel: 'ENVIOUS',
    malayName: 'The Envious',
    instruction: 'The Envious sedang menilai perasaannya dalam kesunyian malam.',
    completedNote: 'The Envious telah menamatkan gilirannya.',
  },
  COPIER: {
    displayLabel: 'COPIER',
    malayName: 'Copier',
    instruction: 'Copier sedang memilih satu sasaran kekal untuk disalin.',
    completedNote: 'Copier telah menetapkan sasaran kekalnya.',
  },
};

interface RoomSeat {
  id: string;
  userId: string | null;
  name: string;
  isHuman: boolean;
  connected: boolean;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  role: AnyRoleId | null;
  originalRole: AnyRoleId | null;
  team: TeamId | null;
  eliminatedAtRound: number | null;
  eliminatedReason: string | null;
  stayedForRematch: boolean;
  // Advanced per-seat state
  enviousState: 'ENVIOUS' | 'LOVING' | null;
  enviousNightsSpent: number;
  enviousLovedPlayerId: string | null;
  enviousBanner: 'ENTERED_LOVING' | 'LOST_LOVE' | null;
  // Voice status
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
}

interface PendingNightChoice {
  thiefTargetId: string | null;
  guardianTargetId: string | null;
  devilTargetId: string | null;
  killerTargetId: string | null;
  doctorTargetId: string | null;
  detectiveTargetId: string | null;
  seerWantsPredict: boolean;
  seerTargetId: string | null;
  seerPredictedTeam: 'EVIL' | 'NEUTRAL' | null;
  enviousTargetId: string | null;
  copierTargetId: string | null;
  submittedSeatRoles: Set<string>;
  completedNightRoles: Set<AnyNightSequenceRole>;
}

interface MatchState {
  matchId: string;
  phase: OnlineGamePhase;
  round: number;
  phaseEndsAtMs: number | null;
  hostLogs: OnlineHostLogItem[];
  nightSequence: AnyNightSequenceRole[];
  nightTurnStatuses: Record<AnyNightSequenceRole, NightTurnStatus>;
  nightTurnIndex: number;
  nightStepAwaitingHuman: boolean;
  nightAllTurnsDone: boolean;
  pendingNight: PendingNightChoice;
  nightRoleReports: MorningRoleReportItem[];
  lastMorningRoleReports: MorningRoleReportItem[];
  // Persistent match rules state
  doctorSelfHealUsed: boolean;
  guardianLastTargetId: string | null;
  guardianCurrentProtectedId: string | null;
  guardianBrokenByDevilThisNight: boolean;
  devilBondTargetId: string | null;
  copierTargetId: string | null;
  copierOwnerSeatId: string | null;
  thiefHasStolen: boolean;
  thiefAttemptedSeatIds: string[];
  thiefFormerSeatIds: string[];
  thiefFinalSeatId: string | null;
  thiefStolenFromName: string | null;
  enviousResetTonightIds: string[];
  // Judge state during voting
  judgeSubPhase: 'NONE' | 'DECISION' | 'TIEBREAK';
  judgeDeclinedThisRound: boolean;
  judgeStatusNote: string | null;
  tiedCandidateIds: string[];
  // Voting
  votes: Record<string, string>;
  voteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  // Chronological reports (role-vs-role only)
  reportArchive: GameReportSection[];
  reportEventKeys: Set<string>;
  currentNightReportKey: string | null;
  // Result
  winner: WinnerOutcome | null;
  winnerTitle: string | null;
  winnerReason: string | null;
  copierWinnerName: string | null;
  rewardsByUserId: Record<string, { starsEarned: number; diamondsEarned: number; userWon: boolean }>;
  // Internal killer/attack tracking for morning role reports
  killerAttackResolvedThisNight: boolean;
  killerShotBlockedByGuardian: boolean;
  killerShotSavedByDoctor: boolean;
  killerTargetRole: AnyRoleId | null;
  killerEliminatedVictim: boolean;
}

interface OnlineRoom {
  roomId: string;
  code: string;
  creatorUserId: string;
  creatorName: string;
  hostPlayerId: string;
  hostUserId: string;
  hostName: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  selectedAdvancedRoles: AdvancedRoleId[];
  isPublic: boolean;
  status: OnlineRoomStatus;
  maxPlayers: number;
  createdAt: string;
  seats: RoomSeat[];
  lobbyChat: OnlineChatMessage[];
  livingChat: OnlineChatMessage[];
  deadChat: OnlineChatMessage[];
  match: MatchState | null;
  timer: ReturnType<typeof setTimeout> | null;
  botTimers: Array<ReturnType<typeof setTimeout>>;
}

interface ClientConnection {
  ws: WebSocket;
  userId: string;
  username: string;
  fullName: string;
  roomId: string | null;
  alive: boolean;
}

interface PersistedWaitingRoom {
  roomId: string;
  code: string;
  creatorUserId?: string;
  creatorName?: string;
  hostPlayerId: string;
  hostUserId: string;
  hostName: string;
  roomType: OnlineRoomType;
  gameMode: unknown; // Normalized on load to eliminate legacy CRAZY
  selectedAdvancedRoles?: unknown;
  isPublic: boolean;
  maxPlayers: number;
  createdAt: string;
  seats: Array<{
    id: string;
    userId: string | null;
    name: string;
    isHuman: boolean;
    avatarIndex: number;
    selectedAvatarId?: string;
    stayedForRematch: boolean;
  }>;
  lobbyChat: OnlineChatMessage[];
}

const DATA_DIR = path.resolve(process.env.WEREWOLF_DATA_DIR || path.join(process.cwd(), 'data'));
const ROOMS_FILE = path.join(DATA_DIR, 'werewolf-rooms.json');
const SERVER_INSTANCE_ID = crypto.randomBytes(4).toString('hex').toUpperCase();

const roomsById = new Map<string, OnlineRoom>();
const roomIdByCode = new Map<string, string>();
const userActiveRoom = new Map<string, string>();
const closedRoomCodes = new Map<string, { reason: string; at: number }>();
const connectionsByUser = new Map<string, Set<ClientConnection>>();

let wssInstance: WebSocketServer | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let roomsLoaded = false;

export function normalizeRoomCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function generateUniqueRoomCode(): string {
  for (let attempt = 0; attempt < 120; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
    if (!roomIdByCode.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return crypto.randomInt(0, maxExclusive);
}

function pickRandom<T>(items: T[]): T {
  return items[randomInt(items.length)];
}

function clearRoomTimers(room: OnlineRoom): void {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
  for (const t of room.botTimers) {
    clearTimeout(t);
  }
  room.botTimers = [];
}

function scheduleRoomTimer(room: OnlineRoom, ms: number, fn: () => void): void {
  if (room.timer) clearTimeout(room.timer);
  room.timer = setTimeout(() => {
    room.timer = null;
    fn();
  }, Math.max(50, ms));
}

function scheduleBotTimer(room: OnlineRoom, ms: number, fn: () => void): void {
  const t = setTimeout(() => {
    room.botTimers = room.botTimers.filter((x) => x !== t);
    fn();
  }, Math.max(50, ms));
  room.botTimers.push(t);
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket race
    }
  }
}

function sendToUser(userId: string, payload: unknown): void {
  const conns = connectionsByUser.get(userId);
  if (!conns) return;
  for (const c of conns) {
    sendJson(c.ws, payload);
  }
}

function getSeatByUserId(room: OnlineRoom, userId: string): RoomSeat | undefined {
  return room.seats.find((s) => s.isHuman && s.userId === userId);
}

function getSeatById(room: OnlineRoom, seatId: string): RoomSeat | undefined {
  return room.seats.find((s) => s.id === seatId);
}

function getHumanSeats(room: OnlineRoom): RoomSeat[] {
  return room.seats.filter((s) => s.isHuman);
}

function getLivingSeats(room: OnlineRoom): RoomSeat[] {
  return room.seats.filter((s) => s.alive);
}

function getLivingSeatByRole(room: OnlineRoom, role: AnyRoleId): RoomSeat | undefined {
  return room.seats.find((s) => s.alive && s.role === role);
}

function isInActiveMatch(room: OnlineRoom): boolean {
  return Boolean(room.match && room.status === 'IN_GAME' && room.match.phase !== 'FINISHED');
}

function isUserConnected(userId: string): boolean {
  const conns = connectionsByUser.get(userId);
  if (!conns) return false;
  for (const c of conns) {
    if (c.ws.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

function persistWaitingRooms(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const waiting: PersistedWaitingRoom[] = [];
    for (const room of roomsById.values()) {
      if (room.status !== 'WAITING') continue;
      waiting.push({
        roomId: room.roomId,
        code: room.code,
        creatorUserId: room.creatorUserId,
        creatorName: room.creatorName,
        hostPlayerId: room.hostPlayerId,
        hostUserId: room.hostUserId,
        hostName: room.hostName,
        roomType: room.roomType,
        gameMode: room.gameMode,
        selectedAdvancedRoles: room.selectedAdvancedRoles,
        isPublic: room.isPublic,
        maxPlayers: room.maxPlayers,
        createdAt: room.createdAt,
        seats: room.seats
          .filter((s) => s.isHuman)
          .map((s) => ({
            id: s.id,
            userId: s.userId,
            name: s.name,
            isHuman: true,
            avatarIndex: s.avatarIndex,
            selectedAvatarId: s.selectedAvatarId,
            stayedForRematch: s.stayedForRematch,
          })),
        lobbyChat: room.lobbyChat.slice(-60),
      });
    }
    const tmpFile = `${ROOMS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify({ rooms: waiting }, null, 2), 'utf-8');
    fs.renameSync(tmpFile, ROOMS_FILE);
  } catch {
    // Non-fatal persistence failure
  }
}

function loadWaitingRooms(): void {
  if (roomsLoaded) return;
  roomsLoaded = true;
  try {
    if (!fs.existsSync(ROOMS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(ROOMS_FILE, 'utf-8')) as {
      rooms?: PersistedWaitingRoom[];
    };
    if (!Array.isArray(raw.rooms)) return;
    for (const rec of raw.rooms) {
      if (!rec.roomId || !rec.code || !Array.isArray(rec.seats) || rec.seats.length === 0) continue;
      // Legacy CRAZY/NORMAL rooms are coerced strictly to BASIC.
      const safeMode = normalizeOnlineGameMode(rec.gameMode);
      const safeAdvRoles =
        safeMode === 'ADVANCED' ? sanitizeSelectedAdvancedRoles(rec.selectedAdvancedRoles) : [];
      const minPlayers =
        safeMode === 'ADVANCED' ? getOnlineAdvancedMinPlayers(safeAdvRoles) : ONLINE_MIN_PLAYERS;
      const maxCap = safeMode === 'ADVANCED' ? ONLINE_ADV_MAX_PLAYERS : ONLINE_MAX_PLAYERS;
      const clampedMax = Math.max(minPlayers, Math.min(maxCap, Math.floor(Number(rec.maxPlayers) || minPlayers)));

      const seats: RoomSeat[] = rec.seats.map((s) => ({
        id: s.id,
        userId: s.userId,
        name: s.name,
        isHuman: true,
        connected: false,
        alive: true,
        avatarIndex: s.avatarIndex ?? 0,
        selectedAvatarId: s.selectedAvatarId,
        role: null,
        originalRole: null,
        team: null,
        eliminatedAtRound: null,
        eliminatedReason: null,
        stayedForRematch: Boolean(s.stayedForRematch),
        enviousState: null,
        enviousNightsSpent: 0,
        enviousLovedPlayerId: null,
        enviousBanner: null,
        voiceJoined: false,
        voiceMuted: false,
        voiceSpeaking: false,
      }));
      const hostSeat = seats.find((s) => s.id === rec.hostPlayerId) ?? seats[0];
      const code = normalizeRoomCode(rec.code);
      if (!code || roomIdByCode.has(code)) continue;
      const room: OnlineRoom = {
        roomId: rec.roomId,
        code,
        creatorUserId: rec.creatorUserId || hostSeat.userId || rec.hostUserId,
        creatorName: rec.creatorName || hostSeat.name || rec.hostName,
        hostPlayerId: hostSeat.id,
        hostUserId: hostSeat.userId || rec.hostUserId,
        hostName: hostSeat.name,
        roomType: rec.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY',
        gameMode: safeMode,
        selectedAdvancedRoles: safeAdvRoles,
        isPublic: rec.isPublic !== false,
        status: 'WAITING',
        maxPlayers: clampedMax,
        createdAt: rec.createdAt || new Date().toISOString(),
        seats,
        lobbyChat: Array.isArray(rec.lobbyChat) ? rec.lobbyChat.slice(-60) : [],
        livingChat: [],
        deadChat: [],
        match: null,
        timer: null,
        botTimers: [],
      };
      roomsById.set(room.roomId, room);
      roomIdByCode.set(room.code, room.roomId);
      for (const s of room.seats) {
        if (s.userId) userActiveRoom.set(s.userId, room.roomId);
      }
    }
  } catch {
    // Ignore corrupted room snapshot
  }
}

export function getLanAddresses(): string[] {
  const out: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal && entry.address) {
        out.push(entry.address);
      }
    }
  }
  return Array.from(new Set(out));
}

export function getServerInfo(port: number): ServerInfoResponse {
  loadWaitingRooms();
  const lanAddresses = getLanAddresses();
  const publicRoomCount = [...roomsById.values()].filter(
    (r) => r.isPublic && r.status === 'WAITING',
  ).length;
  return {
    serverId: SERVER_INSTANCE_ID,
    port,
    hostname: os.hostname(),
    lanAddresses,
    lanUrls: lanAddresses.map((ip) => `http://${ip}:${port}`),
    activeRoomCount: roomsById.size,
    publicRoomCount,
    uptimeSec: Math.floor(process.uptime()),
    serverNow: Date.now(),
  };
}

function getCreatorOwnedAdvancedRoles(userId: string): Set<AdvancedRoleId> {
  const user = findUserById(userId);
  const owned = new Set<AdvancedRoleId>();
  if (!user) return owned;
  const advMap = user.advancedRoleCharacters ?? {};
  for (const roleId of ALL_ADVANCED_ROLE_IDS) {
    if (advMap[roleId]?.unlocked) {
      owned.add(roleId);
    }
  }
  return owned;
}

function validateRoomSettings(
  creatorUserId: string,
  roomType: OnlineRoomType,
  gameMode: OnlineGameMode,
  rawMaxPlayers: number,
  rawSelectedAdvancedRoles: unknown,
):
  | { ok: true; maxPlayers: number; selectedAdvancedRoles: AdvancedRoleId[] }
  | { ok: false; status: number; error: string } {
  const selectedAdvancedRoles =
    gameMode === 'ADVANCED' ? sanitizeSelectedAdvancedRoles(rawSelectedAdvancedRoles) : [];

  if (gameMode === 'ADVANCED') {
    const owned = getCreatorOwnedAdvancedRoles(creatorUserId);
    const unowned = selectedAdvancedRoles.filter((r) => !owned.has(r));
    if (unowned.length > 0) {
      const names = unowned.map((r) => getRoleMalayLabel(r)).join(', ');
      return {
        ok: false,
        status: 403,
        error: `Anda tidak memiliki kad peranan Lanjutan berikut: ${names}.`,
      };
    }
    const minP = getOnlineAdvancedMinPlayers(selectedAdvancedRoles);
    const maxP = Math.floor(Number(rawMaxPlayers) || minP);
    if (maxP < minP || maxP > ONLINE_ADV_MAX_PLAYERS) {
      return {
        ok: false,
        status: 400,
        error: `Mod Lanjutan dengan ${selectedAdvancedRoles.length} peranan memerlukan ${minP} hingga ${ONLINE_ADV_MAX_PLAYERS} pemain.`,
      };
    }
    if (roomType === 'HUMANS_AND_BOTS' && maxP < BOTS_ROOM_MIN_HUMANS + BOTS_ROOM_MIN_BOTS) {
      return {
        ok: false,
        status: 400,
        error: `Bilik Manusia + Bot memerlukan sekurang-kurangnya ${BOTS_ROOM_MIN_HUMANS + BOTS_ROOM_MIN_BOTS} pemain.`,
      };
    }
    return { ok: true, maxPlayers: maxP, selectedAdvancedRoles };
  }

  const maxP = Math.floor(Number(rawMaxPlayers) || ONLINE_MIN_PLAYERS);
  if (maxP < ONLINE_MIN_PLAYERS || maxP > ONLINE_MAX_PLAYERS) {
    return {
      ok: false,
      status: 400,
      error: `Mod Asas memerlukan ${ONLINE_MIN_PLAYERS} hingga ${ONLINE_MAX_PLAYERS} pemain.`,
    };
  }
  return { ok: true, maxPlayers: maxP, selectedAdvancedRoles: [] };
}

function getPlannedBotCount(room: OnlineRoom): number {
  if (room.roomType !== 'HUMANS_AND_BOTS') return 0;
  const humans = getHumanSeats(room).length;
  return Math.max(0, room.maxPlayers - humans);
}

function computeStartCheck(room: OnlineRoom): { canStart: boolean; reason: string | null } {
  if (room.status !== 'WAITING') {
    return { canStart: false, reason: 'Perlawanan sedang berjalan.' };
  }
  const humans = getHumanSeats(room).length;
  const poolErr = getOnlineRolePoolError(room.maxPlayers, room.gameMode, room.selectedAdvancedRoles);
  if (poolErr) {
    return { canStart: false, reason: poolErr };
  }
  if (room.roomType === 'HUMANS_ONLY') {
    if (humans < room.maxPlayers) {
      return {
        canStart: false,
        reason: `Menunggu pemain manusia penuh (${humans}/${room.maxPlayers}).`,
      };
    }
    return { canStart: true, reason: null };
  }
  const maxHumans = getOnlineMaxAllowedHumans(room.roomType, room.gameMode, room.maxPlayers);
  if (humans < BOTS_ROOM_MIN_HUMANS) {
    return {
      canStart: false,
      reason: `Perlu sekurang-kurangnya ${BOTS_ROOM_MIN_HUMANS} pemain manusia (${humans}/${BOTS_ROOM_MIN_HUMANS}).`,
    };
  }
  if (humans > maxHumans) {
    return {
      canStart: false,
      reason: `Terlalu ramai pemain manusia untuk bilik ini (maks ${maxHumans}).`,
    };
  }
  return { canStart: true, reason: null };
}

function toRoomSummary(room: OnlineRoom): OnlineRoomSummary {
  const humanCount = getHumanSeats(room).length;
  const botCount = room.status === 'WAITING' ? getPlannedBotCount(room) : room.seats.filter((s) => !s.isHuman).length;
  const maxAllowedHumans = getOnlineMaxAllowedHumans(room.roomType, room.gameMode, room.maxPlayers);
  const availableSlots = Math.max(0, maxAllowedHumans - humanCount);
  const isFull = availableSlots === 0;
  let joinBlockedReason: string | null = null;
  if (room.status !== 'WAITING') {
    joinBlockedReason = 'Perlawanan telah bermula.';
  } else if (isFull) {
    joinBlockedReason = 'Bilik penuh.';
  }
  return {
    roomId: room.roomId,
    code: room.code,
    hostName: room.hostName,
    creatorName: room.creatorName,
    roomType: room.roomType,
    gameMode: room.gameMode,
    selectedAdvancedRoles: [...room.selectedAdvancedRoles],
    status: room.status,
    humanCount,
    botCount,
    maxPlayers: room.maxPlayers,
    availableSlots,
    maxAllowedHumans,
    isFull,
    joinable: room.status === 'WAITING' && !isFull,
    joinBlockedReason,
    isPublic: room.isPublic,
    createdAt: room.createdAt,
  };
}

function addHostLog(
  room: OnlineRoom,
  text: string,
  tone: OnlineHostLogItem['tone'] = 'neutral',
  phaseLabel?: string,
): void {
  const m = room.match;
  if (!m) return;
  const label = phaseLabel || (m.phase === 'NIGHT_ACTION' ? `Malam ${m.round}` : `Hari ${m.round}`);
  m.hostLogs.push({
    id: makeId('log'),
    text,
    tone,
    phaseLabel: label,
    timestamp: new Date().toISOString(),
  });
  if (m.hostLogs.length > 160) {
    m.hostLogs = m.hostLogs.slice(-160);
  }
}

function ensureReportSection(
  match: MatchState,
  key: string,
  round: number,
  phaseType: GameReportSection['phaseType'],
  titleMs: string,
  titleEn: string,
): GameReportSection {
  let section = match.reportArchive.find((s) => s.key === key);
  if (!section) {
    section = { key, round, phaseType, titleMs, titleEn, events: [] };
    match.reportArchive.push(section);
  }
  return section;
}

function addReportEvent(
  match: MatchState,
  params: {
    key: string;
    dedupeKey?: string;
    round: number;
    phaseType: GameReportSection['phaseType'];
    titleMs: string;
    titleEn: string;
    role?: AnyRoleId;
    kind: ReportEventKind;
    textMs: string;
    textEn: string;
    hiddenDuringGame?: boolean;
  },
): void {
  if (params.dedupeKey && match.reportEventKeys.has(params.dedupeKey)) return;
  if (params.dedupeKey) match.reportEventKeys.add(params.dedupeKey);
  const section = ensureReportSection(
    match,
    params.key,
    params.round,
    params.phaseType,
    params.titleMs,
    params.titleEn,
  );
  const event: GameReportEvent = {
    id: makeId('evt'),
    phaseKey: params.key,
    round: params.round,
    phaseType: params.phaseType,
    role: params.role,
    kind: params.kind,
    textMs: params.textMs,
    textEn: params.textEn,
    hiddenDuringGame: params.hiddenDuringGame,
  };
  section.events.push(event);
}

function createEmptyNightChoice(): PendingNightChoice {
  return {
    thiefTargetId: null,
    guardianTargetId: null,
    devilTargetId: null,
    killerTargetId: null,
    doctorTargetId: null,
    detectiveTargetId: null,
    seerWantsPredict: false,
    seerTargetId: null,
    seerPredictedTeam: null,
    enviousTargetId: null,
    copierTargetId: null,
    submittedSeatRoles: new Set<string>(),
    completedNightRoles: new Set<AnyNightSequenceRole>(),
  };
}

function makeSeatRoleKey(seatId: string, role: AnyNightSequenceRole): string {
  return `${seatId}:${role}`;
}

function hasSubmittedRoleAction(
  match: MatchState,
  seatId: string,
  role: AnyNightSequenceRole,
): boolean {
  return (
    match.pendingNight.submittedSeatRoles.has(makeSeatRoleKey(seatId, role)) ||
    match.pendingNight.completedNightRoles.has(role)
  );
}

function markRoleActionSubmitted(
  match: MatchState,
  seatId: string,
  role: AnyNightSequenceRole,
): void {
  match.pendingNight.submittedSeatRoles.add(makeSeatRoleKey(seatId, role));
  match.pendingNight.completedNightRoles.add(role);
}

function isNightRolePending(match: MatchState, role: AnyNightSequenceRole): boolean {
  const idx = match.nightSequence.indexOf(role);
  if (idx < 0 || idx < match.nightTurnIndex) return false;
  const status = match.nightTurnStatuses[role];
  return status !== 'COMPLETED' && status !== 'SKIPPED';
}

function getEligibleThiefTargets(room: OnlineRoom, actor: RoomSeat): RoomSeat[] {
  const m = room.match;
  if (!m) return [];
  return getLivingSeats(room).filter(
    (p) =>
      p.id !== actor.id &&
      !m.thiefAttemptedSeatIds.includes(p.id) &&
      !m.thiefFormerSeatIds.includes(p.id),
  );
}

function buildVoiceParticipantsForViewer(
  room: OnlineRoom,
  viewerSeat: RoomSeat,
  inActiveMatch: boolean,
): OnlineVoiceParticipant[] {
  const viewerPerms = buildVoicePermissionsForSeat(viewerSeat, room.seats, inActiveMatch);
  const visibleIds = new Set<string>([
    viewerSeat.id,
    ...viewerPerms.sendToSeatIds,
    ...viewerPerms.receiveFromSeatIds,
  ]);
  return room.seats
    .filter((s) => s.isHuman && s.voiceJoined && visibleIds.has(s.id))
    .map((s) => ({
      seatId: s.id,
      name: s.name,
      joined: s.voiceJoined,
      muted: s.voiceMuted,
      speaking: s.voiceSpeaking,
      channel: getVoiceAudienceChannel(s.alive, inActiveMatch),
      alive: s.alive,
    }));
}

function buildNightPromptForSeat(room: OnlineRoom, seat: RoomSeat): NightActionPrompt | null {
  const m = room.match;
  if (!m || m.phase !== 'NIGHT_ACTION' || !seat.alive || !seat.role) return null;
  const activeRole = m.nightSequence[m.nightTurnIndex];
  if (!activeRole || activeRole !== seat.role) return null;
  if (!isNightRolePending(m, activeRole)) return null;
  if (hasSubmittedRoleAction(m, seat.id, activeRole)) return null;

  const living = getLivingSeats(room);
  const others = living
    .filter((p) => p.id !== seat.id)
    .map((p) => ({ id: p.id, name: p.name }));

  switch (activeRole) {
    case 'THIEF': {
      const valid = getEligibleThiefTargets(room, seat).map((p) => ({ id: p.id, name: p.name }));
      return {
        active: true,
        role: 'THIEF',
        title: 'Giliran The Thief',
        instruction:
          'Pilih seorang pemain untuk mencuri peranannya (Malam 1 sahaja). Jika sasaran ialah Penduduk, giliran mencuri berpindah kepadanya.',
        canSkip: valid.length === 0,
        validTargets: valid,
      };
    }
    case 'GUARDIAN': {
      const valid = living
        .filter((p) => p.id !== seat.id && p.id !== m.guardianLastTargetId)
        .map((p) => ({ id: p.id, name: p.name }));
      const last = m.guardianLastTargetId ? getSeatById(room, m.guardianLastTargetId) : null;
      return {
        active: true,
        role: 'GUARDIAN',
        title: 'Giliran Guardian',
        instruction:
          'Pilih seorang pemain lain untuk dilindungi daripada serangan Pembunuh, tembakan Detektif dan ramalan Peramal.',
        note: last ? `Tidak boleh melindungi ${last.name} dua malam berturut-turut.` : undefined,
        canSkip: valid.length === 0,
        validTargets: valid,
      };
    }
    case 'DEVIL': {
      return {
        active: true,
        role: 'DEVIL',
        title: 'Giliran Devil',
        instruction:
          'Pilih seorang mangsa untuk diikat dengan Shadow Bond. Sasaran sama dengan Guardian akan memutuskan perlindungan Guardian malam ini.',
        canSkip: others.length === 0,
        validTargets: others,
      };
    }
    case 'PEMBUNUH': {
      return {
        active: true,
        role: 'PEMBUNUH',
        title: 'Giliran Pembunuh',
        instruction: 'Pilih seorang pemain untuk disingkirkan malam ini.',
        canSkip: false,
        validTargets: others,
      };
    }
    case 'DOKTOR': {
      const canSelf = !m.doctorSelfHealUsed;
      const valid = living
        .filter((p) => (canSelf ? true : p.id !== seat.id))
        .map((p) => ({ id: p.id, name: p.name }));
      return {
        active: true,
        role: 'DOKTOR',
        title: 'Giliran Doktor',
        instruction: 'Pilih seorang pemain untuk diselamatkan daripada serangan Pembunuh malam ini.',
        note: canSelf
          ? 'Anda boleh menyelamatkan diri sendiri sekali sahaja sepanjang perlawanan.'
          : 'Penyelamatan diri telah digunakan.',
        canSkip: false,
        validTargets: valid,
      };
    }
    case 'DETEKTIF': {
      return {
        active: true,
        role: 'DETEKTIF',
        title: 'Giliran Detektif',
        instruction:
          'Pilih seorang pemain untuk ditembak. Menembak Pembunuh memberi kemenangan segera kepada Good Team jika tiada Evil/Copier lain tinggal.',
        canSkip: true,
        validTargets: others,
      };
    }
    case 'PERAMAL': {
      return {
        active: true,
        role: 'PERAMAL',
        title: 'Giliran Peramal',
        instruction:
          'Pilih sama ada mahu meramal pasukan sasaran (EVIL atau NEUTRAL). Ramalan tepat menyingkirkan sasaran; ramalan salah menyingkirkan Peramal.',
        canSkip: true,
        requiresConfirmToggle: true,
        requiresPredictionTeam: true,
        predictionTeams: ['EVIL', 'NEUTRAL'],
        validTargets: others,
      };
    }
    case 'ENVIOUS': {
      const state = seat.enviousState ?? 'ENVIOUS';
      const resetTonight = m.enviousResetTonightIds.includes(seat.id);
      if (state === 'LOVING') {
        return {
          active: true,
          role: 'ENVIOUS',
          title: 'Giliran The Envious',
          instruction: 'Anda berada dalam Keadaan Cinta (Good Team). Tekan Langkau untuk menamatkan giliran.',
          canSkip: true,
          validTargets: [],
        };
      }
      if (resetTonight) {
        return {
          active: true,
          role: 'ENVIOUS',
          title: 'Giliran The Envious',
          instruction: 'Insan yang disayangi telah tiada malam ini. Anda kembali ke Keadaan Iri (0/3).',
          canSkip: true,
          validTargets: [],
        };
      }
      if (seat.enviousNightsSpent < 3) {
        return {
          active: true,
          role: 'ENVIOUS',
          title: 'Giliran The Envious',
          instruction: `Kekal dalam Keadaan Iri (${seat.enviousNightsSpent}/3 malam lengkap). Selepas 3 malam anda boleh memilih pemain disayangi.`,
          canSkip: true,
          validTargets: [],
        };
      }
      return {
        active: true,
        role: 'ENVIOUS',
        title: 'Giliran The Envious',
        instruction:
          'Anda telah melengkapkan 3 malam! Pilih seorang pemain hidup untuk disayangi dan bertukar ke Good Team (atau langkau).',
        canSkip: true,
        validTargets: others,
      };
    }
    case 'COPIER': {
      return {
        active: true,
        role: 'COPIER',
        title: 'Giliran Copier',
        instruction:
          'Pilih seorang pemain secara kekal pada Malam 1. Anda akan berkongsi kematian serta keputusan menang/kalah sasaran tersebut.',
        canSkip: false,
        validTargets: others,
      };
    }
  }
}

function buildJudgePromptForSeat(room: OnlineRoom, seat: RoomSeat): JudgePromptState | null {
  const m = room.match;
  if (!m || m.phase !== 'VOTING' || !seat.alive || seat.role !== 'JUDGE') return null;
  if (m.judgeSubPhase === 'DECISION') {
    return {
      active: true,
      kind: 'DECISION',
      title: 'Keputusan The Judge',
      instruction:
        'Detektif telah tiada. Anda boleh menghakimi seorang pemain terus (Evil/Copier → tersingkir, Good → Judge mati, Joker → Joker menang) atau teruskan undian biasa.',
      validTargets: getLivingSeats(room)
        .filter((p) => p.id !== seat.id)
        .map((p) => ({ id: p.id, name: p.name })),
    };
  }
  if (m.judgeSubPhase === 'TIEBREAK') {
    return {
      active: true,
      kind: 'TIEBREAK',
      title: 'Pemutus Seri The Judge',
      instruction: 'Undian berakhir seri! Pilih salah seorang calon seri untuk disingkirkan tanpa risiko.',
      validTargets: m.tiedCandidateIds
        .map((id) => getSeatById(room, id))
        .filter((p): p is RoomSeat => Boolean(p && p.alive))
        .map((p) => ({ id: p.id, name: p.name })),
    };
  }
  return null;
}

function buildAdvancedPrivateStatus(room: OnlineRoom, seat: RoomSeat): AdvancedPrivateStatus | null {
  const m = room.match;
  if (!m) return null;
  const guardianLast = m.guardianLastTargetId ? getSeatById(room, m.guardianLastTargetId)?.name ?? null : null;
  const devilBond = m.devilBondTargetId ? getSeatById(room, m.devilBondTargetId)?.name ?? null : null;
  const copierTarget = m.copierTargetId ? getSeatById(room, m.copierTargetId)?.name ?? null : null;
  const lovedName = seat.enviousLovedPlayerId
    ? getSeatById(room, seat.enviousLovedPlayerId)?.name ?? null
    : null;
  return {
    doctorSelfHealUsed: seat.role === 'DOKTOR' ? m.doctorSelfHealUsed : false,
    guardianLastTargetName: seat.role === 'GUARDIAN' ? guardianLast : null,
    devilBondTargetName: seat.role === 'DEVIL' ? devilBond : null,
    copierTargetName: seat.role === 'COPIER' ? copierTarget : null,
    thiefHasStolen: m.thiefHasStolen,
    thiefStolenFromName: m.thiefFinalSeatId === seat.id ? m.thiefStolenFromName : null,
    enviousState: seat.role === 'ENVIOUS' ? seat.enviousState ?? 'ENVIOUS' : null,
    enviousNightsSpent: seat.role === 'ENVIOUS' ? seat.enviousNightsSpent : 0,
    enviousLovedPlayerName: seat.role === 'ENVIOUS' ? lovedName : null,
    enviousBanner: seat.role === 'ENVIOUS' ? seat.enviousBanner : null,
  };
}

export function buildRoomSnapshotForUser(room: OnlineRoom, userId: string): OnlineRoomSnapshot | null {
  const viewer = getSeatByUserId(room, userId);
  if (!viewer) return null;
  const m = room.match;
  const inActive = isInActiveMatch(room);
  const finished = Boolean(m && m.phase === 'FINISHED');
  const startCheck = computeStartCheck(room);
  const myVoicePermissions = buildVoicePermissionsForSeat(viewer, room.seats, inActive);
  const visibleVoiceIds = new Set<string>([
    viewer.id,
    ...myVoicePermissions.sendToSeatIds,
    ...myVoicePermissions.receiveFromSeatIds,
  ]);

  const players: OnlinePlayerView[] = room.seats.map((s) => {
    const isSelf = s.id === viewer.id;
    const revealRole = isSelf || finished;
    const voiceVisible = s.isHuman && visibleVoiceIds.has(s.id);
    return {
      id: s.id,
      userId: isSelf ? s.userId ?? undefined : undefined,
      name: s.name,
      isHuman: s.isHuman,
      isHost: s.id === room.hostPlayerId,
      isRoomCreator: Boolean(s.userId && s.userId === room.creatorUserId),
      connected: s.isHuman ? s.connected : true,
      alive: s.alive,
      avatarIndex: s.avatarIndex,
      selectedAvatarId: s.selectedAvatarId,
      stayedForRematch: s.stayedForRematch,
      eliminatedAtRound: s.eliminatedAtRound,
      eliminatedReason: s.eliminatedReason,
      role: revealRole && s.role ? s.role : undefined,
      originalRole: revealRole && s.originalRole ? s.originalRole : undefined,
      team: revealRole && s.role ? getRoleTeam(s.role, s.enviousState) : undefined,
      teamLabel: revealRole && s.role ? getRoleTeamLabel(s.role, s.enviousState) : undefined,
      enviousState: revealRole && s.role === 'ENVIOUS' ? s.enviousState ?? 'ENVIOUS' : undefined,
      voiceJoined: voiceVisible ? s.voiceJoined : undefined,
      voiceMuted: voiceVisible ? s.voiceMuted : undefined,
      voiceSpeaking: voiceVisible ? s.voiceSpeaking : undefined,
    };
  });

  // Strict server-side dual-channel chat filtering:
  // - Lobby / Finished: lobbyChatMessages (r/w)
  // - Living in active match: livingChatMessages (r/w), deadChatMessages = []
  // - Dead in active match: livingChatMessages (read-only), deadChatMessages (r/w)
  let allowedChatChannel: ChatChannel | null = 'LOBBY';
  let canSendChat = true;
  let canReadLivingChat = false;
  let canReadDeadChat = false;
  let livingChatMessages: OnlineChatMessage[] = [];
  let deadChatMessages: OnlineChatMessage[] = [];
  let lobbyChatMessages: OnlineChatMessage[] = [];
  let chatMessages: OnlineChatMessage[] = [];

  if (!inActive) {
    allowedChatChannel = 'LOBBY';
    canSendChat = true;
    lobbyChatMessages = room.lobbyChat.slice(-80);
    chatMessages = lobbyChatMessages;
  } else if (viewer.alive) {
    allowedChatChannel = 'ALIVE';
    canSendChat = true;
    canReadLivingChat = true;
    canReadDeadChat = false;
    livingChatMessages = room.livingChat.slice(-100);
    deadChatMessages = []; // Strictly NEVER leak dead chat to living players
    chatMessages = livingChatMessages;
  } else {
    allowedChatChannel = 'DEAD';
    canSendChat = true;
    canReadLivingChat = true;
    canReadDeadChat = true;
    livingChatMessages = room.livingChat.slice(-100);
    deadChatMessages = room.deadChat.slice(-100);
    chatMessages = deadChatMessages;
  }

  // Night tracker
  const activeNightRole =
    m && m.phase === 'NIGHT_ACTION' && !m.nightAllTurnsDone
      ? m.nightSequence[m.nightTurnIndex] ?? null
      : null;

  const nightTurns: NightTurnItem[] = m
    ? m.nightSequence.map((r) => {
        const seatWithRole = room.seats.find((s) => s.role === r);
        const dead = !seatWithRole || !seatWithRole.alive;
        const meta = NIGHT_META[r];
        const status = m.nightTurnStatuses[r] ?? 'WAITING';
        return {
          role: r,
          displayLabel: meta.displayLabel,
          malayName: meta.malayName,
          status,
          dead,
          statusLabel: dead && status === 'SKIPPED' ? 'TELAH TIADA' : undefined,
          instruction: meta.instruction,
          isMyTurn: activeNightRole === r && viewer.role === r && viewer.alive,
          wasCompletedAtRound: status === 'COMPLETED' ? m.round : null,
        };
      })
    : [];

  // Report archive locking:
  // - During active match: ONLY current night section is accessible (hiddenDuringGame events filtered out).
  // - After match (FINISHED): full chronological archive unlocked.
  const reportArchiveLocked = inActive;
  const visibleReportArchive: GameReportSection[] = m
    ? finished
      ? m.reportArchive
      : m.currentNightReportKey
        ? m.reportArchive
            .filter((s) => s.key === m.currentNightReportKey)
            .map((s) => ({
              ...s,
              events: s.events.filter((e) => !e.hiddenDuringGame),
            }))
        : []
    : [];

  let result: OnlineGameResult | null = null;
  if (finished && m && m.winner && m.winnerTitle && m.winnerReason) {
    const rw = m.rewardsByUserId[userId];
    result = {
      matchId: m.matchId,
      gameMode: room.gameMode,
      winner: m.winner,
      winnerTitle: m.winnerTitle,
      reason: m.winnerReason,
      userWon: rw?.userWon ?? false,
      starsEarned: rw?.starsEarned ?? 0,
      diamondsEarned: rw?.diamondsEarned ?? 0,
      isRoomCreator: userId === room.creatorUserId,
      copierWinnerName: m.copierWinnerName,
    };
  }

  return {
    roomId: room.roomId,
    code: room.code,
    roomType: room.roomType,
    gameMode: room.gameMode,
    selectedAdvancedRoles: [...room.selectedAdvancedRoles],
    isPublic: room.isPublic,
    status: room.status,
    maxPlayers: room.maxPlayers,
    hostPlayerId: room.hostPlayerId,
    creatorName: room.creatorName,
    canStart: startCheck.canStart,
    startBlockedReason: startCheck.reason,
    humanCount: getHumanSeats(room).length,
    botCount: room.status === 'WAITING' ? getPlannedBotCount(room) : room.seats.filter((s) => !s.isHuman).length,
    plannedBotCount: getPlannedBotCount(room),
    myPlayerId: viewer.id,
    isHost: viewer.id === room.hostPlayerId,
    isRoomCreator: userId === room.creatorUserId,
    myRole: viewer.role,
    myTeam: viewer.role ? getRoleTeam(viewer.role, viewer.enviousState) : null,
    myTeamLabel: viewer.role ? getRoleTeamLabel(viewer.role, viewer.enviousState) : null,
    myAlive: viewer.alive,
    phase: m ? m.phase : 'LOBBY',
    round: m ? m.round : 0,
    phaseEndsAtMs: m ? m.phaseEndsAtMs : null,
    serverNow: Date.now(),
    players,
    hostLogs: m ? m.hostLogs.slice(-100) : [],
    nightTurns,
    activeNightRole,
    nightAllTurnsDone: m ? m.nightAllTurnsDone : false,
    nightPrompt: buildNightPromptForSeat(room, viewer),
    nightActionSubmitted:
      m && activeNightRole && viewer.role === activeNightRole
        ? hasSubmittedRoleAction(m, viewer.id, activeNightRole)
        : false,
    lastMorningRoleReports: m ? m.lastMorningRoleReports : [],
    detektifAlive: Boolean(getLivingSeatByRole(room, 'DETEKTIF')),
    judgePrompt: buildJudgePromptForSeat(room, viewer),
    judgeStatusNote: m ? m.judgeStatusNote : null,
    advancedStatus: buildAdvancedPrivateStatus(room, viewer),
    canVote: Boolean(
      m &&
        m.phase === 'VOTING' &&
        m.judgeSubPhase === 'NONE' &&
        viewer.alive &&
        !(viewer.id in m.votes),
    ),
    hasVotedThisRound: Boolean(m && viewer.id in m.votes),
    myVoteTargetId: m ? m.votes[viewer.id] ?? null : null,
    voteTally: m ? m.voteTally : [],
    voteOutcomeText: m ? m.voteOutcomeText : null,
    reportArchive: visibleReportArchive,
    reportArchiveLocked,
    currentNightReportKey: m ? m.currentNightReportKey : null,
    allowedChatChannel,
    canSendChat,
    canReadLivingChat,
    canReadDeadChat,
    chatMessages,
    livingChatMessages,
    deadChatMessages,
    lobbyChatMessages,
    voiceParticipants: buildVoiceParticipantsForViewer(room, viewer, inActive),
    myVoicePermissions,
    result,
  };
}

function broadcastRoomsList(): void {
  const rooms = listPublicOnlineRooms();
  for (const conns of connectionsByUser.values()) {
    for (const c of conns) {
      if (!c.roomId) {
        sendJson(c.ws, { type: 'rooms:list', rooms });
      }
    }
  }
}

function broadcastRoomState(room: OnlineRoom): void {
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId) continue;
    const snapshot = buildRoomSnapshotForUser(room, seat.userId);
    if (snapshot) {
      sendToUser(seat.userId, { type: 'room:state', snapshot });
    }
  }
}

function broadcastVoicePermissions(room: OnlineRoom): void {
  const inActive = isInActiveMatch(room);
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId) continue;
    const permissions = buildVoicePermissionsForSeat(seat, room.seats, inActive);
    const participants = buildVoiceParticipantsForViewer(room, seat, inActive);
    sendToUser(seat.userId, {
      type: 'voice:permissions',
      roomId: room.roomId,
      mySeatId: seat.id,
      permissions,
      participants,
    });
  }
}

function broadcastChatMessage(room: OnlineRoom, msg: OnlineChatMessage): void {
  const inActive = isInActiveMatch(room);
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId) continue;
    if (msg.channel === 'LOBBY') {
      if (!inActive) {
        sendToUser(seat.userId, { type: 'chat:message', message: msg });
      }
    } else if (msg.channel === 'ALIVE') {
      // Both Living (r/w) and Dead (read-only) receive ALIVE chat
      if (inActive) {
        sendToUser(seat.userId, { type: 'chat:message', message: msg });
      }
    } else if (msg.channel === 'DEAD') {
      // STRICT: ONLY Dead seats receive DEAD chat
      if (inActive && !seat.alive) {
        sendToUser(seat.userId, { type: 'chat:message', message: msg });
      }
    }
  }
}

function recordEliminationReport(
  room: OnlineRoom,
  phaseKey: string,
  round: number,
  phaseType: GameReportSection['phaseType'],
  titleMs: string,
  titleEn: string,
  items: DeathCascadeItem[],
): void {
  const m = room.match;
  if (!m) return;
  for (const item of items) {
    const rMs = getRoleMalayLabel(item.role);
    const rEn = getRoleDisplayLabel(item.role);
    if (item.cause === 'DEVIL_BOND') {
      addReportEvent(m, {
        key: phaseKey,
        dedupeKey: `${phaseKey}:devilbond:${item.victimId}`,
        round,
        phaseType,
        titleMs,
        titleEn,
        role: 'DEVIL',
        kind: 'BOND',
        textMs: `Ikatan Shadow Bond Devil menarik ${rMs} ke jurang penyingkiran.`,
        textEn: `Devil's Shadow Bond dragged ${rEn} into elimination.`,
      });
    } else if (item.cause === 'COPIER_LINK') {
      addReportEvent(m, {
        key: phaseKey,
        dedupeKey: `${phaseKey}:copierlink:${item.victimId}`,
        round,
        phaseType,
        titleMs,
        titleEn,
        role: 'COPIER',
        kind: 'COPY',
        textMs: `Copier turut tersingkir bersama sasaran salinannya.`,
        textEn: `Copier was eliminated alongside their copied target.`,
      });
    }
  }
}

function pushMorningRoleReport(
  match: MatchState,
  role: AnyNightSequenceRole,
  outcomeKind: MorningOutcomeKind,
  statusLabel: string,
  summaryText: string,
  opts?: { acted?: boolean; eliminatedBefore?: boolean },
): void {
  const meta = NIGHT_META[role];
  const existingIdx = match.nightRoleReports.findIndex((r) => r.role === role);
  const item: MorningRoleReportItem = {
    role,
    displayLabel: meta.displayLabel || roleLabel(role, 'en'),
    malayName: meta.malayName || roleLabel(role, 'ms'),
    acted: opts?.acted ?? false,
    eliminatedBefore: opts?.eliminatedBefore ?? false,
    outcomeKind,
    statusLabel,
    summaryText,
  };
  if (existingIdx >= 0) {
    match.nightRoleReports[existingIdx] = item;
  } else {
    match.nightRoleReports.push(item);
  }
}

function finalizeOnlineMatch(
  room: OnlineRoom,
  winner: WinnerOutcome,
  titleMs: string,
  reasonMs: string,
  reasonEn: string,
): void {
  const m = room.match;
  if (!m || m.phase === 'FINISHED') return;

  clearRoomTimers(room);
  m.phase = 'FINISHED';
  m.phaseEndsAtMs = null;
  m.winner = winner;
  m.winnerTitle = titleMs;
  m.winnerReason = reasonMs;
  room.status = 'FINISHED';

  // Copier follows win/loss of permanently copied target
  const copierSeat = m.copierOwnerSeatId ? getSeatById(room, m.copierOwnerSeatId) : undefined;
  const copiedSeat = m.copierTargetId ? getSeatById(room, m.copierTargetId) : undefined;
  let copierWon = false;
  if (copiedSeat && copiedSeat.role) {
    const tTeam = getRoleTeam(copiedSeat.role, copiedSeat.enviousState);
    if (winner === 'GOOD' && tTeam === 'GOOD') copierWon = true;
    if (winner === 'EVIL' && tTeam === 'EVIL') copierWon = true;
    if (winner === 'JOKER' && copiedSeat.role === 'JOKER') copierWon = true;
    m.copierWinnerName = copierSeat ? getRoleMalayLabel('COPIER') : null;
  }

  addHostLog(room, `${titleMs} — ${reasonMs}`, 'gold', 'TAMAT');
  addReportEvent(m, {
    key: 'game_end',
    dedupeKey: 'game_end:victory',
    round: m.round,
    phaseType: 'GAME_END',
    titleMs: 'Tamat Perlawanan',
    titleEn: 'Game End',
    kind: 'VICTORY',
    textMs: `${titleMs}: ${reasonMs}`,
    textEn: `${winner} WINS: ${reasonEn}`,
  });

  // Deduplicated reward settlement per human user
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId || !seat.role) continue;
    let userWon = false;
    const myTeam = getRoleTeam(seat.role, seat.enviousState);
    if (seat.role === 'COPIER' && copiedSeat) {
      userWon = copierWon;
    } else if (winner === 'GOOD') {
      userWon = myTeam === 'GOOD';
    } else if (winner === 'EVIL') {
      userWon = myTeam === 'EVIL';
    } else if (winner === 'JOKER') {
      userWon = seat.role === 'JOKER';
    }

    const isCreator = seat.userId === room.creatorUserId;
    const outcome = recordOnlineGameOutcome(seat.userId, {
      matchId: m.matchId,
      won: userWon,
      winningTeam: winner,
      gameMode: room.gameMode,
      isRoomCreator: isCreator,
    });
    const starsEarned = outcome?.starsEarned ?? 0;
    const diamondsEarned = outcome?.diamondsEarned ?? 0;
    m.rewardsByUserId[seat.userId] = { starsEarned, diamondsEarned, userWon };

    if (outcome?.user) {
      sendToUser(seat.userId, {
        type: 'user:updated',
        user: toPublicProfile(outcome.user),
      });
    }
  }

  broadcastVoicePermissions(room);
  broadcastRoomState(room);
  broadcastRoomsList();
}

function checkOnlineVictory(room: OnlineRoom): boolean {
  const m = room.match;
  if (!m || m.phase === 'FINISHED') return true;
  const evalResult = evaluateOnlineWinCondition(
    room.seats.map((s) => ({
      id: s.id,
      role: s.role ?? 'VILLAGER',
      alive: s.alive,
      enviousState: s.enviousState,
    })),
    room.gameMode,
  );
  if (!evalResult) return false;
  const titleMs =
    evalResult.winner === 'GOOD' ? 'GOOD TEAM MENANG!' : 'EVIL TEAM MENANG!';
  finalizeOnlineMatch(room, evalResult.winner, titleMs, evalResult.reasonMs, evalResult.reasonEn);
  return true;
}

function startNightRound(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;

  m.round += 1;
  m.phase = 'NIGHT_ACTION';
  m.nightAllTurnsDone = false;
  m.nightTurnIndex = 0;
  m.nightStepAwaitingHuman = false;
  m.pendingNight = createEmptyNightChoice();
  m.nightRoleReports = [];
  m.guardianCurrentProtectedId = null;
  m.guardianBrokenByDevilThisNight = false;
  m.devilBondTargetId = null;
  m.enviousResetTonightIds = [];
  m.killerAttackResolvedThisNight = false;
  m.killerShotBlockedByGuardian = false;
  m.killerShotSavedByDoctor = false;
  m.killerTargetRole = null;
  m.killerEliminatedVictim = false;
  m.judgeSubPhase = 'NONE';
  m.judgeDeclinedThisRound = false;
  m.judgeStatusNote = null;
  m.tiedCandidateIds = [];
  m.votes = {};
  m.voteTally = [];
  m.voteOutcomeText = null;

  for (const s of room.seats) {
    s.enviousBanner = null;
  }

  m.nightSequence = getOnlineNightSequence(
    room.gameMode,
    room.selectedAdvancedRoles,
    m.round,
    m.thiefHasStolen,
  );
  m.nightTurnStatuses = {} as Record<AnyNightSequenceRole, NightTurnStatus>;
  for (const r of m.nightSequence) {
    m.nightTurnStatuses[r] = 'WAITING';
  }

  const nightKey = `night_${m.round}`;
  m.currentNightReportKey = nightKey;
  ensureReportSection(
    m,
    nightKey,
    m.round,
    'NIGHT',
    `Laporan Malam ${m.round}`,
    `Night ${m.round} Report`,
  );

  addHostLog(room, `Malam ${m.round} bermula. Semua pemain memejamkan mata.`, 'violet', `Malam ${m.round}`);
  broadcastVoicePermissions(room);
  advanceToCurrentNightTurn(room);
}

function advanceToCurrentNightTurn(room: OnlineRoom): void {
  const m = room.match;
  if (!m || m.phase !== 'NIGHT_ACTION') return;

  if (m.nightTurnIndex >= m.nightSequence.length) {
    m.nightAllTurnsDone = true;
    m.nightStepAwaitingHuman = false;
    m.phaseEndsAtMs = null;
    finishNightAndOpenMorning(room);
    return;
  }

  const role = m.nightSequence[m.nightTurnIndex];
  const seat = getLivingSeatByRole(room, role);

  // Dead or missing role -> immediately skip cleanly!
  if (!seat) {
    m.nightTurnStatuses[role] = 'SKIPPED';
    pushMorningRoleReport(
      m,
      role,
      'SKIPPED',
      'DILANGKAU',
      `${getRoleMalayLabel(role)} telah tersingkir sebelum gilirannya.`,
      { acted: false, eliminatedBefore: true },
    );
    // If Doctor is dead/missing, Killer's pending attack MUST still resolve before Detective!
    if (role === 'DOKTOR') {
      const nightKey = m.currentNightReportKey || `night_${m.round}`;
      resolveKillerAttack(room, nightKey, `Laporan Malam ${m.round}`, `Night ${m.round} Report`);
      if (checkOnlineVictory(room)) return;
    }
    const delay = pickPureBotNightTurnMs(true);
    m.phaseEndsAtMs = Date.now() + delay;
    broadcastRoomState(room);
    scheduleRoomTimer(room, delay, () => {
      if (!room.match || room.match.phase !== 'NIGHT_ACTION') return;
      room.match.nightTurnIndex += 1;
      advanceToCurrentNightTurn(room);
    });
    return;
  }

  m.nightTurnStatuses[role] = 'IN_PROGRESS';

  if (seat.isHuman) {
    m.nightStepAwaitingHuman = true;
    m.phaseEndsAtMs = Date.now() + NIGHT_TURN_TIMEOUT_SECONDS * 1000;
    broadcastRoomState(room);
    scheduleRoomTimer(room, NIGHT_TURN_TIMEOUT_SECONDS * 1000, () => {
      if (!room.match || room.match.phase !== 'NIGHT_ACTION') return;
      if (room.match.nightSequence[room.match.nightTurnIndex] !== role) return;
      // Timeout auto-pick or safe skip
      autoSubmitForSeat(room, seat, role);
    });
  } else {
    m.nightStepAwaitingHuman = false;
    const delay = pickPureBotNightTurnMs(false);
    m.phaseEndsAtMs = Date.now() + delay;
    broadcastRoomState(room);
    scheduleRoomTimer(room, delay, () => {
      if (!room.match || room.match.phase !== 'NIGHT_ACTION') return;
      if (room.match.nightSequence[room.match.nightTurnIndex] !== role) return;
      autoSubmitForSeat(room, seat, role);
    });
  }
}

function autoSubmitForSeat(room: OnlineRoom, seat: RoomSeat, role: AnyNightSequenceRole): void {
  const m = room.match;
  if (!m) return;
  const livingOthers = getLivingSeats(room).filter((p) => p.id !== seat.id);
  switch (role) {
    case 'THIEF': {
      const valid = getEligibleThiefTargets(room, seat);
      applyNightAction(room, seat, {
        skip: valid.length === 0,
        targetId: valid.length > 0 ? pickRandom(valid).id : null,
      });
      break;
    }
    case 'GUARDIAN': {
      const valid = livingOthers.filter((p) => p.id !== m.guardianLastTargetId);
      applyNightAction(room, seat, {
        skip: valid.length === 0,
        targetId: valid.length > 0 ? pickRandom(valid).id : null,
      });
      break;
    }
    case 'DEVIL': {
      applyNightAction(room, seat, {
        skip: livingOthers.length === 0,
        targetId: livingOthers.length > 0 ? pickRandom(livingOthers).id : null,
      });
      break;
    }
    case 'PEMBUNUH': {
      const nonEvil = livingOthers.filter((p) => !isSeatEvil({ role: p.role ?? 'VILLAGER', alive: p.alive, enviousState: p.enviousState }));
      const target = nonEvil.length > 0 ? pickRandom(nonEvil) : pickRandom(livingOthers);
      applyNightAction(room, seat, { skip: false, targetId: target?.id ?? null });
      break;
    }
    case 'DOKTOR': {
      const pool = getLivingSeats(room).filter((p) => (!m.doctorSelfHealUsed ? true : p.id !== seat.id));
      applyNightAction(room, seat, { skip: false, targetId: pool.length > 0 ? pickRandom(pool).id : null });
      break;
    }
    case 'DETEKTIF': {
      if (livingOthers.length === 0 || seat.isHuman) {
        applyNightAction(room, seat, { skip: true, targetId: null });
      } else {
        const shootRoll = randomInt(100);
        if (shootRoll < 65) {
          applyNightAction(room, seat, { skip: false, targetId: pickRandom(livingOthers).id });
        } else {
          applyNightAction(room, seat, { skip: true, targetId: null });
        }
      }
      break;
    }
    case 'PERAMAL': {
      if (seat.isHuman || livingOthers.length === 0 || randomInt(100) < 45) {
        applyNightAction(room, seat, { skip: true, wantsPredict: false, targetId: null });
      } else {
        const target = pickRandom(livingOthers);
        const predictedTeam: 'EVIL' | 'NEUTRAL' = randomInt(100) < 75 ? 'EVIL' : 'NEUTRAL';
        applyNightAction(room, seat, {
          skip: false,
          wantsPredict: true,
          targetId: target.id,
          predictedTeam,
        });
      }
      break;
    }
    case 'ENVIOUS': {
      const canChoose =
        (seat.enviousState ?? 'ENVIOUS') === 'ENVIOUS' &&
        !m.enviousResetTonightIds.includes(seat.id) &&
        seat.enviousNightsSpent >= 3 &&
        livingOthers.length > 0;
      if (!seat.isHuman && canChoose && randomInt(100) < 60) {
        applyNightAction(room, seat, { skip: false, targetId: pickRandom(livingOthers).id });
      } else {
        applyNightAction(room, seat, { skip: true, targetId: null });
      }
      break;
    }
    case 'COPIER': {
      applyNightAction(room, seat, {
        skip: livingOthers.length === 0,
        targetId: livingOthers.length > 0 ? pickRandom(livingOthers).id : null,
      });
      break;
    }
  }
}

function applyImmediateDeaths(
  room: OnlineRoom,
  initial: { victimId: string; reasonMs: string; reasonEn: string; directKillerId?: string | null },
  nightKey: string,
  titleMs: string,
  titleEn: string,
): { eliminations: DeathCascadeItem[]; anyDead: boolean } {
  const m = room.match!;
  const res = processOnlineDeathQueue(
    room.seats.map((s) => s as unknown as Parameters<typeof processOnlineDeathQueue>[0][number]),
    m,
    initial,
    m.round,
  );
  recordEliminationReport(room, nightKey, m.round, 'NIGHT', titleMs, titleEn, res.eliminations);
  if (res.guardianCleared) {
    addReportEvent(m, {
      key: nightKey,
      dedupeKey: `${nightKey}:guardian:cleared`,
      round: m.round,
      phaseType: 'NIGHT',
      titleMs,
      titleEn,
      role: 'GUARDIAN',
      kind: 'BLOCK',
      textMs: 'Perlindungan Guardian terbatal serta-merta selepas Guardian tersingkir.',
      textEn: 'Guardian protection was immediately cleared after Guardian was eliminated.',
    });
  }
  if (res.devilBondSkippedDirectKiller) {
    addReportEvent(m, {
      key: nightKey,
      dedupeKey: `${nightKey}:devil:directkiller`,
      round: m.round,
      phaseType: 'NIGHT',
      titleMs,
      titleEn,
      role: 'DEVIL',
      kind: 'BOND',
      textMs: 'Mangsa Shadow Bond terselamat kerana dialah yang menyingkirkan Devil secara langsung.',
      textEn: 'The Shadow Bond target survived because they directly eliminated the Devil.',
    });
  }
  for (const envId of res.enviousResetSeatIds) {
    const envSeat = getSeatById(room, envId);
    if (envSeat) {
      addReportEvent(m, {
        key: nightKey,
        dedupeKey: `${nightKey}:envious:reset:${envId}`,
        round: m.round,
        phaseType: 'NIGHT',
        titleMs,
        titleEn,
        role: 'ENVIOUS',
        kind: 'ENVIOUS',
        textMs: 'Insan disayangi telah tiada. The Envious kembali ke Keadaan Iri (Evil Team, 0/3).',
        textEn: 'The loved player died. The Envious reverted to Envious state (Evil Team, 0/3).',
        hiddenDuringGame: true,
      });
    }
  }
  if (res.eliminations.length > 0) {
    // Cancel pending night actions of newly dead seats immediately and update voice permissions!
    broadcastVoicePermissions(room);
  }
  return { eliminations: res.eliminations, anyDead: res.eliminations.length > 0 };
}

function resolveKillerAttack(
  room: OnlineRoom,
  nightKey: string,
  nightTitleMs: string,
  nightTitleEn: string,
): void {
  const m = room.match;
  if (!m || m.killerAttackResolvedThisNight) return;
  const killerTargetId = m.pendingNight.killerTargetId;
  if (!killerTargetId) {
    m.killerAttackResolvedThisNight = true;
    return;
  }
  m.killerAttackResolvedThisNight = true;

  const kTarget = getSeatById(room, killerTargetId);
  const protectedByGuardian = m.guardianCurrentProtectedId === killerTargetId;
  const savedByDoctor = m.pendingNight.doctorTargetId === killerTargetId;
  const targetRoleMs = getRoleMalayLabel(kTarget?.role ?? 'VILLAGER');
  const targetRoleEn = getRoleDisplayLabel(kTarget?.role ?? 'VILLAGER');
  const killerSeat = getLivingSeatByRole(room, 'PEMBUNUH');
  const doctorAlive = Boolean(getLivingSeatByRole(room, 'DOKTOR'));

  if (protectedByGuardian) {
    m.killerShotBlockedByGuardian = true;
    pushMorningRoleReport(m, 'PEMBUNUH', 'SAVED', 'DIHALANG', `Serangan Pembunuh ke atas ${targetRoleMs} dihalang oleh Guardian.`, { acted: true });
    if (doctorAlive) {
      pushMorningRoleReport(m, 'DOKTOR', 'ACTION', 'BERTINDAK', 'Doktor telah menyelesaikan rawatan malam ini.', { acted: true });
    }
    addReportEvent(m, {
      key: nightKey,
      dedupeKey: `${nightKey}:killer:guardian`,
      round: m.round,
      phaseType: 'NIGHT',
      titleMs: nightTitleMs,
      titleEn: nightTitleEn,
      role: 'GUARDIAN',
      kind: 'BLOCK',
      textMs: `Guardian menghalang serangan Pembunuh ke atas ${targetRoleMs}.`,
      textEn: `Guardian blocked the Killer's attack on ${targetRoleEn}.`,
    });
  } else if (savedByDoctor) {
    m.killerShotSavedByDoctor = true;
    pushMorningRoleReport(m, 'PEMBUNUH', 'SAVED', 'DISELAMATKAN', `Serangan Pembunuh ke atas ${targetRoleMs} berjaya diselamatkan oleh Doktor.`, { acted: true });
    pushMorningRoleReport(m, 'DOKTOR', 'SAVED', 'BERJAYA', `Doktor berjaya menyelamatkan ${targetRoleMs} daripada serangan Pembunuh.`, { acted: true });
    addReportEvent(m, {
      key: nightKey,
      dedupeKey: `${nightKey}:killer:saved`,
      round: m.round,
      phaseType: 'NIGHT',
      titleMs: nightTitleMs,
      titleEn: nightTitleEn,
      role: 'DOKTOR',
      kind: 'SAVE',
      textMs: `Doktor menyelamatkan ${targetRoleMs} daripada serangan Pembunuh.`,
      textEn: `Doctor saved ${targetRoleEn} from the Killer's attack.`,
    });
  } else if (kTarget && kTarget.alive) {
    m.killerEliminatedVictim = true;
    applyImmediateDeaths(
      room,
      {
        victimId: kTarget.id,
        reasonMs: 'Disingkirkan oleh Pembunuh pada waktu malam.',
        reasonEn: 'Eliminated by the Killer at night.',
        directKillerId: killerSeat?.id ?? null,
      },
      nightKey,
      nightTitleMs,
      nightTitleEn,
    );
    pushMorningRoleReport(m, 'PEMBUNUH', 'ELIMINATED', 'MENYINGKIRKAN', `Pembunuh berjaya menyingkirkan ${targetRoleMs}.`, { acted: true });
    if (doctorAlive) {
      pushMorningRoleReport(m, 'DOKTOR', 'ACTION', 'TERLEPAS', 'Doktor tidak dapat menyelamatkan mangsa Pembunuh malam ini.', { acted: true });
    }
    addReportEvent(m, {
      key: nightKey,
      dedupeKey: `${nightKey}:killer:kill`,
      round: m.round,
      phaseType: 'NIGHT',
      titleMs: nightTitleMs,
      titleEn: nightTitleEn,
      role: 'PEMBUNUH',
      kind: 'KILL',
      textMs: `Pembunuh telah menyingkirkan ${targetRoleMs}.`,
      textEn: `Killer eliminated ${targetRoleEn}.`,
    });
  }
}

function applyNightAction(
  room: OnlineRoom,
  seat: RoomSeat,
  input: {
    skip?: boolean;
    targetId?: string | null;
    wantsPredict?: boolean;
    predictedTeam?: 'EVIL' | 'NEUTRAL' | null;
  },
): { ok: true } | { ok: false; error: string } {
  const m = room.match;
  if (!m || m.phase !== 'NIGHT_ACTION') {
    return { ok: false, error: 'Bukan fasa tindakan malam.' };
  }
  const activeRole = m.nightSequence[m.nightTurnIndex];
  if (!activeRole || !seat.alive || seat.role !== activeRole) {
    return { ok: false, error: 'Bukan giliran anda buat masa ini.' };
  }
  if (!isNightRolePending(m, activeRole)) {
    return { ok: false, error: 'Giliran peranan ini sudah tamat atau telah berlalu.' };
  }
  if (hasSubmittedRoleAction(m, seat.id, activeRole)) {
    return { ok: false, error: 'Anda sudah menghantar tindakan untuk peranan ini malam ini.' };
  }

  const nightKey = m.currentNightReportKey || `night_${m.round}`;
  const nightTitleMs = `Laporan Malam ${m.round}`;
  const nightTitleEn = `Night ${m.round} Report`;
  const target = input.targetId ? getSeatById(room, input.targetId) : undefined;

  if (activeRole === 'THIEF') {
    const eligibleTargets = getEligibleThiefTargets(room, seat);
    if (input.skip || !target) {
      if (eligibleTargets.length > 0) {
        return { ok: false, error: 'The Thief mesti memilih seorang pemain lain untuk mencuri peranan.' };
      }
      m.thiefHasStolen = true;
      pushMorningRoleReport(m, 'THIEF', 'NO_ACTION', 'TIADA TINDAKAN', 'The Thief tidak mempunyai sasaran yang sah.', { acted: true });
      markRoleActionSubmitted(m, seat.id, 'THIEF');
      m.nightTurnStatuses.THIEF = 'COMPLETED';
    } else {
      if (
        !target.alive ||
        target.id === seat.id ||
        m.thiefAttemptedSeatIds.includes(target.id) ||
        m.thiefFormerSeatIds.includes(target.id)
      ) {
        return { ok: false, error: 'Sasaran The Thief tidak sah.' };
      }
      // Track the SELECTED target (not Thief's own seat) AND record former Thief seat to prevent swap loops.
      if (!m.thiefAttemptedSeatIds.includes(target.id)) {
        m.thiefAttemptedSeatIds.push(target.id);
      }
      if (!m.thiefFormerSeatIds.includes(seat.id)) {
        m.thiefFormerSeatIds.push(seat.id);
      }

      if (target.role === 'VILLAGER') {
        // Swap with Villager -> original Villager becomes Thief and steals NEXT if eligible targets remain.
        seat.role = 'VILLAGER';
        seat.team = 'GOOD';
        seat.originalRole = 'THIEF';
        seat.enviousState = null;
        seat.enviousNightsSpent = 0;
        seat.enviousLovedPlayerId = null;
        seat.enviousBanner = null;

        target.role = 'THIEF';
        target.team = 'NEUTRAL';
        target.originalRole = 'VILLAGER';
        target.enviousState = null;
        target.enviousNightsSpent = 0;
        target.enviousLovedPlayerId = null;
        target.enviousBanner = null;

        m.thiefStolenFromName = null;
        m.thiefFinalSeatId = target.id;
        addReportEvent(m, {
          key: nightKey,
          round: m.round,
          phaseType: 'NIGHT',
          titleMs: nightTitleMs,
          titleEn: nightTitleEn,
          role: 'THIEF',
          kind: 'TRANSFORM',
          textMs: 'The Thief bertukar identiti dengan Penduduk. Giliran mencuri diteruskan!',
          textEn: 'The Thief swapped identities with Villager. The stealing turn continues!',
          hiddenDuringGame: true,
        });
        pushMorningRoleReport(
          m,
          'THIEF',
          'ACTION',
          'BERTUKAR',
          'The Thief bertukar identiti dengan Penduduk.',
          { acted: true },
        );

        const remainingForNewThief = getEligibleThiefTargets(room, target);
        if (remainingForNewThief.length === 0) {
          m.thiefHasStolen = true;
          markRoleActionSubmitted(m, target.id, 'THIEF');
          m.nightTurnStatuses.THIEF = 'COMPLETED';
          m.nightStepAwaitingHuman = false;
          m.nightTurnIndex += 1;
          broadcastRoomState(room);
          advanceToCurrentNightTurn(room);
          return { ok: true };
        }
        // Immediately re-run THIEF turn for the newly-swapped Villager (without advancing index)
        broadcastRoomState(room);
        advanceToCurrentNightTurn(room);
        return { ok: true };
      } else {
        const stolenRole = target.role!;
        seat.originalRole = 'THIEF';
        seat.role = stolenRole;
        if (stolenRole === 'ENVIOUS') {
          seat.team = 'EVIL';
          seat.enviousState = 'ENVIOUS';
          seat.enviousNightsSpent = 0;
          seat.enviousLovedPlayerId = null;
          seat.enviousBanner = null;
        } else {
          seat.team = getRoleTeam(stolenRole, null);
          seat.enviousState = null;
          seat.enviousNightsSpent = 0;
          seat.enviousLovedPlayerId = null;
          seat.enviousBanner = null;
        }
        if (stolenRole === 'COPIER') {
          m.copierTargetId = null;
          m.copierOwnerSeatId = null;
        }

        target.originalRole = stolenRole;
        target.role = 'VILLAGER';
        target.team = 'GOOD';
        target.enviousState = null;
        target.enviousNightsSpent = 0;
        target.enviousLovedPlayerId = null;
        target.enviousBanner = null;

        m.thiefHasStolen = true;
        m.thiefFinalSeatId = seat.id;
        m.thiefStolenFromName = target.name;
        addReportEvent(m, {
          key: nightKey,
          round: m.round,
          phaseType: 'NIGHT',
          titleMs: nightTitleMs,
          titleEn: nightTitleEn,
          role: 'THIEF',
          kind: 'TRANSFORM',
          textMs: `The Thief telah mencuri peranan ${getRoleMalayLabel(stolenRole)}. Pemilik asal menjadi Penduduk.`,
          textEn: `The Thief stole the ${getRoleDisplayLabel(stolenRole)} role. The original holder became a Villager.`,
          hiddenDuringGame: true,
        });
        pushMorningRoleReport(
          m,
          'THIEF',
          'SUCCESS',
          'MENCURI',
          'The Thief telah mencuri satu peranan malam ini.',
          { acted: true },
        );
        // Mark ONLY the THIEF action as submitted so the transformed player can act later
        // when their newly acquired role's scheduled night turn arrives.
        markRoleActionSubmitted(m, seat.id, 'THIEF');
        m.nightTurnStatuses.THIEF = 'COMPLETED';
      }
    }
  } else if (activeRole === 'GUARDIAN') {
    if (input.skip || !target) {
      m.guardianCurrentProtectedId = null;
      pushMorningRoleReport(m, 'GUARDIAN', 'NO_ACTION', 'TIADA TINDAKAN', 'Guardian tidak melindungi sesiapa malam ini.', { acted: true });
    } else {
      if (!target.alive || target.id === seat.id || target.id === m.guardianLastTargetId) {
        return { ok: false, error: 'Sasaran Guardian tidak sah.' };
      }
      m.guardianCurrentProtectedId = target.id;
      m.guardianLastTargetId = target.id;
      m.pendingNight.guardianTargetId = target.id;
      addReportEvent(m, {
        key: nightKey,
        round: m.round,
        phaseType: 'NIGHT',
        titleMs: nightTitleMs,
        titleEn: nightTitleEn,
        role: 'GUARDIAN',
        kind: 'SAVE',
        textMs: `Guardian melindungi ${getRoleMalayLabel(target.role ?? 'VILLAGER')} malam ini.`,
        textEn: `Guardian protected ${getRoleDisplayLabel(target.role ?? 'VILLAGER')} tonight.`,
        hiddenDuringGame: true,
      });
      pushMorningRoleReport(
        m,
        'GUARDIAN',
        'ACTION',
        'MELINDUNGI',
        'Guardian telah mengaktifkan perlindungan malam ini.',
        { acted: true },
      );
    }
    markRoleActionSubmitted(m, seat.id, 'GUARDIAN');
    m.nightTurnStatuses.GUARDIAN = 'COMPLETED';
  } else if (activeRole === 'DEVIL') {
    if (input.skip || !target) {
      m.devilBondTargetId = null;
      pushMorningRoleReport(m, 'DEVIL', 'NO_ACTION', 'TIADA TINDAKAN', 'Devil tidak mengikat sesiapa malam ini.', { acted: true });
    } else {
      if (!target.alive || target.id === seat.id) {
        return { ok: false, error: 'Sasaran Devil tidak sah.' };
      }
      m.devilBondTargetId = target.id;
      m.pendingNight.devilTargetId = target.id;
      if (m.guardianCurrentProtectedId && m.guardianCurrentProtectedId === target.id) {
        m.guardianCurrentProtectedId = null;
        m.guardianBrokenByDevilThisNight = true;
        addReportEvent(m, {
          key: nightKey,
          round: m.round,
          phaseType: 'NIGHT',
          titleMs: nightTitleMs,
          titleEn: nightTitleEn,
          role: 'DEVIL',
          kind: 'BOND',
          textMs: 'Shadow Bond Devil memutuskan perlindungan Guardian pada sasaran yang sama!',
          textEn: "Devil's Shadow Bond shattered Guardian's protection on the same target!",
          hiddenDuringGame: true,
        });
      }
      pushMorningRoleReport(m, 'DEVIL', 'ACTION', 'SHADOW BOND', 'Devil telah mengikat satu sasaran dengan Shadow Bond.', { acted: true });
    }
    markRoleActionSubmitted(m, seat.id, 'DEVIL');
    m.nightTurnStatuses.DEVIL = 'COMPLETED';
  } else if (activeRole === 'PEMBUNUH') {
    if (!target || !target.alive || target.id === seat.id) {
      return { ok: false, error: 'Pilih seorang pemain hidup lain.' };
    }
    m.pendingNight.killerTargetId = target.id;
    m.killerTargetRole = target.role ?? 'VILLAGER';
    markRoleActionSubmitted(m, seat.id, 'PEMBUNUH');
    m.nightTurnStatuses.PEMBUNUH = 'COMPLETED';
  } else if (activeRole === 'DOKTOR') {
    if (!target || !target.alive) {
      return { ok: false, error: 'Pilih seorang pemain hidup.' };
    }
    if (target.id === seat.id && m.doctorSelfHealUsed) {
      return { ok: false, error: 'Penyelamatan diri Doktor hanya boleh digunakan sekali.' };
    }
    if (target.id === seat.id) {
      m.doctorSelfHealUsed = true;
    }
    m.pendingNight.doctorTargetId = target.id;
    markRoleActionSubmitted(m, seat.id, 'DOKTOR');
    m.nightTurnStatuses.DOKTOR = 'COMPLETED';

    // Resolve Killer vs Doctor + Guardian immediately after Doctor acts (BEFORE Detective!)
    resolveKillerAttack(room, nightKey, nightTitleMs, nightTitleEn);
    if (checkOnlineVictory(room)) return { ok: true };
  } else if (activeRole === 'DETEKTIF') {
    if (input.skip || !target) {
      pushMorningRoleReport(m, 'DETEKTIF', 'NO_ACTION', 'TIADA TEMBAKAN', 'Detektif memilih untuk tidak menembak malam ini.', { acted: true });
      addReportEvent(m, {
        key: nightKey,
        round: m.round,
        phaseType: 'NIGHT',
        titleMs: nightTitleMs,
        titleEn: nightTitleEn,
        role: 'DETEKTIF',
        kind: 'INFO',
        textMs: 'Detektif tidak melepaskan sebarang tembakan malam ini.',
        textEn: 'Detective held their shot tonight.',
      });
    } else {
      if (!target.alive || target.id === seat.id) {
        return { ok: false, error: 'Sasaran Detektif tidak sah.' };
      }
      const targetRole = target.role ?? 'VILLAGER';
      const targetRoleMs = getRoleMalayLabel(targetRole);
      const targetRoleEn = getRoleDisplayLabel(targetRole);
      if (m.guardianCurrentProtectedId === target.id) {
        pushMorningRoleReport(m, 'DETEKTIF', 'SAVED', 'DIHALANG', `Tembakan Detektif ke atas ${targetRoleMs} dihalang oleh Guardian.`, { acted: true });
        addReportEvent(m, {
          key: nightKey,
          round: m.round,
          phaseType: 'NIGHT',
          titleMs: nightTitleMs,
          titleEn: nightTitleEn,
          role: 'GUARDIAN',
          kind: 'BLOCK',
          textMs: `Guardian menghalang tembakan Detektif ke atas ${targetRoleMs}.`,
          textEn: `Guardian blocked Detective's shot on ${targetRoleEn}.`,
        });
      } else {
        applyImmediateDeaths(
          room,
          {
            victimId: target.id,
            reasonMs: 'Ditembak oleh Detektif pada waktu malam.',
            reasonEn: 'Shot by the Detective at night.',
            directKillerId: seat.id,
          },
          nightKey,
          nightTitleMs,
          nightTitleEn,
        );
        pushMorningRoleReport(m, 'DETEKTIF', 'ELIMINATED', 'MENEMBAK', `Detektif menembak dan menyingkirkan ${targetRoleMs}.`, { acted: true });
        addReportEvent(m, {
          key: nightKey,
          round: m.round,
          phaseType: 'NIGHT',
          titleMs: nightTitleMs,
          titleEn: nightTitleEn,
          role: 'DETEKTIF',
          kind: 'SHOT',
          textMs: `Detektif menembak ${targetRoleMs}.`,
          textEn: `Detective shot ${targetRoleEn}.`,
        });
        if (targetRole === 'JOKER') {
          finalizeOnlineMatch(
            room,
            'JOKER',
            'JOKER MENANG!',
            'Detektif telah menembak Joker! Joker mencapai kemenangan individu.',
            'Detective shot the Joker! Joker claims individual victory.',
          );
          return { ok: true };
        }
        if (targetRole === 'PEMBUNUH') {
          const otherEvil = getLivingSeats(room).filter((s) =>
            isSeatEvil({ role: s.role ?? 'VILLAGER', alive: s.alive, enviousState: s.enviousState }),
          );
          const livingCopier = room.gameMode === 'ADVANCED' && getLivingSeats(room).some((s) => s.role === 'COPIER');
          if (otherEvil.length === 0 && !livingCopier) {
            finalizeOnlineMatch(
              room,
              'GOOD',
              'GOOD TEAM MENANG!',
              'Detektif berjaya menembak Pembunuh! Good Team menang serta-merta.',
              'Detective shot the Killer! Good Team wins immediately.',
            );
            return { ok: true };
          }
        }
        if (checkOnlineVictory(room)) return { ok: true };
      }
    }
    markRoleActionSubmitted(m, seat.id, 'DETEKTIF');
    m.nightTurnStatuses.DETEKTIF = 'COMPLETED';
  } else if (activeRole === 'PERAMAL') {
    const wantsPredict = Boolean(!input.skip && input.wantsPredict !== false && target);
    if (!wantsPredict || !target) {
      pushMorningRoleReport(m, 'PERAMAL', 'NO_ACTION', 'TIADA RAMALAN', 'Peramal memilih untuk tidak membuat ramalan malam ini.', { acted: true });
      addReportEvent(m, {
        key: nightKey,
        round: m.round,
        phaseType: 'NIGHT',
        titleMs: nightTitleMs,
        titleEn: nightTitleEn,
        role: 'PERAMAL',
        kind: 'INFO',
        textMs: 'Peramal tidak membuat sebarang ramalan malam ini.',
        textEn: 'Seer chose not to predict tonight.',
      });
    } else {
      if (!target.alive || target.id === seat.id) {
        return { ok: false, error: 'Sasaran Peramal tidak sah.' };
      }
      const predictedTeam: 'EVIL' | 'NEUTRAL' = input.predictedTeam === 'NEUTRAL' ? 'NEUTRAL' : 'EVIL';
      const targetRole = target.role ?? 'VILLAGER';
      const targetTeam = getRoleTeam(targetRole, target.enviousState);
      const targetRoleMs = getRoleMalayLabel(targetRole);
      const targetRoleEn = getRoleDisplayLabel(targetRole);

      // Guardian blocks Seer prediction: BOTH Seer and target survive regardless of accuracy!
      if (m.guardianCurrentProtectedId === target.id) {
        pushMorningRoleReport(m, 'PERAMAL', 'SAVED', 'DIHALANG', 'Ramalan Peramal dihalang oleh Guardian. Kedua-dua pihak terselamat.', { acted: true });
        addReportEvent(m, {
          key: nightKey,
          round: m.round,
          phaseType: 'NIGHT',
          titleMs: nightTitleMs,
          titleEn: nightTitleEn,
          role: 'GUARDIAN',
          kind: 'BLOCK',
          textMs: `Guardian menghalang ramalan Peramal ke atas ${targetRoleMs}. Peramal dan sasaran terselamat.`,
          textEn: `Guardian blocked Seer's prediction on ${targetRoleEn}. Both survived.`,
        });
      } else {
        const correct = targetTeam === predictedTeam;
        if (correct) {
          applyImmediateDeaths(
            room,
            {
              victimId: target.id,
              reasonMs: `Disingkirkan oleh ramalan tepat Peramal (${predictedTeam}).`,
              reasonEn: `Eliminated by Seer's correct prediction (${predictedTeam}).`,
              directKillerId: seat.id,
            },
            nightKey,
            nightTitleMs,
            nightTitleEn,
          );
          pushMorningRoleReport(m, 'PERAMAL', 'SUCCESS', 'RAMALAN TEPAT', `Ramalan tepat Peramal (${predictedTeam}) menyingkirkan ${targetRoleMs}.`, { acted: true });
          addReportEvent(m, {
            key: nightKey,
            round: m.round,
            phaseType: 'NIGHT',
            titleMs: nightTitleMs,
            titleEn: nightTitleEn,
            role: 'PERAMAL',
            kind: 'PREDICT',
            textMs: `Peramal meramal tepat (${predictedTeam}) dan menyingkirkan ${targetRoleMs}.`,
            textEn: `Seer predicted correctly (${predictedTeam}) and eliminated ${targetRoleEn}.`,
          });
          if (checkOnlineVictory(room)) return { ok: true };
        } else {
          applyImmediateDeaths(
            room,
            {
              victimId: seat.id,
              reasonMs: `Peramal tersingkir akibat ramalan tersilap (${predictedTeam}).`,
              reasonEn: `Seer eliminated due to incorrect prediction (${predictedTeam}).`,
              directKillerId: null,
            },
            nightKey,
            nightTitleMs,
            nightTitleEn,
          );
          pushMorningRoleReport(m, 'PERAMAL', 'FAILED', 'RAMALAN SALAH', 'Ramalan Peramal tersilap. Peramal telah tersingkir.', { acted: true });
          addReportEvent(m, {
            key: nightKey,
            round: m.round,
            phaseType: 'NIGHT',
            titleMs: nightTitleMs,
            titleEn: nightTitleEn,
            role: 'PERAMAL',
            kind: 'PREDICT',
            textMs: `Ramalan Peramal (${predictedTeam}) tersilap. Peramal tersingkir.`,
            textEn: `Seer's prediction (${predictedTeam}) was wrong. Seer was eliminated.`,
          });
          if (checkOnlineVictory(room)) return { ok: true };
        }
      }
    }
    markRoleActionSubmitted(m, seat.id, 'PERAMAL');
    m.nightTurnStatuses.PERAMAL = 'COMPLETED';
  } else if (activeRole === 'ENVIOUS') {
    const state = seat.enviousState ?? 'ENVIOUS';
    const resetTonight = m.enviousResetTonightIds.includes(seat.id);
    if (state === 'LOVING') {
      pushMorningRoleReport(m, 'ENVIOUS', 'NO_ACTION', 'KEADAAN CINTA', 'The Envious kekal dalam Keadaan Cinta.', { acted: true });
    } else if (resetTonight) {
      pushMorningRoleReport(m, 'ENVIOUS', 'NO_ACTION', 'SET SEMULA', 'The Envious kembali ke Keadaan Iri (0/3).', { acted: true });
    } else if (seat.enviousNightsSpent < 3) {
      seat.enviousNightsSpent += 1;
      pushMorningRoleReport(
        m,
        'ENVIOUS',
        'NO_ACTION',
        'MENUNGGU',
        `The Envious melengkapkan malam ${seat.enviousNightsSpent}/3 dalam Keadaan Iri.`,
        { acted: true },
      );
    } else if (!input.skip && target && target.alive && target.id !== seat.id) {
      seat.enviousState = 'LOVING';
      seat.enviousLovedPlayerId = target.id;
      seat.team = 'GOOD';
      seat.enviousBanner = 'ENTERED_LOVING';
      addReportEvent(m, {
        key: nightKey,
        round: m.round,
        phaseType: 'NIGHT',
        titleMs: nightTitleMs,
        titleEn: nightTitleEn,
        role: 'ENVIOUS',
        kind: 'ENVIOUS',
        textMs: 'The Envious bertukar ke Keadaan Cinta (Good Team).',
        textEn: 'The Envious shifted to Loving state (Good Team).',
        hiddenDuringGame: true,
      });
      pushMorningRoleReport(m, 'ENVIOUS', 'ACTION', 'BERTUKAR', 'The Envious telah menukar keadaannya malam ini.', { acted: true });
      if (checkOnlineVictory(room)) return { ok: true };
    } else {
      pushMorningRoleReport(m, 'ENVIOUS', 'NO_ACTION', 'KEKAL IRI', 'The Envious memilih kekal dalam Keadaan Iri.', { acted: true });
    }
    markRoleActionSubmitted(m, seat.id, 'ENVIOUS');
    m.nightTurnStatuses.ENVIOUS = 'COMPLETED';
  } else if (activeRole === 'COPIER') {
    if (!target || !target.alive || target.id === seat.id) {
      return { ok: false, error: 'Pilih seorang pemain hidup lain untuk disalin.' };
    }
    m.copierTargetId = target.id;
    m.copierOwnerSeatId = seat.id;
    pushMorningRoleReport(m, 'COPIER', 'ACTION', 'MENYALIN', 'Copier telah menetapkan sasaran kekalnya pada Malam 1.', { acted: true });
    addReportEvent(m, {
      key: nightKey,
      round: m.round,
      phaseType: 'NIGHT',
      titleMs: nightTitleMs,
      titleEn: nightTitleEn,
      role: 'COPIER',
      kind: 'COPY',
      textMs: `Copier menyalin sasaran kekal (${getRoleMalayLabel(target.role ?? 'VILLAGER')}).`,
      textEn: `Copier locked their permanent target (${getRoleDisplayLabel(target.role ?? 'VILLAGER')}).`,
      hiddenDuringGame: true,
    });
    markRoleActionSubmitted(m, seat.id, 'COPIER');
    m.nightTurnStatuses.COPIER = 'COMPLETED';
  }

  // Advance to next night turn cleanly
  m.nightStepAwaitingHuman = false;
  m.nightTurnIndex += 1;
  broadcastRoomState(room);
  scheduleRoomTimer(room, 650, () => {
    if (!room.match || room.match.phase !== 'NIGHT_ACTION') return;
    advanceToCurrentNightTurn(room);
  });
  return { ok: true };
}

function finishNightAndOpenMorning(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  if (checkOnlineVictory(room)) return;

  m.lastMorningRoleReports = [...m.nightRoleReports];
  m.phase = 'MORNING_REPORT';
  m.phaseEndsAtMs = Date.now() + MORNING_REPORT_SECONDS * 1000;

  const morningKey = `morning_${m.round}`;
  ensureReportSection(
    m,
    morningKey,
    m.round,
    'MORNING',
    `Laporan Pagi ${m.round}`,
    `Morning ${m.round} Report`,
  );
  addHostLog(room, `Fajar Hari ${m.round} menyingsing. Lihat ringkasan malam.`, 'gold', `Pagi ${m.round}`);
  broadcastVoicePermissions(room);
  broadcastRoomState(room);

  scheduleRoomTimer(room, MORNING_REPORT_SECONDS * 1000, () => {
    if (!room.match || room.match.phase !== 'MORNING_REPORT') return;
    startDiscussionPhase(room);
  });
}

function startDiscussionPhase(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  if (checkOnlineVictory(room)) return;

  m.phase = 'DISCUSSION';
  m.phaseEndsAtMs = Date.now() + DISCUSSION_DURATION_SECONDS * 1000;
  addHostLog(room, `Sesi perbincangan Hari ${m.round} dibuka (01:30).`, 'neutral', `Hari ${m.round}`);
  broadcastRoomState(room);

  scheduleRoomTimer(room, DISCUSSION_DURATION_SECONDS * 1000, () => {
    if (!room.match || room.match.phase !== 'DISCUSSION') return;
    startVotingPhase(room);
  });
}

function startVotingPhase(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  if (checkOnlineVictory(room)) return;

  m.phase = 'VOTING';
  m.votes = {};
  m.voteTally = [];
  m.voteOutcomeText = null;
  m.tiedCandidateIds = [];
  m.judgeDeclinedThisRound = false;

  const detektifAlive = Boolean(getLivingSeatByRole(room, 'DETEKTIF'));
  const judgeSeat = getLivingSeatByRole(room, 'JUDGE');

  if (room.gameMode === 'ADVANCED' && !detektifAlive && judgeSeat) {
    m.judgeSubPhase = 'DECISION';
    m.phaseEndsAtMs = Date.now() + JUDGE_DURATION_SECONDS * 1000;
    addHostLog(room, 'Detektif telah tiada. The Judge sedang memutuskan sama ada mahu menghakimi.', 'violet', `Undian ${m.round}`);
    broadcastRoomState(room);
    if (judgeSeat.isHuman) {
      scheduleRoomTimer(room, JUDGE_DURATION_SECONDS * 1000, () => {
        if (!room.match || room.match.phase !== 'VOTING' || room.match.judgeSubPhase !== 'DECISION') return;
        handleJudgeAction(room, judgeSeat, { action: 'DECLINE' });
      });
    } else {
      const { delayMs } = pickBotActionDelayMs(JUDGE_DURATION_SECONDS, { minMs: 1800 });
      scheduleBotTimer(room, delayMs, () => {
        if (!room.match || room.match.phase !== 'VOTING' || room.match.judgeSubPhase !== 'DECISION') return;
        handleJudgeAction(room, judgeSeat, { action: 'DECLINE' });
      });
    }
    return;
  }

  m.judgeSubPhase = 'NONE';
  beginNormalVoting(room);
}

function beginNormalVoting(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  m.judgeSubPhase = 'NONE';
  m.phaseEndsAtMs = Date.now() + VOTING_DURATION_SECONDS * 1000;
  addHostLog(room, `Fasa undian Hari ${m.round} bermula (00:30).`, 'gold', `Undian ${m.round}`);
  broadcastRoomState(room);

  // Schedule bot votes with realistic varied timing
  for (const seat of getLivingSeats(room)) {
    if (seat.isHuman) continue;
    const { delayMs } = pickBotActionDelayMs(VOTING_DURATION_SECONDS, { minMs: 1200 });
    scheduleBotTimer(room, delayMs, () => {
      if (!room.match || room.match.phase !== 'VOTING' || room.match.judgeSubPhase !== 'NONE') return;
      if (!seat.alive || seat.id in room.match.votes) return;
      const targets = getLivingSeats(room).filter((p) => p.id !== seat.id);
      if (targets.length === 0 || randomInt(100) < 18) {
        submitVote(room, seat, SKIP_VOTE_ID);
      } else {
        submitVote(room, seat, pickRandom(targets).id);
      }
    });
  }

  scheduleRoomTimer(room, VOTING_DURATION_SECONDS * 1000, () => {
    if (!room.match || room.match.phase !== 'VOTING' || room.match.judgeSubPhase !== 'NONE') return;
    resolveVotes(room);
  });
}

function handleJudgeAction(
  room: OnlineRoom,
  seat: RoomSeat,
  input: { action: 'DECLINE' | 'JUDGE' | 'TIEBREAK'; targetId?: string | null },
): { ok: true } | { ok: false; error: string } {
  const m = room.match;
  if (!m || m.phase !== 'VOTING' || !seat.alive || seat.role !== 'JUDGE') {
    return { ok: false, error: 'Anda bukan The Judge yang aktif.' };
  }
  const voteKey = `voting_${m.round}`;
  const titleMs = `Undian Hari ${m.round}`;
  const titleEn = `Day ${m.round} Voting`;

  if (m.judgeSubPhase === 'DECISION') {
    if (input.action === 'DECLINE') {
      m.judgeDeclinedThisRound = true;
      m.judgeStatusNote = 'The Judge memilih untuk meneruskan undian biasa.';
      beginNormalVoting(room);
      return { ok: true };
    }
    if (input.action === 'JUDGE') {
      const target = input.targetId ? getSeatById(room, input.targetId) : undefined;
      if (!target || !target.alive || target.id === seat.id) {
        return { ok: false, error: 'Sasaran penghakiman tidak sah.' };
      }
      const targetRole = target.role ?? 'VILLAGER';
      const targetTeam = getRoleTeam(targetRole, target.enviousState);
      const targetRoleMs = getRoleMalayLabel(targetRole);
      const targetRoleEn = getRoleDisplayLabel(targetRole);

      if (targetRole === 'JOKER') {
        applyImmediateDeaths(
          room,
          { victimId: target.id, reasonMs: 'Dihakimi oleh The Judge.', reasonEn: 'Executed by The Judge.', directKillerId: seat.id },
          voteKey,
          titleMs,
          titleEn,
        );
        finalizeOnlineMatch(
          room,
          'JOKER',
          'JOKER MENANG!',
          'The Judge tersilap menghakimi Joker! Joker mencapai kemenangan individu.',
          'The Judge executed the Joker! Joker wins individually.',
        );
        return { ok: true };
      }

      if (targetTeam === 'EVIL' || targetRole === 'COPIER') {
        applyImmediateDeaths(
          room,
          { victimId: target.id, reasonMs: 'Dihakimi oleh The Judge.', reasonEn: 'Executed by The Judge.', directKillerId: seat.id },
          voteKey,
          titleMs,
          titleEn,
        );
        m.voteOutcomeText = `The Judge berjaya menghakimi ${targetRoleMs}!`;
        addReportEvent(m, {
          key: voteKey,
          round: m.round,
          phaseType: 'VOTING',
          titleMs,
          titleEn,
          role: 'JUDGE',
          kind: 'ELIMINATION',
          textMs: `The Judge berjaya menghakimi ${targetRoleMs}.`,
          textEn: `The Judge successfully executed ${targetRoleEn}.`,
        });
      } else {
        applyImmediateDeaths(
          room,
          { victimId: seat.id, reasonMs: 'Tersilap menghakimi pihak Good Team.', reasonEn: 'Misjudged a Good Team player.', directKillerId: null },
          voteKey,
          titleMs,
          titleEn,
        );
        m.voteOutcomeText = 'The Judge tersilap menghakimi Good Team dan telah tersingkir!';
        addReportEvent(m, {
          key: voteKey,
          round: m.round,
          phaseType: 'VOTING',
          titleMs,
          titleEn,
          role: 'JUDGE',
          kind: 'ELIMINATION',
          textMs: `The Judge tersilap menghakimi ${targetRoleMs} dan tersingkir.`,
          textEn: `The Judge misjudged ${targetRoleEn} and was eliminated.`,
        });
      }
      if (checkOnlineVictory(room)) return { ok: true };
      enterVoteResult(room);
      return { ok: true };
    }
  }

  if (m.judgeSubPhase === 'TIEBREAK' && input.action === 'TIEBREAK') {
    const target = input.targetId ? getSeatById(room, input.targetId) : undefined;
    if (!target || !target.alive || !m.tiedCandidateIds.includes(target.id)) {
      return { ok: false, error: 'Pilih salah seorang calon seri.' };
    }
    const targetRole = target.role ?? 'VILLAGER';
    applyImmediateDeaths(
      room,
      { victimId: target.id, reasonMs: 'Dipilih oleh The Judge sebagai pemutus seri.', reasonEn: 'Eliminated by The Judge tiebreak.', directKillerId: seat.id },
      voteKey,
      titleMs,
      titleEn,
    );
    m.voteOutcomeText = `The Judge memutuskan seri: ${getRoleMalayLabel(targetRole)} tersingkir.`;
    addReportEvent(m, {
      key: voteKey,
      round: m.round,
      phaseType: 'VOTING',
      titleMs,
      titleEn,
      role: 'JUDGE',
      kind: 'ELIMINATION',
      textMs: `The Judge memutuskan seri dan menyingkirkan ${getRoleMalayLabel(targetRole)}.`,
      textEn: `The Judge broke the tie and eliminated ${getRoleDisplayLabel(targetRole)}.`,
    });
    if (targetRole === 'JOKER') {
      finalizeOnlineMatch(
        room,
        'JOKER',
        'JOKER MENANG!',
        'Joker tersingkir menerusi keputusan pemutus seri undian.',
        'Joker was eliminated via the tiebreak vote.',
      );
      return { ok: true };
    }
    if (checkOnlineVictory(room)) return { ok: true };
    enterVoteResult(room);
    return { ok: true };
  }

  return { ok: false, error: 'Tindakan The Judge tidak sah.' };
}

function submitVote(
  room: OnlineRoom,
  seat: RoomSeat,
  targetId: string,
): { ok: true } | { ok: false; error: string } {
  const m = room.match;
  if (!m || m.phase !== 'VOTING' || m.judgeSubPhase !== 'NONE') {
    return { ok: false, error: 'Bukan fasa undian aktif.' };
  }
  if (!seat.alive) {
    return { ok: false, error: 'Pemain yang telah tiada tidak boleh mengundi.' };
  }
  if (seat.id in m.votes) {
    return { ok: false, error: 'Anda sudah menghantar undian pusingan ini.' };
  }
  if (targetId !== SKIP_VOTE_ID) {
    const target = getSeatById(room, targetId);
    if (!target || !target.alive || target.id === seat.id) {
      return { ok: false, error: 'Sasaran undian tidak sah.' };
    }
  }
  m.votes[seat.id] = targetId;
  rebuildVoteTally(room);

  const livingCount = getLivingSeats(room).length;
  if (Object.keys(m.votes).length >= livingCount) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    resolveVotes(room);
  } else {
    broadcastRoomState(room);
  }
  return { ok: true };
}

function rebuildVoteTally(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  const map = new Map<string, string[]>();
  for (const [voterId, targetId] of Object.entries(m.votes)) {
    const voter = getSeatById(room, voterId);
    if (!voter) continue;
    const arr = map.get(targetId) ?? [];
    arr.push(voter.name);
    map.set(targetId, arr);
  }
  const items: VoteTallyItem[] = [];
  for (const [targetId, voters] of map.entries()) {
    const label = targetId === SKIP_VOTE_ID ? 'Langkau Undian' : getSeatById(room, targetId)?.name ?? '?';
    items.push({ targetId, targetName: label, count: voters.length, voters });
  }
  items.sort((a, b) => b.count - a.count);
  m.voteTally = items;
}

function resolveVotes(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  for (const t of room.botTimers) clearTimeout(t);
  room.botTimers = [];
  rebuildVoteTally(room);

  const voteKey = `voting_${m.round}`;
  const titleMs = `Undian Hari ${m.round}`;
  const titleEn = `Day ${m.round} Voting`;

  const counts = new Map<string, number>();
  for (const targetId of Object.values(m.votes)) {
    if (targetId === SKIP_VOTE_ID) continue;
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }

  let topCount = 0;
  let topIds: string[] = [];
  for (const [id, cnt] of counts.entries()) {
    if (cnt > topCount) {
      topCount = cnt;
      topIds = [id];
    } else if (cnt === topCount) {
      topIds.push(id);
    }
  }

  if (topIds.length === 0) {
    m.voteOutcomeText = 'Tiada pemain disingkirkan daripada undian pusingan ini.';
    addReportEvent(m, {
      key: voteKey,
      round: m.round,
      phaseType: 'VOTING',
      titleMs,
      titleEn,
      kind: 'SKIP',
      textMs: 'Tiada pemain disingkirkan daripada undian.',
      textEn: 'No player was eliminated by voting.',
    });
    enterVoteResult(room);
    return;
  }

  if (topIds.length > 1) {
    const judgeSeat = getLivingSeatByRole(room, 'JUDGE');
    const detektifAlive = Boolean(getLivingSeatByRole(room, 'DETEKTIF'));
    if (room.gameMode === 'ADVANCED' && !detektifAlive && judgeSeat) {
      m.judgeSubPhase = 'TIEBREAK';
      m.tiedCandidateIds = topIds;
      m.phaseEndsAtMs = Date.now() + JUDGE_DURATION_SECONDS * 1000;
      addHostLog(room, 'Undian seri! The Judge sedang memilih pemutus seri.', 'violet', `Undian ${m.round}`);
      broadcastRoomState(room);
      if (judgeSeat.isHuman) {
        scheduleRoomTimer(room, JUDGE_DURATION_SECONDS * 1000, () => {
          if (!room.match || room.match.phase !== 'VOTING' || room.match.judgeSubPhase !== 'TIEBREAK') return;
          handleJudgeAction(room, judgeSeat, { action: 'TIEBREAK', targetId: pickRandom(topIds) });
        });
      } else {
        const { delayMs } = pickBotActionDelayMs(JUDGE_DURATION_SECONDS, { minMs: 1500 });
        scheduleBotTimer(room, delayMs, () => {
          if (!room.match || room.match.phase !== 'VOTING' || room.match.judgeSubPhase !== 'TIEBREAK') return;
          handleJudgeAction(room, judgeSeat, { action: 'TIEBREAK', targetId: pickRandom(topIds) });
        });
      }
      return;
    }
    m.voteOutcomeText = 'Undian berakhir seri. Tiada pemain disingkirkan.';
    addReportEvent(m, {
      key: voteKey,
      round: m.round,
      phaseType: 'VOTING',
      titleMs,
      titleEn,
      kind: 'SKIP',
      textMs: 'Undian berakhir seri. Tiada pemain disingkirkan.',
      textEn: 'The vote ended in a tie. No player was eliminated.',
    });
    enterVoteResult(room);
    return;
  }

  const target = getSeatById(room, topIds[0]);
  if (!target || !target.alive) {
    m.voteOutcomeText = 'Tiada pemain disingkirkan.';
    enterVoteResult(room);
    return;
  }
  const targetRole = target.role ?? 'VILLAGER';
  const targetRoleMs = getRoleMalayLabel(targetRole);
  const targetRoleEn = getRoleDisplayLabel(targetRole);

  applyImmediateDeaths(
    room,
    { victimId: target.id, reasonMs: 'Disingkirkan melalui undian kampung.', reasonEn: 'Eliminated by village vote.', directKillerId: null },
    voteKey,
    titleMs,
    titleEn,
  );
  m.voteOutcomeText = `${targetRoleMs} telah disingkirkan melalui undian kampung.`;
  addReportEvent(m, {
    key: voteKey,
    round: m.round,
    phaseType: 'VOTING',
    titleMs,
    titleEn,
    kind: 'VOTE',
    textMs: `${targetRoleMs} disingkirkan melalui undian dengan ${topCount} undi.`,
    textEn: `${targetRoleEn} was eliminated by vote with ${topCount} votes.`,
  });

  if (targetRole === 'JOKER') {
    finalizeOnlineMatch(
      room,
      'JOKER',
      'JOKER MENANG!',
      'Joker telah menerima undi tertinggi dan disingkirkan! Joker mencapai kemenangan individu.',
      'Joker received the highest votes and was eliminated! Joker claims individual victory.',
    );
    return;
  }

  if (checkOnlineVictory(room)) return;
  enterVoteResult(room);
}

function enterVoteResult(room: OnlineRoom): void {
  const m = room.match;
  if (!m) return;
  m.phase = 'VOTE_RESULT';
  m.judgeSubPhase = 'NONE';
  m.phaseEndsAtMs = Date.now() + VOTE_RESULT_SECONDS * 1000;
  addHostLog(room, m.voteOutcomeText || 'Keputusan undian dimuktamadkan.', 'gold', `Hari ${m.round}`);
  broadcastRoomState(room);
  scheduleRoomTimer(room, VOTE_RESULT_SECONDS * 1000, () => {
    if (!room.match || room.match.phase !== 'VOTE_RESULT') return;
    startNightRound(room);
  });
}

function startOnlineMatch(room: OnlineRoom): { ok: true } | { ok: false; error: string } {
  const check = computeStartCheck(room);
  if (!check.canStart) {
    return { ok: false, error: check.reason || 'Bilik belum bersedia untuk dimulakan.' };
  }
  clearRoomTimers(room);

  // Fill bot seats if HUMANS_AND_BOTS
  room.seats = room.seats.filter((s) => s.isHuman);
  const existingNames = new Set(room.seats.map((s) => s.name.toLowerCase()));
  if (room.roomType === 'HUMANS_AND_BOTS') {
    let needed = getPlannedBotCount(room);
    for (const candidate of ONLINE_BOT_NAMES) {
      if (needed <= 0) break;
      let botName = `${candidate} (Bot)`;
      let idx = 1;
      while (existingNames.has(botName.toLowerCase())) {
        idx += 1;
        botName = `${candidate} ${idx} (Bot)`;
      }
      existingNames.add(botName.toLowerCase());
      room.seats.push({
        id: makeId('bot'),
        userId: null,
        name: botName,
        isHuman: false,
        connected: true,
        alive: true,
        avatarIndex: randomInt(10),
        role: null,
        originalRole: null,
        team: null,
        eliminatedAtRound: null,
        eliminatedReason: null,
        stayedForRematch: false,
        enviousState: null,
        enviousNightsSpent: 0,
        enviousLovedPlayerId: null,
        enviousBanner: null,
        voiceJoined: false,
        voiceMuted: false,
        voiceSpeaking: false,
      });
      needed -= 1;
    }
  }

  const pool = buildOnlineRolePool(room.seats.length, room.gameMode, room.selectedAdvancedRoles);
  const candidates: OwnershipCandidate[] = room.seats.map((s) => {
    const owned = s.isHuman && s.userId ? getCreatorOwnedAdvancedRoles(s.userId) : new Set<AdvancedRoleId>();
    const user = s.isHuman && s.userId ? findUserById(s.userId) : null;
    const roleProbabilities: Partial<Record<AnyRoleId, number>> = {};
    if (user) {
      for (const [k, v] of Object.entries(user.roleCharacters ?? {})) {
        roleProbabilities[k as AnyRoleId] = v.probability ?? BASE_ROLE_PROBABILITY;
      }
      for (const [k, v] of Object.entries(user.advancedRoleCharacters ?? {})) {
        if (v?.unlocked) {
          roleProbabilities[k as AnyRoleId] = v.probability ?? BASE_ROLE_PROBABILITY;
        }
      }
    }
    return {
      id: s.id,
      isHuman: s.isHuman,
      ownedAdvancedRoles: owned,
      roleProbabilities,
    };
  });

  const assignment = assignOnlineRolesWeighted(candidates, pool);

  for (const s of room.seats) {
    const role = assignment.get(s.id) ?? 'VILLAGER';
    s.alive = true;
    s.role = role;
    s.originalRole = role;
    s.enviousState = role === 'ENVIOUS' ? 'ENVIOUS' : null;
    s.enviousNightsSpent = 0;
    s.enviousLovedPlayerId = null;
    s.enviousBanner = null;
    s.team = getRoleTeam(role, s.enviousState);
    s.eliminatedAtRound = null;
    s.eliminatedReason = null;
    s.stayedForRematch = false;
    if (s.isHuman && s.userId && (role === 'PEMBUNUH' || role === 'DOKTOR' || role === 'DETEKTIF' || role === 'PERAMAL' || role === 'VILLAGER' || role === 'JOKER')) {
      recordAssignedRoleHistory(s.userId, role);
    }
  }

  room.status = 'IN_GAME';
  room.livingChat = [];
  room.deadChat = [];
  room.match = {
    matchId: makeId('match'),
    phase: 'ROLE_REVEAL',
    round: 0,
    phaseEndsAtMs: Date.now() + ROLE_REVEAL_SECONDS * 1000,
    hostLogs: [],
    nightSequence: [],
    nightTurnStatuses: {} as Record<AnyNightSequenceRole, NightTurnStatus>,
    nightTurnIndex: 0,
    nightStepAwaitingHuman: false,
    nightAllTurnsDone: false,
    pendingNight: createEmptyNightChoice(),
    nightRoleReports: [],
    lastMorningRoleReports: [],
    doctorSelfHealUsed: false,
    guardianLastTargetId: null,
    guardianCurrentProtectedId: null,
    guardianBrokenByDevilThisNight: false,
    devilBondTargetId: null,
    copierTargetId: null,
    copierOwnerSeatId: null,
    thiefHasStolen: false,
    thiefAttemptedSeatIds: [],
    thiefFormerSeatIds: [],
    thiefFinalSeatId: null,
    thiefStolenFromName: null,
    enviousResetTonightIds: [],
    judgeSubPhase: 'NONE',
    judgeDeclinedThisRound: false,
    judgeStatusNote: null,
    tiedCandidateIds: [],
    votes: {},
    voteTally: [],
    voteOutcomeText: null,
    reportArchive: [],
    reportEventKeys: new Set<string>(),
    currentNightReportKey: null,
    winner: null,
    winnerTitle: null,
    winnerReason: null,
    copierWinnerName: null,
    rewardsByUserId: {},
    killerAttackResolvedThisNight: false,
    killerShotBlockedByGuardian: false,
    killerShotSavedByDoctor: false,
    killerTargetRole: null,
    killerEliminatedVictim: false,
  };

  addHostLog(room, 'Peranan rahsia telah diagihkan. Pastikan anda menjaga identiti anda!', 'gold', 'PERMULAAN');
  persistWaitingRooms();
  broadcastVoicePermissions(room);
  broadcastRoomState(room);
  broadcastRoomsList();

  scheduleRoomTimer(room, ROLE_REVEAL_SECONDS * 1000, () => {
    if (!room.match || room.match.phase !== 'ROLE_REVEAL') return;
    startNightRound(room);
  });

  return { ok: true };
}

function resetRoomToLobby(room: OnlineRoom): void {
  clearRoomTimers(room);
  room.status = 'WAITING';
  room.match = null;
  room.livingChat = [];
  room.deadChat = [];
  room.seats = room.seats.filter((s) => s.isHuman);
  for (const s of room.seats) {
    s.alive = true;
    s.role = null;
    s.originalRole = null;
    s.team = null;
    s.enviousState = null;
    s.enviousNightsSpent = 0;
    s.enviousLovedPlayerId = null;
    s.enviousBanner = null;
    s.eliminatedAtRound = null;
    s.eliminatedReason = null;
    s.stayedForRematch = true;
  }
  persistWaitingRooms();
  broadcastVoicePermissions(room);
  broadcastRoomState(room);
  broadcastRoomsList();
}

function handleChatSend(conn: ClientConnection, room: OnlineRoom, seat: RoomSeat, channel: ChatChannel, rawText: string): void {
  const user = findUserById(conn.userId);
  if (!user) return;
  if (user.moderation?.banned) {
    sendJson(conn.ws, { type: 'error', message: 'Akaun anda sedang digantung daripada menghantar mesej.' });
    return;
  }
  const text = String(rawText || '').trim().slice(0, 320);
  if (!text) return;

  const inActive = isInActiveMatch(room);
  // STRICT server channel enforcement:
  // - Dead players CANNOT send to ALIVE chat.
  // - Living players CANNOT send to DEAD chat.
  if (!inActive) {
    if (channel !== 'LOBBY') {
      sendJson(conn.ws, { type: 'error', message: 'Hanya Sembang Lobi tersedia sebelum permainan bermula.' });
      return;
    }
  } else if (seat.alive) {
    if (channel !== 'ALIVE') {
      sendJson(conn.ws, { type: 'error', message: 'Pemain hidup hanya boleh menghantar ke Sembang Hidup.' });
      return;
    }
  } else {
    if (channel !== 'DEAD') {
      sendJson(conn.ws, { type: 'error', message: 'Pemain yang telah tiada hanya boleh menghantar ke Sembang Mati.' });
      return;
    }
  }

  const mod = moderateChatMessage(conn.userId, text);
  if (!mod.allowed) {
    const violation = recordChatViolation(conn.userId, text, mod.reason || 'Bahasa tidak sesuai');
    if (violation) {
      sendToUser(conn.userId, { type: 'user:updated', user: toPublicProfile(violation.user) });
      if (violation.banned) {
        sendToUser(conn.userId, {
          type: 'moderation:banned',
          message: 'Akaun anda telah digantung kerana melanggar peraturan sembang sebanyak 3 kali.',
        });
      }
      sendToUser(conn.userId, {
        type: 'moderation:warning',
        warnings: violation.warnings,
        banned: violation.banned,
        label: violation.label,
        reason: mod.reason || 'Mesej melanggar peraturan komuniti.',
      });
    }
    return;
  }

  const msg: OnlineChatMessage = {
    id: makeId('msg'),
    channel,
    senderId: seat.id,
    senderName: seat.name,
    text,
    createdAt: new Date().toISOString(),
  };

  if (channel === 'LOBBY') {
    room.lobbyChat.push(msg);
    if (room.lobbyChat.length > 100) room.lobbyChat = room.lobbyChat.slice(-100);
  } else if (channel === 'ALIVE') {
    room.livingChat.push(msg);
    if (room.livingChat.length > 140) room.livingChat = room.livingChat.slice(-140);
  } else {
    room.deadChat.push(msg);
    if (room.deadChat.length > 140) room.deadChat = room.deadChat.slice(-140);
  }

  broadcastChatMessage(room, msg);
  if (channel === 'LOBBY') persistWaitingRooms();
}

function handleVoiceSignal(
  room: OnlineRoom,
  senderSeat: RoomSeat,
  payload: { targetSeatId?: unknown; signal?: unknown },
): void {
  const targetSeatId = typeof payload.targetSeatId === 'string' ? payload.targetSeatId : '';
  const targetSeat = getSeatById(room, targetSeatId);
  if (!targetSeat || !targetSeat.isHuman || !targetSeat.userId) return;
  if (!senderSeat.voiceJoined || !targetSeat.voiceJoined) return;
  if (targetSeat.id === senderSeat.id) return;

  const inActive = isInActiveMatch(room);
  const senderPerms = buildVoicePermissionsForSeat(senderSeat, room.seats, inActive);
  const canSendAudioToTarget = senderPerms.sendToSeatIds.includes(targetSeat.id);
  const canReceiveAudioFromTarget = senderPerms.receiveFromSeatIds.includes(targetSeat.id);

  // Dead players may negotiate a recvonly stream with living players,
  // but must NEVER transmit audio to living players.
  if (!canSendAudioToTarget && !canReceiveAudioFromTarget) {
    return;
  }

  sendToUser(targetSeat.userId, {
    type: 'voice:signal',
    roomId: room.roomId,
    fromSeatId: senderSeat.id,
    signal: payload.signal,
    senderAllowedToSendAudio: canSendAudioToTarget,
    mode: canSendAudioToTarget && canReceiveAudioFromTarget ? 'sendrecv' : canSendAudioToTarget ? 'sendonly' : 'recvonly',
  });
}

function handleWsMessage(conn: ClientConnection, raw: string): void {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return;
  }
  const type = String(msg.type || '');
  const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
  const seat = room ? getSeatByUserId(room, conn.userId) : undefined;

  switch (type) {
    case 'ping': {
      sendJson(conn.ws, { type: 'pong', serverNow: Date.now() });
      return;
    }
    case 'rooms:get':
    case 'rooms:list': {
      sendJson(conn.ws, { type: 'rooms:list', rooms: listPublicOnlineRooms() });
      return;
    }
    case 'room:sync': {
      if (room && seat) {
        const snapshot = buildRoomSnapshotForUser(room, conn.userId);
        if (snapshot) sendJson(conn.ws, { type: 'room:state', snapshot });
      }
      return;
    }
    case 'room:create': {
      const outcome = createOnlineRoomForUser(conn.userId, {
        roomType: msg.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY',
        gameMode: normalizeOnlineGameMode(msg.gameMode),
        maxPlayers: Number(msg.maxPlayers ?? 6),
        isPublic: msg.isPublic !== false,
        selectedAdvancedRoles: Array.isArray(msg.selectedAdvancedRoles)
          ? (msg.selectedAdvancedRoles as AdvancedRoleId[])
          : [],
      });
      if (!outcome.ok) {
        sendJson(conn.ws, { type: 'error', message: outcome.error });
        return;
      }
      sendJson(conn.ws, { type: 'room:state', snapshot: outcome.snapshot });
      return;
    }
    case 'room:join': {
      const outcome = joinOnlineRoomById(conn.userId, String(msg.roomId || ''));
      if (!outcome.ok) {
        sendJson(conn.ws, { type: 'error', message: outcome.error });
        return;
      }
      sendJson(conn.ws, { type: 'room:state', snapshot: outcome.snapshot });
      return;
    }
    case 'room:join-code': {
      const outcome = joinOnlineRoomByCode(conn.userId, String(msg.code || ''));
      if (!outcome.ok) {
        sendJson(conn.ws, { type: 'error', message: outcome.error });
        return;
      }
      sendJson(conn.ws, { type: 'room:state', snapshot: outcome.snapshot });
      return;
    }
    case 'game:start':
    case 'room:start': {
      if (!room || !seat || seat.id !== room.hostPlayerId) {
        sendJson(conn.ws, { type: 'error', message: 'Hanya hos boleh memulakan perlawanan.' });
        return;
      }
      const res = startOnlineMatch(room);
      if (!res.ok) {
        sendJson(conn.ws, { type: 'error', message: res.error });
      }
      return;
    }
    case 'room:update-settings': {
      if (!room || !seat || seat.id !== room.hostPlayerId || room.status !== 'WAITING') {
        sendJson(conn.ws, { type: 'error', message: 'Tetapan bilik hanya boleh diubah oleh hos semasa di lobi.' });
        return;
      }
      const nextMode = msg.gameMode ? normalizeOnlineGameMode(msg.gameMode) : room.gameMode;
      const nextType: OnlineRoomType =
        msg.roomType === 'HUMANS_AND_BOTS'
          ? 'HUMANS_AND_BOTS'
          : msg.roomType === 'HUMANS_ONLY'
            ? 'HUMANS_ONLY'
            : room.roomType;
      const nextAdvRoles =
        msg.selectedAdvancedRoles !== undefined ? msg.selectedAdvancedRoles : room.selectedAdvancedRoles;
      const nextMax = msg.maxPlayers !== undefined ? Number(msg.maxPlayers) : room.maxPlayers;

      const val = validateRoomSettings(seat.userId || room.hostUserId, nextType, nextMode, nextMax, nextAdvRoles);
      if (!val.ok) {
        sendJson(conn.ws, { type: 'error', message: val.error });
        return;
      }
      room.gameMode = nextMode;
      room.roomType = nextType;
      room.maxPlayers = val.maxPlayers;
      room.selectedAdvancedRoles = val.selectedAdvancedRoles;
      if (typeof msg.isPublic === 'boolean') room.isPublic = msg.isPublic;
      persistWaitingRooms();
      broadcastRoomState(room);
      broadcastRoomsList();
      return;
    }
    case 'room:stay':
    case 'room:return-lobby':
    case 'room:rematch': {
      if (!room || !seat || !room.match || room.match.phase !== 'FINISHED') return;
      if (type === 'room:return-lobby' || seat.id === room.hostPlayerId) {
        resetRoomToLobby(room);
      } else {
        seat.stayedForRematch = true;
        broadcastRoomState(room);
      }
      return;
    }
    case 'room:leave': {
      leaveOnlineRoomForUser(conn.userId);
      sendJson(conn.ws, { type: 'room:left' });
      sendJson(conn.ws, { type: 'rooms:list', rooms: listPublicOnlineRooms() });
      return;
    }
    case 'game:night-action':
    case 'night:action': {
      if (!room || !seat) return;
      const res = applyNightAction(room, seat, {
        skip: Boolean(msg.skip),
        targetId: typeof msg.targetId === 'string' ? msg.targetId : null,
        wantsPredict: typeof msg.wantsPredict === 'boolean' ? msg.wantsPredict : undefined,
        predictedTeam:
          msg.predictedTeam === 'NEUTRAL'
            ? 'NEUTRAL'
            : msg.predictedTeam === 'EVIL'
              ? 'EVIL'
              : null,
      });
      if (!res.ok) {
        sendJson(conn.ws, { type: 'error', message: res.error });
      }
      return;
    }
    case 'judge:action': {
      if (!room || !seat) return;
      const action = msg.action;
      if (action !== 'DECLINE' && action !== 'JUDGE' && action !== 'TIEBREAK') {
        sendJson(conn.ws, { type: 'error', message: 'Tindakan The Judge tidak sah.' });
        return;
      }
      const res = handleJudgeAction(room, seat, {
        action,
        targetId: typeof msg.targetId === 'string' ? msg.targetId : null,
      });
      if (!res.ok) {
        sendJson(conn.ws, { type: 'error', message: res.error });
      }
      return;
    }
    case 'game:vote':
    case 'vote:submit': {
      if (!room || !seat) return;
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : SKIP_VOTE_ID;
      const res = submitVote(room, seat, targetId);
      if (!res.ok) {
        sendJson(conn.ws, { type: 'error', message: res.error });
      }
      return;
    }
    case 'chat:send': {
      if (!room || !seat) return;
      const channel: ChatChannel =
        msg.channel === 'DEAD' ? 'DEAD' : msg.channel === 'ALIVE' ? 'ALIVE' : 'LOBBY';
      handleChatSend(conn, room, seat, channel, typeof msg.text === 'string' ? msg.text : '');
      return;
    }
    case 'voice:join': {
      if (!room || !seat) return;
      seat.voiceJoined = true;
      seat.voiceMuted = false;
      seat.voiceSpeaking = false;
      broadcastVoicePermissions(room);
      broadcastRoomState(room);
      return;
    }
    case 'voice:leave': {
      if (!room || !seat) return;
      seat.voiceJoined = false;
      seat.voiceMuted = false;
      seat.voiceSpeaking = false;
      broadcastVoicePermissions(room);
      broadcastRoomState(room);
      return;
    }
    case 'voice:mute': {
      if (!room || !seat || !seat.voiceJoined) return;
      seat.voiceMuted = Boolean(msg.muted);
      if (seat.voiceMuted) seat.voiceSpeaking = false;
      broadcastVoicePermissions(room);
      return;
    }
    case 'voice:speaking': {
      if (!room || !seat || !seat.voiceJoined || seat.voiceMuted) return;
      seat.voiceSpeaking = Boolean(msg.speaking);
      const inActive = isInActiveMatch(room);
      const senderPerms = buildVoicePermissionsForSeat(seat, room.seats, inActive);
      // Broadcast speaking indicator strictly only to peers authorized to hear this sender.
      for (const peerId of senderPerms.sendToSeatIds) {
        const peer = getSeatById(room, peerId);
        if (peer?.userId) {
          sendToUser(peer.userId, {
            type: 'voice:state',
            roomId: room.roomId,
            seatId: seat.id,
            speaking: seat.voiceSpeaking,
            muted: seat.voiceMuted,
          });
        }
      }
      return;
    }
    case 'voice:signal': {
      if (!room || !seat) return;
      handleVoiceSignal(room, seat, { targetSeatId: msg.targetSeatId, signal: msg.signal });
      return;
    }
  }
}

export function listPublicOnlineRooms(): OnlineRoomSummary[] {
  loadWaitingRooms();
  const list: OnlineRoomSummary[] = [];
  for (const room of roomsById.values()) {
    if (room.isPublic && room.status === 'WAITING') {
      list.push(toRoomSummary(room));
    }
  }
  return list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function attachOnlineWebSocket(server: http.Server): WebSocketServer {
  loadWaitingRooms();
  if (wssInstance) return wssInstance;

  const wss = new WebSocketServer({ server, path: '/ws' });
  wssInstance = wss;

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const token = url.searchParams.get('token') || '';
    const user = token.length >= 20 ? getUserByToken(token) : null;

    if (!user) {
      sendJson(ws, { type: 'error', message: 'Pengesahan sesi tidak sah. Sila Log In semula.' });
      ws.close(4001, 'Unauthorized');
      return;
    }

    const activeRoomId = userActiveRoom.get(user.id) ?? null;
    const conn: ClientConnection = {
      ws,
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      roomId: activeRoomId && roomsById.has(activeRoomId) ? activeRoomId : null,
      alive: true,
    };

    let set = connectionsByUser.get(user.id);
    if (!set) {
      set = new Set<ClientConnection>();
      connectionsByUser.set(user.id, set);
    }
    set.add(conn);

    sendJson(ws, {
      type: 'connected',
      userId: user.id,
      serverId: SERVER_INSTANCE_ID,
      serverNow: Date.now(),
      rooms: listPublicOnlineRooms(),
    });

    if (conn.roomId) {
      const room = roomsById.get(conn.roomId);
      if (room) {
        const seat = getSeatByUserId(room, user.id);
        if (seat) {
          seat.connected = true;
          broadcastVoicePermissions(room);
          broadcastRoomState(room);
        }
      }
    }

    ws.on('pong', () => {
      conn.alive = true;
    });

    ws.on('message', (data) => {
      const str = typeof data === 'string' ? data : data.toString('utf-8');
      if (str.length > 65536) {
        sendJson(ws, { type: 'error', message: 'Saiz data terlalu besar.' });
        return;
      }
      handleWsMessage(conn, str);
    });

    ws.on('close', () => {
      const userSet = connectionsByUser.get(user.id);
      if (userSet) {
        userSet.delete(conn);
        if (userSet.size === 0) {
          connectionsByUser.delete(user.id);
          if (conn.roomId) {
            const room = roomsById.get(conn.roomId);
            if (room) {
              const seat = getSeatByUserId(room, user.id);
              if (seat) {
                seat.connected = false;
                seat.voiceJoined = false;
                seat.voiceSpeaking = false;
                broadcastVoicePermissions(room);
                broadcastRoomState(room);
              }
            }
          }
        }
      }
    });
  });

  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    for (const conns of connectionsByUser.values()) {
      for (const conn of conns) {
        if (!conn.alive) {
          conn.ws.terminate();
          continue;
        }
        conn.alive = false;
        conn.ws.ping();
      }
    }
  }, 25000);

  return wss;
}

function explainMissingCode(normalizedCode: string): string {
  const closed = closedRoomCodes.get(normalizedCode);
  if (closed) {
    return `${closed.reason} (Server ID: ${SERVER_INSTANCE_ID})`;
  }
  return `Bilik dengan kod "${normalizedCode}" tidak ditemui pada server ini (Server ID: ${SERVER_INSTANCE_ID}).`;
}

export function getOnlineRoomLookupByCode(
  code: string,
): { ok: true; room: OnlineRoomSummary } | { ok: false; status: number; error: string } {
  loadWaitingRooms();
  const normalized = normalizeRoomCode(code);
  if (!/^[A-Z0-9]{6}$/.test(normalized)) {
    return { ok: false, status: 400, error: 'Kod bilik mestilah 6 aksara huruf/nombor.' };
  }
  const roomId = roomIdByCode.get(normalized);
  if (!roomId) {
    return { ok: false, status: 404, error: explainMissingCode(normalized) };
  }
  const room = roomsById.get(roomId);
  if (!room) {
    return { ok: false, status: 404, error: explainMissingCode(normalized) };
  }
  return { ok: true, room: toRoomSummary(room) };
}

export function getOnlineRoomByCode(code: string): OnlineRoomSummary | null {
  const res = getOnlineRoomLookupByCode(code);
  return res.ok ? res.room : null;
}

export function createOnlineRoomForUser(
  userId: string,
  input: OnlineRoomCreateInput,
): { ok: true; snapshot: OnlineRoomSnapshot } | { ok: false; status: number; error: string } {
  loadWaitingRooms();
  const user = findUserById(userId);
  if (!user) return { ok: false, status: 401, error: 'Akaun tidak ditemui.' };
  if (userActiveRoom.has(userId)) {
    leaveOnlineRoomForUser(userId);
  }

  const gameMode = normalizeOnlineGameMode(input.gameMode);
  const roomType: OnlineRoomType = input.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY';
  const validation = validateRoomSettings(userId, roomType, gameMode, input.maxPlayers, input.selectedAdvancedRoles);
  if (!validation.ok) return validation;

  const roomId = makeId('room');
  const code = generateUniqueRoomCode();
  const hostSeat: RoomSeat = {
    id: makeId('seat'),
    userId: user.id,
    name: user.fullName || user.username,
    isHuman: true,
    connected: isUserConnected(user.id),
    alive: true,
    avatarIndex: 0,
    selectedAvatarId: user.selectedAvatarId,
    role: null,
    originalRole: null,
    team: null,
    eliminatedAtRound: null,
    eliminatedReason: null,
    stayedForRematch: true,
    enviousState: null,
    enviousNightsSpent: 0,
    enviousLovedPlayerId: null,
    enviousBanner: null,
    voiceJoined: false,
    voiceMuted: false,
    voiceSpeaking: false,
  };

  const room: OnlineRoom = {
    roomId,
    code,
    creatorUserId: user.id,
    creatorName: hostSeat.name,
    hostPlayerId: hostSeat.id,
    hostUserId: user.id,
    hostName: hostSeat.name,
    roomType,
    gameMode,
    selectedAdvancedRoles: validation.selectedAdvancedRoles,
    isPublic: input.isPublic !== false,
    status: 'WAITING',
    maxPlayers: validation.maxPlayers,
    createdAt: new Date().toISOString(),
    seats: [hostSeat],
    lobbyChat: [],
    livingChat: [],
    deadChat: [],
    match: null,
    timer: null,
    botTimers: [],
  };

  roomsById.set(roomId, room);
  roomIdByCode.set(code, roomId);
  userActiveRoom.set(userId, roomId);
  const conns = connectionsByUser.get(userId);
  if (conns) {
    for (const c of conns) c.roomId = roomId;
  }

  persistWaitingRooms();
  broadcastRoomsList();
  const snapshot = buildRoomSnapshotForUser(room, userId)!;
  return { ok: true, snapshot };
}

function addUserToRoom(
  userId: string,
  room: OnlineRoom,
): { ok: true; snapshot: OnlineRoomSnapshot } | { ok: false; status: number; error: string } {
  const user = findUserById(userId);
  if (!user) return { ok: false, status: 401, error: 'Akaun tidak ditemui.' };

  const existingSeat = getSeatByUserId(room, userId);
  if (existingSeat) {
    existingSeat.connected = isUserConnected(userId);
    userActiveRoom.set(userId, room.roomId);
    const conns = connectionsByUser.get(userId);
    if (conns) {
      for (const c of conns) c.roomId = room.roomId;
    }
    broadcastRoomState(room);
    return { ok: true, snapshot: buildRoomSnapshotForUser(room, userId)! };
  }

  if (room.status !== 'WAITING') {
    return { ok: false, status: 409, error: 'Perlawanan dalam bilik ini telah bermula.' };
  }
  const humans = getHumanSeats(room).length;
  const maxAllowed = getOnlineMaxAllowedHumans(room.roomType, room.gameMode, room.maxPlayers);
  if (humans >= maxAllowed) {
    return { ok: false, status: 409, error: 'Bilik telah penuh.' };
  }

  // Leave any previous room cleanly first
  if (userActiveRoom.has(userId) && userActiveRoom.get(userId) !== room.roomId) {
    leaveOnlineRoomForUser(userId);
  }

  const seat: RoomSeat = {
    id: makeId('seat'),
    userId: user.id,
    name: user.fullName || user.username,
    isHuman: true,
    connected: isUserConnected(userId),
    alive: true,
    avatarIndex: room.seats.length % 10,
    selectedAvatarId: user.selectedAvatarId,
    role: null,
    originalRole: null,
    team: null,
    eliminatedAtRound: null,
    eliminatedReason: null,
    stayedForRematch: true,
    enviousState: null,
    enviousNightsSpent: 0,
    enviousLovedPlayerId: null,
    enviousBanner: null,
    voiceJoined: false,
    voiceMuted: false,
    voiceSpeaking: false,
  };
  room.seats.push(seat);
  userActiveRoom.set(userId, room.roomId);
  const conns = connectionsByUser.get(userId);
  if (conns) {
    for (const c of conns) c.roomId = room.roomId;
  }

  persistWaitingRooms();
  broadcastVoicePermissions(room);
  broadcastRoomState(room);
  broadcastRoomsList();
  return { ok: true, snapshot: buildRoomSnapshotForUser(room, userId)! };
}

export function joinOnlineRoomById(
  userId: string,
  roomId: string,
): { ok: true; snapshot: OnlineRoomSnapshot } | { ok: false; status: number; error: string } {
  loadWaitingRooms();
  const room = roomsById.get(roomId);
  if (!room) {
    return { ok: false, status: 404, error: 'Bilik tidak ditemui.' };
  }
  return addUserToRoom(userId, room);
}

export function joinOnlineRoomByCode(
  userId: string,
  rawCode: string,
): { ok: true; snapshot: OnlineRoomSnapshot } | { ok: false; status: number; error: string } {
  loadWaitingRooms();
  const code = normalizeRoomCode(rawCode);
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    return { ok: false, status: 400, error: 'Kod bilik mestilah 6 aksara huruf/nombor.' };
  }
  const roomId = roomIdByCode.get(code);
  if (!roomId) {
    return { ok: false, status: 404, error: explainMissingCode(code) };
  }
  const room = roomsById.get(roomId);
  if (!room) {
    return { ok: false, status: 404, error: explainMissingCode(code) };
  }
  return addUserToRoom(userId, room);
}

export function leaveOnlineRoomForUser(userId: string): void {
  const roomId = userActiveRoom.get(userId);
  userActiveRoom.delete(userId);
  const conns = connectionsByUser.get(userId);
  if (conns) {
    for (const c of conns) c.roomId = null;
  }
  if (!roomId) return;
  const room = roomsById.get(roomId);
  if (!room) return;

  const seatIdx = room.seats.findIndex((s) => s.isHuman && s.userId === userId);
  if (seatIdx === -1) return;

  if (room.status === 'WAITING' || room.status === 'FINISHED') {
    const leavingSeat = room.seats[seatIdx];
    room.seats.splice(seatIdx, 1);
    const remainingHumans = getHumanSeats(room);
    if (remainingHumans.length === 0) {
      clearRoomTimers(room);
      roomsById.delete(room.roomId);
      roomIdByCode.delete(room.code);
      closedRoomCodes.set(room.code, { reason: 'Semua pemain telah meninggalkan bilik.', at: Date.now() });
      persistWaitingRooms();
      broadcastRoomsList();
      return;
    }
    if (leavingSeat.id === room.hostPlayerId) {
      const nextHost = remainingHumans[0];
      room.hostPlayerId = nextHost.id;
      room.hostUserId = nextHost.userId || room.hostUserId;
      room.hostName = nextHost.name;
    }
    persistWaitingRooms();
    broadcastVoicePermissions(room);
    broadcastRoomState(room);
    broadcastRoomsList();
    return;
  }

  // Active match: keep seat marked disconnected so reconnect works & voice clears
  const seat = room.seats[seatIdx];
  seat.connected = false;
  seat.voiceJoined = false;
  seat.voiceSpeaking = false;
  broadcastVoicePermissions(room);
  broadcastRoomState(room);
}

export function getOnlineRoomSnapshotForUser(userId: string): OnlineRoomSnapshot | null {
  loadWaitingRooms();
  const roomId = userActiveRoom.get(userId);
  if (!roomId) return null;
  const room = roomsById.get(roomId);
  if (!room) return null;
  return buildRoomSnapshotForUser(room, userId);
}

// --- Test hooks (purely internal for automated verification) ---
export const __onlineTestInternals = {
  getRoomById: (roomId: string) => roomsById.get(roomId),
  forceStartMatch: (roomId: string) => {
    const room = roomsById.get(roomId);
    return room ? startOnlineMatch(room) : { ok: false as const, error: 'Room not found' };
  },
  applyNightAction: (
    roomId: string,
    userId: string,
    input: { skip?: boolean; targetId?: string | null; wantsPredict?: boolean; predictedTeam?: 'EVIL' | 'NEUTRAL' | null },
  ) => {
    const room = roomsById.get(roomId);
    const seat = room ? getSeatByUserId(room, userId) : undefined;
    if (!room || !seat) return { ok: false as const, error: 'Missing room/seat' };
    return applyNightAction(room, seat, input);
  },
  submitVote: (roomId: string, userId: string, targetId: string) => {
    const room = roomsById.get(roomId);
    const seat = room ? getSeatByUserId(room, userId) : undefined;
    if (!room || !seat) return { ok: false as const, error: 'Missing room/seat' };
    return submitVote(room, seat, targetId);
  },
  handleJudgeAction: (roomId: string, userId: string, input: { action: 'DECLINE' | 'JUDGE' | 'TIEBREAK'; targetId?: string | null }) => {
    const room = roomsById.get(roomId);
    const seat = room ? getSeatByUserId(room, userId) : undefined;
    if (!room || !seat) return { ok: false as const, error: 'Missing room/seat' };
    return handleJudgeAction(room, seat, input);
  },
  startNightRound: (roomId: string) => {
    const room = roomsById.get(roomId);
    if (room) startNightRound(room);
  },
  advanceToCurrentNightTurn: (roomId: string) => {
    const room = roomsById.get(roomId);
    if (room) advanceToCurrentNightTurn(room);
  },
  autoSubmitForSeat: (roomId: string, seatId: string, role: AnyNightSequenceRole) => {
    const room = roomsById.get(roomId);
    const seat = room ? getSeatById(room, seatId) : undefined;
    if (room && seat) autoSubmitForSeat(room, seat, role);
  },
  applyNightActionBySeat: (
    roomId: string,
    seatId: string,
    input: { skip?: boolean; targetId?: string | null; wantsPredict?: boolean; predictedTeam?: 'EVIL' | 'NEUTRAL' | null },
  ) => {
    const room = roomsById.get(roomId);
    const seat = room ? getSeatById(room, seatId) : undefined;
    if (!room || !seat) return { ok: false as const, error: 'Missing room/seat' };
    return applyNightAction(room, seat, input);
  },
  startVotingPhase: (roomId: string) => {
    const room = roomsById.get(roomId);
    if (room) startVotingPhase(room);
  },
  buildSnapshot: (roomId: string, userId: string) => {
    const room = roomsById.get(roomId);
    return room ? buildRoomSnapshotForUser(room, userId) : null;
  },
  resetAll: () => {
    for (const room of roomsById.values()) clearRoomTimers(room);
    roomsById.clear();
    roomIdByCode.clear();
    userActiveRoom.clear();
    closedRoomCodes.clear();
  },
  sendChat: (roomId: string, userId: string, channel: ChatChannel, text: string) => {
    const room = roomsById.get(roomId);
    const seat = room ? getSeatByUserId(room, userId) : undefined;
    if (!room || !seat) return;
    handleChatSend(
      { ws: { readyState: 3, send: () => {} } as unknown as WebSocket, userId, username: seat.name, fullName: seat.name, roomId, alive: true },
      room,
      seat,
      channel,
      text,
    );
  },
};
