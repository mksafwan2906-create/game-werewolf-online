import crypto from 'node:crypto';
import {
  ALL_BASIC_ROLES,
  COMPASS_DIRECTIONS_MY,
  POWER_UP_DEFS,
  type PowerUpId,
} from '../src/shared/economy.ts';
import {
  BASIC_ROLES_INFO,
  type ClientGameState,
  type DifficultyId,
  type GamePhase,
  type GameSummaryResult,
  type HostMessage,
  type MorningRoleReportItem,
  type NightActionPrompt,
  type NightSequenceRole,
  type NightTurnItem,
  type NightTurnStatus,
  type PowerUpClueItem,
  type PublicPlayerView,
  type RoleId,
  type TeamId,
  type VoteTallyItem,
  type WinnerOutcome,
} from '../src/shared/types.ts';
import {
  consumePowerUp,
  findUserById,
  pickWeightedFairRole,
  recordAssignedRoleHistory,
  recordGameOutcome,
  toPublicProfile,
} from './store.ts';

interface InternalPlayer {
  id: string;
  name: string;
  isHuman: boolean;
  role: RoleId;
  team: TeamId;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  eliminatedAtRound: number | null;
  eliminatedReason: string | null;
}

interface BotMemory {
  suspicion: Record<string, number>;
  lastDoctorSaveId: string | null;
  savedBeforeIds: Set<string>;
}

interface NightActionsRecord {
  pembunuhTargetId: string | null;
  doktorTargetId: string | null;
  detektifTargetId: string | null;
  peramalWantsPredict: boolean;
  peramalTargetId: string | null;
}

interface GameSession {
  id: string;
  ownerUserId: string;
  difficulty: DifficultyId;
  totalPlayers: number;
  rolesVerified: boolean;
  round: number;
  phase: GamePhase;
  players: InternalPlayer[];
  botMemory: BotMemory;
  hostMessages: HostMessage[];
  myNightActionLog: string[];
  myPowerUpClues: PowerUpClueItem[];
  revealedClueLetters: Record<string, string[]>; // targetPlayerId -> uppercase letters already revealed
  lastMorningSummary: string[];
  lastMorningRoleReports: MorningRoleReportItem[];
  aliveRolesAtNightStart: Set<NightSequenceRole>;
  nightStepIndex: number; // 0: PEMBUNUH, 1: DOKTOR, 2: DETEKTIF, 3: PERAMAL, 4: DONE
  nightTurnStatuses: Record<NightSequenceRole, NightTurnStatus>;
  nightTransitionMessage: string | null;
  pendingNightActions: NightActionsRecord;
  humanNightActionDone: boolean;
  votes: Record<string, string>;
  lastVoteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  lastVoteEliminatedId: string | null;
  winner: WinnerOutcome | null;
  winnerReason: string | null;
  recorded: boolean;
  cachedResult: GameSummaryResult | null;
  createdAt: string;
}

const NIGHT_SEQUENCE: NightSequenceRole[] = ['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL'];

const NIGHT_TURN_META: Record<
  NightSequenceRole,
  {
    displayLabel: string;
    malayName: string;
    hostInstruction: string;
    completedNote: string;
  }
> = {
  PEMBUNUH: {
    displayLabel: 'KILLER',
    malayName: 'Pembunuh',
    hostInstruction: 'Pembunuh sedang memilih seorang mangsa dalam kegelapan malam.',
    completedNote: 'Pembunuh telah selesai membuat pilihan.',
  },
  DOKTOR: {
    displayLabel: 'DOCTOR',
    malayName: 'Doktor',
    hostInstruction: 'Doktor sedang memilih seorang pemain untuk dilindungi malam ini.',
    completedNote: 'Doktor telah selesai membuat pilihan.',
  },
  DETEKTIF: {
    displayLabel: 'DETECTIVE',
    malayName: 'Detektif',
    hostInstruction: 'Detektif sedang meneliti saspek untuk melepaskan tembakan.',
    completedNote: 'Detektif telah selesai membuat pilihan.',
  },
  PERAMAL: {
    displayLabel: 'SEER',
    malayName: 'Peramal',
    hostInstruction: 'Peramal sedang memutuskan sama ada mahu membuat ramalan malam ini.',
    completedNote: 'Peramal telah selesai membuat keputusan.',
  },
};

const VALID_ROLES = new Set<RoleId>([
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
  'VILLAGER',
  'JOKER',
]);

const BOT_NAMES = [
  'Afiq',
  'Nadia',
  'Haziq',
  'Balqis',
  'Rizal',
  'Farah',
  'Danial',
  'Sofea',
  'Irfan',
];

const ACTIVE_GAMES = new Map<string, GameSession>();

function roleToTeam(role: RoleId): TeamId {
  if (role === 'PEMBUNUH') return 'EVIL';
  if (role === 'JOKER') return 'NEUTRAL';
  return 'GOOD';
}

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickRandom<T>(items: T[]): T {
  return items[crypto.randomInt(0, items.length)];
}

function nowTime(): string {
  return new Date().toISOString();
}

function buildExpectedRolePool(totalPlayers: number): RoleId[] {
  const clamped = Math.max(6, Math.min(10, Math.floor(totalPlayers)));
  const pool: RoleId[] = ['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'];
  // Guarantee at least 1 Villager for 6 players, and all extra slots beyond 6 become Villager
  while (pool.length < clamped) {
    pool.push('VILLAGER');
  }
  return pool;
}

// Strict pre-game validation & auto-repair ensuring EVERY player receives exactly ONE valid role
export function validateAndRepairRoles(session: GameSession): boolean {
  const expectedCount = session.players.length;
  const expectedVillagers = Math.max(1, expectedCount - 5);

  const counts: Record<RoleId, number> = {
    PEMBUNUH: 0,
    DOKTOR: 0,
    DETEKTIF: 0,
    PERAMAL: 0,
    VILLAGER: 0,
    JOKER: 0,
  };

  let allValid = expectedCount >= 6 && expectedCount <= 10;

  for (const player of session.players) {
    if (!player.role || !VALID_ROLES.has(player.role)) {
      allValid = false;
      break;
    }
    counts[player.role] += 1;
  }

  if (
    allValid &&
    (counts.PEMBUNUH !== 1 ||
      counts.DOKTOR !== 1 ||
      counts.DETEKTIF !== 1 ||
      counts.PERAMAL !== 1 ||
      counts.JOKER !== 1 ||
      counts.VILLAGER !== expectedVillagers)
  ) {
    allValid = false;
  }

  if (!allValid) {
    // Auto-repair immediately by building exact valid pool and shuffling across ALL players
    const freshRoles = secureShuffle(buildExpectedRolePool(expectedCount));
    for (let i = 0; i < session.players.length; i += 1) {
      const role = freshRoles[i] ?? 'VILLAGER';
      session.players[i].role = role;
      session.players[i].team = roleToTeam(role);
    }
  } else {
    // Normalize team field for safety
    for (const player of session.players) {
      player.team = roleToTeam(player.role);
    }
  }

  session.rolesVerified = session.players.every((p) => VALID_ROLES.has(p.role) && Boolean(p.team));
  return session.rolesVerified;
}

function emptyTurnStatuses(): Record<NightSequenceRole, NightTurnStatus> {
  return {
    PEMBUNUH: 'WAITING',
    DOKTOR: 'WAITING',
    DETEKTIF: 'WAITING',
    PERAMAL: 'WAITING',
  };
}

