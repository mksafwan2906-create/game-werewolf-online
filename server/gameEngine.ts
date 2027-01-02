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
  type GameReportEvent,
  type GameReportSection,
  type GameSummaryResult,
  type HostMessage,
  type LanguageCode,
  type MorningRoleReportItem,
  type NightActionPrompt,
  type NightSequenceRole,
  type NightTurnItem,
  type NightTurnStatus,
  type PowerUpClueItem,
  type PublicPlayerView,
  type ReportEventKind,
  type RoleId,
  type TeamId,
  type VoteTallyItem,
  type WinnerOutcome,
} from '../src/shared/types.ts';
import { formatRoleReport, resolveLang, roleLabel, winnerLabel } from '../src/shared/i18n.ts';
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

export interface GameSession {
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
  reportArchive: GameReportSection[];
  reportEventKeys: Set<string>;
  nightFlagsRound: number;
  nightKillerDoctorResolved: boolean;
  nightDetectiveResolved: boolean;
  nightSeerResolved: boolean;
  nightPendingWin: { winner: WinnerOutcome; reasonMs: string; reasonEn: string } | null;
  nightPendingReports: MorningRoleReportItem[];
  nightPendingSummary: string[];
  nightEliminatedCount: number;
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
    reportArchive: [],
    reportEventKeys: new Set<string>(),
    nightFlagsRound: 1,
    nightKillerDoctorResolved: false,
    nightDetectiveResolved: false,
    nightSeerResolved: false,
    nightPendingWin: null,
    nightPendingReports: [],
    nightPendingSummary: [],
    nightEliminatedCount: 0,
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
  session.nightFlagsRound = session.round;
  session.nightKillerDoctorResolved = false;
  session.nightDetectiveResolved = false;
  session.nightSeerResolved = false;
  session.nightPendingWin = null;
  session.nightPendingReports = [];
  session.nightPendingSummary = [];
  session.nightEliminatedCount = 0;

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

function getSessionLang(session: GameSession): LanguageCode {
  const user = findUserById(session.ownerUserId);
  return resolveLang(user?.settings.language);
}

function isRoleCurrentlyAlive(session: GameSession, role: NightSequenceRole): boolean {
  return session.players.some((p) => p.role === role && p.alive);
}

function addArchiveEvent(
  session: GameSession,
  round: number,
  phaseType: 'NIGHT' | 'MORNING' | 'VOTING' | 'GAME_END',
  eventKey: string,
  kind: ReportEventKind,
  textMs: string,
  textEn: string,
  role?: RoleId,
): void {
  const phaseKey = phaseType === 'GAME_END' ? 'GAME_END' : `${phaseType}_${round}`;
  const dedupeKey = `${phaseKey}:${eventKey}`;
  if (session.reportEventKeys.has(dedupeKey)) return;
  session.reportEventKeys.add(dedupeKey);

  let section = session.reportArchive.find((s) => s.key === phaseKey);
  if (!section) {
    const titleMs =
      phaseType === 'NIGHT'
        ? `MALAM ${round}`
        : phaseType === 'MORNING'
        ? `PAGI ${round}`
        : phaseType === 'VOTING'
        ? `VOTING ${round}`
        : 'KEPUTUSAN AKHIR';
    const titleEn =
      phaseType === 'NIGHT'
        ? `NIGHT ${round}`
        : phaseType === 'MORNING'
        ? `MORNING ${round}`
        : phaseType === 'VOTING'
        ? `VOTING ${round}`
        : 'FINAL RESULT';
    section = { key: phaseKey, round, phaseType, titleMs, titleEn, events: [] };
    session.reportArchive.push(section);
  }

  const event: GameReportEvent = {
    id: crypto.randomUUID(),
    phaseKey,
    round,
    phaseType,
    role,
    kind,
    textMs,
    textEn,
  };
  section.events.push(event);
}

function ensureBasicNightFlagsForRound(session: GameSession): void {
  if (session.nightFlagsRound === session.round) return;
  session.nightFlagsRound = session.round;
  session.nightKillerDoctorResolved = false;
  session.nightDetectiveResolved = false;
  session.nightSeerResolved = false;
  session.nightPendingWin = null;
  session.nightPendingReports = [];
  session.nightPendingSummary = [];
  session.nightEliminatedCount = 0;
}

function resolveBasicKillerDoctorStep(session: GameSession): void {
  ensureBasicNightFlagsForRound(session);
  if (session.nightKillerDoctorResolved) return;
  session.nightKillerDoctorResolved = true;

  const lang = getSessionLang(session);
  const actions = session.pendingNightActions;
  const aliveStart = session.aliveRolesAtNightStart;
  const pembunuh = aliveStart.has('PEMBUNUH')
    ? session.players.find((p) => p.role === 'PEMBUNUH') ?? null
    : null;
  const doktor = aliveStart.has('DOKTOR')
    ? session.players.find((p) => p.role === 'DOKTOR') ?? null
    : null;

  const attackTarget = pembunuh ? getById(session, actions.pembunuhTargetId) : null;
  const saveTarget = doktor ? getById(session, actions.doktorTargetId) : null;
  let attackWasSaved = false;

  if (!pembunuh) {
    const ms = 'Killer tidak bertindak malam ini kerana telah tersingkir.';
    const en = 'Killer did not act tonight because Killer is already eliminated.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Killer',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
  } else if (attackTarget && attackTarget.alive) {
    const victimRole = roleLabel(attackTarget.role, lang);
    if (saveTarget && saveTarget.id === attackTarget.id) {
      attackWasSaved = true;
      const ms = `Killer menyerang ${victimRole}, tetapi Doctor berjaya menyelamatkan ${victimRole}.`;
      const en = `Killer attacked ${victimRole}, but Doctor saved ${victimRole}.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: lang === 'en' ? 'Saved by Doctor' : 'Diselamatkan Doctor',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      session.botMemory.savedBeforeIds.add(attackTarget.id);
      adjustSuspicion(session, attackTarget.id, -1.6);
      addArchiveEvent(session, session.round, 'NIGHT', 'killer_saved', 'SAVE', ms, en, 'PEMBUNUH');
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else {
      // Immediate death — dead roles cannot act later this night!
      attackTarget.alive = false;
      attackTarget.eliminatedAtRound = session.round;
      attackTarget.eliminatedReason = formatRoleReport(
        lang,
        'Dibunuh oleh Killer pada waktu malam',
        'Killed by Killer at night',
      );
      session.nightEliminatedCount += 1;
      const ms = `Killer telah membunuh ${victimRole}.`;
      const en = `Killer killed ${victimRole}.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Killed' : 'Membunuh',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'killer_kill', 'KILL', ms, en, 'PEMBUNUH');
      addHostMessage(session, 'HOST', 'HOST', text, 'danger');
    }
  } else {
    const ms = 'Killer tidak melakukan serangan malam ini.';
    const en = 'Killer did not attack anyone tonight.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Killer',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: lang === 'en' ? 'No Action' : 'Tiada Tindakan',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
  }

  // Doctor report (role-vs-role only)
  if (!doktor) {
    const ms = 'Doctor tidak bertindak malam ini kerana telah tersingkir.';
    const en = 'Doctor did not act tonight because Doctor is already eliminated.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
  } else if (saveTarget) {
    const savedRole = roleLabel(saveTarget.role, lang);
    if (attackWasSaved) {
      const ms = `Doctor telah menyelamatkan ${savedRole} daripada serangan Killer.`;
      const en = `Doctor saved ${savedRole} from Killer's attack.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'DOKTOR',
        displayLabel: 'DOCTOR',
        malayName: 'Doctor',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: lang === 'en' ? 'Saved Target' : 'Berjaya Selamatkan',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else {
      const ms = `Doctor telah melindungi ${savedRole} malam ini.`;
      const en = `Doctor protected ${savedRole} tonight.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'DOKTOR',
        displayLabel: 'DOCTOR',
        malayName: 'Doctor',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Protected' : 'Melindungi',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'doctor_protect', 'SAVE', ms, en, 'DOKTOR');
    }
  } else {
    const ms = 'Doctor tidak menyelamatkan sesiapa malam ini.';
    const en = 'Doctor did not protect anyone tonight.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: lang === 'en' ? 'No Action' : 'Tiada Tindakan',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
  }
}

function resolveBasicDetectiveStep(session: GameSession): void {
  if (session.nightDetectiveResolved) return;
  session.nightDetectiveResolved = true;

  const lang = getSessionLang(session);
  const detektif = session.players.find((p) => p.role === 'DETEKTIF') ?? null;
  const detAliveNow = Boolean(detektif && detektif.alive);
  const shootTarget = detektif ? getById(session, session.pendingNightActions.detektifTargetId) : null;

  if (!detektif || !detAliveNow) {
    session.nightTurnStatuses.DETEKTIF = 'SKIPPED';
    const ms = 'Detective tidak bertindak kerana telah tersingkir.';
    const en = 'Detective could not act because Detective was already eliminated.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detective',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
    return;
  }

  if (shootTarget && shootTarget.id !== detektif.id && shootTarget.alive) {
    const targetRole = roleLabel(shootTarget.role, lang);
    shootTarget.alive = false;
    shootTarget.eliminatedAtRound = session.round;
    shootTarget.eliminatedReason = formatRoleReport(
      lang,
      'Ditembak oleh Detective',
      'Shot by Detective',
    );
    session.nightEliminatedCount += 1;

    if (shootTarget.role === 'PEMBUNUH') {
      const ms = `Detective telah menembak Killer.`;
      const en = `Detective shot Killer.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: lang === 'en' ? 'Direct Hit' : 'Tepat Sasaran',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'detective_shot_killer', 'SHOT', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else if (shootTarget.role === 'JOKER') {
      const ms = `Detective telah menembak Joker — Joker menang secara individu!`;
      const en = `Detective shot Joker — Joker wins individually!`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: lang === 'en' ? 'Shot Joker' : 'Menembak Joker',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'detective_shot_joker', 'SHOT', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', text, 'violet');
      session.nightPendingWin = {
        winner: 'JOKER',
        reasonMs: `Detective telah menembak Joker pada Malam ${session.round}.`,
        reasonEn: `Detective shot Joker on Night ${session.round}.`,
      };
    } else {
      const ms = `Detective telah menembak ${targetRole}.`;
      const en = `Detective shot ${targetRole}.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Shot Target' : 'Menembak',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'detective_shot', 'SHOT', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', text, 'danger');
    }
  } else {
    const ms = 'Detective tidak melepaskan tembakan malam ini.';
    const en = 'Detective did not fire a shot tonight.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detective',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: lang === 'en' ? 'No Action' : 'Tiada Tindakan',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
  }
}

