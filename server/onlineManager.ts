import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { ALL_BASIC_ROLES } from '../src/shared/economy.ts';
import { roleLabel } from '../src/shared/i18n.ts';
import {
  BOTS_ROOM_MAX_HUMANS,
  BOTS_ROOM_MIN_BOTS,
  BOTS_ROOM_MIN_HUMANS,
  DISCUSSION_DURATION_SECONDS,
  MORNING_REPORT_SECONDS,
  NIGHT_TURN_TIMEOUT_SECONDS,
  ONLINE_MAX_PLAYERS,
  ONLINE_MIN_PLAYERS,
  ROLE_REVEAL_SECONDS,
  SKIP_VOTE_ID,
  VOTE_RESULT_SECONDS,
  VOTING_DURATION_SECONDS,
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
  type ServerInfoResponse,
} from '../src/shared/onlineTypes.ts';
import type {
  MorningRoleReportItem,
  NightActionPrompt,
  NightSequenceRole,
  NightTurnItem,
  NightTurnStatus,
  RoleId,
  TeamId,
  VoteTallyItem,
  WinnerOutcome,
} from '../src/shared/types.ts';
import { pickBotActionDelayMs, pickPureBotNightTurnMs } from './botTiming.ts';
import { moderateChatMessage } from './moderation.ts';
import {
  findUserById,
  getUserByToken,
  pickWeightedFairRole,
  recordAssignedRoleHistory,
  recordChatViolation,
  recordOnlineGameOutcome,
  toPublicProfile,
} from './store.ts';

const NIGHT_SEQUENCE: NightSequenceRole[] = ['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL'];

const NIGHT_META: Record<
  NightSequenceRole,
  { displayLabel: string; malayName: string; instruction: string; completedNote: string }
> = {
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
};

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
];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface RoomSeat {
  id: string;
  userId: string | null; // null for BOT
  name: string;
  isHuman: boolean;
  connected: boolean;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  role: RoleId | null;
  team: TeamId | null;
  eliminatedAtRound: number | null;
  eliminatedReason: string | null;
  stayedForRematch: boolean;
}

interface PendingNightChoice {
  killerVotes: Record<string, string>; // killerSeatId -> targetSeatId
  doctorTargetId: string | null;
  detectiveTargetId: string | null;
  seerWantsPredict: boolean;
  seerTargetId: string | null;
  submittedSeatIds: Set<string>;
}

interface OnlineRoom {
  roomId: string;
  code: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  isPublic: boolean;
  status: OnlineRoomStatus;
  maxPlayers: number;
  hostUserId: string;
  hostPlayerId: string;
  createdAt: string;
  // Match state
  matchId: string | null;
  phase: OnlineGamePhase;
  round: number;
  phaseEndsAtMs: number | null;
  seats: RoomSeat[];
  hostLogs: OnlineHostLogItem[];
  // Night tracking
  aliveRolesAtNightStart: Set<NightSequenceRole>;
  nightStepIndex: number;
  nightTurnStatuses: Record<NightSequenceRole, NightTurnStatus>;
  pendingNight: PendingNightChoice;
  lastDoctorSaveId: string | null;
  // Morning & Voting
  lastMorningRoleReports: MorningRoleReportItem[];
  votes: Record<string, string>; // voterSeatId -> targetSeatId | SKIP_VOTE_ID
  voteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  // Chat segregated STRICTLY per channel
  chat: Record<ChatChannel, OnlineChatMessage[]>;
  // Final results per userId (kept until rematch starts)
  resultsByUserId: Record<string, OnlineGameResult>;
  lastMatchWinner: { winner: WinnerOutcome; winnerTitle: string; reason: string } | null;
  // Server timer handles
  phaseTimer: NodeJS.Timeout | null;
  nightAdvanceTimer: NodeJS.Timeout | null;
  botTimers: NodeJS.Timeout[];
}

interface ClientConnection {
  ws: WebSocket;
  userId: string;
  username: string;
  fullName: string;
  roomId: string | null;
  alive: boolean;
}

const SERVER_INSTANCE_ID = crypto.randomUUID().slice(0, 8);
const SERVER_STARTED_AT = Date.now();
const ROOMS_PERSIST_PATH = path.resolve(process.cwd(), 'data', 'werewolf-rooms.json');
const WAITING_ROOM_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const MAX_CLOSED_CODES = 100;

const roomsById = new Map<string, OnlineRoom>();
const roomsByCode = new Map<string, string>(); // NORMALIZED_CODE -> roomId
const userActiveRoom = new Map<string, string>(); // userId -> roomId
const connectionsByUser = new Map<string, Set<ClientConnection>>();
const closedRoomCodes = new Map<string, { reason: string; at: number }>();

let wssInstance: WebSocketServer | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
let roomsLoadedFromDisk = false;

export function normalizeRoomCode(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-_]+/g, '');
}