function addHostMessage(
  session: GameSession,
  speaker: string,
  speakerType: 'HOST' | 'BOT' | 'SYSTEM',
  text: string,
  tone: 'neutral' | 'danger' | 'gold' | 'violet' = 'neutral',
): void {
  const phaseLabel =
    session.phase === 'ROLE_REVEAL'
      ? 'Permulaan'
      : session.phase === 'NIGHT_ACTION' || session.phase === 'NIGHT_RESOLVING'
      ? `Malam ${session.round}`
      : session.phase === 'VOTING' || session.phase === 'VOTE_RESULT'
      ? `Undian ${session.round}`
      : session.phase === 'FINISHED'
      ? 'Tamat'
      : `Pagi ${session.round}`;

  session.hostMessages.push({
    id: crypto.randomUUID(),
    speaker,
    speakerType,
    phaseLabel,
    text,
    tone,
    timestamp: nowTime(),
  });

  if (session.hostMessages.length > 80) {
    session.hostMessages = session.hostMessages.slice(session.hostMessages.length - 80);
  }
}

function getLiving(session: GameSession): InternalPlayer[] {
  return session.players.filter((p) => p.alive);
}

function getById(session: GameSession, id: string | null): InternalPlayer | null {
  if (!id) return null;
  return session.players.find((p) => p.id === id) ?? null;
}

function getHuman(session: GameSession): InternalPlayer {
  const h = session.players.find((p) => p.isHuman);
  if (!h) throw new Error('Pemain utama tidak ditemui.');
  return h;
}

function isDetektifAlive(session: GameSession): boolean {
  return session.players.some((p) => p.role === 'DETEKTIF' && p.alive);
}

function isPembunuhAlive(session: GameSession): boolean {
  return session.players.some((p) => p.role === 'PEMBUNUH' && p.alive);
}