function resolveBasicSeerStep(session: GameSession): void {
  if (session.nightSeerResolved) return;
  session.nightSeerResolved = true;

  const lang = getSessionLang(session);
  const peramal = session.players.find((p) => p.role === 'PERAMAL') ?? null;
  const seerAliveNow = Boolean(peramal && peramal.alive);
  const actions = session.pendingNightActions;

  if (!peramal || !seerAliveNow) {
    session.nightTurnStatuses.PERAMAL = 'SKIPPED';
    const ms = 'Seer tidak bertindak kerana telah tersingkir.';
    const en = 'Seer could not act because Seer was already eliminated.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Seer',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
    return;
  }

  if (actions.peramalWantsPredict && actions.peramalTargetId) {
    const guessed = getById(session, actions.peramalTargetId);
    if (guessed && guessed.role === 'PEMBUNUH') {
      if (!session.nightPendingWin && guessed.alive) {
        guessed.alive = false;
        guessed.eliminatedAtRound = session.round;
        guessed.eliminatedReason = formatRoleReport(
          lang,
          'Disingkirkan oleh ramalan tepat Seer',
          'Eliminated by Seer prediction',
        );
        session.nightEliminatedCount += 1;
      }
      const ms = 'Seer telah menyingkirkan Killer melalui ramalan tepat.';
      const en = 'Seer eliminated Killer with a correct prediction.';
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Seer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: lang === 'en' ? 'Correct Prediction' : 'Ramalan Tepat',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'seer_correct', 'PREDICT', ms, en, 'PERAMAL');
      addHostMessage(session, 'HOST', 'HOST', text, 'gold');
    } else if (guessed) {
      const targetRole = roleLabel(guessed.role, lang);
      if (!session.nightPendingWin && peramal.alive) {
        peramal.alive = false;
        peramal.eliminatedAtRound = session.round;
        peramal.eliminatedReason = formatRoleReport(
          lang,
          'Tersingkir akibat ramalan salah',
          'Eliminated due to a wrong prediction',
        );
        session.nightEliminatedCount += 1;
      }
      const ms = `Ramalan Seer ke atas ${targetRole} salah — Seer telah tersingkir.`;
      const en = `Seer's prediction on ${targetRole} was wrong — Seer was eliminated.`;
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Seer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: lang === 'en' ? 'Wrong Prediction' : 'Ramalan Salah',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
      addArchiveEvent(session, session.round, 'NIGHT', 'seer_wrong', 'PREDICT', ms, en, 'PERAMAL');
      addHostMessage(session, 'HOST', 'HOST', text, 'violet');
    } else {
      const ms = 'Seer tidak membuat ramalan malam ini.';
      const en = 'Seer did not make a prediction tonight.';
      const text = formatRoleReport(lang, ms, en);
      session.nightPendingReports.push({
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Seer',
        acted: false,
        eliminatedBefore: false,
        outcomeKind: 'NO_ACTION',
        statusLabel: lang === 'en' ? 'No Action' : 'Tiada Tindakan',
        summaryText: text,
      });
      session.nightPendingSummary.push(text);
    }
  } else {
    const ms = 'Seer memilih untuk tidak membuat ramalan malam ini.';
    const en = 'Seer chose not to predict tonight.';
    const text = formatRoleReport(lang, ms, en);
    session.nightPendingReports.push({
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Seer',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'SKIPPED',
      statusLabel: lang === 'en' ? 'Skipped' : 'Tidak Meramal',
      summaryText: text,
    });
    session.nightPendingSummary.push(text);
    addArchiveEvent(session, session.round, 'NIGHT', 'seer_skip', 'SKIP', ms, en, 'PERAMAL');
    addHostMessage(session, 'HOST', 'HOST', text, 'neutral');
  }
}