function hasLiveConnection(userId: string): boolean {
  const conns = connectionsByUser.get(userId);
  if (!conns) return false;
  for (const conn of conns) {
    if (conn.ws.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

function recordClosedRoomCode(code: string, reason: string): void {
  const normalized = normalizeRoomCode(code);
  if (!normalized) return;
  closedRoomCodes.delete(normalized);
  closedRoomCodes.set(normalized, { reason, at: Date.now() });
  while (closedRoomCodes.size > MAX_CLOSED_CODES) {
    const oldest = closedRoomCodes.keys().next().value;
    if (!oldest) break;
    closedRoomCodes.delete(oldest);
  }
}

interface PersistedWaitingRoom {
  roomId: string;
  code: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  isPublic: boolean;
  maxPlayers: number;
  hostUserId: string;
  hostPlayerId: string;
  createdAt: string;
  seats: Array<{
    id: string;
    userId: string;
    name: string;
    avatarIndex: number;
    selectedAvatarId?: string;
  }>;
  lobbyChat: OnlineChatMessage[];
}

function persistWaitingRooms(): void {
  try {
    const dir = path.dirname(ROOMS_PERSIST_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload: PersistedWaitingRoom[] = [];
    for (const room of roomsById.values()) {
      if (room.status !== 'WAITING') continue;
      const humanSeats = room.seats.filter((s) => s.isHuman && s.userId);
      if (humanSeats.length === 0) continue;
      payload.push({
        roomId: room.roomId,
        code: room.code,
        roomType: room.roomType,
        gameMode: room.gameMode,
        isPublic: room.isPublic,
        maxPlayers: room.maxPlayers,
        hostUserId: room.hostUserId,
        hostPlayerId: room.hostPlayerId,
        createdAt: room.createdAt,
        seats: humanSeats.map((s) => ({
          id: s.id,
          userId: s.userId!,
          name: s.name,
          avatarIndex: s.avatarIndex,
          selectedAvatarId: s.selectedAvatarId,
        })),
        lobbyChat: room.chat.LOBBY.slice(-50),
      });
    }
    const tmpPath = `${ROOMS_PERSIST_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify({ serverId: SERVER_INSTANCE_ID, savedAt: new Date().toISOString(), rooms: payload }, null, 2), 'utf-8');
    fs.renameSync(tmpPath, ROOMS_PERSIST_PATH);
  } catch {
    // Non-fatal persistence error; keep in-memory state running
  }
}

function loadWaitingRooms(): void {
  if (roomsLoadedFromDisk) return;
  roomsLoadedFromDisk = true;
  try {
    if (!fs.existsSync(ROOMS_PERSIST_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(ROOMS_PERSIST_PATH, 'utf-8')) as {
      rooms?: PersistedWaitingRoom[];
    };
    const list = Array.isArray(raw?.rooms) ? raw.rooms : [];
    const cutoff = Date.now() - WAITING_ROOM_MAX_AGE_MS;
    let restoredAny = false;
    for (const item of list) {
      if (!item?.roomId || !item?.code || !Array.isArray(item.seats) || item.seats.length === 0) {
        continue;
      }
      const createdMs = Date.parse(item.createdAt);
      if (!Number.isFinite(createdMs) || createdMs < cutoff) {
        continue;
      }
      const code = normalizeRoomCode(item.code);
      if (!/^[A-Z0-9]{6}$/.test(code) || roomsByCode.has(code) || roomsById.has(item.roomId)) {
        continue;
      }
      const validSeats: RoomSeat[] = item.seats
        .filter((s) => s.userId && findUserById(s.userId))
        .map((s) => ({
          id: s.id,
          userId: s.userId,
          name: s.name,
          isHuman: true,
          connected: hasLiveConnection(s.userId),
          alive: true,
          avatarIndex: Number.isFinite(s.avatarIndex) ? s.avatarIndex : 0,
          selectedAvatarId: s.selectedAvatarId,
          role: null,
          team: null,
          eliminatedAtRound: null,
          eliminatedReason: null,
          stayedForRematch: true,
        }));
      if (validSeats.length === 0) continue;

      const hostSeat =
        validSeats.find((s) => s.userId === item.hostUserId) ?? validSeats[0];
      const room: OnlineRoom = {
        roomId: item.roomId,
        code,
        roomType: item.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY',
        gameMode: item.gameMode === 'CRAZY' ? 'CRAZY' : 'NORMAL',
        isPublic: item.isPublic !== false,
        status: 'WAITING',
        maxPlayers: Math.max(ONLINE_MIN_PLAYERS, Math.min(ONLINE_MAX_PLAYERS, Number(item.maxPlayers) || ONLINE_MIN_PLAYERS)),
        hostUserId: hostSeat.userId!,
        hostPlayerId: hostSeat.id,
        createdAt: item.createdAt,
        matchId: null,
        phase: 'LOBBY',
        round: 1,
        phaseEndsAtMs: null,
        seats: validSeats,
        hostLogs: [],
        aliveRolesAtNightStart: new Set<NightSequenceRole>(),
        nightStepIndex: 0,
        nightTurnStatuses: emptyTurnStatuses(),
        pendingNight: emptyPendingNight(),
        lastDoctorSaveId: null,
        lastMorningRoleReports: [],
        votes: {},
        voteTally: [],
        voteOutcomeText: null,
        chat: {
          LOBBY: Array.isArray(item.lobbyChat) ? item.lobbyChat.slice(-50) : [],
          ALIVE: [],
          DEAD: [],
        },
        resultsByUserId: {},
        lastMatchWinner: null,
        phaseTimer: null,
        nightAdvanceTimer: null,
        botTimers: [],
      };
      roomsById.set(room.roomId, room);
      roomsByCode.set(room.code, room.roomId);
      for (const s of validSeats) {
        if (s.userId) userActiveRoom.set(s.userId, room.roomId);
      }
      restoredAny = true;
    }
    if (restoredAny) {
      persistWaitingRooms();
    }
  } catch {
    // Ignore corrupted persistence file
  }
}

export function getLanAddresses(): string[] {
  const results = new Set<string>();
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal && info.address) {
        results.add(info.address);
      }
    }
  }
  return [...results];
}

export function getServerInfo(port: number): ServerInfoResponse {
  const lanAddresses = getLanAddresses();
  const activeRooms = [...roomsById.values()].filter((r) => r.status !== 'FINISHED');
  const publicRooms = activeRooms.filter((r) => r.isPublic);
  return {
    serverId: SERVER_INSTANCE_ID,
    port,
    hostname: os.hostname(),
    lanAddresses,
    lanUrls: lanAddresses.map((ip) => `http://${ip}:${port}`),
    activeRoomCount: activeRooms.length,
    publicRoomCount: publicRooms.length,
    uptimeSec: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
    serverNow: Date.now(),
  };
}

function getRoomJoinability(room: OnlineRoom): {
  maxAllowedHumans: number;
  isFull: boolean;
  joinable: boolean;
  joinBlockedReason: string | null;
} {
  const maxAllowedHumans =
    room.roomType === 'HUMANS_AND_BOTS'
      ? Math.min(BOTS_ROOM_MAX_HUMANS, Math.max(BOTS_ROOM_MIN_HUMANS, room.maxPlayers - BOTS_ROOM_MIN_BOTS))
      : room.maxPlayers;
  const currentHumans = getHumanSeats(room).length;
  const isFull = currentHumans >= maxAllowedHumans;

  if (room.status === 'IN_GAME') {
    return {
      maxAllowedHumans,
      isFull,
      joinable: false,
      joinBlockedReason: 'Permainan dalam bilik ini sudah bermula.',
    };
  }
  if (room.status === 'FINISHED') {
    return {
      maxAllowedHumans,
      isFull,
      joinable: false,
      joinBlockedReason: 'Permainan dalam bilik ini telah tamat.',
    };
  }
  if (isFull) {
    return {
      maxAllowedHumans,
      isFull: true,
      joinable: false,
      joinBlockedReason:
        room.roomType === 'HUMANS_AND_BOTS'
          ? `Slot manusia penuh (${currentHumans}/${maxAllowedHumans}, baki minimum ${BOTS_ROOM_MIN_BOTS} bot).`
          : `Bilik ini telah penuh (${currentHumans}/${maxAllowedHumans}).`,
    };
  }
  return {
    maxAllowedHumans,
    isFull: false,
    joinable: true,
    joinBlockedReason: null,
  };
}

function toRoomSummary(room: OnlineRoom): OnlineRoomSummary {
  const hostSeat = getSeatById(room, room.hostPlayerId);
  const joinability = getRoomJoinability(room);
  return {
    roomId: room.roomId,
    code: room.code,
    hostName: hostSeat?.name ?? 'Hos',
    roomType: room.roomType,
    gameMode: room.gameMode,
    status: room.status,
    humanCount: getHumanSeats(room).length,
    botCount: getBotSeats(room).length,
    maxPlayers: room.maxPlayers,
    maxAllowedHumans: joinability.maxAllowedHumans,
    isFull: joinability.isFull,
    joinable: joinability.joinable,
    joinBlockedReason: joinability.joinBlockedReason,
    isPublic: room.isPublic,
    createdAt: room.createdAt,
  };
}

function roleToTeam(role: RoleId): TeamId {
  if (role === 'PEMBUNUH') return 'EVIL';
  if (role === 'JOKER') return 'NEUTRAL';
  return 'GOOD';
}

function secureShuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function generateUniqueRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
    if (!roomsByCode.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function emptyTurnStatuses(): Record<NightSequenceRole, NightTurnStatus> {
  return {
    PEMBUNUH: 'WAITING',
    DOKTOR: 'WAITING',
    DETEKTIF: 'WAITING',
    PERAMAL: 'WAITING',
  };
}

function emptyPendingNight(): PendingNightChoice {
  return {
    killerVotes: {},
    doctorTargetId: null,
    detectiveTargetId: null,
    seerWantsPredict: false,
    seerTargetId: null,
    submittedSeatIds: new Set<string>(),
  };
}

function clearBotTimers(room: OnlineRoom): void {
  if (!Array.isArray(room.botTimers)) {
    room.botTimers = [];
    return;
  }
  for (const timer of room.botTimers) {
    clearTimeout(timer);
  }
  room.botTimers = [];
}

function clearRoomTimers(room: OnlineRoom): void {
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
  if (room.nightAdvanceTimer) {
    clearTimeout(room.nightAdvanceTimer);
    room.nightAdvanceTimer = null;
  }
  clearBotTimers(room);
}

function schedulePhaseTimer(room: OnlineRoom, durationSeconds: number, fn: () => void): void {
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
  const now = Date.now();
  room.phaseEndsAtMs = now + durationSeconds * 1000;
  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    if (!roomsById.has(room.roomId)) return;
    fn();
  }, durationSeconds * 1000);
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sendToUser(userId: string, payload: unknown): void {
  const conns = connectionsByUser.get(userId);
  if (!conns) return;
  for (const conn of conns) {
    sendJson(conn.ws, payload);
  }
}

function pushUserProfileUpdate(userId: string): void {
  const user = findUserById(userId);
  if (!user) return;
  sendToUser(userId, { type: 'user:updated', user: toPublicProfile(user) });
}

function addHostLog(
  room: OnlineRoom,
  text: string,
  tone: OnlineHostLogItem['tone'] = 'neutral',
): void {
  const phaseLabel =
    room.phase === 'LOBBY'
      ? 'Lobi'
      : room.phase === 'ROLE_REVEAL'
      ? 'Permulaan'
      : room.phase === 'NIGHT_ACTION'
      ? `Malam ${room.round}`
      : room.phase === 'MORNING_REPORT'
      ? `Pagi ${room.round}`
      : room.phase === 'DISCUSSION'
      ? `Perbincangan ${room.round}`
      : room.phase === 'VOTING' || room.phase === 'VOTE_RESULT'
      ? `Undian ${room.round}`
      : 'Tamat';

  room.hostLogs.push({
    id: crypto.randomUUID(),
    text,
    tone,
    phaseLabel,
    timestamp: new Date().toISOString(),
  });
  if (room.hostLogs.length > 80) {
    room.hostLogs = room.hostLogs.slice(-80);
  }
}

function addChatMessage(
  room: OnlineRoom,
  channel: ChatChannel,
  senderId: string,
  senderName: string,
  text: string,
  isSystem = false,
): OnlineChatMessage {
  const msg: OnlineChatMessage = {
    id: crypto.randomUUID(),
    channel,
    senderId,
    senderName,
    text,
    createdAt: new Date().toISOString(),
    isSystem,
  };
  room.chat[channel].push(msg);
  if (room.chat[channel].length > 100) {
    room.chat[channel] = room.chat[channel].slice(-100);
  }
  return msg;
}

function getLivingSeats(room: OnlineRoom): RoomSeat[] {
  return room.seats.filter((s) => s.alive);
}

function getLivingKillers(room: OnlineRoom): RoomSeat[] {
  return room.seats.filter((s) => s.alive && s.role === 'PEMBUNUH');
}

function getHumanSeats(room: OnlineRoom): RoomSeat[] {
  return room.seats.filter((s) => s.isHuman);
}

function getBotSeats(room: OnlineRoom): RoomSeat[] {
  return room.seats.filter((s) => !s.isHuman);
}

function getSeatById(room: OnlineRoom, seatId: string | null): RoomSeat | null {
  if (!seatId) return null;
  return room.seats.find((s) => s.id === seatId) ?? null;
}

function getSeatByUserId(room: OnlineRoom, userId: string): RoomSeat | null {
  return room.seats.find((s) => s.isHuman && s.userId === userId) ?? null;
}

function isDetektifAlive(room: OnlineRoom): boolean {
  return room.seats.some((s) => s.alive && s.role === 'DETEKTIF');
}

function getStartValidation(room: OnlineRoom): { canStart: boolean; reason: string | null; plannedBotCount: number } {
  const humanCount = getHumanSeats(room).length;
  if (room.status !== 'WAITING') {
    return { canStart: false, reason: 'Permainan sedang berlangsung.', plannedBotCount: 0 };
  }
  if (room.maxPlayers < ONLINE_MIN_PLAYERS || room.maxPlayers > ONLINE_MAX_PLAYERS) {
    return {
      canStart: false,
      reason: `Jumlah pemain mestilah antara ${ONLINE_MIN_PLAYERS} hingga ${ONLINE_MAX_PLAYERS} orang.`,
      plannedBotCount: 0,
    };
  }

  if (room.roomType === 'HUMANS_ONLY') {
    if (humanCount < ONLINE_MIN_PLAYERS) {
      return {
        canStart: false,
        reason: `Perlukan sekurang-kurangnya ${ONLINE_MIN_PLAYERS} pemain manusia (${humanCount}/${ONLINE_MIN_PLAYERS}).`,
        plannedBotCount: 0,
      };
    }
    if (humanCount > room.maxPlayers) {
      return {
        canStart: false,
        reason: 'Bilangan pemain melebihi kapasiti bilik.',
        plannedBotCount: 0,
      };
    }
    return { canStart: true, reason: null, plannedBotCount: 0 };
  }

  // HUMANS_AND_BOTS validation:
  // min 2 humans, max 8 humans, min 4 bots, bots = total - humans
  const plannedBotCount = room.maxPlayers - humanCount;
  if (humanCount < BOTS_ROOM_MIN_HUMANS) {
    return {
      canStart: false,
      reason: `Bilik Manusia + Bot memerlukan sekurang-kurangnya ${BOTS_ROOM_MIN_HUMANS} pemain manusia (${humanCount}/${BOTS_ROOM_MIN_HUMANS}).`,
      plannedBotCount: Math.max(0, plannedBotCount),
    };
  }
  if (humanCount > BOTS_ROOM_MAX_HUMANS) {
    return {
      canStart: false,
      reason: `Had maksimum pemain manusia bagi mod ini ialah ${BOTS_ROOM_MAX_HUMANS} orang.`,
      plannedBotCount: Math.max(0, plannedBotCount),
    };
  }
  if (plannedBotCount < BOTS_ROOM_MIN_BOTS) {
    const minHumansNeeded = Math.max(BOTS_ROOM_MIN_HUMANS, room.maxPlayers - BOTS_ROOM_MAX_HUMANS);
    return {
      canStart: false,
      reason: `Had minimum bot ialah ${BOTS_ROOM_MIN_BOTS}. Dengan ${room.maxPlayers} slot dan ${humanCount} manusia, bot hanya ${Math.max(0, plannedBotCount)}. Laraskan jumlah slot (min ${humanCount + BOTS_ROOM_MIN_BOTS}, atau max ${BOTS_ROOM_MAX_HUMANS} manusia + ${BOTS_ROOM_MIN_BOTS} bot${minHumansNeeded > 0 ? '' : ''}).`,
      plannedBotCount: Math.max(0, plannedBotCount),
    };
  }
  return { canStart: true, reason: null, plannedBotCount };
}

// Strict chat channel authorization: NEVER leak Alive history to Dead, NEVER leak Dead to Alive!
function getAllowedChatChannelForSeat(room: OnlineRoom, seat: RoomSeat): ChatChannel | null {
  if (!seat.isHuman) return null;
  if (room.status === 'WAITING' || room.phase === 'LOBBY' || room.phase === 'FINISHED') {
    return 'LOBBY';
  }
  return seat.alive ? 'ALIVE' : 'DEAD';
}

function getCurrentNightRole(room: OnlineRoom): NightSequenceRole | null {
  if (room.phase !== 'NIGHT_ACTION') return null;
  return NIGHT_SEQUENCE[room.nightStepIndex] ?? null;
}

function buildNightTurnsForSeat(room: OnlineRoom, seat: RoomSeat): NightTurnItem[] {
  const activeRole = getCurrentNightRole(room);
  return NIGHT_SEQUENCE.map((role) => {
    const meta = NIGHT_META[role];
    const isDead = !room.aliveRolesAtNightStart.has(role);
    const status: NightTurnStatus = isDead ? 'SKIPPED' : room.nightTurnStatuses[role];
    const isMyTurn =
      room.phase === 'NIGHT_ACTION' &&
      !isDead &&
      activeRole === role &&
      status === 'IN_PROGRESS' &&
      seat.alive &&
      seat.role === role &&
      !room.pendingNight.submittedSeatIds.has(seat.id);
    const statusLabel = isDead
      ? 'DAH MATI (SKIPPED)'
      : status === 'COMPLETED'
      ? 'COMPLETED'
      : status === 'IN_PROGRESS'
      ? 'IN PROGRESS'
      : 'WAITING';
    return {
      role,
      displayLabel: meta.displayLabel,
      malayName: meta.malayName,
      status,
      dead: isDead,
      statusLabel,
      instruction: isDead
        ? `${meta.malayName} telah mati — giliran dilangkau secara automatik.`
        : meta.instruction,
      isMyTurn,
      wasCompletedAtRound: status === 'COMPLETED' ? room.round : null,
    };
  });
}

function buildNightPromptForSeat(room: OnlineRoom, seat: RoomSeat): NightActionPrompt | null {
  if (room.phase !== 'NIGHT_ACTION') return null;
  if (!seat.alive || !seat.role) return null;
  const activeRole = getCurrentNightRole(room);
  if (!activeRole || seat.role !== activeRole) return null;
  if (room.nightTurnStatuses[activeRole] !== 'IN_PROGRESS') return null;
  if (room.pendingNight.submittedSeatIds.has(seat.id)) return null;

  const living = getLivingSeats(room);
  if (activeRole === 'PEMBUNUH') {
    // In CRAZY mode Killers cannot target each other
    const targets = living.filter((p) => p.id !== seat.id && p.role !== 'PEMBUNUH');
    return {
      active: true,
      role: 'PEMBUNUH',
      title: 'Giliran Killer (Pembunuh)',
      instruction:
        room.gameMode === 'CRAZY'
          ? 'Pilih seorang pemain bukan Pembunuh untuk diserang malam ini (bersama rakan Pembunuh anda).'
          : 'Pilih seorang pemain hidup untuk diserang malam ini.',
      canSkip: false,
      validTargets: targets.map((p) => ({ id: p.id, name: p.name })),
    };
  }
  if (activeRole === 'DOKTOR') {
    return {
      active: true,
      role: 'DOKTOR',
      title: 'Giliran Doctor (Doktor)',
      instruction: 'Pilih seorang pemain hidup (boleh termasuk diri sendiri) untuk diselamatkan malam ini.',
      canSkip: false,
      validTargets: living.map((p) => ({ id: p.id, name: p.name })),
    };
  }
  if (activeRole === 'DETEKTIF') {
    return {
      active: true,
      role: 'DETEKTIF',
      title: 'Giliran Detective (Detektif)',
      instruction:
        room.gameMode === 'CRAZY'
          ? 'Pilih seorang suspek untuk ditembak. Ingat: terdapat 2 Pembunuh dalam Mod Crazy!'
          : 'Pilih seorang suspek untuk ditembak. Jika tepat mengenai Pembunuh, Good Team terus menang.',
      canSkip: false,
      validTargets: living.filter((p) => p.id !== seat.id).map((p) => ({ id: p.id, name: p.name })),
    };
  }
  return {
    active: true,
    role: 'PERAMAL',
    title: 'Giliran Seer (Peramal)',
    instruction: 'Adakah anda ingin membuat ramalan malam ini? Jika tepat mengenai Pembunuh, anda berjaya; jika salah, anda tersingkir.',
    canSkip: true,
    requiresConfirmToggle: true,
    validTargets: living.filter((p) => p.id !== seat.id).map((p) => ({ id: p.id, name: p.name })),
  };
}

export function buildRoomSnapshotForUser(room: OnlineRoom, userId: string): OnlineRoomSnapshot | null {
  const viewerSeat = getSeatByUserId(room, userId);
  if (!viewerSeat) return null;

  const finished = room.phase === 'FINISHED';
  const validation = getStartValidation(room);
  const allowedChannel = getAllowedChatChannelForSeat(room, viewerSeat);
  const user = findUserById(userId);
  const banned = Boolean(user?.moderation?.banned);

  // Strict privacy: never reveal other players' roles unless FINISHED,
  // OR viewer is PEMBUNUH in CRAZY mode (they know their fellow Killer teammate).
  const players: OnlinePlayerView[] = room.seats.map((s) => {
    const isSelf = s.id === viewerSeat.id;
    const isKillerAlly =
      !finished &&
      room.gameMode === 'CRAZY' &&
      viewerSeat.role === 'PEMBUNUH' &&
      s.role === 'PEMBUNUH';
    const revealRole = finished || isSelf || isKillerAlly;
    return {
      id: s.id,
      userId: isSelf ? s.userId ?? undefined : undefined,
      name: s.name,
      isHuman: s.isHuman,
      isHost: s.id === room.hostPlayerId,
      connected: s.isHuman ? s.connected : true,
      alive: s.alive,
      avatarIndex: s.avatarIndex,
      selectedAvatarId: s.isHuman ? s.selectedAvatarId : undefined,
      stayedForRematch: s.isHuman ? s.stayedForRematch : undefined,
      eliminatedAtRound: s.eliminatedAtRound,
      eliminatedReason: s.eliminatedReason,
      role: revealRole && s.role ? s.role : undefined,
      team: revealRole && s.team ? s.team : undefined,
    };
  });

  const nightTurns = buildNightTurnsForSeat(room, viewerSeat);
  const activeNightRole = getCurrentNightRole(room);
  const nightAllTurnsDone =
    room.phase === 'NIGHT_ACTION' &&
    NIGHT_SEQUENCE.every(
      (r) => room.nightTurnStatuses[r] === 'COMPLETED' || room.nightTurnStatuses[r] === 'SKIPPED',
    );

  // STRICT chat payload: ONLY send messages for the viewer's authorized channel!
  const chatMessages = allowedChannel ? [...room.chat[allowedChannel]] : [];

  return {
    roomId: room.roomId,
    code: room.code,
    roomType: room.roomType,
    gameMode: room.gameMode,
    isPublic: room.isPublic,
    status: room.status,
    maxPlayers: room.maxPlayers,
    hostPlayerId: room.hostPlayerId,
    canStart: validation.canStart && room.hostUserId === userId,
    startBlockedReason: validation.reason,
    humanCount: getHumanSeats(room).length,
    botCount: getBotSeats(room).length,
    plannedBotCount: validation.plannedBotCount,
    myPlayerId: viewerSeat.id,
    isHost: room.hostUserId === userId,
    myRole: viewerSeat.role,
    myTeam: viewerSeat.team,
    myAlive: viewerSeat.alive,
    phase: room.phase,
    round: room.round,
    phaseEndsAtMs: room.phaseEndsAtMs,
    serverNow: Date.now(),
    players,
    hostLogs: room.hostLogs.slice(-40),
    nightTurns,
    activeNightRole,
    nightAllTurnsDone,
    nightPrompt: buildNightPromptForSeat(room, viewerSeat),
    nightActionSubmitted: room.pendingNight.submittedSeatIds.has(viewerSeat.id),
    lastMorningRoleReports: room.lastMorningRoleReports,
    detektifAlive: isDetektifAlive(room),
    canVote: room.phase === 'VOTING' && viewerSeat.alive && !room.votes[viewerSeat.id],
    hasVotedThisRound: Boolean(room.votes[viewerSeat.id]),
    myVoteTargetId: room.votes[viewerSeat.id] ?? null,
    voteTally: room.voteTally,
    voteOutcomeText: room.voteOutcomeText,
    allowedChatChannel: allowedChannel,
    canSendChat: Boolean(allowedChannel) && !banned,
    chatMessages,
    result: finished ? room.resultsByUserId[userId] ?? null : null,
  };
}

function broadcastRoomState(room: OnlineRoom): void {
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId) continue;
    const snap = buildRoomSnapshotForUser(room, seat.userId);
    if (snap) {
      sendToUser(seat.userId, { type: 'room:state', snapshot: snap });
    }
  }
  broadcastPublicRoomsList();
}

function broadcastChatMessage(room: OnlineRoom, msg: OnlineChatMessage): void {
  // STRICT server isolation: deliver ONLY to living/dead/lobby human recipients authorized for msg.channel
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId) continue;
    const allowed = getAllowedChatChannelForSeat(room, seat);
    if (allowed === msg.channel) {
      sendToUser(seat.userId, { type: 'chat:message', message: msg });
    }
  }
}