function weightedPick(
  candidates: InternalPlayer[],
  scoreFn: (p: InternalPlayer) => number,
): InternalPlayer {
  if (candidates.length === 1) return candidates[0];
  const weights = candidates.map((c) => Math.max(0.25, scoreFn(c)));
  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = (crypto.randomInt(0, 10000) / 10000) * total;
  for (let i = 0; i < candidates.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function adjustSuspicion(session: GameSession, playerId: string, delta: number): void {
  const current = session.botMemory.suspicion[playerId] ?? 1;
  session.botMemory.suspicion[playerId] = Math.max(0.2, Math.min(12, current + delta));
}

function emptyNightActions(): NightActionsRecord {
  return {
    pembunuhTargetId: null,
    doktorTargetId: null,
    detektifTargetId: null,
    peramalWantsPredict: false,
    peramalTargetId: null,
  };
}

export function createGameSession(
  ownerUserId: string,
  humanDisplayName: string,
  totalPlayers: number,
  difficulty: DifficultyId,
): GameSession {
  const clampedTotal = Math.max(6, Math.min(10, Math.floor(totalPlayers)));
  const owner = findUserById(ownerUserId);
  const fullPool = buildExpectedRolePool(clampedTotal);

  // Pick human role using normalized weighted fair assignment + historical deficit tracking
  const availableUniqueRoles = [...new Set(fullPool.filter((r) => ALL_BASIC_ROLES.includes(r)))];
  const humanRole: RoleId = pickWeightedFairRole(owner, availableUniqueRoles);

  const remainingPool = [...fullPool];
  const removeIdx = remainingPool.indexOf(humanRole);
  if (removeIdx >= 0) remainingPool.splice(removeIdx, 1);
  const shuffledBotRoles = secureShuffle(remainingPool);

  const botNamesPool = secureShuffle(BOT_NAMES).slice(0, clampedTotal - 1);
  const avatarIndices = secureShuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, clampedTotal);

  const seats = secureShuffle([
    { isHuman: true, name: humanDisplayName.trim() || 'Pemain' },
    ...botNamesPool.map((name) => ({ isHuman: false, name })),
  ]);

  let botCursor = 0;
  const players: InternalPlayer[] = seats.map((seat, idx) => {
    const role = seat.isHuman ? humanRole : (shuffledBotRoles[botCursor++] ?? 'VILLAGER');
    return {
      id: `p_${idx + 1}`,
      name: seat.name,
      isHuman: seat.isHuman,
      role,
      team: roleToTeam(role),
      alive: true,
      avatarIndex: avatarIndices[idx],
      selectedAvatarId: seat.isHuman ? owner?.selectedAvatarId : undefined,
      eliminatedAtRound: null,
      eliminatedReason: null,
    };
  });

  const suspicion: Record<string, number> = {};
  for (const p of players) {
    suspicion[p.id] = 1.0 + crypto.randomInt(0, 40) / 100;
  }

  const session: GameSession = {
    id: crypto.randomUUID(),
    ownerUserId,
    difficulty,
    totalPlayers: clampedTotal,
    rolesVerified: false,
    round: 1,
    phase: 'ROLE_REVEAL',
    players,
    botMemory: {
      suspicion,
      lastDoctorSaveId: null,
      savedBeforeIds: new Set<string>(),
    },
    hostMessages: [],
    myNightActionLog: [],
    myPowerUpClues: [],
    revealedClueLetters: {},
    lastMorningSummary: [],
    lastMorningRoleReports: [],
    aliveRolesAtNightStart: new Set<NightSequenceRole>(),
    nightStepIndex: 0,
    nightTurnStatuses: emptyTurnStatuses(),
    nightTransitionMessage: null,
    pendingNightActions: emptyNightActions(),
    humanNightActionDone: false,
    votes: {},
    lastVoteTally: [],
    voteOutcomeText: null,
    lastVoteEliminatedId: null,
    winner: null,
    winnerReason: null,
    recorded: false,
    cachedResult: null,
    createdAt: nowTime(),
  };

  validateAndRepairRoles(session);
  const finalHuman = session.players.find((p) => p.isHuman);
  if (finalHuman && owner) {
    recordAssignedRoleHistory(owner.id, finalHuman.role);
  }

  addHostMessage(
    session,
    'HOST',
    'HOST',
    `Selamat datang ke malam kelam. Semua ${clampedTotal} pemain telah disahkan menerima tepat satu peranan rahsia. Semak kad peranan anda sebelum malam pertama bermula.`,
    'gold',
  );

  for (const [key, val] of ACTIVE_GAMES.entries()) {
    if (val.ownerUserId === ownerUserId) {
      ACTIVE_GAMES.delete(key);
    }
  }
  ACTIVE_GAMES.set(session.id, session);
  return session;
}

export function getActiveGameForUser(userId: string): GameSession | null {
  for (const session of ACTIVE_GAMES.values()) {
    if (session.ownerUserId === userId) return session;
  }
  return null;
}

export function getGameByIdForUser(gameId: string, userId: string): GameSession | null {
  const session = ACTIVE_GAMES.get(gameId);
  if (!session || session.ownerUserId !== userId) return null;
  return session;
}

export function deleteGameForUser(userId: string, gameId?: string): void {
  if (gameId) {
    const existing = ACTIVE_GAMES.get(gameId);
    if (existing && existing.ownerUserId === userId) {
      ACTIVE_GAMES.delete(gameId);
    }
    return;
  }
  for (const [key, val] of ACTIVE_GAMES.entries()) {
    if (val.ownerUserId === userId) {
      ACTIVE_GAMES.delete(key);
    }
  }
}

function getCurrentNightRole(session: GameSession): NightSequenceRole | null {
  if (session.phase !== 'NIGHT_ACTION') return null;
  return NIGHT_SEQUENCE[session.nightStepIndex] ?? null;
}

function isHumanActiveForRole(session: GameSession, role: NightSequenceRole): boolean {
  const human = getHuman(session);
  return human.alive && human.role === role;
}

export function startNightPhase(session: GameSession): void {
  if (session.phase === 'FINISHED') return;

  const isFirstNight = session.phase === 'ROLE_REVEAL';
  if (isFirstNight) {
    validateAndRepairRoles(session);
  } else {
    session.round += 1;
  }

  // Snapshot exactly which night roles are alive BEFORE this night begins
  const aliveStart = new Set<NightSequenceRole>();
  for (const role of NIGHT_SEQUENCE) {
    if (session.players.some((p) => p.role === role && p.alive)) {
      aliveStart.add(role);
    }
  }
  session.aliveRolesAtNightStart = aliveStart;

  session.phase = 'NIGHT_ACTION';
  session.pendingNightActions = emptyNightActions();
  session.humanNightActionDone = false;
  session.nightStepIndex = 0;
  session.nightTurnStatuses = emptyTurnStatuses();

  // Pre-mark any dead night roles immediately as SKIPPED (DAH MATI)
  for (const role of NIGHT_SEQUENCE) {
    if (!aliveStart.has(role)) {
      session.nightTurnStatuses[role] = 'SKIPPED';
    }
  }

  // Find first living night role without stalling
  let firstLivingIdx = -1;
  for (let i = 0; i < NIGHT_SEQUENCE.length; i += 1) {
    if (aliveStart.has(NIGHT_SEQUENCE[i])) {
      firstLivingIdx = i;
      break;
    }
  }

  session.votes = {};
  session.voteOutcomeText = null;
  session.lastVoteTally = [];
  session.lastVoteEliminatedId = null;

  if (firstLivingIdx === -1) {
    session.nightStepIndex = NIGHT_SEQUENCE.length;
    session.nightTransitionMessage = 'Tiada role malam yang hidup — MORNING STARTING...';
    resolveNightPhase(session);
    return;
  }

  session.nightStepIndex = firstLivingIdx;
  const firstRole = NIGHT_SEQUENCE[firstLivingIdx];
  session.nightTurnStatuses[firstRole] = 'IN_PROGRESS';
  const firstLabel = NIGHT_TURN_META[firstRole].displayLabel;
  session.nightTransitionMessage = `Giliran ${firstLabel} (${NIGHT_TURN_META[firstRole].malayName}) bermula...`;

  addHostMessage(
    session,
    'HOST',
    'HOST',
    isFirstNight
      ? `Malam pertama telah tiba. Kabus menyelubungi kampung. Host memulakan urutan malam — giliran pertama: ${firstLabel} (${NIGHT_TURN_META[firstRole].malayName}).`
      : `Malam ${session.round} telah tiba. Kabus menyelubungi kampung. Host memulakan urutan malam — giliran pertama: ${firstLabel} (${NIGHT_TURN_META[firstRole].malayName}).`,
    'violet',
  );
}

// Execute a single BOT role's night decision using public suspicion memory only
function computeSingleBotNightAction(session: GameSession, role: NightSequenceRole): void {
  const living = getLiving(session);
  const diff = session.difficulty;
  const mem = session.botMemory;

  if (role === 'PEMBUNUH') {
    const pembunuh = living.find((p) => p.role === 'PEMBUNUH' && !p.isHuman);
    if (!pembunuh) return;
    const targets = living.filter((p) => p.id !== pembunuh.id);
    if (targets.length === 0) return;

    let chosen: InternalPlayer;
    if (diff === 'EASY') {
      chosen = pickRandom(targets);
    } else if (diff === 'NORMAL') {
      chosen = weightedPick(targets, (p) => {
        const savedPenalty = mem.savedBeforeIds.has(p.id) ? 0.65 : 1.0;
        return (1.2 + (mem.suspicion[p.id] ?? 1) * 0.15) * savedPenalty;
      });
    } else {
      chosen = weightedPick(targets, (p) => {
        const lowSuspicion = Math.max(0.4, 6 - (mem.suspicion[p.id] ?? 1));
        const notRecentlySaved = mem.lastDoctorSaveId === p.id ? 0.6 : 1.25;
        return lowSuspicion * notRecentlySaved;
      });
    }
    session.pendingNightActions.pembunuhTargetId = chosen.id;
    return;
  }

  if (role === 'DOKTOR') {
    const doktor = living.find((p) => p.role === 'DOKTOR' && !p.isHuman);
    if (!doktor) return;
    const targets = living;
    let chosen: InternalPlayer;
    if (diff === 'EASY') {
      chosen = pickRandom(targets);
    } else if (diff === 'NORMAL') {
      const pool = targets.filter((t) => t.id !== mem.lastDoctorSaveId);
      const effective = pool.length > 0 ? pool : targets;
      chosen = weightedPick(effective, (p) => {
        if (p.id === doktor.id) return 1.1;
        return mem.savedBeforeIds.has(p.id) ? 1.8 : 1.0;
      });
    } else {
      const pool = targets.filter((t) => t.id !== mem.lastDoctorSaveId);
      const effective = pool.length > 0 ? pool : targets;
      chosen = weightedPick(effective, (p) => {
        const selfWeight = p.id === doktor.id ? 1.6 : 1.0;
        const trustBonus = Math.max(0.5, 4.5 - (mem.suspicion[p.id] ?? 1));
        const provenBonus = mem.savedBeforeIds.has(p.id) ? 1.9 : 1.0;
        return selfWeight * trustBonus * provenBonus;
      });
    }
    session.pendingNightActions.doktorTargetId = chosen.id;
    mem.lastDoctorSaveId = chosen.id;
    return;
  }

  if (role === 'DETEKTIF') {
    const detektif = living.find((p) => p.role === 'DETEKTIF' && !p.isHuman);
    if (!detektif) return;
    const targets = living.filter((p) => p.id !== detektif.id);
    if (targets.length === 0) return;

    let chosen: InternalPlayer;
    if (diff === 'EASY') {
      chosen = pickRandom(targets);
    } else if (diff === 'NORMAL') {
      chosen = weightedPick(targets, (p) => {
        const trustShield = mem.savedBeforeIds.has(p.id) ? 0.35 : 1.0;
        return (mem.suspicion[p.id] ?? 1) * trustShield;
      });
    } else {
      chosen = weightedPick(targets, (p) => {
        if (mem.savedBeforeIds.has(p.id)) return 0.15;
        const sus = mem.suspicion[p.id] ?? 1;
        return sus * sus;
      });
    }
    session.pendingNightActions.detektifTargetId = chosen.id;
    return;
  }

  if (role === 'PERAMAL') {
    const peramal = living.find((p) => p.role === 'PERAMAL' && !p.isHuman);
    if (!peramal) return;
    const targets = living.filter((p) => p.id !== peramal.id);
    if (targets.length === 0) return;

    let predictChance = 0.45;
    if (diff === 'EASY') {
      predictChance = session.round === 1 ? 0.55 : 0.7;
    } else if (diff === 'NORMAL') {
      predictChance = session.round === 1 ? 0.2 : living.length <= 5 ? 0.65 : 0.35;
    } else {
      const maxSus = Math.max(...targets.map((t) => mem.suspicion[t.id] ?? 1));
      predictChance = maxSus >= 3.2 || living.length <= 4 ? 0.75 : session.round >= 3 ? 0.45 : 0.15;
    }
    const wants = crypto.randomInt(0, 100) < Math.round(predictChance * 100);
    session.pendingNightActions.peramalWantsPredict = wants;
    if (wants) {
      const chosen =
        diff === 'EASY'
          ? pickRandom(targets)
          : weightedPick(targets, (p) => {
              if (mem.savedBeforeIds.has(p.id)) return 0.1;
              return Math.pow(mem.suspicion[p.id] ?? 1, diff === 'HARD' ? 2 : 1.2);
            });
      session.pendingNightActions.peramalTargetId = chosen.id;
    }
  }
}

// Advances the sequential night turn tracker ONE step at a time:
// - If current role is IN_PROGRESS and NOT owned by living human: run BOT action & mark COMPLETED
// - If current role is already COMPLETED and more roles remain: move to next role & mark IN_PROGRESS
// - If all 4 roles are COMPLETED: resolve night into MORNING_REPORT (or FINISHED)
export function advanceNightTurnStep(session: GameSession): void {
  if (session.phase !== 'NIGHT_ACTION') return;

  const activeRole = getCurrentNightRole(session);

  // If all 4 steps are done, resolve morning!
  if (!activeRole) {
    session.nightTransitionMessage = null;
    resolveNightPhase(session);
    return;
  }

  const status = session.nightTurnStatuses[activeRole];

  // Auto-skip if this night role is already dead (DAH MATI) — NEVER wait for a dead player!
  if (!session.aliveRolesAtNightStart.has(activeRole)) {
    session.nightTurnStatuses[activeRole] = 'SKIPPED';
    session.nightTransitionMessage = `${NIGHT_TURN_META[activeRole].displayLabel} — DAH MATI (SKIPPED)`;
    // Advance immediately to next living role or Morning
    let nextIdx = session.nightStepIndex + 1;
    while (nextIdx < NIGHT_SEQUENCE.length && !session.aliveRolesAtNightStart.has(NIGHT_SEQUENCE[nextIdx])) {
      session.nightTurnStatuses[NIGHT_SEQUENCE[nextIdx]] = 'SKIPPED';
      nextIdx += 1;
    }
    if (nextIdx >= NIGHT_SEQUENCE.length) {
      session.nightStepIndex = NIGHT_SEQUENCE.length;
      session.nightTransitionMessage = 'MORNING — STARTING';
      resolveNightPhase(session);
      return;
    }
    session.nightStepIndex = nextIdx;
    const nextRole = NIGHT_SEQUENCE[nextIdx];
    session.nightTurnStatuses[nextRole] = 'IN_PROGRESS';
    session.nightTransitionMessage = `Giliran ${NIGHT_TURN_META[nextRole].displayLabel} (${NIGHT_TURN_META[nextRole].malayName}) bermula...`;
    return;
  }

  // If still waiting for living human's decision on their own active role, do not auto-skip
  if (status === 'IN_PROGRESS' && isHumanActiveForRole(session, activeRole)) {
    return;
  }

  if (status !== 'COMPLETED' && status !== 'SKIPPED') {
    computeSingleBotNightAction(session, activeRole);
    session.nightTurnStatuses[activeRole] = 'COMPLETED';
    session.nightTransitionMessage = `${NIGHT_TURN_META[activeRole].displayLabel} selesai bertindak.`;
    addHostMessage(
      session,
      'HOST',
      'HOST',
      NIGHT_TURN_META[activeRole].completedNote,
      'neutral',
    );
    return;
  }

  // Current step IS completed or skipped -> jump straight to next LIVING role (marking dead roles SKIPPED)
  let nextIdx = session.nightStepIndex + 1;
  while (nextIdx < NIGHT_SEQUENCE.length) {
    const candidate = NIGHT_SEQUENCE[nextIdx];
    if (!session.aliveRolesAtNightStart.has(candidate)) {
      session.nightTurnStatuses[candidate] = 'SKIPPED';
      nextIdx += 1;
      continue;
    }
    session.nightStepIndex = nextIdx;
    session.nightTurnStatuses[candidate] = 'IN_PROGRESS';
    session.nightTransitionMessage = `Giliran ${NIGHT_TURN_META[candidate].displayLabel} (${NIGHT_TURN_META[candidate].malayName}) bermula...`;
    return;
  }

  // All remaining roles are completed or skipped -> resolve night into Morning Phase
  session.nightStepIndex = NIGHT_SEQUENCE.length;
  session.nightTransitionMessage = 'MORNING — STARTING';
  resolveNightPhase(session);
}

function finalizeGame(
  session: GameSession,
  winner: WinnerOutcome,
  reason: string,
): void {
  session.phase = 'FINISHED';
  session.winner = winner;
  session.winnerReason = reason;
  session.nightTransitionMessage = null;

  const human = getHuman(session);
  const userWon =
    (winner === 'GOOD' && human.team === 'GOOD') ||
    (winner === 'EVIL' && human.team === 'EVIL') ||
    (winner === 'JOKER' && human.team === 'NEUTRAL');

  let winnerTitle = 'GOOD TEAM MENANG';
  let resultMessage = '';
  if (winner === 'GOOD') {
    winnerTitle = 'GOOD TEAM MENANG';
    resultMessage = userWon
      ? 'Tahniah! Ketajaman pemerhatian anda berjaya menumpaskan Pembunuh dan menyelamatkan kampung.'
      : 'Jangan berputus asa. Setiap malam adalah pengajaran — cuba strategi baharu pada pusingan seterusnya.';
  } else if (winner === 'EVIL') {
    winnerTitle = 'EVIL TEAM MENANG';
    resultMessage = userWon
      ? 'Kemenangan bayangan! Anda berjaya mengelirukan seluruh kampung sehingga kegelapan menguasai malam.'
      : 'Kegelapan menewaskan kampung kali ini. Perhatikan corak undian BOT dengan lebih teliti pada perlawanan akan datang.';
  } else {
    winnerTitle = 'JOKER MENANG';
    resultMessage = userWon
      ? 'Muslihat yang sempurna! Anda berjaya memperdaya semua pihak dan meraih kemenangan tunggal.'
      : 'Semua pasukan terpedaya oleh Joker! Berhati-hati dengan pemain yang kelihatan sengaja mengundang syak.';
  }

  addHostMessage(session, 'HOST', 'SYSTEM', `${winnerTitle}. ${reason}`, 'gold');

  if (!session.recorded) {
    session.recorded = true;
    const saved = recordGameOutcome(session.ownerUserId, {
      gameId: session.id,
      won: userWon,
      winningTeam: winner,
    });
    if (saved) {
      session.cachedResult = {
        winner,
        winnerTitle,
        reason,
        userWon,
        starsEarned: saved.starsEarned,
        message: resultMessage,
        newlyUnlockedAchievements: saved.newlyUnlocked,
        updatedProfile: toPublicProfile(saved.user),
      };
    }
  }
}

function generateBotMorningDialogue(session: GameSession, hadElimination: boolean): void {
  const livingBots = getLiving(session).filter((p) => !p.isHuman);
  if (livingBots.length === 0) return;

  const lineCount = Math.min(livingBots.length, session.difficulty === 'HARD' ? 3 : 2);
  const speakers = secureShuffle(livingBots).slice(0, lineCount);
  const livingAll = getLiving(session);

  for (const bot of speakers) {
    const others = livingAll.filter((p) => p.id !== bot.id);
    if (others.length === 0) continue;

    const suspect =
      session.difficulty === 'EASY'
        ? pickRandom(others)
        : weightedPick(others, (p) => session.botMemory.suspicion[p.id] ?? 1);

    let line: string;
    if (bot.role === 'JOKER' && crypto.randomInt(0, 100) < 60) {
      line = pickRandom([
        'Kenapa semua orang memandang saya? Cuba fikir betul-betul sebelum membuat keputusan.',
        'Malam tadi sangat senyap... atau mungkin saya yang perlu disiasat dahulu?',
        'Jangan percaya kata sesiapa di sini — termasuk saya.',
      ]);
    } else if (bot.role === 'PEMBUNUH' && crypto.randomInt(0, 100) < 55) {
      const deflectTargets = others.filter((o) => o.id !== bot.id);
      const target = deflectTargets.length > 0 ? pickRandom(deflectTargets) : suspect;
      line = pickRandom([
        `Saya perhatikan gerak-geri ${target.name} agak mencurigakan sejak semalam.`,
        `Kalau kita salah langkah, kampung akan tumbang. Apa kata kita pantau ${target.name}?`,
        'Tiada bukti kukuh lagi, tapi jangan mudah terpedaya dengan lakonan tenang.',
      ]);
    } else if (!hadElimination) {
      line = pickRandom([
        'Syukur tiada siapa gugur malam ini. Doktor mungkin berjaya membaca pergerakan Pembunuh.',
        `Malam tadi selamat, namun ${suspect.name} kelihatan agak berbeza pagi ini.`,
        'Kita masih punya peluang. Perhatikan siapa yang terlalu senyap.',
      ]);
    } else {
      line = pickRandom([
        `Kehilangan ini mengejutkan. Saya mula mengesyaki ${suspect.name}.`,
        `Siapa yang paling tenang selepas kejadian semalam? Fikiran saya terarah kepada ${suspect.name}.`,
        'Kita mesti bertenang dan membaca corak tindakan setiap pemain dengan teliti.',
      ]);
    }

    addHostMessage(session, bot.name, 'BOT', line, 'neutral');
  }
}

export function resolveNightPhase(session: GameSession): void {
  if (session.phase === 'FINISHED') return;

  const actions = session.pendingNightActions;
  const aliveStart = session.aliveRolesAtNightStart;

  const pembunuh = aliveStart.has('PEMBUNUH')
    ? session.players.find((p) => p.role === 'PEMBUNUH') ?? null
    : null;
  const doktor = aliveStart.has('DOKTOR')
    ? session.players.find((p) => p.role === 'DOKTOR') ?? null
    : null;
  const detektif = aliveStart.has('DETEKTIF')
    ? session.players.find((p) => p.role === 'DETEKTIF') ?? null
    : null;
  const peramal = aliveStart.has('PERAMAL')
    ? session.players.find((p) => p.role === 'PERAMAL') ?? null
    : null;

  const summary: string[] = [];
  const reports: MorningRoleReportItem[] = [];
  let eliminatedCount = 0;

  addHostMessage(
    session,
    'HOST',
    'HOST',
    `Pagi ${session.round} telah tiba. Berikut ialah laporan lengkap semua tindakan role malam tadi.`,
    'gold',
  );

  // 1. PEMBUNUH REPORT
  const attackTarget = pembunuh ? getById(session, actions.pembunuhTargetId) : null;
  const saveTarget = doktor ? getById(session, actions.doktorTargetId) : null;
  const attackWasSaved = Boolean(attackTarget && saveTarget && saveTarget.id === attackTarget.id);

  if (!pembunuh) {
    const text = 'Pembunuh tidak bertindak malam ini kerana telah tersingkir.';
    reports.push({
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Pembunuh',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'Tersingkir',
      summaryText: text,
    });
    summary.push(text);
  } else if (attackTarget && attackTarget.alive) {
    if (attackWasSaved) {
      const text = `Pembunuh telah memilih ${attackTarget.name} sebagai mangsa, tetapi serangan berjaya dihalang oleh Doktor.`;
      reports.push({
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Pembunuh',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: 'Dihalang Doktor',
        summaryText: text,
      });
      summary.push(text);
      session.botMemory.savedBeforeIds.add(attackTarget.id);
      adjustSuspicion(session, attackTarget.id, -1.6);
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else {
      attackTarget.alive = false;
      attackTarget.eliminatedAtRound = session.round;
      attackTarget.eliminatedReason = 'Diserang pada waktu malam';
      eliminatedCount += 1;
      const text = `Pembunuh telah memilih ${attackTarget.name} sebagai mangsa. ${attackTarget.name} telah tersingkir.`;
      reports.push({
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Pembunuh',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: 'Menyerang',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'danger');
      if (attackTarget.role === 'JOKER') {
        session.myNightActionLog.push(`Malam ${session.round}: ${attackTarget.name} tersingkir akibat serangan.`);
      }
    }
  } else {
    const text = 'Pembunuh tidak melakukan sebarang tindakan malam ini.';
    reports.push({
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Pembunuh',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: 'Tiada Tindakan',
      summaryText: text,
    });
    summary.push(text);
  }

  // 2. DOKTOR REPORT
  if (!doktor) {
    const text = 'Doktor tidak bertindak malam ini kerana telah tersingkir.';
    reports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doktor',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'Tersingkir',
      summaryText: text,
    });
    summary.push(text);
  } else if (saveTarget) {
    if (attackWasSaved) {
      const text = `Doktor telah memilih ${saveTarget.name} untuk diselamatkan — penyelamatan berjaya!`;
      reports.push({
        role: 'DOKTOR',
        displayLabel: 'DOCTOR',
        malayName: 'Doktor',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: 'Berjaya Selamatkan',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else {
      const text = `Doktor telah memilih ${saveTarget.name} untuk dilindungi malam ini.`;
      reports.push({
        role: 'DOKTOR',
        displayLabel: 'DOCTOR',
        malayName: 'Doktor',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: 'Melindungi',
        summaryText: text,
      });
      summary.push(text);
    }
  } else {
    const text = 'Doktor tidak menyelamatkan sesiapa malam ini.';
    reports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doktor',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: 'Tiada Tindakan',
      summaryText: text,
    });
    summary.push(text);
  }

  // 3. DETEKTIF REPORT
  const shootTarget = detektif ? getById(session, actions.detektifTargetId) : null;
  let pendingWin: { winner: WinnerOutcome; reason: string } | null = null;

  if (!detektif) {
    const text = 'Detektif tidak bertindak malam ini kerana telah tersingkir.';
    reports.push({
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detektif',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'Tersingkir',
      summaryText: text,
    });
    summary.push(text);
  } else if (shootTarget && shootTarget.id !== detektif.id) {
    if (shootTarget.role === 'PEMBUNUH') {
      shootTarget.alive = false;
      shootTarget.eliminatedAtRound = session.round;
      shootTarget.eliminatedReason = 'Ditembak oleh Detektif';
      const text = `Detektif telah memilih ${shootTarget.name} untuk ditembak — tembakan tepat mengenai Pembunuh!`;
      reports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detektif',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: 'Tepat Sasaran',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
      pendingWin = {
        winner: 'GOOD',
        reason: `Detektif berjaya menembak Pembunuh (${shootTarget.name}) pada malam ${session.round}.`,
      };
    } else if (shootTarget.role === 'JOKER') {
      shootTarget.alive = false;
      shootTarget.eliminatedAtRound = session.round;
      shootTarget.eliminatedReason = 'Ditembak oleh Detektif';
      const text = `Detektif telah memilih ${shootTarget.name} untuk ditembak — malangnya sasaran itu ialah Joker!`;
      reports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detektif',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: 'Menembak Joker',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'violet');
      pendingWin = {
        winner: 'JOKER',
        reason: `Detektif telah menembak Joker (${shootTarget.name}) pada malam ${session.round}.`,
      };
    } else {
      const alreadyDown = !shootTarget.alive;
      if (shootTarget.alive) {
        shootTarget.alive = false;
        shootTarget.eliminatedAtRound = session.round;
        shootTarget.eliminatedReason = 'Ditembak oleh Detektif';
        eliminatedCount += 1;
      }
      const text = alreadyDown
        ? `Detektif telah memilih ${shootTarget.name} untuk ditembak malam tadi.`
        : `Detektif telah memilih ${shootTarget.name} untuk ditembak. ${shootTarget.name} telah tersingkir.`;
      reports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detektif',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: 'Menembak',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'danger');
    }
  } else {
    const text = 'Detektif tidak membuat sebarang pilihan tembakan malam ini.';
    reports.push({
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detektif',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: 'Tiada Tindakan',
      summaryText: text,
    });
    summary.push(text);
  }

  // 4. PERAMAL REPORT (always reported even when skipped or eliminated!)
  if (!peramal) {
    const text = 'Peramal tidak bertindak malam ini kerana telah tersingkir.';
    reports.push({
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Peramal',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: 'Tersingkir',
      summaryText: text,
    });
    summary.push(text);
  } else if (actions.peramalWantsPredict && actions.peramalTargetId) {
    const guessed = getById(session, actions.peramalTargetId);
    if (guessed && guessed.role === 'PEMBUNUH') {
      if (!pendingWin) {
        guessed.alive = false;
        guessed.eliminatedAtRound = session.round;
        guessed.eliminatedReason = 'Didedahkan oleh Peramal';
        pendingWin = {
          winner: 'GOOD',
          reason: `Peramal berjaya meneka Pembunuh (${guessed.name}) dengan tepat pada malam ${session.round}.`,
        };
      }
      const text = `Peramal telah membuat ramalan ke atas ${guessed.name} — ramalan BERJAYA membongkar Pembunuh!`;
      reports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Peramal',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: 'Ramalan Berjaya',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else if (guessed) {
      if (!pendingWin && peramal.alive) {
        peramal.alive = false;
        peramal.eliminatedAtRound = session.round;
        peramal.eliminatedReason = 'Tersingkir kerana ramalan salah';
        eliminatedCount += 1;
      }
      const text = `Peramal telah membuat ramalan ke atas ${guessed.name} — ramalan GAGAL dan Peramal telah tersingkir.`;
      reports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Peramal',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: 'Ramalan Gagal',
        summaryText: text,
      });
      summary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'violet');
    } else {
      const text = 'Peramal tidak membuat sebarang ramalan malam ini.';
      reports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Peramal',
        acted: false,
        eliminatedBefore: false,
        outcomeKind: 'NO_ACTION',
        statusLabel: 'Tiada Tindakan',
        summaryText: text,
      });
      summary.push(text);
    }
  } else {
    const text = 'Peramal memilih untuk tidak membuat ramalan malam ini.';
    reports.push({
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Peramal',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'SKIPPED',
      statusLabel: 'Tidak Meramal',
      summaryText: text,
    });
    summary.push(text);
    addHostMessage(session, 'HOST', 'HOST', text, 'neutral');
  }

  // Always save the FULL 4-role report even if the game ends this night!
  session.lastMorningRoleReports = reports;

  if (pendingWin) {
    session.lastMorningSummary = summary;
    finalizeGame(session, pendingWin.winner, pendingWin.reason);
    return;
  }

  if (eliminatedCount === 0) {
    const noneLine = 'Tiada pemain tersingkir malam ini.';
    summary.push(noneLine);
    addHostMessage(session, 'HOST', 'HOST', noneLine, 'gold');
  }

  session.lastMorningSummary = summary;

  for (const p of getLiving(session)) {
    adjustSuspicion(session, p.id, crypto.randomInt(-2, 6) / 10);
  }

  if (!isPembunuhAlive(session)) {
    finalizeGame(session, 'GOOD', 'Pembunuh telah berjaya disingkirkan dari kampung.');
    return;
  }

  const aliveCount = getLiving(session).length;
  if (aliveCount <= 3 && isPembunuhAlive(session)) {
    const pName = session.players.find((p) => p.role === 'PEMBUNUH')?.name ?? 'Pembunuh';
    finalizeGame(
      session,
      'EVIL',
      `Hanya tinggal ${aliveCount} pemain yang masih hidup termasuk Pembunuh (${pName}).`,
    );
    return;
  }

  session.phase = 'MORNING_REPORT';
  session.nightTransitionMessage = null;

  const detAlive = isDetektifAlive(session);
  if (detAlive) {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      'Detektif masih hidup pagi ini — tiada undian dijalankan. Kampung bersiap menghadapi malam seterusnya.',
      'neutral',
    );
  } else {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      'Detektif telah tiada! Semua pemain yang masih hidup wajib membuat keputusan melalui undian pagi ini.',
      'gold',
    );
  }

  generateBotMorningDialogue(session, eliminatedCount > 0);
}