function triggerImmediateBasicResolution(session: GameSession, completedRole: NightSequenceRole): void {
  if (completedRole === 'PEMBUNUH' && !isRoleCurrentlyAlive(session, 'DOKTOR')) {
    resolveBasicKillerDoctorStep(session);
  } else if (completedRole === 'DOKTOR') {
    resolveBasicKillerDoctorStep(session);
  } else if (completedRole === 'DETEKTIF') {
    resolveBasicDetectiveStep(session);
  } else if (completedRole === 'PERAMAL') {
    resolveBasicSeerStep(session);
  }
}

// Advances the sequential night turn tracker ONE step at a time with immediate death interruption:
// - If a player dies before their scheduled turn, they are immediately marked SKIPPED (dead) and cannot act.
// - Unrelated living roles continue their scheduled actions normally.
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

  // Live check: auto-skip if this night role is currently DEAD (including mid-night kills!)
  if (!isRoleCurrentlyAlive(session, activeRole)) {
    session.nightTurnStatuses[activeRole] = 'SKIPPED';
    session.nightTransitionMessage = `${NIGHT_TURN_META[activeRole].displayLabel} — DAH MATI (SKIPPED)`;
    if (activeRole === 'DOKTOR') resolveBasicKillerDoctorStep(session);
    if (activeRole === 'DETEKTIF') resolveBasicDetectiveStep(session);
    if (activeRole === 'PERAMAL') resolveBasicSeerStep(session);

    let nextIdx = session.nightStepIndex + 1;
    while (nextIdx < NIGHT_SEQUENCE.length && !isRoleCurrentlyAlive(session, NIGHT_SEQUENCE[nextIdx])) {
      const deadRole = NIGHT_SEQUENCE[nextIdx];
      session.nightTurnStatuses[deadRole] = 'SKIPPED';
      if (deadRole === 'DOKTOR') resolveBasicKillerDoctorStep(session);
      if (deadRole === 'DETEKTIF') resolveBasicDetectiveStep(session);
      if (deadRole === 'PERAMAL') resolveBasicSeerStep(session);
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
    session.nightTransitionMessage = `Giliran ${NIGHT_TURN_META[nextRole].displayLabel} bermula...`;
    return;
  }

  // If still waiting for living human's decision on their own active role, do not auto-skip
  if (status === 'IN_PROGRESS' && isHumanActiveForRole(session, activeRole)) {
    return;
  }

  if (status !== 'COMPLETED' && status !== 'SKIPPED') {
    const lang = getSessionLang(session);
    computeSingleBotNightAction(session, activeRole);
    session.nightTurnStatuses[activeRole] = 'COMPLETED';
    triggerImmediateBasicResolution(session, activeRole);
    session.nightTransitionMessage =
      lang === 'en'
        ? `${NIGHT_TURN_META[activeRole].displayLabel} finished acting.`
        : `${NIGHT_TURN_META[activeRole].displayLabel} selesai bertindak.`;
    addHostMessage(
      session,
      'HOST',
      'HOST',
      lang === 'en'
        ? `${NIGHT_TURN_META[activeRole].displayLabel} has completed their night action.`
        : NIGHT_TURN_META[activeRole].completedNote,
      'neutral',
    );
    return;
  }

  // Current step IS completed or skipped -> jump straight to next LIVING role (marking dead roles SKIPPED)
  let nextIdx = session.nightStepIndex + 1;
  while (nextIdx < NIGHT_SEQUENCE.length) {
    const candidate = NIGHT_SEQUENCE[nextIdx];
    if (!isRoleCurrentlyAlive(session, candidate)) {
      session.nightTurnStatuses[candidate] = 'SKIPPED';
      if (candidate === 'DOKTOR') resolveBasicKillerDoctorStep(session);
      if (candidate === 'DETEKTIF') resolveBasicDetectiveStep(session);
      if (candidate === 'PERAMAL') resolveBasicSeerStep(session);
      nextIdx += 1;
      continue;
    }
    session.nightStepIndex = nextIdx;
    session.nightTurnStatuses[candidate] = 'IN_PROGRESS';
    const lang = getSessionLang(session);
    session.nightTransitionMessage =
      lang === 'en'
        ? `${NIGHT_TURN_META[candidate].displayLabel}'s turn has begun...`
        : `Giliran ${NIGHT_TURN_META[candidate].displayLabel} bermula...`;
    return;
  }

  // All remaining roles are completed or skipped -> resolve night into Morning Phase
  session.nightStepIndex = NIGHT_SEQUENCE.length;
  session.nightTransitionMessage = 'MORNING — STARTING';
  resolveNightPhase(session);
}