export function listPublicOnlineRooms(): OnlineRoomSummary[] {
  const list: OnlineRoomSummary[] = [];
  for (const room of roomsById.values()) {
    if (!room.isPublic) continue;
    // Exclude finished/closed rooms from the public browser list
    if (room.status === 'FINISHED') continue;
    list.push(toRoomSummary(room));
  }
  return list.sort((a, b) => {
    const aJoin = a.joinable ? 0 : a.status === 'WAITING' ? 1 : 2;
    const bJoin = b.joinable ? 0 : b.status === 'WAITING' ? 1 : 2;
    return aJoin - bJoin || b.createdAt.localeCompare(a.createdAt);
  });
}

function broadcastPublicRoomsList(): void {
  const rooms = listPublicOnlineRooms();
  for (const conns of connectionsByUser.values()) {
    for (const conn of conns) {
      if (!conn.roomId) {
        sendJson(conn.ws, { type: 'rooms:list', rooms });
      }
    }
  }
}

function buildRolePoolForMode(totalPlayers: number, mode: OnlineGameMode): RoleId[] {
  const clamped = Math.max(ONLINE_MIN_PLAYERS, Math.min(ONLINE_MAX_PLAYERS, totalPlayers));
  const pool: RoleId[] =
    mode === 'CRAZY'
      ? ['PEMBUNUH', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER']
      : ['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'];
  while (pool.length < clamped) {
    pool.push('VILLAGER');
  }
  return pool.slice(0, clamped);
}

// --- GAME PHASE ENGINE (SERVER-AUTHORITATIVE) ---
function assignRolesWeightedFair(room: OnlineRoom): void {
  const pool = buildRolePoolForMode(room.seats.length, room.gameMode);
  const humanSeats = secureShuffle(getHumanSeats(room));

  // Assign each human using normalized weighted probability + historical deficit tracking
  // Respect mode Killer caps (NORMAL = max 1 Killer, CRAZY = max 2 Killers) automatically via pool!
  for (const seat of humanSeats) {
    const uniqueAvailable = [...new Set(pool.filter((r) => ALL_BASIC_ROLES.includes(r)))];
    const user = seat.userId ? findUserById(seat.userId) : null;
    const chosen = pickWeightedFairRole(user, uniqueAvailable);
    const idx = pool.indexOf(chosen);
    if (idx >= 0) pool.splice(idx, 1);

    seat.role = chosen;
    seat.team = roleToTeam(chosen);
    seat.alive = true;
    seat.eliminatedAtRound = null;
    seat.eliminatedReason = null;
    seat.stayedForRematch = false;

    if (user) {
      recordAssignedRoleHistory(user.id, chosen);
    }
  }

  // Remaining seats are BOTS
  const shuffledRemaining = secureShuffle(pool);
  let cursor = 0;
  for (const seat of getBotSeats(room)) {
    const role = shuffledRemaining[cursor++] ?? 'VILLAGER';
    seat.role = role;
    seat.team = roleToTeam(role);
    seat.alive = true;
    seat.eliminatedAtRound = null;
    seat.eliminatedReason = null;
  }

  // Safety check: guarantee every seat has a role and Killer count matches mode
  const expectedKillers = room.gameMode === 'CRAZY' ? 2 : 1;
  const actualKillers = room.seats.filter((s) => s.role === 'PEMBUNUH').length;
  if (room.seats.some((s) => !s.role) || actualKillers !== expectedKillers) {
    const fresh = secureShuffle(buildRolePoolForMode(room.seats.length, room.gameMode));
    room.seats.forEach((s, i) => {
      s.role = fresh[i] ?? 'VILLAGER';
      s.team = roleToTeam(s.role);
    });
  }
}

function startOnlineMatch(room: OnlineRoom): void {
  clearRoomTimers(room);

  // Sync bot count for HUMANS_AND_BOTS rooms
  room.seats = room.seats.filter((s) => s.isHuman);
  if (room.roomType === 'HUMANS_AND_BOTS') {
    const botsNeeded = Math.max(0, room.maxPlayers - room.seats.length);
    const existingNames = new Set(room.seats.map((s) => s.name.toLowerCase()));
    const availableNames = secureShuffle(
      ONLINE_BOT_NAMES.filter((n) => !existingNames.has(n.toLowerCase())),
    );
    for (let i = 0; i < botsNeeded; i += 1) {
      room.seats.push({
        id: `bot_${crypto.randomUUID().slice(0, 6)}`,
        userId: null,
        name: availableNames[i] ? `${availableNames[i]} [BOT]` : `BOT ${i + 1}`,
        isHuman: false,
        connected: true,
        alive: true,
        avatarIndex: (i + 3) % 10,
        role: null,
        team: null,
        eliminatedAtRound: null,
        eliminatedReason: null,
        stayedForRematch: false,
      });
    }
  }

  room.matchId = crypto.randomUUID();
  room.status = 'IN_GAME';
  room.round = 1;
  room.phase = 'ROLE_REVEAL';
  room.hostLogs = [];
  room.lastMorningRoleReports = [];
  room.votes = {};
  room.voteTally = [];
  room.voteOutcomeText = null;
  room.resultsByUserId = {};
  room.lastMatchWinner = null;
  // Reset Alive/Dead chats for the fresh match (ZERO leak from prior matches)
  room.chat.ALIVE = [];
  room.chat.DEAD = [];

  assignRolesWeightedFair(room);

  const killerMsg =
    room.gameMode === 'CRAZY'
      ? 'MOD CRAZY aktif — terdapat 2 Pembunuh dalam kampung! Good Team mesti menyingkirkan kedua-duanya untuk menang.'
      : 'MOD NORMAL aktif — terdapat 1 Pembunuh bersembunyi dalam kampung.';
  addHostLog(
    room,
    `Permainan Online bermula dengan ${room.seats.length} pemain (${getHumanSeats(room).length} manusia, ${getBotSeats(room).length} bot). ${killerMsg}`,
    'gold',
  );
  addChatMessage(
    room,
    'ALIVE',
    'SYSTEM',
    'HOST',
    'Alive Chat dibuka. Hanya pemain hidup boleh menghantar dan membaca mesej di sini.',
    true,
  );
  addChatMessage(
    room,
    'DEAD',
    'SYSTEM',
    'HOST',
    'Dead Chat dibuka untuk pemain yang telah tersingkir. Mesej di sini tidak dapat dilihat oleh pemain hidup.',
    true,
  );

  schedulePhaseTimer(room, ROLE_REVEAL_SECONDS, () => startOnlineNightPhase(room, true));
  persistWaitingRooms();
  broadcastRoomState(room);
}

function startOnlineNightPhase(room: OnlineRoom, isFirst = false): void {
  if (room.phase === 'FINISHED') return;
  clearRoomTimers(room);

  if (!isFirst) room.round += 1;

  const aliveStart = new Set<NightSequenceRole>();
  for (const r of NIGHT_SEQUENCE) {
    if (room.seats.some((s) => s.alive && s.role === r)) {
      aliveStart.add(r);
    }
  }
  room.aliveRolesAtNightStart = aliveStart;
  room.pendingNight = emptyPendingNight();
  room.nightTurnStatuses = emptyTurnStatuses();
  room.phase = 'NIGHT_ACTION';
  room.votes = {};
  room.voteTally = [];
  room.voteOutcomeText = null;

  for (const r of NIGHT_SEQUENCE) {
    if (!aliveStart.has(r)) {
      room.nightTurnStatuses[r] = 'SKIPPED';
    }
  }

  addHostLog(
    room,
    `Malam ${room.round} telah bermula. Urutan malam: Killer → Doctor → Detective → Seer.`,
    'violet',
  );

  room.nightStepIndex = -1;
  advanceOnlineNightTurn(room);
}

function applySingleBotNightChoice(room: OnlineRoom, botId: string, role: NightSequenceRole): void {
  const living = getLivingSeats(room);
  const bot = living.find((s) => s.id === botId && !s.isHuman && s.role === role);
  if (!bot) return;
  if (room.pendingNight.submittedSeatIds.has(bot.id)) return;

  if (role === 'PEMBUNUH') {
    const targets = living.filter((s) => s.role !== 'PEMBUNUH');
    if (targets.length === 0) return;
    const target = targets[crypto.randomInt(0, targets.length)];
    room.pendingNight.killerVotes[bot.id] = target.id;
    room.pendingNight.submittedSeatIds.add(bot.id);
    return;
  }
  if (role === 'DOKTOR') {
    const pool = living.filter((s) => s.id !== room.lastDoctorSaveId);
    const effective = pool.length > 0 ? pool : living;
    const target = effective[crypto.randomInt(0, effective.length)];
    room.pendingNight.doctorTargetId = target.id;
    room.lastDoctorSaveId = target.id;
    room.pendingNight.submittedSeatIds.add(bot.id);
    return;
  }
  if (role === 'DETEKTIF') {
    const targets = living.filter((s) => s.id !== bot.id);
    if (targets.length === 0) return;
    room.pendingNight.detectiveTargetId = targets[crypto.randomInt(0, targets.length)].id;
    room.pendingNight.submittedSeatIds.add(bot.id);
    return;
  }
  if (role === 'PERAMAL') {
    const targets = living.filter((s) => s.id !== bot.id);
    const wants = targets.length > 0 && crypto.randomInt(0, 100) < 35;
    room.pendingNight.seerWantsPredict = wants;
    if (wants) {
      room.pendingNight.seerTargetId = targets[crypto.randomInt(0, targets.length)].id;
    }
    room.pendingNight.submittedSeatIds.add(bot.id);
  }
}

function scheduleBotNightChoices(
  room: OnlineRoom,
  role: NightSequenceRole,
  maxPhaseSeconds: number,
  expectedRound: number,
): void {
  const living = getLivingSeats(room);
  const botHolders = living.filter((s) => !s.isHuman && s.role === role);
  if (botHolders.length === 0) return;

  for (const bot of botHolders) {
    const { delayMs } = pickBotActionDelayMs(maxPhaseSeconds, { minMs: 1100 });
    const timer = setTimeout(() => {
      if (!roomsById.has(room.roomId)) return;
      if (room.phase !== 'NIGHT_ACTION' || room.round !== expectedRound) return;
      if (NIGHT_SEQUENCE[room.nightStepIndex] !== role) return;
      applySingleBotNightChoice(room, bot.id, role);
    }, delayMs);
    room.botTimers.push(timer);
  }
}

function advanceOnlineNightTurn(room: OnlineRoom): void {
  if (room.phase !== 'NIGHT_ACTION') return;

  if (room.nightAdvanceTimer) {
    clearTimeout(room.nightAdvanceTimer);
    room.nightAdvanceTimer = null;
  }
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
  clearBotTimers(room);

  // Move to next LIVING role, marking any dead roles as SKIPPED immediately!
  let nextIdx = room.nightStepIndex + 1;
  while (nextIdx < NIGHT_SEQUENCE.length) {
    const role = NIGHT_SEQUENCE[nextIdx];
    if (!room.aliveRolesAtNightStart.has(role)) {
      room.nightTurnStatuses[role] = 'SKIPPED';
      nextIdx += 1;
      continue;
    }
    room.nightStepIndex = nextIdx;
    room.nightTurnStatuses[role] = 'IN_PROGRESS';

    const livingHumanHolders = getLivingSeats(room).filter(
      (s) => s.isHuman && s.role === role,
    );
    const currentRound = room.round;

    if (livingHumanHolders.length === 0) {
      // Giliran bot tulen — tempoh berbeza secara semula jadi setiap pusingan
      const pureBotDelayMs = pickPureBotNightTurnMs(false);
      room.phaseEndsAtMs = Date.now() + pureBotDelayMs + 700;
      broadcastRoomState(room);
      const botIds = getLivingSeats(room)
        .filter((s) => !s.isHuman && s.role === role)
        .map((s) => s.id);
      room.nightAdvanceTimer = setTimeout(() => {
        if (!roomsById.has(room.roomId) || room.phase !== 'NIGHT_ACTION' || room.round !== currentRound) return;
        for (const bid of botIds) {
          applySingleBotNightChoice(room, bid, role);
        }
        room.nightTurnStatuses[role] = 'COMPLETED';
        addHostLog(room, NIGHT_META[role].completedNote, 'neutral');
        broadcastRoomState(room);
        const pauseMs = 600 + crypto.randomInt(0, 800);
        room.nightAdvanceTimer = setTimeout(() => {
          if (!roomsById.has(room.roomId) || room.phase !== 'NIGHT_ACTION' || room.round !== currentRound) return;
          advanceOnlineNightTurn(room);
        }, pauseMs);
      }, pureBotDelayMs);
      return;
    }

    // Jika ada bot berkongsi peranan dengan manusia, jadualkan pilihan bot secara rawak
    scheduleBotNightChoices(room, role, NIGHT_TURN_TIMEOUT_SECONDS, currentRound);

    // Pastikan mana-mana bot yang belum sempat bertindak sebelum masa tamat akan menghantar pilihan
    schedulePhaseTimer(room, NIGHT_TURN_TIMEOUT_SECONDS, () => {
      if (room.phase !== 'NIGHT_ACTION' || room.round !== currentRound) return;
      const pendingBots = getLivingSeats(room).filter((s) => !s.isHuman && s.role === role);
      for (const b of pendingBots) {
        applySingleBotNightChoice(room, b.id, role);
      }
      room.nightTurnStatuses[role] = 'COMPLETED';
      addHostLog(room, `${NIGHT_META[role].displayLabel} selesai (had masa giliran tamat).`, 'neutral');
      advanceOnlineNightTurn(room);
    });
    broadcastRoomState(room);
    return;
  }

  // All night turns COMPLETED or SKIPPED -> MORNING STARTING
  room.nightStepIndex = NIGHT_SEQUENCE.length;
  room.phaseEndsAtMs = null;
  resolveOnlineNightPhase(room);
}

function checkWinnerCondition(room: OnlineRoom): { winner: WinnerOutcome; reason: string } | null {
  const living = getLivingSeats(room);
  const livingEvil = living.filter((s) => s.team === 'EVIL');

  if (livingEvil.length === 0) {
    return {
      winner: 'GOOD',
      reason:
        room.gameMode === 'CRAZY'
          ? 'Kedua-dua Pembunuh dalam Mod Crazy telah berjaya disingkirkan!'
          : 'Semua pemain Evil Team telah berjaya disingkirkan dari kampung!',
    };
  }

  const totalAlive = living.length;
  const evilNames = livingEvil.map((s) => s.name).join(', ');
  if (livingEvil.length === 2 && totalAlive <= 4) {
    return {
      winner: 'EVIL',
      reason: `Evil Team menang! Hanya tinggal ${totalAlive} pemain hidup termasuk 2 Evil Team (${evilNames}).`,
    };
  }
  if (livingEvil.length === 1 && totalAlive <= 3) {
    return {
      winner: 'EVIL',
      reason: `Evil Team menang! Hanya tinggal ${totalAlive} pemain hidup termasuk 1 Evil Team (${evilNames}).`,
    };
  }
  if (livingEvil.length >= 3 && totalAlive <= livingEvil.length + 2) {
    return {
      winner: 'EVIL',
      reason: `Evil Team menang! Hanya tinggal ${totalAlive} pemain hidup termasuk ${livingEvil.length} Evil Team (${evilNames}).`,
    };
  }

  return null;
}

function finalizeOnlineGame(
  room: OnlineRoom,
  winner: WinnerOutcome,
  reason: string,
): void {
  clearRoomTimers(room);
  room.status = 'FINISHED';
  room.phase = 'FINISHED';
  room.phaseEndsAtMs = null;

  const winnerTitle =
    winner === 'GOOD'
      ? 'GOOD TEAM MENANG'
      : winner === 'EVIL'
      ? 'EVIL TEAM MENANG'
      : 'JOKER MENANG';

  room.lastMatchWinner = { winner, winnerTitle, reason };
  addHostLog(room, `${winnerTitle}. ${reason}`, 'gold');
  addChatMessage(room, 'LOBBY', 'SYSTEM', 'HOST', `${winnerTitle}! ${reason} Semua pemain boleh berbual di Lobi sekarang.`, true);

  const matchId = room.matchId ?? crypto.randomUUID();
  for (const seat of getHumanSeats(room)) {
    if (!seat.userId) continue;
    const userWon =
      (winner === 'GOOD' && seat.team === 'GOOD') ||
      (winner === 'EVIL' && seat.team === 'EVIL') ||
      (winner === 'JOKER' && seat.team === 'NEUTRAL');

    const saved = recordOnlineGameOutcome(seat.userId, {
      matchId,
      won: userWon,
      winningTeam: winner === 'COPIER' ? 'JOKER' : winner,
    });

    room.resultsByUserId[seat.userId] = {
      matchId,
      winner,
      winnerTitle,
      reason,
      userWon,
      starsEarned: saved?.starsEarned ?? 0,
    };

    if (saved) {
      sendToUser(seat.userId, { type: 'user:updated', user: toPublicProfile(saved.user) });
    }
  }

  recordClosedRoomCode(room.code, `Permainan dalam bilik "${room.code}" telah tamat.`);
  persistWaitingRooms();
  broadcastRoomState(room);
}

function resolveOnlineNightPhase(room: OnlineRoom): void {
  const reports: MorningRoleReportItem[] = [];
  const aliveStart = room.aliveRolesAtNightStart;

  // Resolve Killer target (in Crazy mode, pick majority or random among submitted valid living killer targets)
  const killerTargetCounts = new Map<string, number>();
  for (const targetId of Object.values(room.pendingNight.killerVotes)) {
    const candidate = getSeatById(room, targetId);
    if (!candidate || !candidate.alive) continue;
    killerTargetCounts.set(targetId, (killerTargetCounts.get(targetId) ?? 0) + 1);
  }
  let chosenAttackId: string | null = null;
  if (killerTargetCounts.size > 0) {
    const sorted = [...killerTargetCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topCount = sorted[0][1];
    const tied = sorted.filter(([, c]) => c === topCount).map(([id]) => id);
    chosenAttackId = tied[crypto.randomInt(0, tied.length)];
  }

  const attackTarget = getSeatById(room, chosenAttackId);
  const saveTarget = aliveStart.has('DOKTOR') ? getSeatById(room, room.pendingNight.doctorTargetId) : null;
  const saved = Boolean(attackTarget && saveTarget && attackTarget.id === saveTarget.id);

  // 1. KILLER report (role-vs-role only)
  if (!aliveStart.has('PEMBUNUH')) {
    reports.push({
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Killer',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'DAH MATI',
      summaryText: 'Killer tidak bertindak kerana telah tersingkir.',
    });
  } else if (attackTarget && attackTarget.alive) {
    const victimRole = roleLabel(attackTarget.role ?? 'VILLAGER', 'ms');
    if (saved) {
      reports.push({
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: 'Dihalang Doctor',
        summaryText: `Killer menyerang ${victimRole}, tetapi serangan berjaya dihalang Doctor!`,
      });
    } else {
      attackTarget.alive = false;
      attackTarget.eliminatedAtRound = room.round;
      attackTarget.eliminatedReason = 'Dibunuh oleh Killer pada waktu malam';
      reports.push({
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: 'Menyerang',
        summaryText: `Killer telah membunuh ${victimRole}.`,
      });
    }
  } else {
    reports.push({
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Killer',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: 'Tiada Tindakan',
      summaryText: 'Killer tidak membuat serangan malam ini.',
    });
  }

  // 2. DOCTOR report (role-vs-role only)
  if (!aliveStart.has('DOKTOR')) {
    reports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'DAH MATI',
      summaryText: 'Doctor tidak bertindak kerana telah tersingkir.',
    });
  } else if (saveTarget) {
    const savedRole = roleLabel(saveTarget.role ?? 'VILLAGER', 'ms');
    reports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: true,
      eliminatedBefore: false,
      outcomeKind: saved ? 'SAVED' : 'ACTION',
      statusLabel: saved ? 'Berjaya Selamatkan' : 'Melindungi',
      summaryText: saved
        ? `Doctor berjaya menyelamatkan ${savedRole} malam ini!`
        : `Doctor melindungi ${savedRole} malam ini.`,
    });
  } else {
    reports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: 'Tiada Tindakan',
      summaryText: 'Doctor tidak menyelamatkan sesiapa malam ini.',
    });
  }

  // 3. DETECTIVE report (role-vs-role only)
  let jokerShotWin: { winner: WinnerOutcome; reason: string } | null = null;
  const shootTarget = aliveStart.has('DETEKTIF') ? getSeatById(room, room.pendingNight.detectiveTargetId) : null;
  if (!aliveStart.has('DETEKTIF')) {
    reports.push({
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detective',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'DAH MATI',
      summaryText: 'Detective tidak bertindak kerana telah tersingkir.',
    });
  } else if (shootTarget) {
    const targetRole = roleLabel(shootTarget.role ?? 'VILLAGER', 'ms');
    if (shootTarget.role === 'PEMBUNUH') {
      shootTarget.alive = false;
      shootTarget.eliminatedAtRound = room.round;
      shootTarget.eliminatedReason = 'Ditembak oleh Detective';
      const remaining = getLivingKillers(room).length;
      reports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: 'Tepat Sasaran',
        summaryText:
          remaining > 0
            ? `Detective menembak tepat Killer! Masih ada ${remaining} Killer lagi.`
            : 'Detective telah menembak Killer!',
      });
    } else if (shootTarget.role === 'JOKER') {
      shootTarget.alive = false;
      shootTarget.eliminatedAtRound = room.round;
      shootTarget.eliminatedReason = 'Ditembak oleh Detective';
      reports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: 'Menembak Joker',
        summaryText: 'Detective menembak Joker — Joker menang secara individu!',
      });
      jokerShotWin = {
        winner: 'JOKER',
        reason: `Detective telah menembak Joker pada Malam ${room.round}.`,
      };
    } else {
      if (shootTarget.alive) {
        shootTarget.alive = false;
        shootTarget.eliminatedAtRound = room.round;
        shootTarget.eliminatedReason = 'Ditembak oleh Detective';
      }
      reports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: 'Menembak',
        summaryText: `Detective telah menembak ${targetRole}.`,
      });
    }
  } else {
    reports.push({
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detective',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: 'Tiada Tindakan',
      summaryText: 'Detective tidak melepaskan tembakan malam ini.',
    });
  }

  // 4. SEER report (role-vs-role only)
  if (!aliveStart.has('PERAMAL')) {
    reports.push({
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Seer',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'DAH MATI',
      summaryText: 'Seer tidak bertindak kerana telah tersingkir.',
    });
  } else if (room.pendingNight.seerWantsPredict && room.pendingNight.seerTargetId) {
    const guessed = getSeatById(room, room.pendingNight.seerTargetId);
    const seerSeat =
      room.seats.find((s) => s.role === 'PERAMAL' && s.alive) ??
      room.seats.find((s) => s.role === 'PERAMAL') ??
      null;
    if (guessed && guessed.role === 'PEMBUNUH') {
      if (guessed.alive) {
        guessed.alive = false;
        guessed.eliminatedAtRound = room.round;
        guessed.eliminatedReason = 'Didedahkan oleh Seer';
      }
      const remaining = getLivingKillers(room).length;
      reports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Seer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: 'Ramalan Berjaya',
        summaryText:
          remaining > 0
            ? `Seer menyingkirkan Killer melalui ramalan tepat! Masih ada ${remaining} Killer lagi.`
            : 'Seer telah menyingkirkan Killer melalui ramalan tepat!',
      });
    } else if (guessed) {
      const targetRole = roleLabel(guessed.role ?? 'VILLAGER', 'ms');
      if (seerSeat && seerSeat.alive) {
        seerSeat.alive = false;
        seerSeat.eliminatedAtRound = room.round;
        seerSeat.eliminatedReason = 'Tersingkir akibat ramalan salah';
      }
      reports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Seer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: 'Ramalan Gagal',
        summaryText: `Ramalan Seer ke atas ${targetRole} salah — Seer telah tersingkir.`,
      });
    }
  } else {
    reports.push({
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Seer',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'SKIPPED',
      statusLabel: 'Tidak Meramal',
      summaryText: 'Seer memilih untuk tidak membuat ramalan malam ini.',
    });
  }

  room.lastMorningRoleReports = reports;

  if (jokerShotWin) {
    finalizeOnlineGame(room, jokerShotWin.winner, jokerShotWin.reason);
    return;
  }

  const win = checkWinnerCondition(room);
  if (win) {
    finalizeOnlineGame(room, win.winner, win.reason);
    return;
  }

  room.phase = 'MORNING_REPORT';
  addHostLog(room, `Pagi ${room.round}: Laporan penuh 4 role dipaparkan. Sesi Perbincangan (01:30) akan bermula.`, 'gold');
  schedulePhaseTimer(room, MORNING_REPORT_SECONDS, () => startOnlineDiscussion(room));
  broadcastRoomState(room);
}