// Human confirms their choice for ONLY the currently active sequential role turn
export function submitHumanNightAction(
  session: GameSession,
  action: { skip?: boolean; targetId?: string | null },
): { ok: boolean; error?: string } {
  if (session.phase !== 'NIGHT_ACTION') {
    return { ok: false, error: 'Sekarang bukan fasa tindakan malam.' };
  }

  const activeRole = getCurrentNightRole(session);
  if (!activeRole || !isHumanActiveForRole(session, activeRole)) {
    // Not human's active turn -> safely advance current BOT/inactive step
    advanceNightTurnStep(session);
    return { ok: true };
  }

  const human = getHuman(session);

  if (human.role === 'PERAMAL') {
    if (action.skip) {
      session.pendingNightActions.peramalWantsPredict = false;
      session.pendingNightActions.peramalTargetId = null;
      session.myNightActionLog.push(`Malam ${session.round}: Anda memilih untuk tidak meramal malam ini.`);
    } else {
      const target = getById(session, action.targetId ?? null);
      if (!target || !target.alive || target.id === human.id) {
        return { ok: false, error: 'Sila pilih seorang pemain hidup lain untuk diramal.' };
      }
      session.pendingNightActions.peramalWantsPredict = true;
      session.pendingNightActions.peramalTargetId = target.id;
      session.myNightActionLog.push(`Malam ${session.round}: Anda meramal ${target.name} sebagai Pembunuh.`);
    }
  } else {
    const target = getById(session, action.targetId ?? null);
    if (!target || !target.alive) {
      return { ok: false, error: 'Sasaran tidak sah atau sudah tersingkir.' };
    }
    if (human.role === 'PEMBUNUH') {
      if (target.id === human.id) {
        return { ok: false, error: 'Pembunuh tidak boleh menyerang diri sendiri.' };
      }
      session.pendingNightActions.pembunuhTargetId = target.id;
      session.myNightActionLog.push(`Malam ${session.round}: Anda memilih untuk menyerang ${target.name}.`);
    } else if (human.role === 'DOKTOR') {
      session.pendingNightActions.doktorTargetId = target.id;
      session.myNightActionLog.push(`Malam ${session.round}: Anda memilih untuk menyelamatkan ${target.name}.`);
    } else if (human.role === 'DETEKTIF') {
      if (target.id === human.id) {
        return { ok: false, error: 'Detektif tidak boleh menembak diri sendiri.' };
      }
      session.pendingNightActions.detektifTargetId = target.id;
      session.myNightActionLog.push(`Malam ${session.round}: Anda memilih untuk menembak ${target.name}.`);
    }
  }

  // Mark THIS role as COMPLETED so the UI displays the green checkmark before moving on!
  session.humanNightActionDone = true;
  session.nightTurnStatuses[activeRole] = 'COMPLETED';
  session.nightTransitionMessage = `${NIGHT_TURN_META[activeRole].displayLabel} selesai bertindak.`;
  addHostMessage(
    session,
    'HOST',
    'HOST',
    activeRole === 'PERAMAL' && action.skip
      ? 'Peramal memilih untuk tidak membuat ramalan malam ini.'
      : NIGHT_TURN_META[activeRole].completedNote,
    'neutral',
  );
  return { ok: true };
}

