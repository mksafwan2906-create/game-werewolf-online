import crypto from 'node:crypto';
import {
  ALL_ADVANCED_ROLE_IDS,
  BASE_ROLE_PROBABILITY,
} from '../src/shared/economy.ts';
import {
  ONLINE_ADV_MAX_PLAYERS,
  ONLINE_MAX_PLAYERS,
  ONLINE_MIN_PLAYERS,
  getOnlineAdvancedMinPlayers,
  type OnlineGameMode,
  type OnlineVoicePermissions,
  type VoiceAudienceChannel,
} from '../src/shared/onlineTypes.ts';
import {
  ALL_ROLES_INFO,
  type AdvancedRoleId,
  type AnyNightSequenceRole,
  type AnyRoleId,
  type RoleId,
  type TeamId,
} from '../src/shared/types.ts';

export const MANDATORY_BASIC_ROLES: RoleId[] = [
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
  'JOKER',
  'VILLAGER',
];

export const BASIC_NIGHT_SEQUENCE: AnyNightSequenceRole[] = [
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
];

export function isAdvancedRoleId(value: unknown): value is AdvancedRoleId {
  return typeof value === 'string' && (ALL_ADVANCED_ROLE_IDS as readonly string[]).includes(value);
}

export function sanitizeSelectedAdvancedRoles(raw: unknown): AdvancedRoleId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<AdvancedRoleId>();
  const out: AdvancedRoleId[] = [];
  for (const item of raw) {
    if (isAdvancedRoleId(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function getRoleDisplayLabel(role: AnyRoleId): string {
  switch (role) {
    case 'PEMBUNUH':
      return 'KILLER';
    case 'DOKTOR':
      return 'DOCTOR';
    case 'DETEKTIF':
      return 'DETECTIVE';
    case 'PERAMAL':
      return 'SEER';
    case 'VILLAGER':
      return 'VILLAGER';
    case 'JOKER':
      return 'JOKER';
    case 'GUARDIAN':
      return 'GUARDIAN';
    case 'DEVIL':
      return 'DEVIL';
    case 'COPIER':
      return 'COPIER';
    case 'THIEF':
      return 'THIEF';
    case 'JUDGE':
      return 'JUDGE';
    case 'ENVIOUS':
      return 'ENVIOUS';
  }
}

export function getRoleMalayLabel(role: AnyRoleId): string {
  switch (role) {
    case 'PEMBUNUH':
      return 'Pembunuh';
    case 'DOKTOR':
      return 'Doktor';
    case 'DETEKTIF':
      return 'Detektif';
    case 'PERAMAL':
      return 'Peramal';
    case 'VILLAGER':
      return 'Penduduk';
    case 'JOKER':
      return 'Joker';
    case 'GUARDIAN':
      return 'Guardian';
    case 'DEVIL':
      return 'Devil';
    case 'COPIER':
      return 'Copier';
    case 'THIEF':
      return 'The Thief';
    case 'JUDGE':
      return 'The Judge';
    case 'ENVIOUS':
      return 'The Envious';
  }
}

export function getRoleTeam(
  role: AnyRoleId,
  enviousState?: 'ENVIOUS' | 'LOVING' | null,
): TeamId {
  if (role === 'ENVIOUS') {
    return enviousState === 'LOVING' ? 'GOOD' : 'EVIL';
  }
  return ALL_ROLES_INFO[role].team;
}

export function getRoleTeamLabel(
  role: AnyRoleId,
  enviousState?: 'ENVIOUS' | 'LOVING' | null,
): string {
  if (role === 'ENVIOUS') {
    return enviousState === 'LOVING' ? 'Loving (Good Team)' : 'Envious (Evil Team)';
  }
  return ALL_ROLES_INFO[role].teamLabel;
}

export function isSeatEvil(seat: {
  role: AnyRoleId;
  alive: boolean;
  enviousState?: 'ENVIOUS' | 'LOVING' | null;
}): boolean {
  if (!seat.alive) return false;
  if (seat.role === 'PEMBUNUH' || seat.role === 'DEVIL') return true;
  if (seat.role === 'ENVIOUS' && (seat.enviousState ?? 'ENVIOUS') === 'ENVIOUS') return true;
  return false;
}

export function getOnlineRolePoolError(
  totalPlayers: number,
  gameMode: OnlineGameMode,
  selectedAdvancedRoles: AdvancedRoleId[],
): string | null {
  if (gameMode === 'BASIC') {
    if (totalPlayers < ONLINE_MIN_PLAYERS || totalPlayers > ONLINE_MAX_PLAYERS) {
      return `Bilangan pemain Mod Asas mestilah antara ${ONLINE_MIN_PLAYERS} hingga ${ONLINE_MAX_PLAYERS}.`;
    }
    return null;
  }
  const uniqueSelected = sanitizeSelectedAdvancedRoles(selectedAdvancedRoles);
  const minPlayers = getOnlineAdvancedMinPlayers(uniqueSelected);
  if (totalPlayers < minPlayers || totalPlayers > ONLINE_ADV_MAX_PLAYERS) {
    return `Mod Lanjutan dengan ${uniqueSelected.length} peranan memerlukan ${minPlayers} hingga ${ONLINE_ADV_MAX_PLAYERS} pemain.`;
  }
  return null;
}

export function buildOnlineRolePool(
  totalPlayers: number,
  gameMode: OnlineGameMode,
  selectedAdvancedRoles: AdvancedRoleId[],
): AnyRoleId[] {
  const err = getOnlineRolePoolError(totalPlayers, gameMode, selectedAdvancedRoles);
  if (err) {
    throw new Error(err);
  }
  const pool: AnyRoleId[] = [...MANDATORY_BASIC_ROLES];
  if (gameMode === 'ADVANCED') {
    const uniqueSelected = sanitizeSelectedAdvancedRoles(selectedAdvancedRoles);
    for (const advRole of uniqueSelected) {
      pool.push(advRole);
    }
  }
  while (pool.length < totalPlayers) {
    pool.push('VILLAGER');
  }
  return pool;
}

export interface OwnershipCandidate {
  id: string;
  isHuman: boolean;
  ownedAdvancedRoles: Set<AdvancedRoleId>;
  roleProbabilities?: Partial<Record<AnyRoleId, number>>;
}

function defaultRng(): number {
  return crypto.randomInt(0, 1_000_000) / 1_000_000;
}

/**
 * Ownership-weighted random role assignment for Online Mode.
 * - Selected unique Advanced roles are assigned first.
 * - Owners of an Advanced role card receive significantly higher weight (5x base,
 *   scaled by their role probability) while non-owners remain eligible (1x base).
 * - Ownership never guarantees a role, never duplicates unique roles, and never
 *   assigns unselected roles.
 */
export function assignOnlineRolesWeighted(
  candidates: OwnershipCandidate[],
  pool: AnyRoleId[],
  rng: () => number = defaultRng,
): Map<string, AnyRoleId> {
  if (candidates.length !== pool.length) {
    throw new Error('Bilangan calon tidak sepadan dengan bilangan peranan.');
  }

  const assigned = new Map<string, AnyRoleId>();
  const remainingPlayers = [...candidates];
  const remainingRoles = [...pool];

  // Prioritize unique Advanced roles so ownership weighting meaningfully applies.
  const advRolesToAssign = remainingRoles.filter((r): r is AdvancedRoleId => isAdvancedRoleId(r));
  for (let i = advRolesToAssign.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [advRolesToAssign[i], advRolesToAssign[j]] = [advRolesToAssign[j], advRolesToAssign[i]];
  }

  for (const advRole of advRolesToAssign) {
    const roleIdx = remainingRoles.indexOf(advRole);
    if (roleIdx === -1) continue;

    const weights = remainingPlayers.map((p) => {
      const owns = p.isHuman && p.ownedAdvancedRoles.has(advRole);
      const probBonus = owns
        ? Math.max(1, (p.roleProbabilities?.[advRole] ?? BASE_ROLE_PROBABILITY) / BASE_ROLE_PROBABILITY)
        : 1;
      // Owners get 5x base weight (scaled slightly by upgrade level), non-owners stay 1x.
      return owns ? 5 * Math.min(2.5, probBonus) : 1;
    });
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let roll = rng() * totalWeight;
    let pickIdx = remainingPlayers.length - 1;
    for (let i = 0; i < remainingPlayers.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        pickIdx = i;
        break;
      }
    }

    const picked = remainingPlayers.splice(pickIdx, 1)[0];
    remainingRoles.splice(roleIdx, 1);
    assigned.set(picked.id, advRole);
  }

  // Remaining Basic roles (weighted slightly by player's Basic role probability if present)
  const specialBasic = remainingRoles.filter((r) => r !== 'VILLAGER');
  for (let i = specialBasic.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [specialBasic[i], specialBasic[j]] = [specialBasic[j], specialBasic[i]];
  }

  for (const basicRole of specialBasic) {
    const roleIdx = remainingRoles.indexOf(basicRole);
    if (roleIdx === -1) continue;

    const weights = remainingPlayers.map((p) => {
      if (!p.isHuman) return 1;
      const prob = p.roleProbabilities?.[basicRole] ?? BASE_ROLE_PROBABILITY;
      return Math.max(0.5, prob / BASE_ROLE_PROBABILITY);
    });
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let roll = rng() * totalWeight;
    let pickIdx = remainingPlayers.length - 1;
    for (let i = 0; i < remainingPlayers.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        pickIdx = i;
        break;
      }
    }

    const picked = remainingPlayers.splice(pickIdx, 1)[0];
    remainingRoles.splice(roleIdx, 1);
    assigned.set(picked.id, basicRole);
  }

  // Fill remaining players with Villagers
  for (let i = 0; i < remainingPlayers.length; i++) {
    assigned.set(remainingPlayers[i].id, remainingRoles[i] ?? 'VILLAGER');
  }

  return assigned;
}

export function getOnlineNightSequence(
  gameMode: OnlineGameMode,
  selectedAdvancedRoles: AdvancedRoleId[],
  round: number,
  thiefHasStolen: boolean,
): AnyNightSequenceRole[] {
  if (gameMode === 'BASIC') {
    return [...BASIC_NIGHT_SEQUENCE];
  }
  const has = (role: AdvancedRoleId) => selectedAdvancedRoles.includes(role);
  const seq: AnyNightSequenceRole[] = [];
  if (round === 1 && !thiefHasStolen && has('THIEF')) {
    seq.push('THIEF');
  }
  if (has('GUARDIAN')) seq.push('GUARDIAN');
  if (has('DEVIL')) seq.push('DEVIL');
  seq.push('PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL');
  if (has('ENVIOUS')) seq.push('ENVIOUS');
  if (round === 1 && has('COPIER')) seq.push('COPIER');
  return seq;
}

export interface EvaluatableSeat {
  id: string;
  role: AnyRoleId;
  alive: boolean;
  enviousState?: 'ENVIOUS' | 'LOVING' | null;
}

export interface OnlineWinEvaluation {
  winner: 'GOOD' | 'EVIL';
  reasonMs: string;
  reasonEn: string;
}

/**
 * Exact server-authoritative Online victory evaluation:
 * - Good Team wins when EVERY living Evil player is eliminated AND (in Advanced Mode)
 *   no living Copier remains. Joker does NOT block Good Team victory.
 * - Evil Team wins ONLY under the exact agreed thresholds:
 *     - 2 living Evil players AND 4 total living players
 *     - 1 living Evil player AND 3 total living players
 *   (No generic <= and no invented >= 3 thresholds.)
 * - The Envious counts as Evil ONLY while in ENVIOUS state.
 * - Copier counts as a living player in totalAlive.
 */
export function evaluateOnlineWinCondition(
  seats: EvaluatableSeat[],
  gameMode: OnlineGameMode,
): OnlineWinEvaluation | null {
  const living = seats.filter((s) => s.alive);
  const totalAlive = living.length;
  const livingEvil = living.filter((s) => isSeatEvil(s));
  const livingCopier = gameMode === 'ADVANCED' && living.some((s) => s.role === 'COPIER');

  if (livingEvil.length === 0 && !livingCopier) {
    return {
      winner: 'GOOD',
      reasonMs:
        gameMode === 'ADVANCED'
          ? 'Semua ahli Evil Team dan Copier telah disingkirkan. Good Team menang!'
          : 'Semua ahli Evil Team telah disingkirkan. Good Team menang!',
      reasonEn:
        gameMode === 'ADVANCED'
          ? 'All Evil Team members and Copier have been eliminated. Good Team wins!'
          : 'All Evil Team members have been eliminated. Good Team wins!',
    };
  }

  if (
    (livingEvil.length === 2 && totalAlive === 4) ||
    (livingEvil.length === 1 && totalAlive === 3)
  ) {
    return {
      winner: 'EVIL',
      reasonMs:
        livingEvil.length === 2
          ? '2 ahli Evil Team masih hidup daripada 4 pemain yang tinggal. Evil Team menang!'
          : '1 ahli Evil Team masih hidup daripada 3 pemain yang tinggal. Evil Team menang!',
      reasonEn:
        livingEvil.length === 2
          ? '2 Evil Team members remain alive out of 4 surviving players. Evil Team wins!'
          : '1 Evil Team member remains alive out of 3 surviving players. Evil Team wins!',
    };
  }

  return null;
}

export interface DeathQueueSeat {
  id: string;
  role: AnyRoleId;
  alive: boolean;
  eliminatedAtRound: number | null;
  eliminatedReason: string | null;
  enviousState: 'ENVIOUS' | 'LOVING' | null;
  enviousNightsSpent: number;
  enviousLovedPlayerId: string | null;
  enviousBanner: 'ENTERED_LOVING' | 'LOST_LOVE' | null;
}

export interface DeathQueueState {
  guardianCurrentProtectedId: string | null;
  guardianBrokenByDevilThisNight: boolean;
  devilBondTargetId: string | null;
  copierTargetId: string | null;
  enviousResetTonightIds: string[];
}

export interface DeathCascadeItem {
  victimId: string;
  role: AnyRoleId;
  reasonMs: string;
  reasonEn: string;
  cause: 'PRIMARY' | 'DEVIL_BOND' | 'COPIER_LINK';
}

export function processOnlineDeathQueue(
  seats: DeathQueueSeat[],
  state: DeathQueueState,
  initial: { victimId: string; reasonMs: string; reasonEn: string; directKillerId?: string | null },
  round: number,
): {
  eliminations: DeathCascadeItem[];
  guardianCleared: boolean;
  devilBondSkippedDirectKiller: boolean;
  enviousResetSeatIds: string[];
} {
  const seatById = new Map<string, DeathQueueSeat>();
  for (const s of seats) seatById.set(s.id, s);

  const visited = new Set<string>();
  const queue: Array<{
    victimId: string;
    reasonMs: string;
    reasonEn: string;
    directKillerId: string | null;
    cause: 'PRIMARY' | 'DEVIL_BOND' | 'COPIER_LINK';
  }> = [
    {
      victimId: initial.victimId,
      reasonMs: initial.reasonMs,
      reasonEn: initial.reasonEn,
      directKillerId: initial.directKillerId ?? null,
      cause: 'PRIMARY',
    },
  ];

  const eliminations: DeathCascadeItem[] = [];
  let guardianCleared = false;
  let devilBondSkippedDirectKiller = false;
  const enviousResetSeatIds: string[] = [];

  while (queue.length > 0) {
    const item = queue.shift()!;
    if (visited.has(item.victimId)) continue;
    const victim = seatById.get(item.victimId);
    if (!victim || !victim.alive) continue;

    visited.add(item.victimId);
    victim.alive = false;
    victim.eliminatedAtRound = round;
    victim.eliminatedReason = item.reasonMs;

    eliminations.push({
      victimId: victim.id,
      role: victim.role,
      reasonMs: item.reasonMs,
      reasonEn: item.reasonEn,
      cause: item.cause,
    });

    // Guardian death immediately clears active protection.
    if (victim.role === 'GUARDIAN') {
      if (state.guardianCurrentProtectedId) {
        state.guardianCurrentProtectedId = null;
        guardianCleared = true;
      }
      state.guardianBrokenByDevilThisNight = false;
    }

    // Devil death drags Shadow Bond victim down EXCEPT if that victim directly killed Devil.
    if (victim.role === 'DEVIL' && state.devilBondTargetId) {
      const bondTarget = seatById.get(state.devilBondTargetId);
      if (bondTarget && bondTarget.alive) {
        if (item.directKillerId && item.directKillerId === bondTarget.id) {
          devilBondSkippedDirectKiller = true;
        } else {
          queue.push({
            victimId: bondTarget.id,
            reasonMs: 'Terikat oleh Shadow Bond Devil.',
            reasonEn: 'Dragged down by Devil Shadow Bond.',
            directKillerId: null,
            cause: 'DEVIL_BOND',
          });
        }
      }
    }

    // Copier dies simultaneously when their permanently copied target dies.
    if (state.copierTargetId && victim.id === state.copierTargetId) {
      const copierSeat = seats.find((s) => s.role === 'COPIER' && s.alive);
      if (copierSeat) {
        queue.push({
          victimId: copierSeat.id,
          reasonMs: 'Terkorban bersama sasaran salinan Copier.',
          reasonEn: 'Eliminated alongside Copier target.',
          directKillerId: null,
          cause: 'COPIER_LINK',
        });
      }
    }

    // Envious resets immediately to ENVIOUS / Evil (0/3) if their loved player dies.
    for (const s of seats) {
      if (
        s.alive &&
        s.role === 'ENVIOUS' &&
        s.enviousState === 'LOVING' &&
        s.enviousLovedPlayerId === victim.id
      ) {
        s.enviousState = 'ENVIOUS';
        s.enviousNightsSpent = 0;
        s.enviousLovedPlayerId = null;
        s.enviousBanner = 'LOST_LOVE';
        if (!state.enviousResetTonightIds.includes(s.id)) {
          state.enviousResetTonightIds.push(s.id);
        }
        enviousResetSeatIds.push(s.id);
      }
    }
  }

  return {
    eliminations,
    guardianCleared,
    devilBondSkippedDirectKiller,
    enviousResetSeatIds,
  };
}

export interface VoiceSeatInfo {
  id: string;
  isHuman: boolean;
  alive: boolean;
  voiceJoined: boolean;
}

/**
 * Computes strict server-authoritative WebRTC voice audience permissions for a human seat:
 * - In LOBBY / FINISHED: all joined human players can talk and listen to each other.
 * - During active match, ALIVE: may talk & listen ONLY to ALIVE joined human players. Never DEAD.
 * - During active match, DEAD: may talk & listen to DEAD joined human players, AND
 *   listen receive-only to ALIVE joined human players (never send audio to ALIVE).
 */
export function buildVoicePermissionsForSeat(
  viewer: VoiceSeatInfo,
  allSeats: VoiceSeatInfo[],
  inActiveMatch: boolean,
): OnlineVoicePermissions {
  if (!inActiveMatch) {
    const otherHumanIds = allSeats
      .filter((s) => s.isHuman && s.id !== viewer.id && s.voiceJoined)
      .map((s) => s.id);
    return {
      channel: 'LOBBY',
      canSpeakLiving: true,
      canListenLiving: true,
      canSpeakDead: true,
      canListenDead: true,
      sendToSeatIds: otherHumanIds,
      receiveFromSeatIds: otherHumanIds,
    };
  }

  if (viewer.alive) {
    const alivePeers = allSeats
      .filter((s) => s.isHuman && s.id !== viewer.id && s.voiceJoined && s.alive)
      .map((s) => s.id);
    return {
      channel: 'ALIVE',
      canSpeakLiving: true,
      canListenLiving: true,
      canSpeakDead: false,
      canListenDead: false,
      sendToSeatIds: alivePeers,
      receiveFromSeatIds: alivePeers,
    };
  }

  const deadPeers = allSeats
    .filter((s) => s.isHuman && s.id !== viewer.id && s.voiceJoined && !s.alive)
    .map((s) => s.id);
  const alivePeers = allSeats
    .filter((s) => s.isHuman && s.id !== viewer.id && s.voiceJoined && s.alive)
    .map((s) => s.id);

  return {
    channel: 'DEAD',
    canSpeakLiving: false,
    canListenLiving: true,
    canSpeakDead: true,
    canListenDead: true,
    sendToSeatIds: deadPeers,
    receiveFromSeatIds: [...deadPeers, ...alivePeers],
  };
}

export function getVoiceAudienceChannel(alive: boolean, inActiveMatch: boolean): VoiceAudienceChannel {
  if (!inActiveMatch) return 'LOBBY';
  return alive ? 'ALIVE' : 'DEAD';
}