function startOnlineDiscussion(room: OnlineRoom): void {
  if (room.phase === 'FINISHED') return;
  room.phase = 'DISCUSSION';
  addHostLog(room, `Fasa Perbincangan (${DISCUSSION_DURATION_SECONDS} saat) bermula! Gunakan Alive Chat untuk berbincang.`, 'gold');
  schedulePhaseTimer(room, DISCUSSION_DURATION_SECONDS, () => startOnlineVoting(room));
  broadcastRoomState(room);
}

function castBotVoteNow(room: OnlineRoom, botId: string): void {
  const living = getLivingSeats(room);
  const bot = living.find((s) => s.id === botId && !s.isHuman);
  if (!bot || room.votes[bot.id]) return;

  const candidates = living.filter(
    (s) => s.id !== bot.id && (bot.role !== 'PEMBUNUH' || s.role !== 'PEMBUNUH'),
  );
  if (candidates.length === 0 || crypto.randomInt(0, 100) < 12) {
    room.votes[bot.id] = SKIP_VOTE_ID;
  } else {
    room.votes[bot.id] = candidates[crypto.randomInt(0, candidates.length)].id;
  }
}

function startOnlineVoting(room: OnlineRoom): void {
  if (room.phase === 'FINISHED') return;
  clearBotTimers(room);
  room.phase = 'VOTING';
  room.votes = {};
  room.voteTally = [];
  room.voteOutcomeText = null;
  const expectedRound = room.round;
  addHostLog(room, `Fasa Undian (${VOTING_DURATION_SECONDS} saat) bermula! Pemain hidup yang gagal mengundi akan tersingkir.`, 'danger');

  // Jadualkan setiap bot mengundi secara bebas pada masa rawak yang menyerupai manusia
  const livingBots = getLivingSeats(room).filter((s) => !s.isHuman);
  for (const bot of livingBots) {
    const { delayMs } = pickBotActionDelayMs(VOTING_DURATION_SECONDS, { minMs: 1800 });
    const timer = setTimeout(() => {
      if (!roomsById.has(room.roomId)) return;
      if (room.phase !== 'VOTING' || room.round !== expectedRound) return;
      castBotVoteNow(room, bot.id);
      const livingAll = getLivingSeats(room);
      const everyoneVoted = livingAll.every((s) => Boolean(room.votes[s.id]));
      if (everyoneVoted) {
        resolveOnlineVoting(room, false);
      } else {
        broadcastRoomState(room);
      }
    }, delayMs);
    room.botTimers.push(timer);
  }

  schedulePhaseTimer(room, VOTING_DURATION_SECONDS, () => {
    for (const bot of getLivingSeats(room).filter((s) => !s.isHuman)) {
      castBotVoteNow(room, bot.id);
    }
    resolveOnlineVoting(room, true);
  });
  broadcastRoomState(room);
}