export function advanceFromMorning(session: GameSession): void {
  if (session.phase !== 'MORNING_REPORT') return;

  if (isDetektifAlive(session)) {
    startNightPhase(session);
    return;
  }

  session.phase = 'VOTING';
  session.votes = {};
  session.lastVoteTally = [];
  session.voteOutcomeText = null;
  session.lastVoteEliminatedId = null;

  const human = getHuman(session);
  if (human.alive) {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      'Sesi undian bermula. Setiap pemain hidup mempunyai satu undi. Pilih seorang pemain yang paling mencurigakan.',
      'gold',
    );
  } else {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      'Sesi undian bermula. Anda berada dalam mod penonton — lihat bagaimana pemain hidup membuat pilihan.',
      'neutral',
    );
  }
}

function collectBotVotesAndResolve(session: GameSession): void {
  const living = getLiving(session);
  const diff = session.difficulty;
  const mem = session.botMemory;

  for (const bot of living) {
    if (bot.isHuman) continue;
    if (session.votes[bot.id]) continue;

    const candidates = living.filter((p) => p.id !== bot.id);
    if (candidates.length === 0) continue;

    let chosen: InternalPlayer;
    if (bot.role === 'PEMBUNUH') {
      chosen =
        diff === 'EASY'
          ? pickRandom(candidates)
          : weightedPick(candidates, (p) => {
              const sus = mem.suspicion[p.id] ?? 1;
              return diff === 'HARD' ? sus * 1.15 : 1 + sus * 0.5;
            });
    } else if (bot.role === 'JOKER') {
      chosen = pickRandom(candidates);
    } else if (diff === 'EASY') {
      chosen = pickRandom(candidates);
    } else if (diff === 'NORMAL') {
      chosen = weightedPick(candidates, (p) => {
        const savedShield = mem.savedBeforeIds.has(p.id) ? 0.35 : 1.0;
        return (mem.suspicion[p.id] ?? 1) * savedShield;
      });
    } else {
      chosen = weightedPick(candidates, (p) => {
        if (mem.savedBeforeIds.has(p.id)) return 0.15;
        return Math.pow(mem.suspicion[p.id] ?? 1, 2.2);
      });
    }
    session.votes[bot.id] = chosen.id;
  }

  const tallyMap = new Map<string, { targetId: string; targetName: string; voters: string[] }>();
  for (const p of living) {
    tallyMap.set(p.id, { targetId: p.id, targetName: p.name, voters: [] });
  }

  for (const [voterId, targetId] of Object.entries(session.votes)) {
    const voter = getById(session, voterId);
    const entry = tallyMap.get(targetId);
    if (voter && entry) {
      entry.voters.push(voter.name);
      adjustSuspicion(session, targetId, 0.35);
    }
  }

  const tallyList: VoteTallyItem[] = Array.from(tallyMap.values())
    .map((item) => ({
      targetId: item.targetId,
      targetName: item.targetName,
      count: item.voters.length,
      voters: item.voters,
    }))
    .sort((a, b) => b.count - a.count || a.targetName.localeCompare(b.targetName));

  session.lastVoteTally = tallyList;

  const highest = tallyList[0]?.count ?? 0;
  const topTargets = tallyList.filter((t) => t.count === highest && highest > 0);

  if (topTargets.length !== 1) {
    session.voteOutcomeText = 'Undian seri! Proses pengundian dibatalkan dan tiada pemain tersingkir.';
    session.lastVoteEliminatedId = null;
    session.phase = 'VOTE_RESULT';
    addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'neutral');
    return;
  }

  const eliminated = getById(session, topTargets[0].targetId);
  if (!eliminated) {
    session.phase = 'VOTE_RESULT';
    return;
  }

  eliminated.alive = false;
  eliminated.eliminatedAtRound = session.round;
  eliminated.eliminatedReason = 'Tersingkir melalui undian pagi';
  session.lastVoteEliminatedId = eliminated.id;

  if (eliminated.role === 'JOKER') {
    session.voteOutcomeText = `${eliminated.name} mendapat undian tertinggi (${highest} undi).`;
    addHostMessage(
      session,
      'HOST',
      'HOST',
      `${eliminated.name} disingkirkan melalui undian... dan ternyata dia ialah Joker!`,
      'violet',
    );
    finalizeGame(
      session,
      'JOKER',
      `Joker (${eliminated.name}) memperoleh undian tertinggi (${highest} undi) dan menang secara individu.`,
    );
    return;
  }

  if (eliminated.role === 'PEMBUNUH') {
    session.voteOutcomeText = `${eliminated.name} mendapat undian tertinggi (${highest} undi) dan telah disingkirkan.`;
    addHostMessage(
      session,
      'HOST',
      'HOST',
      `Undian kampung tepat! ${eliminated.name} yang tersingkir ialah Pembunuh!`,
      'gold',
    );
    finalizeGame(
      session,
      'GOOD',
      `Kampung berjaya mengundi keluar Pembunuh (${eliminated.name}).`,
    );
    return;
  }

  session.voteOutcomeText = `${eliminated.name} mendapat undian tertinggi (${highest} undi) dan telah tersingkir.`;
  addHostMessage(
    session,
    'HOST',
    'HOST',
    `${eliminated.name} telah tersingkir melalui undian (${highest} undi). Peranan sebenarnya kekal rahsia.`,
    'danger',
  );

  const aliveCount = getLiving(session).length;
  if (aliveCount <= 3 && isPembunuhAlive(session)) {
    const pName = session.players.find((p) => p.role === 'PEMBUNUH')?.name ?? 'Pembunuh';
    finalizeGame(
      session,
      'EVIL',
      `Selepas undian, hanya tinggal ${aliveCount} pemain hidup termasuk Pembunuh (${pName}).`,
    );
    return;
  }

  session.phase = 'VOTE_RESULT';
}