/**
 * Centralized victory condition evaluator for Basic Mode.
 * Always called AFTER all night/vote deaths have been resolved.
 */
export function evaluateBasicWinCondition(
  session: GameSession,
): { winner: 'GOOD' | 'EVIL' | 'JOKER'; reason: string } | null {
  const lang = getSessionLang(session);
  const living = getLiving(session);
  const livingEvil = living.filter((p) => p.team === 'EVIL');

  // 1. GOOD TEAM: wins when every living Evil player has been eliminated.
  //    (Basic Mode has no Copier role; Joker does NOT need to be eliminated.)
  if (livingEvil.length === 0) {
    return {
      winner: 'GOOD',
      reason: formatRoleReport(
        lang,
        'Semua pemain Evil Team telah berjaya disingkirkan.',
        'All Evil Team players have been eliminated.',
      ),
    };
  }

  // 2. EVIL TEAM: depends on living Evil count.
  const totalAlive = living.length;
  const evilRoles = livingEvil.map((p) => roleLabel(p.role, lang)).join(', ');
  if (livingEvil.length === 2 && totalAlive <= 4) {
    return {
      winner: 'EVIL',
      reason: formatRoleReport(
        lang,
        `Evil Team menang! Hanya tinggal ${totalAlive} pemain hidup termasuk 2 Evil Team (${evilRoles}).`,
        `Evil Team wins! Only ${totalAlive} living players remain including 2 Evil Team (${evilRoles}).`,
      ),
    };
  }
  if (livingEvil.length === 1 && totalAlive <= 3) {
    return {
      winner: 'EVIL',
      reason: formatRoleReport(
        lang,
        `Evil Team menang! Hanya tinggal ${totalAlive} pemain hidup termasuk 1 Evil Team (${evilRoles}).`,
        `Evil Team wins! Only ${totalAlive} living players remain including 1 Evil Team (${evilRoles}).`,
      ),
    };
  }

  return null;
}