function resolveOnlineVoting(room: OnlineRoom, timedOut: boolean): void {
  if (room.phase !== 'VOTING') return;
  clearRoomTimers(room);

  const livingBeforeVote = getLivingSeats(room);

  // Eliminate any living HUMAN who failed to submit vote before timeout!
  const timedOutNonVoters: string[] = [];
  if (timedOut) {
    for (const s of livingBeforeVote) {
      if (s.isHuman && !room.votes[s.id]) {
        s.alive = false;
        s.eliminatedAtRound = room.round;
        s.eliminatedReason = 'Tidak menghantar undian sebelum masa tamat';
        timedOutNonVoters.push(s.name);
      }
    }
  }

  if (timedOutNonVoters.length > 0) {
    addHostLog(
      room,
      `Tersingkir kerana gagal mengundi sebelum masa tamat: ${timedOutNonVoters.join(', ')}.`,
      'danger',
    );
  }

  // Tally votes (including SKIP VOTE)
  const tallyMap = new Map<string, { targetId: string; targetName: string; voters: string[] }>();
  tallyMap.set(SKIP_VOTE_ID, { targetId: SKIP_VOTE_ID, targetName: 'SKIP VOTE', voters: [] });
  for (const s of livingBeforeVote) {
    tallyMap.set(s.id, { targetId: s.id, targetName: s.name, voters: [] });
  }

  for (const [voterId, targetId] of Object.entries(room.votes)) {
    const voter = getSeatById(room, voterId);
    const entry = tallyMap.get(targetId);
    if (voter && entry) {
      entry.voters.push(voter.name);
    }
  }

  const tallyList: VoteTallyItem[] = [...tallyMap.values()]
    .map((x) => ({ targetId: x.targetId, targetName: x.targetName, count: x.voters.length, voters: x.voters }))
    .sort((a, b) => b.count - a.count || a.targetName.localeCompare(b.targetName));

  room.voteTally = tallyList;

  const highest = tallyList[0]?.count ?? 0;
  const topTargets = tallyList.filter((t) => t.count === highest && highest > 0);

  if (topTargets.length !== 1 || topTargets[0].targetId === SKIP_VOTE_ID) {
    room.voteOutcomeText =
      topTargets.length === 1 && topTargets[0].targetId === SKIP_VOTE_ID
        ? `Undian tertinggi ialah SKIP VOTE (${highest} undi). Tiada pemain tersingkir melalui undian.`
        : 'Undian seri atau tiada undi! Tiada pemain tersingkir melalui undian.';
    addHostLog(room, room.voteOutcomeText, 'neutral');
  } else {
    const eliminated = getSeatById(room, topTargets[0].targetId);
    if (eliminated && eliminated.alive) {
      eliminated.alive = false;
      eliminated.eliminatedAtRound = room.round;
      eliminated.eliminatedReason = 'Tersingkir melalui Voting';
      const eliminatedRole = roleLabel(eliminated.role ?? 'VILLAGER', 'ms');

      if (eliminated.role === 'JOKER') {
        room.voteOutcomeText = `Voting menyingkirkan Joker (${highest} undi) — Joker menang secara individu!`;
        finalizeOnlineGame(
          room,
          'JOKER',
          `Joker memperoleh undian tertinggi (${highest} undi) dan menang secara individu.`,
        );
        return;
      }

      if (eliminated.role === 'PEMBUNUH') {
        const remainingKillers = getLivingKillers(room).length;
        room.voteOutcomeText =
          remainingKillers > 0
            ? `Voting menyingkirkan Killer (${highest} undi)! Masih ada ${remainingKillers} Killer aktif.`
            : `Voting menyingkirkan Killer terakhir (${highest} undi)!`;
        addHostLog(room, room.voteOutcomeText, 'gold');
      } else {
        room.voteOutcomeText = `Voting menyingkirkan ${eliminatedRole} (${highest} undi).`;
        addHostLog(room, room.voteOutcomeText, 'danger');
      }
    } else if (eliminated) {
      room.voteOutcomeText = `${roleLabel(eliminated.role ?? 'VILLAGER', 'ms')} telah pun tersingkir.`;
    }
  }

  const win = checkWinnerCondition(room);
  if (win) {
    finalizeOnlineGame(room, win.winner, win.reason);
    return;
  }

  room.phase = 'VOTE_RESULT';
  schedulePhaseTimer(room, VOTE_RESULT_SECONDS, () => startOnlineNightPhase(room, false));
  broadcastRoomState(room);
}