export function submitHumanVote(
  session: GameSession,
  targetId: string | null,
): { ok: boolean; error?: string } {
  if (session.phase !== 'VOTING') {
    return { ok: false, error: 'Sekarang bukan fasa undian.' };
  }

  const human = getHuman(session);
  if (human.alive) {
    const target = getById(session, targetId);
    if (!target || !target.alive || target.id === human.id) {
      return { ok: false, error: 'Sila pilih seorang pemain hidup lain untuk diundi.' };
    }
    session.votes[human.id] = target.id;
  }

  collectBotVotesAndResolve(session);
  return { ok: true };
}

export function advanceFromVoteResult(session: GameSession): void {
  if (session.phase !== 'VOTE_RESULT') return;
  startNightPhase(session);
}

function buildNightPrompt(session: GameSession): NightActionPrompt | null {
  if (session.phase !== 'NIGHT_ACTION') return null;
  const activeRole = getCurrentNightRole(session);
  if (!activeRole) return null;
  if (session.nightTurnStatuses[activeRole] !== 'IN_PROGRESS') return null;
  if (!isHumanActiveForRole(session, activeRole)) return null;

  const human = getHuman(session);
  const living = getLiving(session);

  if (activeRole === 'PEMBUNUH') {
    return {
      active: true,
      role: 'PEMBUNUH',
      title: 'Giliran Killer (Pembunuh)',
      instruction: 'Pilih seorang pemain yang masih hidup untuk diserang malam ini.',
      canSkip: false,
      validTargets: living.filter((p) => p.id !== human.id).map((p) => ({ id: p.id, name: p.name })),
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
      instruction: 'Pilih seorang suspek untuk ditembak. Jika tepat mengenai Pembunuh, Good Team terus menang.',
      canSkip: false,
      validTargets: living.filter((p) => p.id !== human.id).map((p) => ({ id: p.id, name: p.name })),
    };
  }
  return {
    active: true,
    role: 'PERAMAL',
    title: 'Giliran Seer (Peramal)',
    instruction: 'Adakah anda ingin membuat ramalan malam ini? Jika tepat mengenai Pembunuh, Good Team menang; jika salah, anda tersingkir.',
    canSkip: true,
    requiresConfirmToggle: true,
    validTargets: living.filter((p) => p.id !== human.id).map((p) => ({ id: p.id, name: p.name })),
  };
}