function finalizeGame(
  session: GameSession,
  winner: WinnerOutcome,
  reason: string,
  reasonMs?: string,
  reasonEn?: string,
): void {
  session.phase = 'FINISHED';
  session.winner = winner;
  const lang = getSessionLang(session);
  const localizedReason = reasonMs && reasonEn ? formatRoleReport(lang, reasonMs, reasonEn) : reason;
  session.winnerReason = localizedReason;
  session.nightTransitionMessage = null;

  const human = getHuman(session);
  const userWon =
    (winner === 'GOOD' && human.team === 'GOOD') ||
    (winner === 'EVIL' && human.team === 'EVIL') ||
    (winner === 'JOKER' && human.team === 'NEUTRAL');

  let winnerTitle = lang === 'en' ? 'GOOD TEAM WINS' : 'GOOD TEAM MENANG';
  let resultMessage = '';
  if (winner === 'GOOD') {
    winnerTitle = lang === 'en' ? 'GOOD TEAM WINS' : 'GOOD TEAM MENANG';
    resultMessage = lang === 'en'
      ? (userWon
          ? 'Congratulations! Your sharp deduction eliminated the Killer and saved the village.'
          : 'Do not give up. Every night teaches a lesson — try a new strategy next match.')
      : (userWon
          ? 'Tahniah! Ketajaman pemerhatian anda berjaya menumpaskan Killer dan menyelamatkan kampung.'
          : 'Jangan berputus asa. Setiap malam adalah pengajaran — cuba strategi baharu pada pusingan seterusnya.');
  } else if (winner === 'EVIL') {
    winnerTitle = lang === 'en' ? 'EVIL TEAM WINS' : 'EVIL TEAM MENANG';
    resultMessage = lang === 'en'
      ? (userWon
          ? 'Shadow victory! You outwitted the entire village until darkness ruled the night.'
          : 'Darkness overcame the village this time. Watch Voting patterns closely in your next match.')
      : (userWon
          ? 'Kemenangan bayangan! Anda berjaya mengelirukan seluruh kampung sehingga kegelapan menguasai malam.'
          : 'Kegelapan menewaskan kampung kali ini. Perhatikan corak Voting dengan lebih teliti pada perlawanan akan datang.');
  } else {
    winnerTitle = lang === 'en' ? 'JOKER WINS' : 'JOKER MENANG';
    resultMessage = lang === 'en'
      ? (userWon
          ? 'Masterful deception! You fooled everyone and claimed a solo victory.'
          : 'Everyone was fooled by Joker! Stay cautious of players who seem to invite suspicion.')
      : (userWon
          ? 'Muslihat yang sempurna! Anda berjaya memperdaya semua pihak dan meraih kemenangan tunggal.'
          : 'Semua pasukan terpedaya oleh Joker! Berhati-hati dengan pemain yang kelihatan sengaja mengundang syak.');
  }

  const endMs = reasonMs ?? reason;
  const endEn = reasonEn ?? reason;
  addArchiveEvent(
    session,
    session.round,
    'GAME_END',
    'game_end',
    'VICTORY',
    `${winner === 'GOOD' ? 'Good Team' : winner === 'EVIL' ? 'Evil Team' : 'Joker'} menang! ${endMs}`,
    `${winner === 'GOOD' ? 'Good Team' : winner === 'EVIL' ? 'Evil Team' : 'Joker'} wins! ${endEn}`,
  );
  addHostMessage(session, 'HOST', 'SYSTEM', `${winnerTitle}. ${localizedReason}`, 'gold');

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
        reason: localizedReason,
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

  const lang = getSessionLang(session);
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
      line = lang === 'en'
        ? pickRandom([
            'Why is everyone staring at me? Think carefully before making a decision.',
            'Last night was eerily quiet... or should you investigate me first?',
            'Do not trust anyone here — not even me.',
          ])
        : pickRandom([
            'Kenapa semua orang memandang saya? Cuba fikir betul-betul sebelum membuat keputusan.',
            'Malam tadi sangat senyap... atau mungkin saya yang perlu disiasat dahulu?',
            'Jangan percaya kata sesiapa di sini — termasuk saya.',
          ]);
    } else if (bot.role === 'PEMBUNUH' && crypto.randomInt(0, 100) < 55) {
      const deflectTargets = others.filter((o) => o.id !== bot.id);
      const target = deflectTargets.length > 0 ? pickRandom(deflectTargets) : suspect;
      line = lang === 'en'
        ? pickRandom([
            `I noticed ${target.name} acting rather suspicious since last night.`,
            `One wrong move and the village falls. Shall we watch ${target.name}?`,
            'No solid proof yet, but do not be fooled by a calm act.',
          ])
        : pickRandom([
            `Saya perhatikan gerak-geri ${target.name} agak mencurigakan sejak semalam.`,
            `Kalau kita salah langkah, kampung akan tumbang. Apa kata kita pantau ${target.name}?`,
            'Tiada bukti kukuh lagi, tapi jangan mudah terpedaya dengan lakonan tenang.',
          ]);
    } else if (!hadElimination) {
      line = lang === 'en'
        ? pickRandom([
            'Thankfully no one fell last night. Doctor may have read Killer perfectly.',
            `Last night was safe, yet ${suspect.name} feels a little different this morning.`,
            'We still have a chance. Watch who stays too quiet.',
          ])
        : pickRandom([
            'Syukur tiada siapa gugur malam ini. Doctor mungkin berjaya membaca pergerakan Killer.',
            `Malam tadi selamat, namun ${suspect.name} kelihatan agak berbeza pagi ini.`,
            'Kita masih punya peluang. Perhatikan siapa yang terlalu senyap.',
          ]);
    } else {
      line = lang === 'en'
        ? pickRandom([
            `That loss is shocking. I am starting to suspect ${suspect.name}.`,
            `Who stayed calmest after last night? My thoughts point to ${suspect.name}.`,
            'Stay composed and study every move carefully.',
          ])
        : pickRandom([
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
  ensureBasicNightFlagsForRound(session);

  const lang = getSessionLang(session);
  // Idempotent step resolution: ensures both live step-by-step games AND direct unit tests resolve cleanly with zero duplicates!
  resolveBasicKillerDoctorStep(session);
  resolveBasicDetectiveStep(session);
  resolveBasicSeerStep(session);

  addHostMessage(
    session,
    'HOST',
    'HOST',
    formatRoleReport(
      lang,
      `Pagi ${session.round} telah tiba. Berikut ialah laporan lengkap semua tindakan role malam tadi.`,
      `Morning ${session.round} has arrived. Here is the complete role action report from last night.`,
    ),
    'gold',
  );

  // Preserve exact canonical order: Killer, Doctor, Detective, Seer
  const order: NightSequenceRole[] = ['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL'];
  const reports: MorningRoleReportItem[] = order
    .map((r) => session.nightPendingReports.find((item) => item.role === r))
    .filter((item): item is MorningRoleReportItem => Boolean(item));
  const summary: string[] = [...session.nightPendingSummary];
  const eliminatedCount = session.nightEliminatedCount;

  // Always save the FULL 4-role report even if the game ends this night!
  session.lastMorningRoleReports = reports;

  if (session.nightPendingWin) {
    session.lastMorningSummary = summary;
    const { winner, reasonMs, reasonEn } = session.nightPendingWin;
    finalizeGame(session, winner, formatRoleReport(lang, reasonMs, reasonEn), reasonMs, reasonEn);
    return;
  }

  if (eliminatedCount === 0) {
    const ms = 'Tiada pemain tersingkir malam ini.';
    const en = 'No player was eliminated tonight.';
    const noneLine = formatRoleReport(lang, ms, en);
    summary.push(noneLine);
    addArchiveEvent(session, session.round, 'MORNING', 'morning_none', 'INFO', ms, en);
    addHostMessage(session, 'HOST', 'HOST', noneLine, 'gold');
  } else {
    addArchiveEvent(
      session,
      session.round,
      'MORNING',
      'morning_summary',
      'INFO',
      `${eliminatedCount} role telah tersingkir pada Malam ${session.round}.`,
      `${eliminatedCount} role(s) eliminated on Night ${session.round}.`,
    );
  }

  session.lastMorningSummary = summary;

  for (const p of getLiving(session)) {
    adjustSuspicion(session, p.id, crypto.randomInt(-2, 6) / 10);
  }

  const nightWin = evaluateBasicWinCondition(session);
  if (nightWin) {
    finalizeGame(session, nightWin.winner, nightWin.reason);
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
      formatRoleReport(
        lang,
        'Detective masih hidup pagi ini — tiada Voting dijalankan. Kampung bersiap menghadapi malam seterusnya.',
        'Detective is still alive this morning — no Voting is held. The village prepares for the next night.',
      ),
      'neutral',
    );
  } else {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      formatRoleReport(
        lang,
        'Detective telah tersingkir! Semua pemain hidup wajib membuat keputusan melalui Voting pagi ini.',
        'Detective has been eliminated! All living players must vote this morning.',
      ),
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
  const lang = getSessionLang(session);
  if (session.phase !== 'NIGHT_ACTION') {
    return {
      ok: false,
      error: formatRoleReport(lang, 'Sekarang bukan fasa tindakan malam.', 'It is not the night action phase.'),
    };
  }

  const human = getHuman(session);
  if (!human.alive) {
    return {
      ok: false,
      error: formatRoleReport(
        lang,
        'Anda telah tersingkir dan tidak boleh melakukan tindakan malam.',
        'You have been eliminated and cannot perform a night action.',
      ),
    };
  }

  const activeRole = getCurrentNightRole(session);
  if (!activeRole || !isHumanActiveForRole(session, activeRole)) {
    // Not human's active turn -> safely advance current BOT/inactive step
    advanceNightTurnStep(session);
    return { ok: true };
  }
  if (session.nightTurnStatuses[activeRole] !== 'IN_PROGRESS') {
    return {
      ok: false,
      error: formatRoleReport(
        lang,
        'Tindakan untuk peranan ini sudah dihantar.',
        'Action for this role has already been submitted.',
      ),
    };
  }

  if (human.role === 'PERAMAL') {
    if (action.skip) {
      session.pendingNightActions.peramalWantsPredict = false;
      session.pendingNightActions.peramalTargetId = null;
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          `Malam ${session.round}: Anda memilih untuk tidak meramal malam ini.`,
          `Night ${session.round}: You chose not to predict tonight.`,
        ),
      );
    } else {
      const target = getById(session, action.targetId ?? null);
      if (!target || !target.alive || target.id === human.id) {
        return {
          ok: false,
          error: formatRoleReport(
            lang,
            'Sila pilih seorang pemain hidup lain untuk diramal.',
            'Please choose another living player to predict.',
          ),
        };
      }
      session.pendingNightActions.peramalWantsPredict = true;
      session.pendingNightActions.peramalTargetId = target.id;
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          `Malam ${session.round}: Anda meramal sasaran sebagai Killer.`,
          `Night ${session.round}: You predicted a target as Killer.`,
        ),
      );
    }
  } else {
    const target = getById(session, action.targetId ?? null);
    if (!target || !target.alive) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Sasaran tidak sah atau sudah tersingkir.',
          'Target is invalid or already eliminated.',
        ),
      };
    }
    if (human.role === 'PEMBUNUH') {
      if (target.id === human.id) {
        return {
          ok: false,
          error: formatRoleReport(
            lang,
            'Killer tidak boleh menyerang diri sendiri.',
            'Killer cannot attack themselves.',
          ),
        };
      }
      session.pendingNightActions.pembunuhTargetId = target.id;
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          `Malam ${session.round}: Anda memilih sasaran untuk diserang.`,
          `Night ${session.round}: You chose a target to attack.`,
        ),
      );
    } else if (human.role === 'DOKTOR') {
      session.pendingNightActions.doktorTargetId = target.id;
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          `Malam ${session.round}: Anda memilih sasaran untuk diselamatkan.`,
          `Night ${session.round}: You chose a target to save.`,
        ),
      );
    } else if (human.role === 'DETEKTIF') {
      if (target.id === human.id) {
        return {
          ok: false,
          error: formatRoleReport(
            lang,
            'Detective tidak boleh menembak diri sendiri.',
            'Detective cannot shoot themselves.',
          ),
        };
      }
      session.pendingNightActions.detektifTargetId = target.id;
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          `Malam ${session.round}: Anda memilih sasaran untuk ditembak.`,
          `Night ${session.round}: You chose a target to shoot.`,
        ),
      );
    }
  }

  // Mark THIS role as COMPLETED and immediately resolve any due step (mid-night deaths take effect right away!)
  session.humanNightActionDone = true;
  session.nightTurnStatuses[activeRole] = 'COMPLETED';
  triggerImmediateBasicResolution(session, activeRole);
  session.nightTransitionMessage =
    lang === 'en'
      ? `${NIGHT_TURN_META[activeRole].displayLabel} finished acting.`
      : `${NIGHT_TURN_META[activeRole].displayLabel} selesai bertindak.`;
  addHostMessage(
    session,
    'HOST',
    'HOST',
    activeRole === 'PERAMAL' && action.skip
      ? formatRoleReport(
          lang,
          'Seer memilih untuk tidak membuat ramalan malam ini.',
          'Seer chose not to predict tonight.',
        )
      : lang === 'en'
      ? `${NIGHT_TURN_META[activeRole].displayLabel} has completed their night action.`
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

  const lang = getSessionLang(session);
  const human = getHuman(session);
  if (human.alive) {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      formatRoleReport(
        lang,
        'Sesi Voting bermula. Setiap pemain hidup mempunyai satu undi. Pilih pemain yang paling mencurigakan.',
        'Voting has begun. Each living player gets one vote. Choose the most suspicious player.',
      ),
      'gold',
    );
  } else {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      formatRoleReport(
        lang,
        'Sesi Voting bermula. Anda berada dalam mod penonton.',
        'Voting has begun. You are in spectator mode.',
      ),
      'neutral',
    );
  }
}