// --- ROOM LIFECYCLE OPERATIONS ---
function ensureUserNotBanned(userId: string): { ok: true } | { ok: false; error: string } {
  const user = findUserById(userId);
  if (!user) return { ok: false, error: 'Akaun tidak ditemui.' };
  if (user.moderation?.banned) {
    return {
      ok: false,
      error: user.moderation.banReason || 'Akaun anda telah disekat daripada ciri Online Mode.',
    };
  }
  return { ok: true };
}

function detachUserFromExistingRoom(userId: string): void {
  const existingId = userActiveRoom.get(userId);
  if (!existingId) return;
  const existingRoom = roomsById.get(existingId);
  if (!existingRoom) {
    userActiveRoom.delete(userId);
    return;
  }
  leaveRoomInternal(userId, existingRoom);
}

function createRoom(userId: string, input: OnlineRoomCreateInput): { ok: true; room: OnlineRoom } | { ok: false; error: string } {
  const banCheck = ensureUserNotBanned(userId);
  if (!banCheck.ok) return banCheck;

  const user = findUserById(userId);
  if (!user) return { ok: false, error: 'Akaun tidak ditemui.' };

  const roomType: OnlineRoomType =
    input.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY';
  const gameMode: OnlineGameMode = input.gameMode === 'CRAZY' ? 'CRAZY' : 'NORMAL';
  const maxPlayers = Math.floor(Number(input.maxPlayers));
  if (!Number.isFinite(maxPlayers) || maxPlayers < ONLINE_MIN_PLAYERS || maxPlayers > ONLINE_MAX_PLAYERS) {
    return { ok: false, error: `Jumlah pemain mestilah antara ${ONLINE_MIN_PLAYERS} hingga ${ONLINE_MAX_PLAYERS}.` };
  }

  // Detach from any previous room cleanly
  detachUserFromExistingRoom(userId);

  const roomId = crypto.randomUUID();
  const code = generateUniqueRoomCode();
  const hostSeatId = `p_${crypto.randomUUID().slice(0, 8)}`;

  const room: OnlineRoom = {
    roomId,
    code,
    roomType,
    gameMode,
    isPublic: input.isPublic !== false,
    status: 'WAITING',
    maxPlayers,
    hostUserId: user.id,
    hostPlayerId: hostSeatId,
    createdAt: new Date().toISOString(),
    matchId: null,
    phase: 'LOBBY',
    round: 1,
    phaseEndsAtMs: null,
    seats: [
      {
        id: hostSeatId,
        userId: user.id,
        name: user.username,
        isHuman: true,
        connected: hasLiveConnection(user.id),
        alive: true,
        avatarIndex: 0,
        selectedAvatarId: user.selectedAvatarId,
        role: null,
        team: null,
        eliminatedAtRound: null,
        eliminatedReason: null,
        stayedForRematch: true,
      },
    ],
    hostLogs: [],
    aliveRolesAtNightStart: new Set<NightSequenceRole>(),
    nightStepIndex: 0,
    nightTurnStatuses: emptyTurnStatuses(),
    pendingNight: emptyPendingNight(),
    lastDoctorSaveId: null,
    lastMorningRoleReports: [],
    votes: {},
    voteTally: [],
    voteOutcomeText: null,
    chat: { LOBBY: [], ALIVE: [], DEAD: [] },
    resultsByUserId: {},
    lastMatchWinner: null,
    phaseTimer: null,
    nightAdvanceTimer: null,
    botTimers: [],
  };

  addChatMessage(
    room,
    'LOBBY',
    'SYSTEM',
    'HOST',
    `Bilik ${code} dicipta oleh ${user.username} (${gameMode} · ${roomType === 'HUMANS_AND_BOTS' ? 'Manusia + Bot' : 'Manusia Sahaja'}).`,
    true,
  );

  closedRoomCodes.delete(code);
  roomsById.set(roomId, room);
  roomsByCode.set(code, roomId);
  userActiveRoom.set(userId, roomId);

  setUserConnectionsRoom(userId, roomId);
  persistWaitingRooms();
  broadcastRoomState(room);
  return { ok: true, room };
}