function buildNightTurns(session: GameSession): NightTurnItem[] {
  const human = getHuman(session);
  const activeRole = getCurrentNightRole(session);
  return NIGHT_SEQUENCE.map((role) => {
    const meta = NIGHT_TURN_META[role];
    const isDead = !session.aliveRolesAtNightStart.has(role);
    const status: NightTurnStatus = isDead ? 'SKIPPED' : session.nightTurnStatuses[role];
    const isMyTurn =
      session.phase === 'NIGHT_ACTION' &&
      !isDead &&
      activeRole === role &&
      status === 'IN_PROGRESS' &&
      human.alive &&
      human.role === role;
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
      instruction: isDead ? `${meta.malayName} telah mati — giliran dilangkau secara automatik.` : meta.hostInstruction,
      isMyTurn,
      wasCompletedAtRound: status === 'COMPLETED' ? session.round : null,
    };
  });
}

// Strict Secret-Role Projection — NEVER leak other players' roles before FINISHED!
export function projectClientGameState(session: GameSession): ClientGameState {
  // Defensive guarantee
  if (!session.rolesVerified) {
    validateAndRepairRoles(session);
  }

  const human = getHuman(session);
  const finished = session.phase === 'FINISHED';
  const activeRole = getCurrentNightRole(session);
  const nightPrompt = buildNightPrompt(session);
  const nightStepAwaitingHuman = Boolean(nightPrompt);
  const nightAllTurnsDone =
    session.phase === 'NIGHT_ACTION' &&
    NIGHT_SEQUENCE.every(
      (r) => session.nightTurnStatuses[r] === 'COMPLETED' || session.nightTurnStatuses[r] === 'SKIPPED',
    );

  const nightStepReadyToAdvance =
    session.phase === 'NIGHT_ACTION' && !nightStepAwaitingHuman;

  const players: PublicPlayerView[] = session.players.map((p) => {
    const view: PublicPlayerView = {
      id: p.id,
      name: p.name,
      isHuman: p.isHuman,
      alive: p.alive,
      avatarIndex: p.avatarIndex,
      selectedAvatarId: p.isHuman ? p.selectedAvatarId : undefined,
      eliminatedAtRound: p.eliminatedAtRound,
      eliminatedReason: p.eliminatedReason,
    };
    if (finished || p.isHuman) {
      view.role = p.role;
      view.team = p.team;
    }
    return view;
  });

  const detAlive = isDetektifAlive(session);

  return {
    id: session.id,
    difficulty: session.difficulty,
    totalPlayers: session.totalPlayers,
    rolesVerified: session.rolesVerified,
    round: session.round,
    phase: session.phase,
    isNight:
      session.phase === 'ROLE_REVEAL' ||
      session.phase === 'NIGHT_ACTION' ||
      session.phase === 'NIGHT_RESOLVING',
    detektifAlive: detAlive,
    votingRequired: !detAlive && session.phase !== 'FINISHED',
    myPlayerId: human.id,
    myRole: human.role,
    myTeam: human.team,
    myAlive: human.alive,
    myNightActionLog: session.myNightActionLog.slice(-10),
    myPowerUpClues: session.myPowerUpClues.slice(-10),
    canUsePowerUpsNow:
      session.phase === 'NIGHT_ACTION' &&
      nightStepAwaitingHuman &&
      human.alive &&
      NIGHT_SEQUENCE.includes(human.role as NightSequenceRole),
    players,
    hostMessages: session.hostMessages,
    lastMorningSummary: session.lastMorningSummary,
    lastMorningRoleReports: session.lastMorningRoleReports,
    nightTurns: buildNightTurns(session),
    activeNightRole: activeRole,
    nightStepAwaitingHuman,
    nightStepReadyToAdvance,
    nightAllTurnsDone,
    nightTransitionMessage: session.nightTransitionMessage,
    nightPrompt,
    canVote: session.phase === 'VOTING' && human.alive,
    hasVotedThisRound: Boolean(session.votes[human.id]),
    myVoteTargetId: session.votes[human.id] ?? null,
    voteTally: session.lastVoteTally,
    voteOutcomeText: session.voteOutcomeText,
    lastVoteEliminatedId: session.lastVoteEliminatedId,
    result: finished ? session.cachedResult : null,
    createdAt: session.createdAt,
  };
}