function collectBotVotesAndResolve(session: GameSession): void {
  const lang = getSessionLang(session);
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
    const ms = 'Voting seri! Tiada pemain tersingkir.';
    const en = 'Voting ended in a tie! No player was eliminated.';
    session.voteOutcomeText = formatRoleReport(lang, ms, en);
    session.lastVoteEliminatedId = null;
    session.phase = 'VOTE_RESULT';
    addArchiveEvent(session, session.round, 'VOTING', 'vote_tie', 'VOTE', ms, en);
    addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'neutral');
    return;
  }

  const eliminated = getById(session, topTargets[0].targetId);
  if (!eliminated) {
    session.phase = 'VOTE_RESULT';
    return;
  }

  const eliminatedRole = roleLabel(eliminated.role, lang);
  eliminated.alive = false;
  eliminated.eliminatedAtRound = session.round;
  eliminated.eliminatedReason = formatRoleReport(
    lang,
    'Tersingkir melalui Voting',
    'Eliminated through Voting',
  );
  session.lastVoteEliminatedId = eliminated.id;

  if (eliminated.role === 'JOKER') {
    const ms = `Voting menyingkirkan Joker (${highest} undi) — Joker menang secara individu!`;
    const en = `Voting eliminated Joker (${highest} votes) — Joker wins individually!`;
    session.voteOutcomeText = formatRoleReport(lang, ms, en);
    addArchiveEvent(session, session.round, 'VOTING', 'vote_joker', 'VOTE', ms, en, 'JOKER');
    addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'violet');
    finalizeGame(
      session,
      'JOKER',
      formatRoleReport(
        lang,
        `Joker memperoleh undian tertinggi (${highest} undi) dan menang secara individu.`,
        `Joker received the highest votes (${highest} votes) and wins individually.`,
      ),
      `Joker memperoleh undian tertinggi (${highest} undi) dan menang secara individu.`,
      `Joker received the highest votes (${highest} votes) and wins individually.`,
    );
    return;
  }

  const ms = `Voting menyingkirkan ${eliminatedRole} (${highest} undi).`;
  const en = `Voting eliminated ${eliminatedRole} (${highest} votes).`;
  session.voteOutcomeText = formatRoleReport(lang, ms, en);
  addArchiveEvent(session, session.round, 'VOTING', 'vote_elim', 'VOTE', ms, en, eliminated.role);
  addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'danger');

  const voteWin = evaluateBasicWinCondition(session);
  if (voteWin) {
    finalizeGame(session, voteWin.winner, voteWin.reason);
    return;
  }

  session.phase = 'VOTE_RESULT';
}