function joinRoomInternal(userId: string, room: OnlineRoom): { ok: true; room: OnlineRoom } | { ok: false; error: string } {
  const banCheck = ensureUserNotBanned(userId);
  if (!banCheck.ok) return banCheck;

  const user = findUserById(userId);
  if (!user) return { ok: false, error: 'Akaun tidak ditemui.' };

  // Reconnect if user already owns a seat in this room (no duplicate seats!)
  const existingSeat = getSeatByUserId(room, userId);
  if (existingSeat) {
    existingSeat.connected = hasLiveConnection(userId);
    existingSeat.selectedAvatarId = user.selectedAvatarId;
    userActiveRoom.set(userId, room.roomId);
    setUserConnectionsRoom(userId, room.roomId);
    persistWaitingRooms();
    broadcastRoomState(room);
    return { ok: true, room };
  }

  const joinability = getRoomJoinability(room);
  if (!joinability.joinable) {
    return {
      ok: false,
      error: joinability.joinBlockedReason || 'Bilik ini tidak boleh disertai buat masa ini.',
    };
  }

  detachUserFromExistingRoom(userId);

  const newSeat: RoomSeat = {
    id: `p_${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    name: user.username,
    isHuman: true,
    connected: hasLiveConnection(userId),
    alive: true,
    avatarIndex: room.seats.length % 10,
    selectedAvatarId: user.selectedAvatarId,
    role: null,
    team: null,
    eliminatedAtRound: null,
    eliminatedReason: null,
    stayedForRematch: true,
  };

  room.seats.push(newSeat);
  userActiveRoom.set(userId, room.roomId);
  setUserConnectionsRoom(userId, room.roomId);

  addChatMessage(room, 'LOBBY', 'SYSTEM', 'HOST', `${user.username} telah menyertai bilik.`, true);
  persistWaitingRooms();
  broadcastRoomState(room);
  return { ok: true, room };
}

function leaveRoomInternal(userId: string, room: OnlineRoom): void {
  const seat = getSeatByUserId(room, userId);
  userActiveRoom.delete(userId);
  setUserConnectionsRoom(userId, null);
  if (!seat) return;

  const wasHost = room.hostUserId === userId;
  const leavingName = seat.name;

  if (room.status === 'IN_GAME') {
    // Eliminate departing human immediately and purge stale action/vote references
    if (seat.alive) {
      seat.alive = false;
      seat.eliminatedAtRound = room.round;
      seat.eliminatedReason = 'Meninggalkan bilik';
    }
    seat.connected = false;
    room.seats = room.seats.filter((s) => s.id !== seat.id);
    delete room.pendingNight.killerVotes[seat.id];
    for (const [kId, tId] of Object.entries(room.pendingNight.killerVotes)) {
      if (tId === seat.id) delete room.pendingNight.killerVotes[kId];
    }
    if (room.pendingNight.doctorTargetId === seat.id) room.pendingNight.doctorTargetId = null;
    if (room.pendingNight.detectiveTargetId === seat.id) room.pendingNight.detectiveTargetId = null;
    if (room.pendingNight.seerTargetId === seat.id) room.pendingNight.seerTargetId = null;
    if (room.lastDoctorSaveId === seat.id) room.lastDoctorSaveId = null;
    room.pendingNight.submittedSeatIds.delete(seat.id);
    delete room.votes[seat.id];
    for (const [vId, tId] of Object.entries(room.votes)) {
      if (tId === seat.id) delete room.votes[vId];
    }
    addHostLog(room, `${leavingName} telah meninggalkan permainan.`, 'danger');
  } else {
    room.seats = room.seats.filter((s) => s.id !== seat.id);
    addChatMessage(room, 'LOBBY', 'SYSTEM', 'HOST', `${leavingName} telah keluar dari bilik.`, true);
  }

  const remainingHumans = getHumanSeats(room);
  if (remainingHumans.length === 0) {
    clearRoomTimers(room);
    recordClosedRoomCode(
      room.code,
      room.status === 'FINISHED'
        ? `Permainan dalam bilik "${room.code}" telah tamat dan ditutup.`
        : `Bilik "${room.code}" telah ditutup kerana semua pemain telah keluar.`,
    );
    roomsById.delete(room.roomId);
    roomsByCode.delete(room.code);
    persistWaitingRooms();
    broadcastPublicRoomsList();
    return;
  }

  // Host promotion: randomly select another remaining HUMAN
  if (wasHost) {
    const newHost = remainingHumans[crypto.randomInt(0, remainingHumans.length)];
    room.hostUserId = newHost.userId!;
    room.hostPlayerId = newHost.id;
    addChatMessage(
      room,
      'LOBBY',
      'SYSTEM',
      'HOST',
      `${newHost.name} telah dilantik sebagai Hos baharu secara rawak.`,
      true,
    );
    addHostLog(room, `${newHost.name} dilantik sebagai Hos baharu.`, 'gold');
  }

  if (room.status === 'IN_GAME') {
    const win = checkWinnerCondition(room);
    if (win) {
      finalizeOnlineGame(room, win.winner, win.reason);
      return;
    }
    // Check if current night turn no longer has any unsubmitted living human holder
    if (room.phase === 'NIGHT_ACTION') {
      const activeRole = getCurrentNightRole(room);
      if (activeRole && room.nightTurnStatuses[activeRole] === 'IN_PROGRESS') {
        const remainingHolders = getLivingSeats(room).filter(
          (s) => s.isHuman && s.role === activeRole && !room.pendingNight.submittedSeatIds.has(s.id),
        );
        if (remainingHolders.length === 0) {
          if (room.phaseTimer) {
            clearTimeout(room.phaseTimer);
            room.phaseTimer = null;
          }
          if (room.nightAdvanceTimer) {
            clearTimeout(room.nightAdvanceTimer);
            room.nightAdvanceTimer = null;
          }
          room.nightTurnStatuses[activeRole] = 'COMPLETED';
          addHostLog(room, NIGHT_META[activeRole].completedNote, 'neutral');
          broadcastRoomState(room);
          room.nightAdvanceTimer = setTimeout(() => {
            if (!roomsById.has(room.roomId) || room.phase !== 'NIGHT_ACTION') return;
            advanceOnlineNightTurn(room);
          }, 650);
          return;
        }
      }
    }
    // Check if voting can now finish early
    if (room.phase === 'VOTING') {
      const livingHumansUnvoted = getLivingSeats(room).filter((s) => s.isHuman && !room.votes[s.id]);
      if (livingHumansUnvoted.length === 0) {
        resolveOnlineVoting(room, false);
        return;
      }
    }
  }

  persistWaitingRooms();
  broadcastRoomState(room);
}

function setUserConnectionsRoom(userId: string, roomId: string | null): void {
  const conns = connectionsByUser.get(userId);
  if (!conns) return;
  for (const conn of conns) {
    conn.roomId = roomId;
  }
}

function handleNightAction(room: OnlineRoom, userId: string, msg: { skip?: boolean; targetId?: string | null }): { ok: boolean; error?: string } {
  if (room.phase !== 'NIGHT_ACTION') {
    return { ok: false, error: 'Sekarang bukan fasa tindakan malam.' };
  }
  const seat = getSeatByUserId(room, userId);
  if (!seat || !seat.alive || !seat.role) {
    return { ok: false, error: 'Pemain yang sudah mati tidak boleh menghantar tindakan.' };
  }
  const activeRole = getCurrentNightRole(room);
  if (!activeRole || seat.role !== activeRole) {
    return { ok: false, error: 'Sekarang bukan giliran role anda.' };
  }
  if (room.pendingNight.submittedSeatIds.has(seat.id)) {
    return { ok: false, error: 'Tindakan anda sudah dihantar untuk malam ini.' };
  }

  if (activeRole === 'PERAMAL') {
    if (msg.skip) {
      room.pendingNight.seerWantsPredict = false;
      room.pendingNight.seerTargetId = null;
    } else {
      const target = getSeatById(room, msg.targetId ?? null);
      if (!target || !target.alive || target.id === seat.id) {
        return { ok: false, error: 'Pilih seorang pemain hidup lain untuk diramal.' };
      }
      room.pendingNight.seerWantsPredict = true;
      room.pendingNight.seerTargetId = target.id;
    }
  } else {
    const target = getSeatById(room, msg.targetId ?? null);
    if (!target || !target.alive) {
      return { ok: false, error: 'Sasaran tidak sah atau sudah mati.' };
    }
    if (activeRole === 'PEMBUNUH') {
      if (target.id === seat.id || target.role === 'PEMBUNUH') {
        return { ok: false, error: 'Anda tidak boleh menyerang diri sendiri atau rakan Pembunuh.' };
      }
      room.pendingNight.killerVotes[seat.id] = target.id;
    } else if (activeRole === 'DOKTOR') {
      room.pendingNight.doctorTargetId = target.id;
      room.lastDoctorSaveId = target.id;
    } else if (activeRole === 'DETEKTIF') {
      if (target.id === seat.id) {
        return { ok: false, error: 'Detektif tidak boleh menembak diri sendiri.' };
      }
      room.pendingNight.detectiveTargetId = target.id;
    }
  }

  room.pendingNight.submittedSeatIds.add(seat.id);

  // If ALL living holders (humans + bots) of this role have submitted, complete & advance immediately!
  const remainingHolders = getLivingSeats(room).filter(
    (s) => s.isHuman && s.role === activeRole && !room.pendingNight.submittedSeatIds.has(s.id),
  );
  if (remainingHolders.length === 0) {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }
    room.nightTurnStatuses[activeRole] = 'COMPLETED';
    addHostLog(room, NIGHT_META[activeRole].completedNote, 'neutral');
    broadcastRoomState(room);
    room.nightAdvanceTimer = setTimeout(() => {
      if (!roomsById.has(room.roomId) || room.phase !== 'NIGHT_ACTION') return;
      advanceOnlineNightTurn(room);
    }, 650);
  } else {
    broadcastRoomState(room);
  }
  return { ok: true };
}

function handleVote(room: OnlineRoom, userId: string, targetId: string | null): { ok: boolean; error?: string } {
  if (room.phase !== 'VOTING') {
    return { ok: false, error: 'Sekarang bukan fasa undian.' };
  }
  const seat = getSeatByUserId(room, userId);
  if (!seat || !seat.alive) {
    return { ok: false, error: 'Pemain yang sudah mati tidak boleh mengundi.' };
  }
  if (room.votes[seat.id]) {
    return { ok: false, error: 'Anda sudah menghantar undian untuk pusingan ini.' };
  }

  if (targetId === SKIP_VOTE_ID) {
    room.votes[seat.id] = SKIP_VOTE_ID;
  } else {
    const target = getSeatById(room, targetId);
    if (!target || !target.alive || target.id === seat.id) {
      return { ok: false, error: 'Pilih seorang pemain hidup lain atau SKIP VOTE.' };
    }
    room.votes[seat.id] = target.id;
  }

  const remainingLivingHumans = getLivingSeats(room).filter(
    (s) => s.isHuman && !room.votes[s.id],
  );
  if (remainingLivingHumans.length === 0) {
    resolveOnlineVoting(room, false);
  } else {
    broadcastRoomState(room);
  }
  return { ok: true };
}

function handleChatSend(conn: ClientConnection, rawText: string): void {
  if (!conn.roomId) {
    sendJson(conn.ws, { type: 'error', message: 'Anda tidak berada dalam mana-mana bilik.' });
    return;
  }
  const room = roomsById.get(conn.roomId);
  if (!room) return;

  const seat = getSeatByUserId(room, conn.userId);
  if (!seat || !seat.isHuman) {
    sendJson(conn.ws, { type: 'error', message: 'Hanya pemain manusia dibenarkan menggunakan chat.' });
    return;
  }

  const user = findUserById(conn.userId);
  if (!user) return;
  if (user.moderation?.banned) {
    sendJson(conn.ws, {
      type: 'moderation:banned',
      message: user.moderation.banReason || 'Akaun anda telah disekat daripada chat.',
    });
    return;
  }

  const channel = getAllowedChatChannelForSeat(room, seat);
  if (!channel) {
    sendJson(conn.ws, { type: 'error', message: 'Anda tidak dibenarkan menghantar mesej sekarang.' });
    return;
  }

  const text = typeof rawText === 'string' ? rawText.trim() : '';
  const mod = moderateChatMessage(conn.userId, text);
  if (!mod.allowed) {
    // Only record formal strikes for severe violations (skip empty message)
    if (text.length > 0 && mod.category !== undefined) {
      const violation = recordChatViolation(conn.userId, text, mod.reason || 'Pelanggaran peraturan chat');
      if (violation) {
        sendToUser(conn.userId, {
          type: 'moderation:warning',
          label: violation.label,
          warnings: violation.warnings,
          banned: violation.banned,
          reason: mod.reason || 'Mesej melanggar peraturan komuniti.',
        });
        pushUserProfileUpdate(conn.userId);
        if (violation.banned) {
          broadcastRoomState(room);
        }
        return;
      }
    }
    sendJson(conn.ws, { type: 'error', message: mod.reason || 'Mesej tidak dibenarkan.' });
    return;
  }

  const msg = addChatMessage(room, channel, seat.id, seat.name, text, false);
  broadcastChatMessage(room, msg);
}

// --- WEBSOCKET MESSAGE DISPATCHER ---
function handleWsMessage(conn: ClientConnection, raw: string): void {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    sendJson(conn.ws, { type: 'error', message: 'Format mesej tidak sah.' });
    return;
  }

  const type = typeof msg.type === 'string' ? msg.type : '';

  if (type === 'ping') {
    sendJson(conn.ws, { type: 'pong', serverNow: Date.now() });
    return;
  }

  if (type === 'rooms:get') {
    sendJson(conn.ws, { type: 'rooms:list', rooms: listPublicOnlineRooms() });
    return;
  }

  if (type === 'room:sync') {
    const activeId = userActiveRoom.get(conn.userId);
    if (!activeId) {
      sendJson(conn.ws, { type: 'room:left' });
      return;
    }
    const room = roomsById.get(activeId);
    if (!room) {
      userActiveRoom.delete(conn.userId);
      sendJson(conn.ws, { type: 'room:left' });
      return;
    }
    conn.roomId = room.roomId;
    const seat = getSeatByUserId(room, conn.userId);
    if (seat) seat.connected = true;
    broadcastRoomState(room);
    return;
  }

  if (type === 'room:create') {
    const res = createRoom(conn.userId, {
      roomType: msg.roomType === 'HUMANS_AND_BOTS' ? 'HUMANS_AND_BOTS' : 'HUMANS_ONLY',
      gameMode: msg.gameMode === 'CRAZY' ? 'CRAZY' : 'NORMAL',
      maxPlayers: Number(msg.maxPlayers ?? 6),
      isPublic: msg.isPublic !== false,
    });
    if (!res.ok) {
      sendJson(conn.ws, { type: 'error', message: res.error });
    }
    return;
  }

  if (type === 'room:join') {
    const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
    const res = joinOnlineRoomById(conn.userId, roomId);
    if (!res.ok) sendJson(conn.ws, { type: 'error', message: res.error });
    return;
  }

  if (type === 'room:join-code') {
    const rawCode = typeof msg.code === 'string' ? msg.code : '';
    const res = joinOnlineRoomByCode(conn.userId, rawCode);
    if (!res.ok) sendJson(conn.ws, { type: 'error', message: res.error });
    return;
  }

  if (type === 'room:leave') {
    const activeId = userActiveRoom.get(conn.userId);
    if (activeId) {
      const room = roomsById.get(activeId);
      if (room) leaveRoomInternal(conn.userId, room);
    }
    sendJson(conn.ws, { type: 'room:left' });
    sendJson(conn.ws, { type: 'rooms:list', rooms: listPublicOnlineRooms() });
    return;
  }

  if (type === 'room:update-settings') {
    const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
    if (!room || room.hostUserId !== conn.userId || room.status !== 'WAITING') {
      sendJson(conn.ws, { type: 'error', message: 'Hanya Hos boleh mengubah tetapan sebelum permainan bermula.' });
      return;
    }
    if (msg.gameMode === 'NORMAL' || msg.gameMode === 'CRAZY') {
      room.gameMode = msg.gameMode;
    }
    if (typeof msg.isPublic === 'boolean') {
      room.isPublic = msg.isPublic;
    }
    if (typeof msg.maxPlayers === 'number' && Number.isFinite(msg.maxPlayers)) {
      const nextMax = Math.max(ONLINE_MIN_PLAYERS, Math.min(ONLINE_MAX_PLAYERS, Math.floor(msg.maxPlayers)));
      const minAllowed = Math.max(ONLINE_MIN_PLAYERS, getHumanSeats(room).length);
      if (nextMax >= minAllowed) room.maxPlayers = nextMax;
    }
    persistWaitingRooms();
    broadcastRoomState(room);
    return;
  }

  if (type === 'room:stay') {
    const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
    if (!room || room.status !== 'FINISHED') return;
    const seat = getSeatByUserId(room, conn.userId);
    if (!seat) return;
    seat.stayedForRematch = true;
    // Return room cleanly to WAITING when host triggers reset/stay OR keep result visible until next start
    broadcastRoomState(room);
    return;
  }

  if (type === 'room:return-lobby') {
    const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
    if (!room || room.hostUserId !== conn.userId || room.status !== 'FINISHED') {
      sendJson(conn.ws, { type: 'error', message: 'Hanya Hos boleh membuka pusingan baharu.' });
      return;
    }
    clearRoomTimers(room);
    closedRoomCodes.delete(room.code);
    room.status = 'WAITING';
    room.phase = 'LOBBY';
    room.phaseEndsAtMs = null;
    room.round = 1;
    room.seats = room.seats.filter((s) => s.isHuman);
    for (const s of room.seats) {
      s.alive = true;
      s.role = null;
      s.team = null;
      s.eliminatedAtRound = null;
      s.eliminatedReason = null;
      s.stayedForRematch = true;
    }
    room.votes = {};
    room.voteTally = [];
    room.voteOutcomeText = null;
    room.lastMorningRoleReports = [];
    room.nightTurnStatuses = emptyTurnStatuses();
    room.aliveRolesAtNightStart = new Set();
    room.pendingNight = emptyPendingNight();
    room.lastDoctorSaveId = null;
    room.hostLogs = [];
    room.resultsByUserId = {};
    room.lastMatchWinner = null;
    room.chat.ALIVE = [];
    room.chat.DEAD = [];
    addChatMessage(room, 'LOBBY', 'SYSTEM', 'HOST', 'Bilik dibuka semula untuk pusingan baharu!', true);
    persistWaitingRooms();
    broadcastRoomState(room);
    return;
  }

  if (type === 'game:start') {
    const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
    if (!room) return;
    if (room.hostUserId !== conn.userId) {
      sendJson(conn.ws, { type: 'error', message: 'Hanya Hos boleh memulakan permainan.' });
      return;
    }
    const check = getStartValidation(room);
    if (!check.canStart) {
      sendJson(conn.ws, { type: 'error', message: check.reason || 'Syarat mula permainan belum dipenuhi.' });
      return;
    }
    startOnlineMatch(room);
    return;
  }

  if (type === 'game:night-action') {
    const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
    if (!room) return;
    const res = handleNightAction(room, conn.userId, {
      skip: Boolean(msg.skip),
      targetId: typeof msg.targetId === 'string' ? msg.targetId : null,
    });
    if (!res.ok) sendJson(conn.ws, { type: 'error', message: res.error });
    return;
  }

  if (type === 'game:vote') {
    const room = conn.roomId ? roomsById.get(conn.roomId) : undefined;
    if (!room) return;
    const targetId = typeof msg.targetId === 'string' ? msg.targetId : null;
    const res = handleVote(room, conn.userId, targetId);
    if (!res.ok) sendJson(conn.ws, { type: 'error', message: res.error });
    return;
  }

  if (type === 'chat:send') {
    handleChatSend(conn, typeof msg.text === 'string' ? msg.text : '');
    return;
  }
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
    } else {
      // Prune stale sockets before registering the fresh socket
      for (const existing of [...set]) {
        if (
          existing.ws.readyState !== WebSocket.OPEN &&
          existing.ws.readyState !== WebSocket.CONNECTING
        ) {
          set.delete(existing);
        }
      }
    }
    set.add(conn);

    // Send initial connection ack + serverId + public rooms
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
          broadcastRoomState(room);
        }
      }
    }

    ws.on('pong', () => {
      conn.alive = true;
    });

    ws.on('message', (data) => {
      const str = typeof data === 'string' ? data : data.toString('utf-8');
      if (str.length > 8192) {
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
          // Mark disconnected in room (keep seat alive for reconnect!)
          if (conn.roomId) {
            const room = roomsById.get(conn.roomId);
            if (room) {
              const seat = getSeatByUserId(room, user.id);
              if (seat) {
                seat.connected = false;
                broadcastRoomState(room);
              }
            }
          }
        }
      }
    });
  });

  // Periodic heartbeat to clear dead TCP sockets cleanly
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
  return `Bilik dengan kod "${normalizedCode}" tidak ditemui pada server ini (Server ID: ${SERVER_INSTANCE_ID}). Pastikan semua peranti menyambung ke alamat URL/IP server yang sama.`;
}

export function getOnlineRoomLookupByCode(
  code: string,
): { ok: true; room: OnlineRoomSummary } | { ok: false; status: number; error: string } {
  const normalized = normalizeRoomCode(code);
  if (!/^[A-Z0-9]{6}$/.test(normalized)) {
    return {
      ok: false,
      status: 400,
      error: 'Kod bilik mestilah tepat 6 aksara huruf atau nombor (contoh: W4R9K2).',
    };
  }
  const id = roomsByCode.get(normalized);
  if (!id) {
    return { ok: false, status: 404, error: explainMissingCode(normalized) };
  }
  const room = roomsById.get(id);
  if (!room) {
    roomsByCode.delete(normalized);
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
  const res = createRoom(userId, input);
  if (!res.ok) {
    return { ok: false, status: 400, error: res.error };
  }
  const snap = buildRoomSnapshotForUser(res.room, userId);
  if (!snap) {
    return { ok: false, status: 500, error: 'Bilik dicipta tetapi gagal memuatkan paparan bilik.' };
  }
  return { ok: true, snapshot: snap };
}

export function joinOnlineRoomById(
  userId: string,
  roomId: string,
): { ok: true; snapshot: OnlineRoomSnapshot } | { ok: false; status: number; error: string } {
  loadWaitingRooms();
  const cleanId = String(roomId ?? '').trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'ID bilik tidak sah.' };
  }
  const room = roomsById.get(cleanId);
  if (!room) {
    return {
      ok: false,
      status: 404,
      error: `Bilik tidak ditemui atau sudah ditutup pada server ini (Server ID: ${SERVER_INSTANCE_ID}).`,
    };
  }
  const res = joinRoomInternal(userId, room);
  if (!res.ok) {
    const status = room.status !== 'WAITING' || getRoomJoinability(room).isFull ? 409 : 400;
    return { ok: false, status, error: res.error };
  }
  const snap = buildRoomSnapshotForUser(res.room, userId);
  if (!snap) {
    return { ok: false, status: 500, error: 'Gagal memuatkan paparan bilik selepas menyertai.' };
  }
  return { ok: true, snapshot: snap };
}

export function joinOnlineRoomByCode(
  userId: string,
  rawCode: string,
): { ok: true; snapshot: OnlineRoomSnapshot } | { ok: false; status: number; error: string } {
  loadWaitingRooms();
  const normalized = normalizeRoomCode(rawCode);
  if (!/^[A-Z0-9]{6}$/.test(normalized)) {
    return {
      ok: false,
      status: 400,
      error: 'Kod bilik mestilah tepat 6 aksara huruf atau nombor (contoh: W4R9K2).',
    };
  }
  const roomId = roomsByCode.get(normalized);
  if (!roomId) {
    return { ok: false, status: 404, error: explainMissingCode(normalized) };
  }
  const room = roomsById.get(roomId);
  if (!room) {
    roomsByCode.delete(normalized);
    return { ok: false, status: 404, error: explainMissingCode(normalized) };
  }
  const res = joinRoomInternal(userId, room);
  if (!res.ok) {
    const status = room.status !== 'WAITING' || getRoomJoinability(room).isFull ? 409 : 400;
    return { ok: false, status, error: res.error };
  }
  const snap = buildRoomSnapshotForUser(res.room, userId);
  if (!snap) {
    return { ok: false, status: 500, error: 'Gagal memuatkan paparan bilik selepas menyertai.' };
  }
  return { ok: true, snapshot: snap };
}

export function leaveOnlineRoomForUser(userId: string): void {
  const activeId = userActiveRoom.get(userId);
  if (!activeId) return;
  const room = roomsById.get(activeId);
  if (room) {
    leaveRoomInternal(userId, room);
  } else {
    userActiveRoom.delete(userId);
  }
}

export function getOnlineRoomSnapshotForUser(userId: string): OnlineRoomSnapshot | null {
  loadWaitingRooms();
  const activeId = userActiveRoom.get(userId);
  if (!activeId) return null;
  const room = roomsById.get(activeId);
  if (!room) {
    userActiveRoom.delete(userId);
    return null;
  }
  return buildRoomSnapshotForUser(room, userId);
}