// --- IN-GAME POWER-UPS (DIRECTION ARROW & WORD CLUE) ---
function resolveMysteryClueTarget(session: GameSession, human: InternalPlayer): InternalPlayer | null {
  const livingOthers = session.players.filter((p) => p.alive && p.id !== human.id);
  if (livingOthers.length === 0) return null;
  if (human.role === 'PEMBUNUH') {
    return (
      livingOthers.find((p) => p.role === 'DETEKTIF') ??
      livingOthers.find((p) => p.role === 'PERAMAL') ??
      livingOthers.find((p) => p.role === 'DOKTOR') ??
      livingOthers[0]
    );
  }
  return livingOthers.find((p) => p.role === 'PEMBUNUH') ?? livingOthers[0];
}

function computeCompassDirection(
  session: GameSession,
  human: InternalPlayer,
  target: InternalPlayer,
): (typeof COMPASS_DIRECTIONS_MY)[number] {
  const total = session.players.length;
  const hIdx = session.players.findIndex((p) => p.id === human.id);
  const tIdx = session.players.findIndex((p) => p.id === target.id);
  const hAngle = (hIdx / total) * Math.PI * 2;
  const tAngle = (tIdx / total) * Math.PI * 2;
  const dx = Math.sin(tAngle) - Math.sin(hAngle);
  const dy = Math.cos(tAngle) - Math.cos(hAngle);
  let deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  const sector = Math.round(deg / 45) % 8;
  return COMPASS_DIRECTIONS_MY[sector];
}

export function usePowerUpInGame(
  session: GameSession,
  powerUpId: PowerUpId,
):
  | { ok: true; clue: PowerUpClueItem; user: ReturnType<typeof toPublicProfile> }
  | { ok: false; status: number; error: string } {
  const human = getHuman(session);
  const activeRole = getCurrentNightRole(session);
  if (
    session.phase !== 'NIGHT_ACTION' ||
    !human.alive ||
    !activeRole ||
    !isHumanActiveForRole(session, activeRole)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Power-up hanya boleh digunakan semasa giliran malam aktif anda.',
    };
  }

  const mysteryTarget = resolveMysteryClueTarget(session, human);
  if (!mysteryTarget) {
    return { ok: false, status: 400, error: 'Tiada sasaran hidup yang sah untuk petunjuk.' };
  }

  if (powerUpId === 'directionArrow') {
    const direction = computeCompassDirection(session, human, mysteryTarget);
    const consumed = consumePowerUp(
      session.ownerUserId,
      'directionArrow',
      `Menggunakan Direction Arrow pada Malam ${session.round}.`,
    );
    if (!consumed.ok) return { ok: false, status: 400, error: consumed.error };

    const clue: PowerUpClueItem = {
      id: crypto.randomUUID(),
      type: 'directionArrow',
      round: session.round,
      direction,
      text: `Arah sasaran misteri dikesan menghala ke ${direction}.`,
      createdAt: nowTime(),
    };
    session.myPowerUpClues.push(clue);
    session.myNightActionLog.push(`Malam ${session.round} · Direction Arrow: Arah ${direction}`);
    return { ok: true, clue, user: toPublicProfile(consumed.user) };
  }

  // Word Clue: reveal ONE unique letter of mystery target name without repeating or showing full name
  const uniqueLetters = [
    ...new Set(
      mysteryTarget.name
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .split(''),
    ),
  ];
  const alreadyRevealed = new Set(session.revealedClueLetters[mysteryTarget.id] ?? []);
  const remaining = uniqueLetters.filter((ch) => !alreadyRevealed.has(ch));

  if (remaining.length === 0) {
    return {
      ok: false,
      status: 409,
      error: 'Tiada petunjuk tambahan tersedia — semua huruf unik telah didedahkan.',
    };
  }

  const letter = remaining[crypto.randomInt(0, remaining.length)];
  const consumed = consumePowerUp(
    session.ownerUserId,
    'wordClue',
    `Menggunakan ${POWER_UP_DEFS.wordClue.name} pada Malam ${session.round}.`,
  );
  if (!consumed.ok) return { ok: false, status: 400, error: consumed.error };

  alreadyRevealed.add(letter);
  session.revealedClueLetters[mysteryTarget.id] = [...alreadyRevealed];

  const clue: PowerUpClueItem = {
    id: crypto.randomUUID(),
    type: 'wordClue',
    round: session.round,
    letter,
    text: `TARGET MENGANDUNGI HURUF ${letter}`,
    createdAt: nowTime(),
  };
  session.myPowerUpClues.push(clue);
  session.myNightActionLog.push(`Malam ${session.round} · Word Clue: Huruf ${letter}`);
  return { ok: true, clue, user: toPublicProfile(consumed.user) };
}