export function submitHumanVote(
  session: GameSession,
  targetId: string | null,
): { ok: boolean; error?: string } {
  const lang = getSessionLang(session);
  if (session.phase !== 'VOTING') {
    return {
      ok: false,
      error: formatRoleReport(lang, 'Sekarang bukan fasa Voting.', 'It is not the Voting phase.'),
    };
  }

  const human = getHuman(session);
  if (human.alive) {
    const target = getById(session, targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Sila pilih seorang pemain hidup lain untuk diundi.',
          'Please choose another living player to vote for.',
        ),
      };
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

  const lang = getSessionLang(session);
  const human = getHuman(session);
  const living = getLiving(session);

  if (activeRole === 'PEMBUNUH') {
    return {
      active: true,
      role: 'PEMBUNUH',
      title: lang === 'en' ? "Killer's Turn" : 'Giliran Killer',
      instruction: lang === 'en'
        ? 'Choose one living player to attack tonight.'
        : 'Pilih seorang pemain yang masih hidup untuk diserang malam ini.',
      canSkip: false,
      validTargets: living.filter((p) => p.id !== human.id).map((p) => ({ id: p.id, name: p.name })),
    };
  }
  if (activeRole === 'DOKTOR') {
    return {
      active: true,
      role: 'DOKTOR',
      title: lang === 'en' ? "Doctor's Turn" : 'Giliran Doctor',
      instruction: lang === 'en'
        ? 'Choose one living player (including yourself) to save tonight.'
        : 'Pilih seorang pemain hidup (termasuk diri sendiri) untuk diselamatkan malam ini.',
      canSkip: false,
      validTargets: living.map((p) => ({ id: p.id, name: p.name })),
    };
  }
  if (activeRole === 'DETEKTIF') {
    return {
      active: true,
      role: 'DETEKTIF',
      title: lang === 'en' ? "Detective's Turn" : 'Giliran Detective',
      instruction: lang === 'en'
        ? 'Choose one suspect to shoot. If you hit Killer, Good Team wins.'
        : 'Pilih seorang suspek untuk ditembak. Jika tepat mengenai Killer, Good Team menang.',
      canSkip: false,
      validTargets: living.filter((p) => p.id !== human.id).map((p) => ({ id: p.id, name: p.name })),
    };
  }
  return {
    active: true,
    role: 'PERAMAL',
    title: lang === 'en' ? "Seer's Turn" : 'Giliran Seer',
    instruction: lang === 'en'
      ? 'Would you like to predict Killer tonight? If correct, Killer is eliminated; if wrong, you are eliminated.'
      : 'Adakah anda ingin membuat ramalan malam ini? Jika tepat mengenai Killer, Killer tersingkir; jika salah, anda tersingkir.',
    canSkip: true,
    requiresConfirmToggle: true,
    validTargets: living.filter((p) => p.id !== human.id).map((p) => ({ id: p.id, name: p.name })),
  };
}

function buildNightTurns(session: GameSession): NightTurnItem[] {
  const lang = getSessionLang(session);
  const human = getHuman(session);
  const activeRole = getCurrentNightRole(session);
  return NIGHT_SEQUENCE.map((role) => {
    const meta = NIGHT_TURN_META[role];
    const currentStatus = session.nightTurnStatuses[role];
    const isDead =
      currentStatus === 'SKIPPED' ||
      (!isRoleCurrentlyAlive(session, role) && currentStatus !== 'COMPLETED');
    const status: NightTurnStatus = isDead ? 'SKIPPED' : currentStatus;
    const isMyTurn =
      session.phase === 'NIGHT_ACTION' &&
      !isDead &&
      activeRole === role &&
      status === 'IN_PROGRESS' &&
      human.alive &&
      human.role === role;
    const statusLabel = isDead
      ? (lang === 'en' ? 'DEAD (SKIPPED)' : 'DAH MATI (SKIPPED)')
      : status === 'COMPLETED'
      ? 'COMPLETED'
      : status === 'IN_PROGRESS'
      ? 'IN PROGRESS'
      : 'WAITING';
    return {
      role,
      displayLabel: meta.displayLabel,
      malayName: roleLabel(role, lang),
      status,
      dead: isDead,
      statusLabel,
      instruction: isDead
        ? formatRoleReport(
            lang,
            `${meta.displayLabel} telah mati — giliran dilangkau secara automatik.`,
            `${meta.displayLabel} is dead — turn automatically skipped.`,
          )
        : meta.hostInstruction,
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
  const currentNightKey = session.phase === 'NIGHT_ACTION' ? `NIGHT_${session.round}` : null;
  const visibleArchive: GameReportSection[] = finished
    ? session.reportArchive
    : currentNightKey
    ? session.reportArchive.filter((s) => s.key === currentNightKey)
    : [];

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
    reportArchive: visibleArchive,
    reportArchiveLocked: !finished,
    currentNightReportKey: currentNightKey,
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
