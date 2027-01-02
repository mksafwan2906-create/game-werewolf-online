import crypto from 'node:crypto';
import { COMPASS_DIRECTIONS_MY, POWER_UP_DEFS, type PowerUpId } from '../src/shared/economy.ts';
import {
  ALL_ADVANCED_ROLES,
  ALL_ROLES_INFO,
  type AdvancedPrivateStatus,
  type AdvancedRoleId,
  type AnyNightSequenceRole,
  type AnyRoleId,
  type ClientGameState,
  type DifficultyId,
  type GamePhase,
  type GameReportEvent,
  type GameReportSection,
  type GameSummaryResult,
  type HostMessage,
  type JudgePromptState,
  type LanguageCode,
  type MorningRoleReportItem,
  type NightActionPrompt,
  type NightTurnItem,
  type NightTurnStatus,
  type PowerUpClueItem,
  type PublicPlayerView,
  type ReportEventKind,
  type TeamId,
  type VoteTallyItem,
  type WinnerOutcome,
} from '../src/shared/types.ts';
import { formatRoleReport, resolveLang, roleLabel } from '../src/shared/i18n.ts';
import { consumePowerUp, findUserById, recordGameOutcome, toPublicProfile } from './store.ts';

export const ADV_MIN_PLAYERS = 12;
export const ADV_MAX_PLAYERS = 20;

const BASIC_CORE_ROLES: AnyRoleId[] = [
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
  'VILLAGER',
  'JOKER',
];

const ADVANCED_NIGHT_SEQUENCE: AnyNightSequenceRole[] = [
  'THIEF',
  'GUARDIAN',
  'DEVIL',
  'PEMBUNUH',
  'DOKTOR',
  'DETEKTIF',
  'PERAMAL',
  'ENVIOUS',
  'COPIER',
];

const ADV_NIGHT_META: Record<
  AnyNightSequenceRole,
  { displayLabel: string; malayName: string; hostInstruction: string; completedNote: string }
> = {
  THIEF: {
    displayLabel: 'THE THIEF',
    malayName: 'The Thief',
    hostInstruction: 'The Thief sedang memilih seorang pemain untuk mencuri peranannya.',
    completedNote: 'The Thief telah selesai membuat pilihan malam pertama.',
  },
  GUARDIAN: {
    displayLabel: 'GUARDIAN',
    malayName: 'Guardian',
    hostInstruction: 'Guardian sedang memilih seorang pemain untuk dilindungi malam ini.',
    completedNote: 'Guardian telah selesai menetapkan perlindungan.',
  },
  DEVIL: {
    displayLabel: 'DEVIL',
    malayName: 'Devil',
    hostInstruction: 'Devil sedang mengikat seorang mangsa dengan Shadow Bond.',
    completedNote: 'Devil telah selesai membuat pilihan Shadow Bond.',
  },
  PEMBUNUH: {
    displayLabel: 'KILLER',
    malayName: 'Pembunuh',
    hostInstruction: 'Pembunuh sedang memilih seorang mangsa dalam kegelapan malam.',
    completedNote: 'Pembunuh telah selesai membuat pilihan.',
  },
  DOKTOR: {
    displayLabel: 'DOCTOR',
    malayName: 'Doktor',
    hostInstruction: 'Doktor sedang memilih seorang pemain untuk dilindungi daripada Pembunuh.',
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
    hostInstruction: 'Peramal sedang memutuskan sama ada mahu meramal pasukan Evil atau Neutral.',
    completedNote: 'Peramal telah selesai membuat keputusan.',
  },
  COPIER: {
    displayLabel: 'COPIER',
    malayName: 'Copier',
    hostInstruction: 'Copier sedang memilih satu sasaran kekal untuk disalin takdirnya.',
    completedNote: 'Copier telah selesai memilih sasaran kekal.',
  },
  ENVIOUS: {
    displayLabel: 'THE ENVIOUS',
    malayName: 'The Envious',
    hostInstruction: 'The Envious sedang memilih seorang pemain yang disayangi untuk bertukar pasukan.',
    completedNote: 'The Envious telah selesai membuat keputusan.',
  },
};

const ADV_BOT_NAMES = [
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
  'Liyana',
  'Zaim',
  'Qistina',
  'Adam',
  'Syarifah',
  'Amir',
  'Hana',
];

const VALID_ADV_ROLE_SET = new Set<AdvancedRoleId>(ALL_ADVANCED_ROLES);

export function isValidAdvancedRoleId(val: unknown): val is AdvancedRoleId {
  return typeof val === 'string' && VALID_ADV_ROLE_SET.has(val as AdvancedRoleId);
}

export interface InternalAdvPlayer {
  id: string;
  name: string;
  isHuman: boolean;
  role: AnyRoleId;
  originalRole: AnyRoleId;
  team: TeamId;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  eliminatedAtRound: number | null;
  eliminatedReason: string | null;
  // Envious per-player state (also supports Thief stealing Envious!)
  enviousState: 'ENVIOUS' | 'LOVING' | null;
  enviousNightsSpent: number;
  enviousLovedPlayerId: string | null;
  enviousBanner: 'ENTERED_LOVING' | 'LOST_LOVE' | null;
}

interface AdvBotMemory {
  suspicion: Record<string, number>;
  savedBeforeIds: Set<string>;
  lastDoctorSaveId: string | null;
}

interface AdvNightActions {
  guardianTargetId: string | null;
  devilTargetId: string | null;
  pembunuhTargetId: string | null;
  doktorTargetId: string | null;
  detektifTargetId: string | null;
  peramalWantsPredict: boolean;
  peramalTargetId: string | null;
  peramalPredictedTeam: 'EVIL' | 'NEUTRAL' | null;
  copierTargetId: string | null;
  enviousLovedTargetId: string | null;
}

export interface AdvancedGameSession {
  id: string;
  mode: 'ADVANCED';
  ownerUserId: string;
  difficulty: DifficultyId;
  totalPlayers: number;
  selectedAdvancedRoles: AdvancedRoleId[];
  rolesVerified: boolean;
  round: number;
  phase: GamePhase;
  players: InternalAdvPlayer[];
  botMemory: AdvBotMemory;
  hostMessages: HostMessage[];
  myNightActionLog: string[];
  myPowerUpClues: PowerUpClueItem[];
  revealedClueLetters: Record<string, string[]>;
  lastMorningSummary: string[];
  lastMorningRoleReports: MorningRoleReportItem[];
  // Night sequence state
  activeNightSequence: AnyNightSequenceRole[];
  nightStepIndex: number;
  nightTurnStatuses: Partial<Record<AnyNightSequenceRole, NightTurnStatus>>;
  aliveAtNightStartIds: Set<string>;
  nightTransitionMessage: string | null;
  pendingNightActions: AdvNightActions;
  // Persistent Advanced Role trackers
  doctorSelfHealUsed: boolean;
  guardianLastTargetId: string | null;
  guardianCurrentProtectedId: string | null;
  guardianBrokenByDevilThisNight: boolean;
  devilBondTargetId: string | null;
  copierTargetId: string | null;
  thiefHasStolen: boolean;
  thiefStolenFromName: string | null;
  thiefAttemptedIds: Set<string>;
  thiefFormerHolderIds: Set<string>;
  enviousResetTonightIds: Set<string>;
  // Voting & Judge state
  judgeSubPhase: 'NONE' | 'DECISION' | 'TIEBREAK';
  judgeDeclinedThisRound: boolean;
  judgeStatusNote: string | null;
  tiedCandidateIds: string[];
  votes: Record<string, string>;
  lastVoteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  lastVoteEliminatedId: string | null;
  // Outcome
  winner: WinnerOutcome | null;
  winnerReason: string | null;
  copierWinnerName: string | null;
  recorded: boolean;
  cachedResult: GameSummaryResult | null;
  createdAt: string;
  // Report Archive & Mid-Night Immediate Resolution
  reportArchive: GameReportSection[];
  reportEventKeys: Set<string>;
  nightFlagsRound: number;
  nightGuardianResolved: boolean;
  nightDevilResolved: boolean;
  nightKillerDoctorResolved: boolean;
  nightDetectiveResolved: boolean;
  nightSeerResolved: boolean;
  nightCopierResolved: boolean;
  nightEnviousResolved: boolean;
  nightPendingReports: MorningRoleReportItem[];
  nightAllDeadIds: Set<string>;
  nightPendingWin: { winner: 'GOOD' | 'EVIL' | 'JOKER'; reasonMs: string; reasonEn: string } | null;
}

const ACTIVE_ADV_GAMES = new Map<string, AdvancedGameSession>();

function getAdvSessionLang(session: AdvancedGameSession): LanguageCode {
  const owner = findUserById(session.ownerUserId);
  return resolveLang(owner?.settings?.language);
}

function addAdvArchiveEvent(
  session: AdvancedGameSession,
  round: number,
  phaseType: GameReportSection['phaseType'],
  dedupeKey: string,
  kind: ReportEventKind,
  textMs: string,
  textEn: string,
  role?: AnyRoleId,
  options?: { hiddenDuringGame?: boolean; visibleToPlayerIds?: string[] },
): void {
  const phaseKey = phaseType === 'GAME_END' ? 'GAME_END' : `${phaseType}_${round}`;
  const fullKey = `${phaseKey}_${dedupeKey}`;
  if (session.reportEventKeys.has(fullKey)) return;
  session.reportEventKeys.add(fullKey);

  let section = session.reportArchive.find((s) => s.key === phaseKey);
  if (!section) {
    const labelMap: Record<GameReportSection['phaseType'], { ms: string; en: string }> = {
      NIGHT: { ms: `MALAM ${round}`, en: `NIGHT ${round}` },
      MORNING: { ms: `PAGI ${round}`, en: `MORNING ${round}` },
      VOTING: { ms: `VOTING ${round}`, en: `VOTING ${round}` },
      GAME_END: { ms: 'TAMAT PERLAWANAN', en: 'MATCH RESULT' },
    };
    section = {
      key: phaseKey,
      round,
      phaseType,
      titleMs: labelMap[phaseType].ms,
      titleEn: labelMap[phaseType].en,
      events: [],
    };
    session.reportArchive.push(section);
  }

  const event: GameReportEvent = {
    id: `${fullKey}_${section.events.length + 1}`,
    phaseKey,
    round,
    phaseType,
    role,
    kind,
    textMs,
    textEn,
    hiddenDuringGame: options?.hiddenDuringGame,
    visibleToPlayerIds: options?.visibleToPlayerIds,
  };
  section.events.push(event);
}

function roleToInitialTeam(role: AnyRoleId): TeamId {
  if (role === 'PEMBUNUH' || role === 'DEVIL' || role === 'ENVIOUS') return 'EVIL';
  if (role === 'JOKER' || role === 'COPIER' || role === 'THIEF') return 'NEUTRAL';
  return 'GOOD';
}

function teamLabelForPlayer(p: InternalAdvPlayer): string {
  if (p.role === 'THIEF') return 'Temporary';
  if (p.role === 'ENVIOUS') {
    return p.enviousState === 'LOVING' ? 'Good Team (Loving State)' : 'Evil Team (Envious State)';
  }
  return ALL_ROLES_INFO[p.role].teamLabel;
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

function weightedPick<T>(candidates: T[], scoreFn: (item: T) => number): T {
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

function nowTime(): string {
  return new Date().toISOString();
}

function emptyAdvNightActions(): AdvNightActions {
  return {
    guardianTargetId: null,
    devilTargetId: null,
    pembunuhTargetId: null,
    doktorTargetId: null,
    detektifTargetId: null,
    peramalWantsPredict: false,
    peramalTargetId: null,
    peramalPredictedTeam: null,
    copierTargetId: null,
    enviousLovedTargetId: null,
  };
}

export function buildAdvancedRolePool(
  totalPlayers: number,
  selectedAdvancedRoles: AdvancedRoleId[],
): AnyRoleId[] {
  const uniqueAdv = [...new Set(selectedAdvancedRoles)].filter(isValidAdvancedRoleId);
  if (totalPlayers < ADV_MIN_PLAYERS || totalPlayers > ADV_MAX_PLAYERS) {
    throw new Error('Jumlah pemain Mod Lanjutan mestilah antara 12 hingga 20 orang.');
  }
  if (uniqueAdv.length < 1 || uniqueAdv.length > 6) {
    throw new Error('Pilih sekurang-kurangnya 1 hingga 6 Peranan Lanjutan.');
  }
  const pool: AnyRoleId[] = [...BASIC_CORE_ROLES, ...uniqueAdv];
  while (pool.length < totalPlayers) {
    pool.push('VILLAGER');
  }
  return pool;
}

/**
 * Pure uniform initial human role assignment across DISTINCT role types in the match.
 * Multiple Villager copies do NOT increase Villager's probability.
 * No historical match weighting is used.
 */
export function assignAdvancedRolesUniformly(
  totalPlayers: number,
  selectedAdvancedRoles: AdvancedRoleId[],
): { humanRole: AnyRoleId; botRoles: AnyRoleId[]; distinctRoleTypes: AnyRoleId[] } {
  const fullPool = buildAdvancedRolePool(totalPlayers, selectedAdvancedRoles);
  const distinctRoleTypes = [...new Set(fullPool)];
  const humanRole = distinctRoleTypes[crypto.randomInt(0, distinctRoleTypes.length)];

  const remaining = [...fullPool];
  const idx = remaining.indexOf(humanRole);
  if (idx >= 0) remaining.splice(idx, 1);

  return {
    humanRole,
    botRoles: secureShuffle(remaining),
    distinctRoleTypes,
  };
}

export function validateAdvancedRoles(
  players: InternalAdvPlayer[],
  totalPlayers: number,
  selectedAdvancedRoles: AdvancedRoleId[],
): boolean {
  if (players.length !== totalPlayers) return false;
  const counts = new Map<AnyRoleId, number>();
  for (const p of players) {
    if (!p.role || !(p.role in ALL_ROLES_INFO)) return false;
    counts.set(p.role, (counts.get(p.role) ?? 0) + 1);
  }
  const requiredUnique: AnyRoleId[] = [
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
    ...new Set(selectedAdvancedRoles),
  ];
  for (const role of requiredUnique) {
    if (counts.get(role) !== 1) return false;
  }
  const expectedVillagers = totalPlayers - requiredUnique.length;
  return counts.get('VILLAGER') === expectedVillagers;
}

function addHostMessage(
  session: AdvancedGameSession,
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
  if (session.hostMessages.length > 100) {
    session.hostMessages = session.hostMessages.slice(-100);
  }
}

function getLiving(session: AdvancedGameSession): InternalAdvPlayer[] {
  return session.players.filter((p) => p.alive);
}

function getById(session: AdvancedGameSession, id: string | null | undefined): InternalAdvPlayer | null {
  if (!id) return null;
  return session.players.find((p) => p.id === id) ?? null;
}

function getHuman(session: AdvancedGameSession): InternalAdvPlayer {
  const h = session.players.find((p) => p.isHuman);
  if (!h) throw new Error('Pemain utama tidak ditemui.');
  return h;
}

function findCurrentRoleHolder(
  session: AdvancedGameSession,
  role: AnyRoleId,
  aliveOnly = true,
): InternalAdvPlayer | null {
  return (
    session.players.find((p) => p.role === role && (!aliveOnly || p.alive)) ?? null
  );
}

function isDetektifAlive(session: AdvancedGameSession): boolean {
  return session.players.some((p) => p.role === 'DETEKTIF' && p.alive);
}

function adjustSuspicion(session: AdvancedGameSession, playerId: string, delta: number): void {
  const cur = session.botMemory.suspicion[playerId] ?? 1;
  session.botMemory.suspicion[playerId] = Math.max(0.2, Math.min(12, cur + delta));
}

function computeNightSequenceForSession(
  selectedAdvancedRoles: AdvancedRoleId[],
  round: number,
  thiefHasStolen: boolean,
  _hasEnviousReady: boolean,
): AnyNightSequenceRole[] {
  const set = new Set<AdvancedRoleId>(selectedAdvancedRoles);
  return ADVANCED_NIGHT_SEQUENCE.filter((role) => {
    if (role === 'THIEF') return round === 1 && set.has('THIEF') && !thiefHasStolen;
    if (role === 'GUARDIAN') return set.has('GUARDIAN');
    if (role === 'DEVIL') return set.has('DEVIL');
    if (role === 'ENVIOUS') return set.has('ENVIOUS');
    if (role === 'COPIER') return round === 1 && set.has('COPIER');
    return true;
  });
}

function isEnviousReadyToChoose(p: InternalAdvPlayer | null): boolean {
  return Boolean(
    p && p.alive && p.role === 'ENVIOUS' && p.enviousState === 'ENVIOUS' && p.enviousNightsSpent >= 3,
  );
}

/**
 * Central death-resolution processor with visited Set to guarantee:
 * - No duplicate deaths
 * - No infinite death loops
 * - Guardian death immediately clears protection without killing protected player
 * - Devil death kills Shadow Bond target EXCEPT if that target directly killed Devil
 * - Copier dies simultaneously when its permanent target dies
 * - Envious resets immediately to ENVIOUS (Evil) when loved player dies
 */
interface DeathEvent {
  victimId: string;
  reason: string;
  directKillerId: string | null;
}

function processDeathQueue(
  session: AdvancedGameSession,
  initialDeaths: DeathEvent[],
): { deadIds: string[]; cascadeLogs: string[] } {
  const lang = getAdvSessionLang(session);
  const queue: DeathEvent[] = [...initialDeaths];
  const processed = new Set<string>();
  const deadIds: string[] = [];
  const cascadeLogs: string[] = [];

  while (queue.length > 0) {
    const ev = queue.shift()!;
    if (processed.has(ev.victimId)) continue;
    const victim = getById(session, ev.victimId);
    if (!victim || !victim.alive) continue;

    processed.add(victim.id);
    victim.alive = false;
    victim.eliminatedAtRound = session.round;
    victim.eliminatedReason = ev.reason;
    deadIds.push(victim.id);

    // 1. Guardian dies -> protection vanishes immediately (protected target stays alive!)
    if (victim.role === 'GUARDIAN') {
      session.guardianCurrentProtectedId = null;
    }

    // 2. Devil dies -> Shadow Bond victim dies EXCEPT when victim directly killed Devil
    if (victim.role === 'DEVIL' && session.devilBondTargetId) {
      const bondId = session.devilBondTargetId;
      session.devilBondTargetId = null;
      if (bondId !== ev.directKillerId) {
        const bonded = getById(session, bondId);
        if (bonded && bonded.alive && !processed.has(bonded.id)) {
          const bondedRole = roleLabel(bonded.role, lang);
          queue.push({
            victimId: bonded.id,
            reason: formatRoleReport(
              lang,
              'Tersingkir akibat Shadow Bond Devil',
              'Eliminated by Devil Shadow Bond',
            ),
            directKillerId: victim.id,
          });
          const ms = `Shadow Bond Devil meragut ${bondedRole} bersama Devil.`;
          const en = `Devil's Shadow Bond dragged ${bondedRole} down with Devil.`;
          cascadeLogs.push(formatRoleReport(lang, ms, en));
          addAdvArchiveEvent(
            session,
            session.round,
            session.phase === 'VOTING' ? 'VOTING' : 'NIGHT',
            `bond_kill_${bonded.id}`,
            'BOND',
            ms,
            en,
            'DEVIL',
          );
        }
      } else {
        const survivor = getById(session, bondId);
        if (survivor) {
          const survivorRole = roleLabel(survivor.role, lang);
          const ms = `${survivorRole} menewaskan Devil secara langsung — bebas daripada Shadow Bond.`;
          const en = `${survivorRole} directly killed Devil — freed from Shadow Bond.`;
          cascadeLogs.push(formatRoleReport(lang, ms, en));
          addAdvArchiveEvent(
            session,
            session.round,
            session.phase === 'VOTING' ? 'VOTING' : 'NIGHT',
            `bond_free_${survivor.id}`,
            'BOND',
            ms,
            en,
            'DEVIL',
          );
        }
      }
    }

    // 3. Copier target dies -> Copier dies simultaneously
    if (session.copierTargetId === victim.id) {
      const copier = findCurrentRoleHolder(session, 'COPIER', true);
      if (copier && !processed.has(copier.id)) {
        const victimRole = roleLabel(victim.role, lang);
        queue.push({
          victimId: copier.id,
          reason: formatRoleReport(
            lang,
            'Tersingkir mengikut sasaran Copier',
            'Eliminated following Copier target',
          ),
          directKillerId: victim.id,
        });
        const ms = `Copier turut tersingkir mengikut kematian ${victimRole}.`;
        const en = `Copier was eliminated following ${victimRole}'s death.`;
        cascadeLogs.push(formatRoleReport(lang, ms, en));
        addAdvArchiveEvent(
          session,
          session.round,
          session.phase === 'VOTING' ? 'VOTING' : 'NIGHT',
          `copier_death_${copier.id}`,
          'COPY',
          ms,
          en,
          'COPIER',
        );
      }
    }

    // 4. Envious loved player dies -> Envious returns immediately to Envious State (Evil)
    for (const p of session.players) {
      if (
        p.alive &&
        p.role === 'ENVIOUS' &&
        p.enviousState === 'LOVING' &&
        p.enviousLovedPlayerId === victim.id
      ) {
        p.enviousState = 'ENVIOUS';
        p.team = 'EVIL';
        p.enviousLovedPlayerId = null;
        p.enviousNightsSpent = 0;
        p.enviousBanner = 'LOST_LOVE';
        session.enviousResetTonightIds.add(p.id);
        const ms = 'The Envious telah kembali ke Envious State.';
        const en = 'The Envious has returned to Envious State.';
        addAdvArchiveEvent(
          session,
          session.round,
          session.phase === 'VOTING' ? 'VOTING' : 'NIGHT',
          `envious_reset_${p.id}`,
          'ENVIOUS',
          ms,
          en,
          'ENVIOUS',
          { hiddenDuringGame: true, visibleToPlayerIds: [p.id] },
        );
        if (p.isHuman) {
          session.myNightActionLog.push(
            formatRoleReport(
              lang,
              'Cinta anda telah hilang! Anda kembali ke ENVIOUS STATE (Evil Team). Lengkapkan 3 malam lagi sebelum memilih semula.',
              'Your love has been lost! You have returned to ENVIOUS STATE (Evil Team). Complete three more nights before choosing again.',
            ),
          );
        }
      }
    }
  }

  return { deadIds, cascadeLogs };
}

/**
 * Centralized victory condition evaluator for Advanced Mode.
 * Always called AFTER all death cascades and role state updates (e.g. Devil bond,
 * Copier link, Envious reset) have been completely resolved.
 */
export function evaluateAdvancedWinCondition(
  session: AdvancedGameSession,
): { winner: 'GOOD' | 'EVIL' | 'JOKER'; reason: string } | null {
  const lang = getAdvSessionLang(session);
  const living = getLiving(session);
  const livingEvil = living.filter((p) => p.team === 'EVIL');
  const livingCopier = findCurrentRoleHolder(session, 'COPIER', true);

  // 1. GOOD TEAM: wins ONLY when every living Evil player AND Copier are eliminated.
  //    Joker (Neutral) does NOT need to be eliminated.
  if (livingEvil.length === 0 && !livingCopier) {
    return {
      winner: 'GOOD',
      reason: formatRoleReport(
        lang,
        'Semua pemain Evil Team dan Copier telah berjaya disingkirkan.',
        'All Evil Team players and Copier have been eliminated.',
      ),
    };
  }

  // 2. EVIL TEAM: depends strictly on the number of living Evil players.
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
  if (livingEvil.length >= 3 && totalAlive <= livingEvil.length + 2) {
    return {
      winner: 'EVIL',
      reason: formatRoleReport(
        lang,
        `Evil Team menang! Hanya tinggal ${totalAlive} pemain hidup termasuk ${livingEvil.length} Evil Team (${evilRoles}).`,
        `Evil Team wins! Only ${totalAlive} living players remain including ${livingEvil.length} Evil Team (${evilRoles}).`,
      ),
    };
  }

  return null;
}

function didPlayerOutcomeWin(
  player: InternalAdvPlayer,
  winner: 'GOOD' | 'EVIL' | 'JOKER',
): boolean {
  if (winner === 'JOKER') return player.role === 'JOKER';
  if (winner === 'GOOD') return player.team === 'GOOD';
  return player.team === 'EVIL';
}

function finalizeAdvancedGame(
  session: AdvancedGameSession,
  winner: 'GOOD' | 'EVIL' | 'JOKER',
  rawReason: string,
  reasonMs?: string,
  reasonEn?: string,
): void {
  const lang = getAdvSessionLang(session);
  const copierHolder = findCurrentRoleHolder(session, 'COPIER', false);
  const copiedTarget =
    copierHolder && session.copierTargetId ? getById(session, session.copierTargetId) : null;
  const copierWon = copiedTarget ? didPlayerOutcomeWin(copiedTarget, winner) : false;

  const baseReason = reasonMs && reasonEn ? formatRoleReport(lang, reasonMs, reasonEn) : rawReason;
  const targetRole = copiedTarget ? roleLabel(copiedTarget.role, lang) : '';
  const reason =
    copierHolder && copiedTarget
      ? `${baseReason} ${formatRoleReport(
          lang,
          `Copier mengikut nasib ${targetRole} dan ${copierWon ? 'turut MENANG' : 'turut KALAH'}.`,
          `Copier followed ${targetRole}'s fate and ${copierWon ? 'also WON' : 'also LOST'}.`,
        )}`
      : baseReason;

  session.phase = 'FINISHED';
  session.winner = winner;
  session.winnerReason = reason;
  session.copierWinnerName = copierHolder && copierWon ? copierHolder.name : null;
  session.nightTransitionMessage = null;
  session.judgeSubPhase = 'NONE';

  const human = getHuman(session);
  const userWon =
    human.role === 'COPIER'
      ? copiedTarget
        ? didPlayerOutcomeWin(copiedTarget, winner)
        : false
      : didPlayerOutcomeWin(human, winner);

  let winnerTitle = lang === 'en' ? 'GOOD TEAM WINS' : 'GOOD TEAM MENANG';
  let resultMessage = '';
  if (winner === 'GOOD') {
    winnerTitle = lang === 'en' ? 'GOOD TEAM WINS' : 'GOOD TEAM MENANG';
    resultMessage = lang === 'en'
      ? (human.role === 'COPIER'
          ? (userWon
              ? `Your copied role (${targetRole}) won with Good Team — you also win as Copier!`
              : `Your copied role (${targetRole || 'none'}) was on the losing side.`)
          : (userWon
              ? 'Congratulations! Your team eliminated all Evil Team players and Copier.'
              : 'Do not give up. Try a new combination of Advanced Roles next match.'))
      : (human.role === 'COPIER'
          ? (userWon
              ? `Role salinan anda (${targetRole}) menang bersama Good Team — anda turut menang sebagai Copier!`
              : `Role salinan anda (${targetRole || 'tiada'}) berada di pihak yang kalah.`)
          : (userWon
              ? 'Tahniah! Strategi pasukan anda berjaya menewaskan semua Evil Team dan Copier.'
              : 'Jangan berputus asa. Cuba gabungan Advanced Roles baharu pada pusingan seterusnya.'));
  } else if (winner === 'EVIL') {
    winnerTitle = lang === 'en' ? 'EVIL TEAM WINS' : 'EVIL TEAM MENANG';
    resultMessage = lang === 'en'
      ? (human.role === 'COPIER'
          ? (userWon
              ? `Your copied role (${targetRole}) won with Evil Team — you also win as Copier!`
              : `Your copied role (${targetRole || 'none'}) was on the losing side.`)
          : (userWon
              ? 'Darkness conquered Ravencrest! You led Evil Team to victory.'
              : 'Evil Team controlled the village this time. Watch Voting patterns carefully next match.'))
      : (human.role === 'COPIER'
          ? (userWon
              ? `Role salinan anda (${targetRole}) menang bersama Evil Team — anda turut menang sebagai Copier!`
              : `Role salinan anda (${targetRole || 'tiada'}) berada di pihak yang kalah.`)
          : (userWon
              ? 'Kegelapan menguasai Ravencrest! Anda berjaya memimpin Evil Team menuju kemenangan.'
              : 'Evil Team berjaya mengawal kampung kali ini. Perhatikan corak Voting dengan lebih teliti.'));
  } else {
    winnerTitle = lang === 'en' ? 'JOKER WINS' : 'JOKER MENANG';
    resultMessage = lang === 'en'
      ? (human.role === 'COPIER' && userWon
          ? `Your copied role (${targetRole}) was Joker — you also win as Copier!`
          : (userWon
              ? 'Masterful deception! You fooled everyone and claimed a solo victory.'
              : 'Everyone was fooled by Joker!'))
      : (human.role === 'COPIER' && userWon
          ? `Role salinan anda (${targetRole}) ialah Joker yang menang — anda turut menang sebagai Copier!`
          : (userWon
              ? 'Muslihat yang sempurna! Anda berjaya memperdaya kampung dan meraih kemenangan tunggal.'
              : 'Semua pihak terpedaya oleh Joker!'));
  }

  const endMsBase = reasonMs ?? rawReason;
  const endEnBase = reasonEn ?? rawReason;
  const copierSuffixMs = copierHolder && copiedTarget
    ? ` Copier mengikut nasib ${roleLabel(copiedTarget.role, 'ms')} dan ${copierWon ? 'turut MENANG' : 'turut KALAH'}.`
    : '';
  const copierSuffixEn = copierHolder && copiedTarget
    ? ` Copier followed ${roleLabel(copiedTarget.role, 'en')}'s fate and ${copierWon ? 'also WON' : 'also LOST'}.`
    : '';

  addAdvArchiveEvent(
    session,
    session.round,
    'GAME_END',
    'game_end',
    'VICTORY',
    `${winner === 'GOOD' ? 'Good Team' : winner === 'EVIL' ? 'Evil Team' : 'Joker'} menang! ${endMsBase}${copierSuffixMs}`,
    `${winner === 'GOOD' ? 'Good Team' : winner === 'EVIL' ? 'Evil Team' : 'Joker'} wins! ${endEnBase}${copierSuffixEn}`,
  );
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
        copierWinnerName: session.copierWinnerName,
        newlyUnlockedAchievements: saved.newlyUnlocked,
        updatedProfile: toPublicProfile(saved.user),
      };
    }
  }
}

export function createAdvancedGameSession(
  ownerUserId: string,
  humanDisplayName: string,
  totalPlayers: number,
  difficulty: DifficultyId,
  selectedAdvancedRoles: AdvancedRoleId[],
): AdvancedGameSession {
  const uniqueAdv = [...new Set(selectedAdvancedRoles)];
  const { humanRole, botRoles, distinctRoleTypes } = assignAdvancedRolesUniformly(
    totalPlayers,
    uniqueAdv,
  );

  const owner = findUserById(ownerUserId);
  const botNamesPool = secureShuffle(ADV_BOT_NAMES).slice(0, totalPlayers - 1);
  const avatarIndices = secureShuffle(
    Array.from({ length: Math.max(totalPlayers, 20) }, (_, i) => i % 10),
  ).slice(0, totalPlayers);

  const seats = secureShuffle([
    { isHuman: true, name: humanDisplayName.trim() || 'Pemain' },
    ...botNamesPool.map((name) => ({ isHuman: false, name })),
  ]);

  let botCursor = 0;
  const players: InternalAdvPlayer[] = seats.map((seat, idx) => {
    const role = seat.isHuman ? humanRole : botRoles[botCursor++];
    return {
      id: `p_${idx + 1}`,
      name: seat.name,
      isHuman: seat.isHuman,
      role,
      originalRole: role,
      team: roleToInitialTeam(role),
      alive: true,
      avatarIndex: avatarIndices[idx],
      selectedAvatarId: seat.isHuman ? owner?.selectedAvatarId : undefined,
      eliminatedAtRound: null,
      eliminatedReason: null,
      enviousState: role === 'ENVIOUS' ? 'ENVIOUS' : null,
      enviousNightsSpent: 0,
      enviousLovedPlayerId: null,
      enviousBanner: null,
    };
  });

  const suspicion: Record<string, number> = {};
  for (const p of players) {
    suspicion[p.id] = 1.0 + crypto.randomInt(0, 40) / 100;
  }

  const session: AdvancedGameSession = {
    id: crypto.randomUUID(),
    mode: 'ADVANCED',
    ownerUserId,
    difficulty,
    totalPlayers,
    selectedAdvancedRoles: uniqueAdv,
    rolesVerified: validateAdvancedRoles(players, totalPlayers, uniqueAdv),
    round: 1,
    phase: 'ROLE_REVEAL',
    players,
    botMemory: {
      suspicion,
      savedBeforeIds: new Set<string>(),
      lastDoctorSaveId: null,
    },
    hostMessages: [],
    myNightActionLog: [],
    myPowerUpClues: [],
    revealedClueLetters: {},
    lastMorningSummary: [],
    lastMorningRoleReports: [],
    activeNightSequence: [],
    nightStepIndex: 0,
    nightTurnStatuses: {},
    aliveAtNightStartIds: new Set<string>(),
    nightTransitionMessage: null,
    pendingNightActions: emptyAdvNightActions(),
    doctorSelfHealUsed: false,
    guardianLastTargetId: null,
    guardianCurrentProtectedId: null,
    guardianBrokenByDevilThisNight: false,
    devilBondTargetId: null,
    copierTargetId: null,
    thiefHasStolen: false,
    thiefStolenFromName: null,
    thiefAttemptedIds: new Set<string>(),
    thiefFormerHolderIds: new Set<string>(),
    enviousResetTonightIds: new Set<string>(),
    judgeSubPhase: 'NONE',
    judgeDeclinedThisRound: false,
    judgeStatusNote: null,
    tiedCandidateIds: [],
    votes: {},
    lastVoteTally: [],
    voteOutcomeText: null,
    lastVoteEliminatedId: null,
    winner: null,
    winnerReason: null,
    copierWinnerName: null,
    recorded: false,
    cachedResult: null,
    createdAt: nowTime(),
    reportArchive: [],
    reportEventKeys: new Set<string>(),
    nightFlagsRound: 1,
    nightGuardianResolved: false,
    nightDevilResolved: false,
    nightKillerDoctorResolved: false,
    nightDetectiveResolved: false,
    nightSeerResolved: false,
    nightCopierResolved: false,
    nightEnviousResolved: false,
    nightPendingReports: [],
    nightAllDeadIds: new Set<string>(),
    nightPendingWin: null,
  };

  addHostMessage(
    session,
    'HOST',
    'HOST',
    `Mod Lanjutan bermula! ${totalPlayers} pemain (${distinctRoleTypes.length} jenis peranan unik dengan peluang saksama 1/${distinctRoleTypes.length} untuk anda). Semak peranan rahsia anda sebelum malam pertama.`,
    'gold',
  );

  for (const [k, v] of ACTIVE_ADV_GAMES.entries()) {
    if (v.ownerUserId === ownerUserId) ACTIVE_ADV_GAMES.delete(k);
  }
  ACTIVE_ADV_GAMES.set(session.id, session);
  return session;
}

export function getActiveAdvancedGameForUser(userId: string): AdvancedGameSession | null {
  for (const s of ACTIVE_ADV_GAMES.values()) {
    if (s.ownerUserId === userId) return s;
  }
  return null;
}

export function getAdvancedGameByIdForUser(
  gameId: string,
  userId: string,
): AdvancedGameSession | null {
  const s = ACTIVE_ADV_GAMES.get(gameId);
  if (!s || s.ownerUserId !== userId) return null;
  return s;
}

export function hasAdvancedGame(gameId: string): boolean {
  return ACTIVE_ADV_GAMES.has(gameId);
}

export function deleteAdvancedGameForUser(userId: string, gameId?: string): void {
  if (gameId) {
    const existing = ACTIVE_ADV_GAMES.get(gameId);
    if (existing && existing.ownerUserId === userId) ACTIVE_ADV_GAMES.delete(gameId);
    return;
  }
  for (const [k, v] of ACTIVE_ADV_GAMES.entries()) {
    if (v.ownerUserId === userId) ACTIVE_ADV_GAMES.delete(k);
  }
}

function getCurrentNightRole(session: AdvancedGameSession): AnyNightSequenceRole | null {
  if (session.phase !== 'NIGHT_ACTION') return null;
  return session.activeNightSequence[session.nightStepIndex] ?? null;
}

function isRoleAliveAtNightStart(
  session: AdvancedGameSession,
  role: AnyNightSequenceRole,
): boolean {
  // Thief & post-Thief steals must check CURRENT role holder dynamically!
  const holder = findCurrentRoleHolder(session, role, false);
  if (!holder) return false;
  if (role === 'THIEF') return !session.thiefHasStolen && holder.alive;
  if (role === 'ENVIOUS') return holder.alive;
  if (session.round === 1 && session.selectedAdvancedRoles.includes('THIEF')) {
    return holder.alive;
  }
  return session.aliveAtNightStartIds.has(holder.id) && holder.alive;
}

function isHumanActiveForRole(
  session: AdvancedGameSession,
  role: AnyNightSequenceRole,
): boolean {
  const human = getHuman(session);
  if (!human.alive || human.role !== role) return false;
  if (role === 'THIEF') return !session.thiefHasStolen;
  if (role === 'ENVIOUS') return isEnviousReadyToChoose(human);
  return true;
}

function initNightStatuses(seq: AnyNightSequenceRole[]): Partial<Record<AnyNightSequenceRole, NightTurnStatus>> {
  const out: Partial<Record<AnyNightSequenceRole, NightTurnStatus>> = {};
  for (const r of seq) out[r] = 'WAITING';
  return out;
}

export function startAdvancedNightPhase(session: AdvancedGameSession): void {
  if (session.phase === 'FINISHED') return;

  const isFirstNight = session.phase === 'ROLE_REVEAL';
  if (!isFirstNight) {
    session.round += 1;
  }

  session.aliveAtNightStartIds = new Set(getLiving(session).map((p) => p.id));
  session.nightTransitionMessage = null;
  session.pendingNightActions = emptyAdvNightActions();
  session.guardianCurrentProtectedId = null;
  session.guardianBrokenByDevilThisNight = false;
  session.votes = {};
  session.lastVoteTally = [];
  session.voteOutcomeText = null;
  session.lastVoteEliminatedId = null;
  session.judgeSubPhase = 'NONE';
  session.judgeDeclinedThisRound = false;
  session.judgeStatusNote = null;
  session.tiedCandidateIds = [];
  session.enviousResetTonightIds = new Set<string>();
  // Reset per-night immediate resolution trackers
  session.nightFlagsRound = session.round;
  session.nightGuardianResolved = false;
  session.nightDevilResolved = false;
  session.nightKillerDoctorResolved = false;
  session.nightDetectiveResolved = false;
  session.nightSeerResolved = false;
  session.nightCopierResolved = false;
  session.nightEnviousResolved = false;
  session.nightPendingReports = [];
  session.nightAllDeadIds = new Set<string>();
  session.nightPendingWin = null;

  const lang = getAdvSessionLang(session);
  const enviousHolder = findCurrentRoleHolder(session, 'ENVIOUS', true);
  const seq = computeNightSequenceForSession(
    session.selectedAdvancedRoles,
    session.round,
    session.thiefHasStolen,
    isEnviousReadyToChoose(enviousHolder),
  );
  session.activeNightSequence = seq;
  session.nightTurnStatuses = initNightStatuses(seq);
  session.phase = 'NIGHT_ACTION';

  // Mark dead roles as SKIPPED immediately (except Thief on Night 1 if active)
  for (const r of seq) {
    if (!isRoleAliveAtNightStart(session, r)) {
      session.nightTurnStatuses[r] = 'SKIPPED';
    }
  }

  let firstIdx = -1;
  for (let i = 0; i < seq.length; i += 1) {
    if (session.nightTurnStatuses[seq[i]] !== 'SKIPPED') {
      firstIdx = i;
      break;
    }
  }

  if (firstIdx === -1) {
    session.nightStepIndex = seq.length;
    resolveAdvancedNightPhase(session);
    return;
  }

  session.nightStepIndex = firstIdx;
  const firstRole = seq[firstIdx];
  session.nightTurnStatuses[firstRole] = 'IN_PROGRESS';
  session.nightTransitionMessage =
    lang === 'en'
      ? `${ADV_NIGHT_META[firstRole].displayLabel}'s turn has begun...`
      : `Giliran ${ADV_NIGHT_META[firstRole].displayLabel} bermula...`;

  addHostMessage(
    session,
    'HOST',
    'HOST',
    lang === 'en'
      ? (isFirstNight
          ? `Night 1 of Advanced Mode begins. First turn: ${ADV_NIGHT_META[firstRole].displayLabel}.`
          : `Night ${session.round} begins. First turn: ${ADV_NIGHT_META[firstRole].displayLabel}.`)
      : (isFirstNight
          ? `Malam pertama Advanced Mode tiba. Giliran pertama: ${ADV_NIGHT_META[firstRole].displayLabel}.`
          : `Malam ${session.round} tiba. Giliran pertama: ${ADV_NIGHT_META[firstRole].displayLabel}.`),
    'violet',
  );
}

/**
 * Executes a Thief role steal between current Thief and target player.
 * Returns { swappedWithVillager: boolean, newThief: InternalAdvPlayer | null, stolenRole: AnyRoleId }
 */
export function executeThiefSteal(
  session: AdvancedGameSession,
  thief: InternalAdvPlayer,
  target: InternalAdvPlayer,
): { swappedWithVillager: boolean; stolenRole: AnyRoleId } {
  const lang = getAdvSessionLang(session);
  session.thiefAttemptedIds.add(target.id);
  session.thiefFormerHolderIds.add(thief.id);

  if (target.role === 'VILLAGER') {
    // Exchange identities — original Villager becomes The Thief and gets to steal!
    thief.role = 'VILLAGER';
    thief.team = 'GOOD';
    thief.enviousState = null;
    thief.enviousNightsSpent = 0;
    thief.enviousLovedPlayerId = null;
    thief.enviousBanner = null;

    target.role = 'THIEF';
    target.team = 'NEUTRAL';
    target.enviousState = null;
    target.enviousNightsSpent = 0;
    target.enviousLovedPlayerId = null;
    target.enviousBanner = null;

    const ms = 'The Thief telah bertukar tempat dengan Villager.';
    const en = 'The Thief has exchanged roles with a Villager.';
    addAdvArchiveEvent(
      session,
      session.round,
      'NIGHT',
      `thief_swap_${thief.id}_${target.id}`,
      'TRANSFORM',
      ms,
      en,
      'THIEF',
      { hiddenDuringGame: true, visibleToPlayerIds: [thief.id, target.id] },
    );

    if (thief.isHuman) {
      session.myNightActionLog.push(formatRoleReport(lang, ms, en));
    }
    if (target.isHuman) {
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          'The Thief telah bertukar tempat dengan anda — kini anda ialah The Thief.',
          'The Thief exchanged roles with you — you are now The Thief.',
        ),
      );
    }

    // Check if there is any non-attempted living player left for new Thief
    const anyLeft = getLiving(session).some(
      (p) =>
        p.id !== target.id &&
        !session.thiefAttemptedIds.has(p.id) &&
        !session.thiefFormerHolderIds.has(p.id),
    );
    if (!anyLeft) {
      session.thiefHasStolen = true;
    }
    return { swappedWithVillager: true, stolenRole: 'VILLAGER' };
  }

  // Non-Villager special role: Thief steals it permanently, owner becomes Villager!
  const stolenRole = target.role;

  thief.role = stolenRole;
  if (stolenRole === 'ENVIOUS') {
    thief.team = 'EVIL';
    thief.enviousState = 'ENVIOUS';
    thief.enviousNightsSpent = 0;
    thief.enviousLovedPlayerId = null;
    thief.enviousBanner = null;
  } else {
    thief.team = roleToInitialTeam(stolenRole);
    thief.enviousState = null;
    thief.enviousNightsSpent = 0;
    thief.enviousLovedPlayerId = null;
    thief.enviousBanner = null;
  }
  if (stolenRole === 'COPIER') {
    session.copierTargetId = null;
  }

  target.role = 'VILLAGER';
  target.team = 'GOOD';
  target.enviousState = null;
  target.enviousNightsSpent = 0;
  target.enviousLovedPlayerId = null;
  target.enviousBanner = null;

  session.thiefHasStolen = true;
  session.thiefStolenFromName = target.name;

  const stolenLabel = roleLabel(stolenRole, lang);
  const ms = `The Thief telah mencuri role ${roleLabel(stolenRole, 'ms')}.`;
  const en = `The Thief has stolen the ${roleLabel(stolenRole, 'en')} role.`;
  addAdvArchiveEvent(
    session,
    session.round,
    'NIGHT',
    `thief_steal_${stolenRole}`,
    'TRANSFORM',
    ms,
    en,
    'THIEF',
    { hiddenDuringGame: true, visibleToPlayerIds: [thief.id, target.id] },
  );

  if (thief.isHuman) {
    session.myNightActionLog.push(formatRoleReport(lang, ms, en));
  }
  if (target.isHuman) {
    session.myNightActionLog.push(
      formatRoleReport(
        lang,
        `Role ${stolenLabel} anda telah dicuri oleh The Thief — kini anda ialah Villager.`,
        `Your ${stolenLabel} role was stolen by The Thief — you are now a Villager.`,
      ),
    );
  }

  return { swappedWithVillager: false, stolenRole };
}

function getValidTargetsForRole(
  session: AdvancedGameSession,
  actor: InternalAdvPlayer,
  role: AnyNightSequenceRole,
): InternalAdvPlayer[] {
  const living = getLiving(session);
  if (role === 'THIEF') {
    return living.filter(
      (p) =>
        p.id !== actor.id &&
        !session.thiefAttemptedIds.has(p.id) &&
        !session.thiefFormerHolderIds.has(p.id),
    );
  }
  if (role === 'GUARDIAN') {
    const eligible = living.filter(
      (p) => p.id !== actor.id && p.id !== session.guardianLastTargetId,
    );
    return eligible.length > 0 ? eligible : living.filter((p) => p.id !== actor.id);
  }
  if (role === 'DOKTOR') {
    return session.doctorSelfHealUsed
      ? living.filter((p) => p.id !== actor.id)
      : living;
  }
  return living.filter((p) => p.id !== actor.id);
}

function computeSingleAdvBotNightAction(
  session: AdvancedGameSession,
  role: AnyNightSequenceRole,
): { keepStepInProgress?: boolean } {
  const actor = findCurrentRoleHolder(session, role, true);
  if (!actor || actor.isHuman) return {};
  const diff = session.difficulty;
  const mem = session.botMemory;
  const targets = getValidTargetsForRole(session, actor, role);
  if (targets.length === 0) return {};

  if (role === 'THIEF') {
    const chosen = pickRandom(targets);
    const outcome = executeThiefSteal(session, actor, chosen);
    if (outcome.swappedWithVillager && !session.thiefHasStolen) {
      return { keepStepInProgress: true };
    }
    return {};
  }

  if (role === 'GUARDIAN') {
    const chosen =
      diff === 'EASY'
        ? pickRandom(targets)
        : weightedPick(targets, (p) => {
            const trust = Math.max(0.4, 5 - (mem.suspicion[p.id] ?? 1));
            const proven = mem.savedBeforeIds.has(p.id) ? 1.8 : 1.0;
            return diff === 'HARD' ? trust * proven : trust;
          });
    session.pendingNightActions.guardianTargetId = chosen.id;
    session.guardianCurrentProtectedId = chosen.id;
    session.guardianLastTargetId = chosen.id;
    return {};
  }

  if (role === 'DEVIL') {
    const chosen =
      diff === 'EASY'
        ? pickRandom(targets)
        : weightedPick(targets, (p) => {
            const impact = Math.max(0.4, 5.5 - (mem.suspicion[p.id] ?? 1));
            return diff === 'HARD' ? impact : 1 + impact * 0.4;
          });
    session.pendingNightActions.devilTargetId = chosen.id;
    session.devilBondTargetId = chosen.id;
    // Shadow Bond breaks Guardian protection if Devil targets the exact same player!
    if (
      session.guardianCurrentProtectedId &&
      session.guardianCurrentProtectedId === chosen.id
    ) {
      session.guardianCurrentProtectedId = null;
      session.guardianBrokenByDevilThisNight = true;
    }
    return {};
  }

  if (role === 'PEMBUNUH') {
    // Killer may accidentally target ANY living other player (including Evil!)
    const chosen =
      diff === 'EASY'
        ? pickRandom(targets)
        : weightedPick(targets, (p) => {
            const lowSus = Math.max(0.4, 6 - (mem.suspicion[p.id] ?? 1));
            const savedPenalty = mem.savedBeforeIds.has(p.id) ? 0.65 : 1.0;
            return (diff === 'HARD' ? lowSus : 1 + lowSus * 0.4) * savedPenalty;
          });
    session.pendingNightActions.pembunuhTargetId = chosen.id;
    return {};
  }

  if (role === 'DOKTOR') {
    let pool = targets;
    if (diff !== 'EASY') {
      const nonRepeat = targets.filter((t) => t.id !== mem.lastDoctorSaveId);
      if (nonRepeat.length > 0) pool = nonRepeat;
    }
    const chosen =
      diff === 'EASY'
        ? pickRandom(pool)
        : weightedPick(pool, (p) => {
            if (p.id === actor.id) return diff === 'HARD' ? 1.5 : 1.05;
            const trust = Math.max(0.5, 4.5 - (mem.suspicion[p.id] ?? 1));
            const proven = mem.savedBeforeIds.has(p.id) ? 1.8 : 1.0;
            return trust * proven;
          });
    session.pendingNightActions.doktorTargetId = chosen.id;
    mem.lastDoctorSaveId = chosen.id;
    if (chosen.id === actor.id) session.doctorSelfHealUsed = true;
    return {};
  }

  if (role === 'DETEKTIF') {
    const chosen =
      diff === 'EASY'
        ? pickRandom(targets)
        : weightedPick(targets, (p) => {
            if (mem.savedBeforeIds.has(p.id)) return diff === 'HARD' ? 0.15 : 0.35;
            return Math.pow(mem.suspicion[p.id] ?? 1, diff === 'HARD' ? 2.1 : 1.2);
          });
    session.pendingNightActions.detektifTargetId = chosen.id;
    return {};
  }

  if (role === 'PERAMAL') {
    const maxSus = Math.max(...targets.map((t) => mem.suspicion[t.id] ?? 1));
    const predictPct =
      diff === 'EASY'
        ? 55
        : diff === 'NORMAL'
        ? session.round === 1
          ? 20
          : 40
        : maxSus >= 3.0 || getLiving(session).length <= 6
        ? 65
        : 20;
    const wants = crypto.randomInt(0, 100) < predictPct;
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
      const neutralChance = diff === 'EASY' ? 40 : 20;
      session.pendingNightActions.peramalPredictedTeam =
        crypto.randomInt(0, 100) < neutralChance ? 'NEUTRAL' : 'EVIL';
    }
    return {};
  }

  if (role === 'COPIER') {
    const chosen =
      diff === 'EASY'
        ? pickRandom(targets)
        : weightedPick(targets, (p) => Math.max(0.5, 4 - (mem.suspicion[p.id] ?? 1)));
    session.pendingNightActions.copierTargetId = chosen.id;
    session.copierTargetId = chosen.id;
    return {};
  }

  if (role === 'ENVIOUS') {
    if (!isEnviousReadyToChoose(actor)) {
      session.pendingNightActions.enviousLovedTargetId = null;
      return {};
    }
    const chosen =
      diff === 'EASY'
        ? pickRandom(targets)
        : weightedPick(targets, (p) => Math.max(0.5, 4.5 - (mem.suspicion[p.id] ?? 1)));
    session.pendingNightActions.enviousLovedTargetId = chosen.id;
    return {};
  }

  return {};
}

function isAdvRoleCurrentlyAlive(
  session: AdvancedGameSession,
  role: AnyNightSequenceRole,
): boolean {
  const holder = findCurrentRoleHolder(session, role, false);
  if (!holder || !holder.alive) return false;
  if (role === 'THIEF') return !session.thiefHasStolen;
  if (role === 'ENVIOUS') return holder.alive;
  return true;
}

function isGuardianActiveProtectionNow(
  session: AdvancedGameSession,
  targetId: string,
): boolean {
  const guardianHolder = findCurrentRoleHolder(session, 'GUARDIAN', false);
  const gAlive = Boolean(guardianHolder && guardianHolder.alive);
  return gAlive && session.guardianCurrentProtectedId === targetId;
}

function pushAdvPendingReport(
  session: AdvancedGameSession,
  item: MorningRoleReportItem,
): void {
  const existingIdx = session.nightPendingReports.findIndex((r) => r.role === item.role);
  if (existingIdx >= 0) {
    session.nightPendingReports[existingIdx] = item;
  } else {
    session.nightPendingReports.push(item);
  }
}

function ensureAdvNightFlagsForRound(session: AdvancedGameSession): void {
  if (session.nightFlagsRound === session.round) return;
  session.nightFlagsRound = session.round;
  session.nightGuardianResolved = false;
  session.nightDevilResolved = false;
  session.nightKillerDoctorResolved = false;
  session.nightDetectiveResolved = false;
  session.nightSeerResolved = false;
  session.nightCopierResolved = false;
  session.nightEnviousResolved = false;
  session.nightPendingReports = [];
  session.nightAllDeadIds = new Set<string>();
  session.nightPendingWin = null;
}

function resolveAdvGuardianStep(session: AdvancedGameSession): void {
  ensureAdvNightFlagsForRound(session);
  if (session.nightGuardianResolved) return;
  session.nightGuardianResolved = true;
  if (!session.selectedAdvancedRoles.includes('GUARDIAN')) return;

  const lang = getAdvSessionLang(session);
  const guardianHolder = findCurrentRoleHolder(session, 'GUARDIAN', false);
  if (!guardianHolder) return;

  if (!guardianHolder.alive && !session.pendingNightActions.guardianTargetId) {
    const ms = 'Guardian tidak bertindak kerana telah tersingkir.';
    const en = 'Guardian did not act because Guardian is already eliminated.';
    pushAdvPendingReport(session, {
      role: 'GUARDIAN',
      displayLabel: 'GUARDIAN',
      malayName: 'Guardian',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: formatRoleReport(lang, ms, en),
    });
    return;
  }

  if (session.guardianBrokenByDevilThisNight) {
    const ms = 'Perlindungan Guardian dipatahkan oleh Shadow Bond Devil.';
    const en = 'Guardian protection was broken by Devil Shadow Bond.';
    pushAdvPendingReport(session, {
      role: 'GUARDIAN',
      displayLabel: 'GUARDIAN',
      malayName: 'Guardian',
      acted: true,
      eliminatedBefore: false,
      outcomeKind: 'FAILED',
      statusLabel: lang === 'en' ? 'Broken by Devil' : 'Dipatahkan Devil',
      summaryText: formatRoleReport(lang, ms, en),
    });
    addAdvArchiveEvent(session, session.round, 'NIGHT', 'guardian_broken', 'BLOCK', ms, en, 'GUARDIAN');
    return;
  }

  if (session.pendingNightActions.guardianTargetId) {
    const target = getById(session, session.pendingNightActions.guardianTargetId);
    if (guardianHolder.alive && !session.guardianBrokenByDevilThisNight && !session.guardianCurrentProtectedId && target) {
      session.guardianCurrentProtectedId = target.id;
    }
    const tRole = target ? roleLabel(target.role, lang) : '';
    const ms = target ? `Guardian telah melindungi ${tRole} malam ini.` : 'Guardian menetapkan perlindungan malam ini.';
    const en = target ? `Guardian protected ${tRole} tonight.` : 'Guardian set a protection tonight.';
    pushAdvPendingReport(session, {
      role: 'GUARDIAN',
      displayLabel: 'GUARDIAN',
      malayName: 'Guardian',
      acted: true,
      eliminatedBefore: false,
      outcomeKind: 'SAVED',
      statusLabel: lang === 'en' ? 'Protected' : 'Melindungi',
      summaryText: formatRoleReport(lang, ms, en),
    });
    addAdvArchiveEvent(session, session.round, 'NIGHT', 'guardian_protect', 'SAVE', ms, en, 'GUARDIAN');
  }
}

function resolveAdvDevilStep(session: AdvancedGameSession): void {
  if (session.nightDevilResolved) return;
  session.nightDevilResolved = true;
  if (!session.selectedAdvancedRoles.includes('DEVIL')) return;

  const lang = getAdvSessionLang(session);
  const devilHolder = findCurrentRoleHolder(session, 'DEVIL', false);
  if (!devilHolder) return;

  if (session.pendingNightActions.devilTargetId) {
    const target = getById(session, session.pendingNightActions.devilTargetId);
    if (devilHolder.alive && target) {
      if (!session.devilBondTargetId) {
        session.devilBondTargetId = target.id;
      }
      if (session.guardianCurrentProtectedId && session.guardianCurrentProtectedId === target.id) {
        session.guardianCurrentProtectedId = null;
        session.guardianBrokenByDevilThisNight = true;
      }
    }
    const tRole = target ? roleLabel(target.role, lang) : '';
    const ms = target
      ? `Devil mengikat Shadow Bond pada ${tRole}.`
      : 'Devil telah memeterai ikatan Shadow Bond malam ini.';
    const en = target
      ? `Devil bound ${tRole} with Shadow Bond.`
      : 'Devil sealed a Shadow Bond tonight.';
    pushAdvPendingReport(session, {
      role: 'DEVIL',
      displayLabel: 'DEVIL',
      malayName: 'Devil',
      acted: true,
      eliminatedBefore: false,
      outcomeKind: 'ACTION',
      statusLabel: 'Shadow Bond',
      summaryText: formatRoleReport(lang, ms, en),
    });
    addAdvArchiveEvent(session, session.round, 'NIGHT', 'devil_bond', 'BOND', ms, en, 'DEVIL');
    // Update Guardian report if Devil broke Guardian protection after Guardian step
    if (session.guardianBrokenByDevilThisNight) {
      session.nightGuardianResolved = false;
      resolveAdvGuardianStep(session);
    }
  }
}

function resolveAdvKillerDoctorStep(session: AdvancedGameSession): void {
  if (session.nightKillerDoctorResolved) return;
  session.nightKillerDoctorResolved = true;

  const lang = getAdvSessionLang(session);
  const killerHolder = findCurrentRoleHolder(session, 'PEMBUNUH', false);
  const doctorHolder = findCurrentRoleHolder(session, 'DOKTOR', false);
  const actions = session.pendingNightActions;

  const attackTarget = killerHolder ? getById(session, actions.pembunuhTargetId) : null;
  const saveTarget = doctorHolder ? getById(session, actions.doktorTargetId) : null;

  if (killerHolder && attackTarget && attackTarget.alive) {
    const victimRole = roleLabel(attackTarget.role, lang);
    if (isGuardianActiveProtectionNow(session, attackTarget.id)) {
      const ms = `Killer menyerang ${victimRole}, tetapi serangan dihalang oleh Guardian.`;
      const en = `Killer attacked ${victimRole}, but Guardian blocked the attack.`;
      pushAdvPendingReport(session, {
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: lang === 'en' ? 'Blocked by Guardian' : 'Dihalang Guardian',
        summaryText: formatRoleReport(lang, ms, en),
      });
      session.botMemory.savedBeforeIds.add(attackTarget.id);
      adjustSuspicion(session, attackTarget.id, -1.5);
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'killer_blocked_guardian', 'BLOCK', ms, en, 'PEMBUNUH');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'gold');
    } else if (saveTarget && saveTarget.id === attackTarget.id) {
      const ms = `Killer menyerang ${victimRole}, tetapi Doctor berjaya menyelamatkan ${victimRole}.`;
      const en = `Killer attacked ${victimRole}, but Doctor saved ${victimRole}.`;
      pushAdvPendingReport(session, {
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: lang === 'en' ? 'Saved by Doctor' : 'Diselamatkan Doctor',
        summaryText: formatRoleReport(lang, ms, en),
      });
      session.botMemory.savedBeforeIds.add(attackTarget.id);
      adjustSuspicion(session, attackTarget.id, -1.5);
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'killer_saved_doctor', 'SAVE', ms, en, 'PEMBUNUH');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'gold');
    } else {
      // Immediate death — dead roles cannot act later this night!
      const res = processDeathQueue(session, [
        {
          victimId: attackTarget.id,
          reason: formatRoleReport(
            lang,
            'Dibunuh oleh Killer pada waktu malam',
            'Killed by Killer at night',
          ),
          directKillerId: killerHolder.id,
        },
      ]);
      res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
      const ms = `Killer telah membunuh ${victimRole}.`;
      const en = `Killer killed ${victimRole}.`;
      const text = formatRoleReport(lang, ms, en);
      pushAdvPendingReport(session, {
        role: 'PEMBUNUH',
        displayLabel: 'KILLER',
        malayName: 'Killer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Killed' : 'Membunuh',
        summaryText: text,
      });
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'killer_kill', 'KILL', ms, en, 'PEMBUNUH');
      addHostMessage(session, 'HOST', 'HOST', text, 'danger');
      for (const note of res.cascadeLogs) {
        addHostMessage(session, 'HOST', 'HOST', note, 'violet');
      }
    }
  } else {
    const alive = Boolean(killerHolder && killerHolder.alive);
    const ms = alive
      ? 'Killer tidak melakukan serangan malam ini.'
      : 'Killer tidak bertindak kerana telah tersingkir.';
    const en = alive
      ? 'Killer did not attack tonight.'
      : 'Killer could not act because Killer is already eliminated.';
    pushAdvPendingReport(session, {
      role: 'PEMBUNUH',
      displayLabel: 'KILLER',
      malayName: 'Killer',
      acted: false,
      eliminatedBefore: !alive,
      outcomeKind: alive ? 'NO_ACTION' : 'ELIMINATED',
      statusLabel: alive ? (lang === 'en' ? 'No Action' : 'Tiada Tindakan') : (lang === 'en' ? 'Eliminated' : 'Tersingkir'),
      summaryText: formatRoleReport(lang, ms, en),
    });
  }

  // Doctor report (role-vs-role only)
  if (doctorHolder && saveTarget) {
    if (saveTarget.id === doctorHolder.id) {
      session.doctorSelfHealUsed = true;
    }
    const savedRole = roleLabel(saveTarget.role, lang);
    const savedKiller = Boolean(
      attackTarget && attackTarget.id === saveTarget.id && !session.nightAllDeadIds.has(attackTarget.id),
    );
    const ms = savedKiller
      ? `Doctor berjaya menyelamatkan ${savedRole} daripada serangan Killer.`
      : `Doctor telah melindungi ${savedRole} malam ini.`;
    const en = savedKiller
      ? `Doctor saved ${savedRole} from Killer's attack.`
      : `Doctor protected ${savedRole} tonight.`;
    pushAdvPendingReport(session, {
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: true,
      eliminatedBefore: false,
      outcomeKind: savedKiller ? 'SAVED' : 'ACTION',
      statusLabel: savedKiller
        ? (lang === 'en' ? 'Saved Target' : 'Berjaya Selamatkan')
        : (lang === 'en' ? 'Protected' : 'Melindungi'),
      summaryText: formatRoleReport(lang, ms, en),
    });
    if (!savedKiller) {
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'doctor_protect', 'SAVE', ms, en, 'DOKTOR');
    }
  } else {
    const alive = Boolean(doctorHolder && doctorHolder.alive);
    const ms = alive
      ? 'Doctor tidak menyelamatkan sesiapa malam ini.'
      : 'Doctor tidak bertindak kerana telah tersingkir.';
    const en = alive
      ? 'Doctor did not save anyone tonight.'
      : 'Doctor could not act because Doctor is already eliminated.';
    pushAdvPendingReport(session, {
      role: 'DOKTOR',
      displayLabel: 'DOCTOR',
      malayName: 'Doctor',
      acted: false,
      eliminatedBefore: !alive,
      outcomeKind: alive ? 'NO_ACTION' : 'ELIMINATED',
      statusLabel: alive ? (lang === 'en' ? 'No Action' : 'Tiada Tindakan') : (lang === 'en' ? 'Eliminated' : 'Tersingkir'),
      summaryText: formatRoleReport(lang, ms, en),
    });
  }
}

function resolveAdvDetectiveStep(session: AdvancedGameSession): void {
  if (session.nightDetectiveResolved) return;
  session.nightDetectiveResolved = true;

  const lang = getAdvSessionLang(session);
  const detectiveHolder = findCurrentRoleHolder(session, 'DETEKTIF', false);
  const detAliveNow = Boolean(detectiveHolder && detectiveHolder.alive);
  const shootTarget = detectiveHolder ? getById(session, session.pendingNightActions.detektifTargetId) : null;

  if (!detectiveHolder || !detAliveNow) {
    const ms = 'Detective tidak bertindak kerana telah tersingkir.';
    const en = 'Detective could not act because Detective was already eliminated.';
    pushAdvPendingReport(session, {
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detective',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: formatRoleReport(lang, ms, en),
    });
    return;
  }

  if (shootTarget && shootTarget.id !== detectiveHolder.id) {
    const targetRole = roleLabel(shootTarget.role, lang);
    if (isGuardianActiveProtectionNow(session, shootTarget.id)) {
      const ms = `Detective menembak ${targetRole}, tetapi tembakan dihalang oleh Guardian.`;
      const en = `Detective shot ${targetRole}, but Guardian blocked the shot.`;
      pushAdvPendingReport(session, {
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: lang === 'en' ? 'Blocked by Guardian' : 'Dihalang Guardian',
        summaryText: formatRoleReport(lang, ms, en),
      });
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'detective_blocked_guardian', 'BLOCK', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'gold');
    } else if (!shootTarget.alive) {
      const ms = `Detective melepaskan tembakan ke arah ${targetRole}.`;
      const en = `Detective fired a shot at ${targetRole}.`;
      pushAdvPendingReport(session, {
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Shot' : 'Menembak',
        summaryText: formatRoleReport(lang, ms, en),
      });
    } else if (shootTarget.role === 'PEMBUNUH') {
      const res = processDeathQueue(session, [
        {
          victimId: shootTarget.id,
          reason: formatRoleReport(lang, 'Ditembak oleh Detective', 'Shot by Detective'),
          directKillerId: detectiveHolder.id,
        },
      ]);
      res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
      const ms = 'Detective telah menembak Killer.';
      const en = 'Detective shot Killer.';
      pushAdvPendingReport(session, {
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SUCCESS',
        statusLabel: lang === 'en' ? 'Direct Hit' : 'Tepat Sasaran',
        summaryText: formatRoleReport(lang, ms, en),
      });
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'detective_shot_killer', 'SHOT', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'gold');
      for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');
    } else if (shootTarget.role === 'JOKER') {
      const res = processDeathQueue(session, [
        {
          victimId: shootTarget.id,
          reason: formatRoleReport(lang, 'Ditembak oleh Detective', 'Shot by Detective'),
          directKillerId: detectiveHolder.id,
        },
      ]);
      res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
      const ms = 'Detective telah menembak Joker — Joker menang secara individu!';
      const en = 'Detective shot Joker — Joker wins individually!';
      pushAdvPendingReport(session, {
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'FAILED',
        statusLabel: lang === 'en' ? 'Shot Joker' : 'Menembak Joker',
        summaryText: formatRoleReport(lang, ms, en),
      });
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'detective_shot_joker', 'SHOT', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'violet');
      session.nightPendingWin = {
        winner: 'JOKER',
        reasonMs: `Detective telah menembak Joker pada Malam ${session.round}.`,
        reasonEn: `Detective shot Joker on Night ${session.round}.`,
      };
    } else {
      const res = processDeathQueue(session, [
        {
          victimId: shootTarget.id,
          reason: formatRoleReport(lang, 'Ditembak oleh Detective', 'Shot by Detective'),
          directKillerId: detectiveHolder.id,
        },
      ]);
      res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
      const ms = `Detective telah menembak ${targetRole}.`;
      const en = `Detective shot ${targetRole}.`;
      pushAdvPendingReport(session, {
        role: 'DETEKTIF',
        displayLabel: 'DETECTIVE',
        malayName: 'Detective',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Shot' : 'Menembak',
        summaryText: formatRoleReport(lang, ms, en),
      });
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'detective_shot', 'SHOT', ms, en, 'DETEKTIF');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'danger');
      for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');
    }
  } else {
    const ms = 'Detective tidak membuat tembakan malam ini.';
    const en = 'Detective did not fire a shot tonight.';
    pushAdvPendingReport(session, {
      role: 'DETEKTIF',
      displayLabel: 'DETECTIVE',
      malayName: 'Detective',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: lang === 'en' ? 'No Action' : 'Tiada Tindakan',
      summaryText: formatRoleReport(lang, ms, en),
    });
  }
}

function resolveAdvSeerStep(session: AdvancedGameSession): void {
  if (session.nightSeerResolved) return;
  session.nightSeerResolved = true;

  const lang = getAdvSessionLang(session);
  const seerHolder = findCurrentRoleHolder(session, 'PERAMAL', false);
  const seerAliveNow = Boolean(seerHolder && seerHolder.alive);
  const actions = session.pendingNightActions;

  if (!seerHolder || !seerAliveNow) {
    const ms = 'Seer tidak bertindak kerana telah tersingkir.';
    const en = 'Seer could not act because Seer was already eliminated.';
    pushAdvPendingReport(session, {
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Seer',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: formatRoleReport(lang, ms, en),
    });
    return;
  }

  if (actions.peramalWantsPredict && actions.peramalTargetId && actions.peramalPredictedTeam) {
    const guessed = getById(session, actions.peramalTargetId);
    const targetRole = guessed ? roleLabel(guessed.role, lang) : '';
    if (guessed && isGuardianActiveProtectionNow(session, guessed.id)) {
      const ms = `Ramalan Seer ke atas ${targetRole} dihalang oleh Guardian — kedua-dua role terselamat.`;
      const en = `Seer's prediction on ${targetRole} was blocked by Guardian — both roles survived.`;
      pushAdvPendingReport(session, {
        role: 'PERAMAL',
        displayLabel: 'SEER',
        malayName: 'Seer',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'SAVED',
        statusLabel: lang === 'en' ? 'Blocked by Guardian' : 'Dihalang Guardian',
        summaryText: formatRoleReport(lang, ms, en),
      });
      addAdvArchiveEvent(session, session.round, 'NIGHT', 'seer_blocked_guardian', 'BLOCK', ms, en, 'PERAMAL');
      addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'gold');
    } else if (guessed && guessed.alive) {
      const correct = guessed.team === actions.peramalPredictedTeam;
      if (correct) {
        const res = processDeathQueue(session, [
          {
            victimId: guessed.id,
            reason: formatRoleReport(
              lang,
              'Disingkirkan oleh ramalan tepat Seer',
              'Eliminated by Seer prediction',
            ),
            directKillerId: seerHolder.id,
          },
        ]);
        res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
        const ms = `Seer telah menyingkirkan ${targetRole} melalui ramalan tepat (${actions.peramalPredictedTeam}).`;
        const en = `Seer eliminated ${targetRole} with a correct prediction (${actions.peramalPredictedTeam}).`;
        pushAdvPendingReport(session, {
          role: 'PERAMAL',
          displayLabel: 'SEER',
          malayName: 'Seer',
          acted: true,
          eliminatedBefore: false,
          outcomeKind: 'SUCCESS',
          statusLabel: lang === 'en' ? 'Correct Prediction' : 'Ramalan Tepat',
          summaryText: formatRoleReport(lang, ms, en),
        });
        addAdvArchiveEvent(session, session.round, 'NIGHT', 'seer_correct', 'PREDICT', ms, en, 'PERAMAL');
        addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'gold');
        for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');
      } else {
        const res = processDeathQueue(session, [
          {
            victimId: seerHolder.id,
            reason: formatRoleReport(
              lang,
              'Tersingkir akibat ramalan salah',
              'Eliminated due to a wrong prediction',
            ),
            directKillerId: null,
          },
        ]);
        res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
        const ms = `Ramalan Seer ke atas ${targetRole} salah — Seer telah tersingkir.`;
        const en = `Seer's prediction on ${targetRole} was wrong — Seer was eliminated.`;
        pushAdvPendingReport(session, {
          role: 'PERAMAL',
          displayLabel: 'SEER',
          malayName: 'Seer',
          acted: true,
          eliminatedBefore: false,
          outcomeKind: 'FAILED',
          statusLabel: lang === 'en' ? 'Wrong Prediction' : 'Ramalan Salah',
          summaryText: formatRoleReport(lang, ms, en),
        });
        addAdvArchiveEvent(session, session.round, 'NIGHT', 'seer_wrong', 'PREDICT', ms, en, 'PERAMAL');
        addHostMessage(session, 'HOST', 'HOST', formatRoleReport(lang, ms, en), 'violet');
        for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');
      }
    }
  } else {
    const ms = 'Seer memilih untuk tidak membuat ramalan malam ini.';
    const en = 'Seer chose not to predict tonight.';
    pushAdvPendingReport(session, {
      role: 'PERAMAL',
      displayLabel: 'SEER',
      malayName: 'Seer',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'SKIPPED',
      statusLabel: lang === 'en' ? 'Skipped' : 'Tidak Meramal',
      summaryText: formatRoleReport(lang, ms, en),
    });
    addAdvArchiveEvent(session, session.round, 'NIGHT', 'seer_skip', 'SKIP', ms, en, 'PERAMAL');
  }
}

function resolveAdvCopierStep(session: AdvancedGameSession): void {
  if (session.nightCopierResolved) return;
  session.nightCopierResolved = true;

  const lang = getAdvSessionLang(session);
  const copierHolder = findCurrentRoleHolder(session, 'COPIER', false);
  if (copierHolder && copierHolder.alive && session.copierTargetId) {
    const target = getById(session, session.copierTargetId);
    if (target) {
      const tRole = roleLabel(target.role, lang);
      addAdvArchiveEvent(
        session,
        session.round,
        'NIGHT',
        'copier_lock',
        'COPY',
        `Copier telah memilih takdir ${tRole}.`,
        `Copier locked onto ${tRole}'s fate.`,
        'COPIER',
        { hiddenDuringGame: true, visibleToPlayerIds: [copierHolder.id] },
      );
      if (!target.alive) {
        const res = processDeathQueue(session, [
          {
            victimId: copierHolder.id,
            reason: formatRoleReport(
              lang,
              'Tersingkir mengikut sasaran Copier',
              'Eliminated following Copier target',
            ),
            directKillerId: target.id,
          },
        ]);
        res.deadIds.forEach((id) => session.nightAllDeadIds.add(id));
        for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');
      }
    }
  }
}

function resolveAdvEnviousStep(session: AdvancedGameSession): void {
  if (session.nightEnviousResolved) return;
  session.nightEnviousResolved = true;
  if (!session.selectedAdvancedRoles.includes('ENVIOUS')) return;

  const lang = getAdvSessionLang(session);
  const enviousHolder = findCurrentRoleHolder(session, 'ENVIOUS', false);
  if (!enviousHolder) return;

  if (!enviousHolder.alive) {
    const ms = 'The Envious tidak bertindak kerana telah tersingkir.';
    const en = 'The Envious did not act because The Envious is already eliminated.';
    pushAdvPendingReport(session, {
      role: 'ENVIOUS',
      displayLabel: 'THE ENVIOUS',
      malayName: 'The Envious',
      acted: false,
      eliminatedBefore: true,
      outcomeKind: 'ELIMINATED',
      statusLabel: lang === 'en' ? 'Eliminated' : 'Tersingkir',
      summaryText: formatRoleReport(lang, ms, en),
    });
    return;
  }

  // Defensive reset if loved player died outside processDeathQueue
  if (enviousHolder.enviousState === 'LOVING' && enviousHolder.enviousLovedPlayerId) {
    const lovedNow = getById(session, enviousHolder.enviousLovedPlayerId);
    if (!lovedNow || !lovedNow.alive) {
      enviousHolder.enviousState = 'ENVIOUS';
      enviousHolder.team = 'EVIL';
      enviousHolder.enviousLovedPlayerId = null;
      enviousHolder.enviousNightsSpent = 0;
      enviousHolder.enviousBanner = 'LOST_LOVE';
      session.enviousResetTonightIds.add(enviousHolder.id);
    }
  }

  // Already reset earlier this same night because loved player died
  if (session.enviousResetTonightIds.has(enviousHolder.id)) {
    const ms = 'The Envious telah kembali ke Envious State.';
    const en = 'The Envious has returned to Envious State.';
    addAdvArchiveEvent(
      session,
      session.round,
      'NIGHT',
      `envious_reset_${enviousHolder.id}`,
      'ENVIOUS',
      ms,
      en,
      'ENVIOUS',
      { hiddenDuringGame: true, visibleToPlayerIds: [enviousHolder.id] },
    );
    pushAdvPendingReport(session, {
      role: 'ENVIOUS',
      displayLabel: 'THE ENVIOUS',
      malayName: 'The Envious',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'ACTION',
      statusLabel: lang === 'en' ? 'State Updated' : 'Keadaan Dikemas Kini',
      summaryText: formatRoleReport(
        lang,
        'The Envious menanti dalam bayang malam.',
        'The Envious moved quietly in the shadows.',
      ),
    });
    return;
  }

  if (enviousHolder.enviousState === 'LOVING') {
    pushAdvPendingReport(session, {
      role: 'ENVIOUS',
      displayLabel: 'THE ENVIOUS',
      malayName: 'The Envious',
      acted: false,
      eliminatedBefore: false,
      outcomeKind: 'NO_ACTION',
      statusLabel: lang === 'en' ? 'Silent' : 'Berjaga',
      summaryText: formatRoleReport(
        lang,
        'The Envious menanti dalam bayang malam.',
        'The Envious moved quietly in the shadows.',
      ),
    });
    return;
  }

  if (session.pendingNightActions.enviousLovedTargetId) {
    const loved = getById(session, session.pendingNightActions.enviousLovedTargetId);
    if (
      enviousHolder.enviousNightsSpent >= 3 &&
      loved &&
      loved.alive &&
      loved.id !== enviousHolder.id
    ) {
      enviousHolder.enviousState = 'LOVING';
      enviousHolder.team = 'GOOD';
      enviousHolder.enviousLovedPlayerId = loved.id;
      enviousHolder.enviousNightsSpent = 0;
      enviousHolder.enviousBanner = 'ENTERED_LOVING';
      const ms = 'The Envious telah memasuki Loving State.';
      const en = 'The Envious has entered Loving State.';
      addAdvArchiveEvent(
        session,
        session.round,
        'NIGHT',
        'envious_love',
        'ENVIOUS',
        ms,
        en,
        'ENVIOUS',
        { hiddenDuringGame: true, visibleToPlayerIds: [enviousHolder.id] },
      );
      if (enviousHolder.isHuman) {
        session.myNightActionLog.push(
          formatRoleReport(
            lang,
            'Anda telah memasuki LOVING STATE! Pasukan anda kini ialah GOOD.',
            'You have entered LOVING STATE! Your team is now GOOD.',
          ),
        );
      }
      pushAdvPendingReport(session, {
        role: 'ENVIOUS',
        displayLabel: 'THE ENVIOUS',
        malayName: 'The Envious',
        acted: true,
        eliminatedBefore: false,
        outcomeKind: 'ACTION',
        statusLabel: lang === 'en' ? 'Completed' : 'Selesai',
        summaryText: formatRoleReport(
          lang,
          'The Envious telah menamatkan gilirannya dalam diam.',
          'The Envious completed their turn quietly.',
        ),
      });
      return;
    }
  }

  // Still in Envious State: increment completed-night counter ONCE per night (capped at 3)
  if (enviousHolder.enviousNightsSpent < 3) {
    enviousHolder.enviousNightsSpent += 1;
  }
  const ms = 'The Envious masih berada dalam Envious State.';
  const en = 'The Envious remains in Envious State.';
  addAdvArchiveEvent(
    session,
    session.round,
    'NIGHT',
    'envious_wait',
    'ENVIOUS',
    ms,
    en,
    'ENVIOUS',
    { hiddenDuringGame: true, visibleToPlayerIds: [enviousHolder.id] },
  );
  if (enviousHolder.isHuman) {
    session.myNightActionLog.push(
      formatRoleReport(
        lang,
        `Malam ${session.round}: The Envious masih dalam Envious State (${enviousHolder.enviousNightsSpent}/3).`,
        `Night ${session.round}: The Envious remains in Envious State (${enviousHolder.enviousNightsSpent}/3).`,
      ),
    );
  }
  pushAdvPendingReport(session, {
    role: 'ENVIOUS',
    displayLabel: 'THE ENVIOUS',
    malayName: 'The Envious',
    acted: false,
    eliminatedBefore: false,
    outcomeKind: 'NO_ACTION',
    statusLabel: lang === 'en' ? 'Waiting' : 'Menunggu',
    summaryText: formatRoleReport(
      lang,
      'The Envious menanti dalam bayang malam.',
      'The Envious moved quietly in the shadows.',
    ),
  });
}

function triggerImmediateAdvResolution(
  session: AdvancedGameSession,
  completedRole: AnyNightSequenceRole,
): void {
  if (completedRole === 'GUARDIAN') {
    resolveAdvGuardianStep(session);
  } else if (completedRole === 'DEVIL') {
    resolveAdvDevilStep(session);
  } else if (completedRole === 'PEMBUNUH' && !isAdvRoleCurrentlyAlive(session, 'DOKTOR')) {
    resolveAdvKillerDoctorStep(session);
  } else if (completedRole === 'DOKTOR') {
    resolveAdvKillerDoctorStep(session);
  } else if (completedRole === 'DETEKTIF') {
    resolveAdvDetectiveStep(session);
  } else if (completedRole === 'PERAMAL') {
    resolveAdvSeerStep(session);
  } else if (completedRole === 'COPIER') {
    resolveAdvCopierStep(session);
  } else if (completedRole === 'ENVIOUS') {
    resolveAdvEnviousStep(session);
  }
}

export function advanceAdvancedNightTurnStep(session: AdvancedGameSession): void {
  if (session.phase !== 'NIGHT_ACTION') return;
  const lang = getAdvSessionLang(session);
  const activeRole = getCurrentNightRole(session);
  if (!activeRole) {
    session.nightTransitionMessage = null;
    resolveAdvancedNightPhase(session);
    return;
  }

  const status = session.nightTurnStatuses[activeRole] ?? 'WAITING';

  // Live check: skip immediately if role holder DIED mid-night!
  if (!isAdvRoleCurrentlyAlive(session, activeRole)) {
    session.nightTurnStatuses[activeRole] = 'SKIPPED';
    if (activeRole === 'DOKTOR') resolveAdvKillerDoctorStep(session);
    if (activeRole === 'DETEKTIF') resolveAdvDetectiveStep(session);
    if (activeRole === 'PERAMAL') resolveAdvSeerStep(session);
    if (activeRole === 'ENVIOUS') resolveAdvEnviousStep(session);
    if (activeRole === 'COPIER') resolveAdvCopierStep(session);
    moveToNextNightStep(session);
    return;
  }

  if (status === 'IN_PROGRESS' && isHumanActiveForRole(session, activeRole)) {
    return;
  }

  if (status !== 'COMPLETED' && status !== 'SKIPPED') {
    const botRes = computeSingleAdvBotNightAction(session, activeRole);
    if (botRes.keepStepInProgress) {
      const newThief = findCurrentRoleHolder(session, 'THIEF', true);
      session.nightTurnStatuses[activeRole] = 'IN_PROGRESS';
      session.nightTransitionMessage = newThief?.isHuman
        ? (lang === 'en'
            ? 'Roles exchanged! It is now your turn as The Thief.'
            : 'Identiti bertukar! Kini giliran anda sebagai The Thief.')
        : (lang === 'en'
            ? 'Roles exchanged — the new The Thief is choosing a target...'
            : 'Identiti bertukar — The Thief baharu sedang memilih sasaran...');
      return;
    }
    session.nightTurnStatuses[activeRole] = 'COMPLETED';
    triggerImmediateAdvResolution(session, activeRole);
    session.nightTransitionMessage =
      lang === 'en'
        ? `${ADV_NIGHT_META[activeRole].displayLabel} finished acting.`
        : `${ADV_NIGHT_META[activeRole].displayLabel} selesai bertindak.`;
    addHostMessage(
      session,
      'HOST',
      'HOST',
      lang === 'en'
        ? `${ADV_NIGHT_META[activeRole].displayLabel} has completed their night action.`
        : ADV_NIGHT_META[activeRole].completedNote,
      'neutral',
    );
    return;
  }

  moveToNextNightStep(session);
}

function moveToNextNightStep(session: AdvancedGameSession): void {
  const lang = getAdvSessionLang(session);
  const seq = session.activeNightSequence;
  let nextIdx = session.nightStepIndex + 1;
  while (nextIdx < seq.length) {
    const candidate = seq[nextIdx];
    if (!isAdvRoleCurrentlyAlive(session, candidate)) {
      session.nightTurnStatuses[candidate] = 'SKIPPED';
      if (candidate === 'DOKTOR') resolveAdvKillerDoctorStep(session);
      if (candidate === 'DETEKTIF') resolveAdvDetectiveStep(session);
      if (candidate === 'PERAMAL') resolveAdvSeerStep(session);
      if (candidate === 'ENVIOUS') resolveAdvEnviousStep(session);
      if (candidate === 'COPIER') resolveAdvCopierStep(session);
      nextIdx += 1;
      continue;
    }
    session.nightStepIndex = nextIdx;
    session.nightTurnStatuses[candidate] = 'IN_PROGRESS';
    session.nightTransitionMessage =
      lang === 'en'
        ? `${ADV_NIGHT_META[candidate].displayLabel}'s turn has begun...`
        : `Giliran ${ADV_NIGHT_META[candidate].displayLabel} bermula...`;
    return;
  }

  session.nightStepIndex = seq.length;
  session.nightTransitionMessage = 'MORNING — STARTING';
  resolveAdvancedNightPhase(session);
}

export function resolveAdvancedNightPhase(session: AdvancedGameSession): void {
  if (session.phase === 'FINISHED') return;
  ensureAdvNightFlagsForRound(session);

  const lang = getAdvSessionLang(session);
  // Idempotent step resolution: ensures both step-by-step live play AND direct unit tests resolve cleanly with zero duplicates!
  resolveAdvGuardianStep(session);
  resolveAdvDevilStep(session);
  resolveAdvKillerDoctorStep(session);
  resolveAdvDetectiveStep(session);
  resolveAdvSeerStep(session);
  resolveAdvCopierStep(session);
  resolveAdvEnviousStep(session);

  addHostMessage(
    session,
    'HOST',
    'HOST',
    formatRoleReport(
      lang,
      `Pagi ${session.round} tiba. Berikut ialah laporan tindakan malam Advanced Mode.`,
      `Morning ${session.round} has arrived. Here is the Advanced Mode night action report.`,
    ),
    'gold',
  );

  const reportOrder: AnyNightSequenceRole[] = [
    'GUARDIAN',
    'DEVIL',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'ENVIOUS',
  ];
  const reports: MorningRoleReportItem[] = reportOrder
    .map((r) => session.nightPendingReports.find((item) => item.role === r))
    .filter((item): item is MorningRoleReportItem => Boolean(item));
  const summary = reports.map((r) => r.summaryText);

  session.lastMorningRoleReports = reports;

  if (session.nightAllDeadIds.size === 0 && !session.nightPendingWin) {
    const ms = 'Tiada pemain tersingkir malam ini.';
    const en = 'No player was eliminated tonight.';
    const noneLine = formatRoleReport(lang, ms, en);
    summary.push(noneLine);
    addAdvArchiveEvent(session, session.round, 'MORNING', 'morning_none', 'INFO', ms, en);
    addHostMessage(session, 'HOST', 'HOST', noneLine, 'gold');
  } else if (session.nightAllDeadIds.size > 0) {
    addAdvArchiveEvent(
      session,
      session.round,
      'MORNING',
      'morning_summary',
      'INFO',
      `${session.nightAllDeadIds.size} role telah tersingkir pada Malam ${session.round}.`,
      `${session.nightAllDeadIds.size} role(s) eliminated on Night ${session.round}.`,
    );
  }
  session.lastMorningSummary = summary;

  for (const p of getLiving(session)) {
    adjustSuspicion(session, p.id, crypto.randomInt(-2, 6) / 10);
  }

  if (session.nightPendingWin) {
    const { winner, reasonMs, reasonEn } = session.nightPendingWin;
    finalizeAdvancedGame(session, winner, formatRoleReport(lang, reasonMs, reasonEn), reasonMs, reasonEn);
    return;
  }

  const nightWin = evaluateAdvancedWinCondition(session);
  if (nightWin) {
    finalizeAdvancedGame(session, nightWin.winner, nightWin.reason);
    return;
  }

  session.phase = 'MORNING_REPORT';
  session.nightTransitionMessage = null;

  if (isDetektifAlive(session)) {
    addHostMessage(
      session,
      'HOST',
      'HOST',
      formatRoleReport(
        lang,
        'Detective masih hidup — tiada Voting dijalankan pagi ini. Bersiap menghadapi malam seterusnya.',
        'Detective is still alive — no Voting is held this morning. Prepare for the next night.',
      ),
      'neutral',
    );
  } else {
    const judgeAlive = Boolean(findCurrentRoleHolder(session, 'JUDGE', true));
    addHostMessage(
      session,
      'HOST',
      'HOST',
      judgeAlive
        ? formatRoleReport(
            lang,
            'Detective telah tersingkir! The Judge kini aktif untuk fasa Voting pagi ini.',
            'Detective has been eliminated! The Judge is now active for Voting this morning.',
          )
        : formatRoleReport(
            lang,
            'Detective telah tersingkir! Semua pemain hidup wajib membuat keputusan melalui Voting pagi ini.',
            'Detective has been eliminated! All living players must vote this morning.',
          ),
      'gold',
    );
  }
}

export function submitAdvancedHumanNightAction(
  session: AdvancedGameSession,
  action: { skip?: boolean; targetId?: string | null; predictedTeam?: 'EVIL' | 'NEUTRAL' | null },
): { ok: boolean; error?: string } {
  const lang = getAdvSessionLang(session);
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
  if (
    activeRole === 'ENVIOUS' &&
    human.role === 'ENVIOUS' &&
    !isEnviousReadyToChoose(human) &&
    action.targetId
  ) {
    return {
      ok: false,
      error: formatRoleReport(
        lang,
        `Anda mesti melengkapkan 3 malam dalam Envious State terlebih dahulu (${human.enviousNightsSpent}/3).`,
        `You must complete 3 nights in Envious State before choosing a loved player (${human.enviousNightsSpent}/3).`,
      ),
    };
  }
  if (!activeRole || !isHumanActiveForRole(session, activeRole)) {
    advanceAdvancedNightTurnStep(session);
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

  if (activeRole === 'THIEF') {
    const target = getById(session, action.targetId);
    if (
      !target ||
      !target.alive ||
      target.id === human.id ||
      session.thiefAttemptedIds.has(target.id) ||
      session.thiefFormerHolderIds.has(target.id)
    ) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Sila pilih seorang pemain hidup lain yang sah untuk dicuri role.',
          'Please select another valid living player to steal from.',
        ),
      };
    }
    const outcome = executeThiefSteal(session, human, target);
    if (outcome.swappedWithVillager && !session.thiefHasStolen) {
      session.nightTurnStatuses.THIEF = 'IN_PROGRESS';
      session.nightTransitionMessage = formatRoleReport(
        lang,
        'The Thief telah bertukar tempat dengan Villager — The Thief baharu kini mengambil giliran.',
        'The Thief has exchanged roles with a Villager — the new The Thief now takes their turn.',
      );
      return { ok: true };
    }
  } else if (activeRole === 'GUARDIAN') {
    const target = getById(session, action.targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Guardian tidak boleh melindungi diri sendiri atau pemain mati.',
          'Guardian cannot protect themselves or a dead player.',
        ),
      };
    }
    const otherChoices = getValidTargetsForRole(session, human, 'GUARDIAN');
    if (
      session.guardianLastTargetId === target.id &&
      otherChoices.some((p) => p.id !== target.id)
    ) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Guardian wajib memilih pemain berbeza daripada malam sebelumnya.',
          'Guardian must choose a different player than the previous night.',
        ),
      };
    }
    session.pendingNightActions.guardianTargetId = target.id;
    session.guardianCurrentProtectedId = target.id;
    session.guardianLastTargetId = target.id;
    session.myNightActionLog.push(
      formatRoleReport(lang, `Malam ${session.round}: Guardian memilih sasaran untuk dilindungi.`, `Night ${session.round}: Guardian chose a target to protect.`),
    );
  } else if (activeRole === 'DEVIL') {
    const target = getById(session, action.targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Pilih seorang pemain hidup lain sebagai sasaran Shadow Bond.',
          'Select another living player for Shadow Bond.',
        ),
      };
    }
    session.pendingNightActions.devilTargetId = target.id;
    session.devilBondTargetId = target.id;
    if (
      session.guardianCurrentProtectedId &&
      session.guardianCurrentProtectedId === target.id
    ) {
      session.guardianCurrentProtectedId = null;
      session.guardianBrokenByDevilThisNight = true;
    }
    session.myNightActionLog.push(
      formatRoleReport(lang, `Malam ${session.round}: Shadow Bond diikat.`, `Night ${session.round}: Shadow Bond sealed.`),
    );
  } else if (activeRole === 'PEMBUNUH') {
    const target = getById(session, action.targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(lang, 'Killer tidak boleh menyerang diri sendiri.', 'Killer cannot attack themselves.'),
      };
    }
    session.pendingNightActions.pembunuhTargetId = target.id;
    session.myNightActionLog.push(
      formatRoleReport(lang, `Malam ${session.round}: Killer memilih sasaran serangan.`, `Night ${session.round}: Killer chose an attack target.`),
    );
  } else if (activeRole === 'DOKTOR') {
    const target = getById(session, action.targetId);
    if (!target || !target.alive) {
      return {
        ok: false,
        error: formatRoleReport(lang, 'Sasaran tidak sah atau sudah tersingkir.', 'Invalid target or already eliminated.'),
      };
    }
    if (target.id === human.id && session.doctorSelfHealUsed) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Doctor hanya boleh menyelamatkan diri sendiri SEKALI sahaja.',
          'Doctor can only self-heal ONCE per match.',
        ),
      };
    }
    session.pendingNightActions.doktorTargetId = target.id;
    if (target.id === human.id) session.doctorSelfHealUsed = true;
    session.myNightActionLog.push(
      formatRoleReport(lang, `Malam ${session.round}: Doctor memilih sasaran untuk diselamatkan.`, `Night ${session.round}: Doctor chose a target to save.`),
    );
  } else if (activeRole === 'DETEKTIF') {
    const target = getById(session, action.targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(lang, 'Detective tidak boleh menembak diri sendiri.', 'Detective cannot shoot themselves.'),
      };
    }
    session.pendingNightActions.detektifTargetId = target.id;
    session.myNightActionLog.push(
      formatRoleReport(lang, `Malam ${session.round}: Detective memilih sasaran tembakan.`, `Night ${session.round}: Detective chose a shot target.`),
    );
  } else if (activeRole === 'PERAMAL') {
    if (action.skip) {
      session.pendingNightActions.peramalWantsPredict = false;
      session.pendingNightActions.peramalTargetId = null;
      session.pendingNightActions.peramalPredictedTeam = null;
      session.myNightActionLog.push(
        formatRoleReport(lang, `Malam ${session.round}: Seer memilih untuk tidak meramal.`, `Night ${session.round}: Seer chose not to predict.`),
      );
    } else {
      const target = getById(session, action.targetId);
      if (!target || !target.alive || target.id === human.id) {
        return {
          ok: false,
          error: formatRoleReport(lang, 'Sila pilih pemain hidup lain untuk diramal.', 'Please choose another living player to predict.'),
        };
      }
      if (action.predictedTeam !== 'EVIL' && action.predictedTeam !== 'NEUTRAL') {
        return {
          ok: false,
          error: formatRoleReport(lang, 'Seer hanya boleh meramal EVIL atau NEUTRAL.', 'Seer can only predict EVIL or NEUTRAL.'),
        };
      }
      session.pendingNightActions.peramalWantsPredict = true;
      session.pendingNightActions.peramalTargetId = target.id;
      session.pendingNightActions.peramalPredictedTeam = action.predictedTeam;
      session.myNightActionLog.push(
        formatRoleReport(
          lang,
          `Malam ${session.round}: Seer meramal sasaran sebagai ${action.predictedTeam}.`,
          `Night ${session.round}: Seer predicted target as ${action.predictedTeam}.`,
        ),
      );
    }
  } else if (activeRole === 'COPIER') {
    const target = getById(session, action.targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Copier wajib memilih seorang pemain hidup lain secara kekal.',
          'Copier must choose another living player permanently.',
        ),
      };
    }
    session.pendingNightActions.copierTargetId = target.id;
    session.copierTargetId = target.id;
    session.myNightActionLog.push(
      formatRoleReport(lang, 'Malam 1: Copier mengunci sasaran kekal.', 'Night 1: Copier locked a permanent target.'),
    );
  } else if (activeRole === 'ENVIOUS') {
    if (!isEnviousReadyToChoose(human)) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          `Anda mesti melengkapkan 3 malam dalam Envious State terlebih dahulu (${human.enviousNightsSpent}/3).`,
          `You must complete 3 nights in Envious State before choosing a loved player (${human.enviousNightsSpent}/3).`,
        ),
      };
    }
    const target = getById(session, action.targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(
          lang,
          'Pilih seorang pemain hidup lain sebagai sasaran disayangi.',
          'Select another living player as your loved target.',
        ),
      };
    }
    session.pendingNightActions.enviousLovedTargetId = target.id;
    session.myNightActionLog.push(
      formatRoleReport(lang, `Malam ${session.round}: The Envious memilih sasaran disayangi.`, `Night ${session.round}: The Envious chose a loved target.`),
    );
  }

  session.nightTurnStatuses[activeRole] = 'COMPLETED';
  triggerImmediateAdvResolution(session, activeRole);
  session.nightTransitionMessage =
    lang === 'en'
      ? `${ADV_NIGHT_META[activeRole].displayLabel} finished acting.`
      : `${ADV_NIGHT_META[activeRole].displayLabel} selesai bertindak.`;
  addHostMessage(
    session,
    'HOST',
    'HOST',
    activeRole === 'PERAMAL' && action.skip
      ? formatRoleReport(lang, 'Seer memilih untuk tidak membuat ramalan malam ini.', 'Seer chose not to predict tonight.')
      : lang === 'en'
      ? `${ADV_NIGHT_META[activeRole].displayLabel} has completed their night action.`
      : ADV_NIGHT_META[activeRole].completedNote,
    'neutral',
  );
  return { ok: true };
}

export function advanceAdvancedFromMorning(session: AdvancedGameSession): void {
  if (session.phase !== 'MORNING_REPORT') return;

  if (isDetektifAlive(session)) {
    startAdvancedNightPhase(session);
    return;
  }

  session.phase = 'VOTING';
  session.votes = {};
  session.lastVoteTally = [];
  session.voteOutcomeText = null;
  session.lastVoteEliminatedId = null;
  session.judgeDeclinedThisRound = false;
  session.judgeStatusNote = null;
  session.tiedCandidateIds = [];

  const judge = findCurrentRoleHolder(session, 'JUDGE', true);
  if (judge) {
    session.judgeSubPhase = 'DECISION';
    if (judge.isHuman) {
      addHostMessage(
        session,
        'HOST',
        'HOST',
        'Detektif telah tiada. Sebagai The Judge, anda boleh menjatuhkan penghakiman khas atau menolak ke undian biasa.',
        'gold',
      );
      return;
    }
    // Bot Judge decides right away based on difficulty
    runBotJudgeDecision(session, judge);
    return;
  }

  session.judgeSubPhase = 'NONE';
  addHostMessage(
    session,
    'HOST',
    'HOST',
    'Sesi undian bermula. Setiap pemain hidup mempunyai satu undi.',
    'gold',
  );
}

function executeJudgeVerdict(
  session: AdvancedGameSession,
  judge: InternalAdvPlayer,
  target: InternalAdvPlayer,
): void {
  const lang = getAdvSessionLang(session);
  const targetRole = roleLabel(target.role, lang);
  session.judgeSubPhase = 'NONE';

  if (target.role === 'JOKER') {
    const res = processDeathQueue(session, [
      {
        victimId: target.id,
        reason: formatRoleReport(lang, 'Dihakimi oleh The Judge', 'Judged by The Judge'),
        directKillerId: judge.id,
      },
    ]);
    const ms = 'The Judge menghakimi Joker — Joker menang secara individu!';
    const en = 'The Judge judged Joker — Joker wins individually!';
    session.voteOutcomeText = formatRoleReport(lang, ms, en);
    session.lastVoteEliminatedId = target.id;
    addAdvArchiveEvent(session, session.round, 'VOTING', 'judge_joker', 'VOTE', ms, en, 'JUDGE');
    addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'violet');
    for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');
    finalizeAdvancedGame(session, 'JOKER', formatRoleReport(lang, ms, en), ms, en);
    return;
  }

  const isValidEvilOrCopier = target.team === 'EVIL' || target.role === 'COPIER';
  if (isValidEvilOrCopier) {
    const res = processDeathQueue(session, [
      {
        victimId: target.id,
        reason: formatRoleReport(lang, 'Dihukum mati oleh The Judge', 'Executed by The Judge'),
        directKillerId: judge.id,
      },
    ]);
    session.lastVoteEliminatedId = target.id;
    const ms = `Penghakiman The Judge TEPAT — ${targetRole} tersingkir serta-merta.`;
    const en = `The Judge's verdict was CORRECT — ${targetRole} was eliminated immediately.`;
    session.voteOutcomeText = formatRoleReport(lang, ms, en);
    addAdvArchiveEvent(session, session.round, 'VOTING', 'judge_correct', 'VOTE', ms, en, 'JUDGE');
    addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'gold');
    for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');

    const judgeWin = evaluateAdvancedWinCondition(session);
    if (judgeWin) {
      finalizeAdvancedGame(session, judgeWin.winner, judgeWin.reason);
      return;
    }
    session.phase = 'VOTE_RESULT';
    return;
  }

  // Wrong judgment -> Judge dies, target survives!
  const res = processDeathQueue(session, [
    {
      victimId: judge.id,
      reason: formatRoleReport(lang, 'Tersingkir akibat salah penghakiman', 'Eliminated due to a wrong verdict'),
      directKillerId: null,
    },
  ]);
  session.lastVoteEliminatedId = judge.id;
  const ms = `Penghakiman The Judge SALAH terhadap ${targetRole} — The Judge tersingkir, ${targetRole} terselamat.`;
  const en = `The Judge's verdict on ${targetRole} was WRONG — The Judge was eliminated, ${targetRole} survived.`;
  session.voteOutcomeText = formatRoleReport(lang, ms, en);
  addAdvArchiveEvent(session, session.round, 'VOTING', 'judge_wrong', 'VOTE', ms, en, 'JUDGE');
  addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'danger');
  for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');

  const wrongJudgeWin = evaluateAdvancedWinCondition(session);
  if (wrongJudgeWin) {
    finalizeAdvancedGame(session, wrongJudgeWin.winner, wrongJudgeWin.reason);
    return;
  }
  session.phase = 'VOTE_RESULT';
}

function runBotJudgeDecision(session: AdvancedGameSession, judge: InternalAdvPlayer): void {
  const lang = getAdvSessionLang(session);
  const candidates = getLiving(session).filter((p) => p.id !== judge.id);
  if (candidates.length === 0) {
    session.judgeSubPhase = 'NONE';
    session.judgeDeclinedThisRound = true;
    return;
  }
  const diff = session.difficulty;
  const maxSus = Math.max(...candidates.map((c) => session.botMemory.suspicion[c.id] ?? 1));
  const judgeChance =
    diff === 'EASY'
      ? 35
      : diff === 'NORMAL'
      ? maxSus >= 2.8
        ? 45
        : 20
      : maxSus >= 3.4
      ? 60
      : 15;

  if (crypto.randomInt(0, 100) < judgeChance) {
    const target =
      diff === 'EASY'
        ? pickRandom(candidates)
        : weightedPick(candidates, (p) => Math.pow(session.botMemory.suspicion[p.id] ?? 1, 2));
    executeJudgeVerdict(session, judge, target);
    return;
  }

  session.judgeSubPhase = 'NONE';
  session.judgeDeclinedThisRound = true;
  session.judgeStatusNote = formatRoleReport(
    lang,
    'The Judge menolak kuasa penghakiman khas — Voting biasa diteruskan.',
    'The Judge declined special verdict — normal Voting proceeds.',
  );
  addHostMessage(session, 'HOST', 'HOST', session.judgeStatusNote, 'neutral');
}

function executeTieBreakElimination(
  session: AdvancedGameSession,
  judge: InternalAdvPlayer,
  target: InternalAdvPlayer,
): void {
  const lang = getAdvSessionLang(session);
  const targetRole = roleLabel(target.role, lang);
  session.judgeSubPhase = 'NONE';
  session.tiedCandidateIds = [];
  const res = processDeathQueue(session, [
    {
      victimId: target.id,
      reason: formatRoleReport(
        lang,
        'Disingkirkan oleh pemutus seri The Judge',
        'Eliminated by The Judge tie-break',
      ),
      directKillerId: judge.id,
    },
  ]);
  session.lastVoteEliminatedId = target.id;
  const ms = `Voting seri! The Judge memecah seri dan menyingkirkan ${targetRole}.`;
  const en = `Voting tied! The Judge broke the tie and eliminated ${targetRole}.`;
  session.voteOutcomeText = formatRoleReport(lang, ms, en);
  addAdvArchiveEvent(session, session.round, 'VOTING', 'judge_tiebreak', 'VOTE', ms, en, 'JUDGE');
  addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'gold');
  for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');

  if (target.role === 'JOKER') {
    const jMs = 'Joker disingkirkan melalui pemutus seri The Judge dan menang secara individu!';
    const jEn = 'Joker was eliminated by The Judge tie-break and wins individually!';
    finalizeAdvancedGame(session, 'JOKER', formatRoleReport(lang, jMs, jEn), jMs, jEn);
    return;
  }
  const tieBreakWin = evaluateAdvancedWinCondition(session);
  if (tieBreakWin) {
    finalizeAdvancedGame(session, tieBreakWin.winner, tieBreakWin.reason);
    return;
  }
  session.phase = 'VOTE_RESULT';
}

export function submitJudgeAction(
  session: AdvancedGameSession,
  payload: { action: 'DECLINE' | 'JUDGE' | 'TIEBREAK'; targetId?: string | null },
): { ok: boolean; error?: string } {
  const lang = getAdvSessionLang(session);
  if (session.phase !== 'VOTING') {
    return {
      ok: false,
      error: formatRoleReport(lang, 'Sekarang bukan fasa Voting.', 'It is not the Voting phase.'),
    };
  }
  const judge = findCurrentRoleHolder(session, 'JUDGE', true);
  if (!judge || !judge.isHuman) {
    return {
      ok: false,
      error: formatRoleReport(lang, 'Anda bukan The Judge yang aktif.', 'You are not the active Judge.'),
    };
  }

  if (session.judgeSubPhase === 'DECISION') {
    if (payload.action === 'DECLINE') {
      session.judgeSubPhase = 'NONE';
      session.judgeDeclinedThisRound = true;
      session.judgeStatusNote = formatRoleReport(
        lang,
        'Anda menolak kuasa penghakiman khas — Voting biasa diteruskan.',
        'You declined special verdict — normal Voting proceeds.',
      );
      addHostMessage(
        session,
        'HOST',
        'HOST',
        formatRoleReport(
          lang,
          'The Judge menolak kuasa penghakiman khas — Voting biasa bermula.',
          'The Judge declined special verdict — normal Voting begins.',
        ),
        'neutral',
      );
      collectAdvBotVotesAndResolve(session);
      return { ok: true };
    }
    if (payload.action === 'JUDGE') {
      const target = getById(session, payload.targetId);
      if (!target || !target.alive || target.id === judge.id) {
        return {
          ok: false,
          error: formatRoleReport(lang, 'Pilih seorang pemain hidup lain untuk dihakimi.', 'Select another living player to judge.'),
        };
      }
      executeJudgeVerdict(session, judge, target);
      return { ok: true };
    }
    return { ok: false, error: formatRoleReport(lang, 'Tindakan Judge tidak sah.', 'Invalid Judge action.') };
  }

  if (session.judgeSubPhase === 'TIEBREAK') {
    if (payload.action !== 'TIEBREAK') {
      return {
        ok: false,
        error: formatRoleReport(lang, 'Sila pilih seorang calon seri untuk disingkirkan.', 'Select a tied candidate to eliminate.'),
      };
    }
    const target = getById(session, payload.targetId);
    if (!target || !target.alive || !session.tiedCandidateIds.includes(target.id)) {
      return {
        ok: false,
        error: formatRoleReport(lang, 'Pilih salah seorang calon seri yang sah.', 'Select a valid tied candidate.'),
      };
    }
    executeTieBreakElimination(session, judge, target);
    return { ok: true };
  }

  return {
    ok: false,
    error: formatRoleReport(lang, 'Tiada keputusan Judge yang menunggu sekarang.', 'No Judge decision is pending right now.'),
  };
}

function collectAdvBotVotesAndResolve(session: AdvancedGameSession): void {
  const lang = getAdvSessionLang(session);
  const living = getLiving(session);
  const diff = session.difficulty;
  const mem = session.botMemory;

  for (const bot of living) {
    if (bot.isHuman) continue;
    if (bot.role === 'JUDGE' && session.judgeDeclinedThisRound) continue;
    if (session.votes[bot.id]) continue;

    const candidates = living.filter((p) => p.id !== bot.id);
    if (candidates.length === 0) continue;

    let chosen: InternalAdvPlayer;
    if (bot.team === 'EVIL') {
      chosen =
        diff === 'EASY'
          ? pickRandom(candidates)
          : weightedPick(candidates, (p) => 1 + (mem.suspicion[p.id] ?? 1) * 0.6);
    } else if (bot.role === 'JOKER') {
      chosen = pickRandom(candidates);
    } else if (diff === 'EASY') {
      chosen = pickRandom(candidates);
    } else {
      chosen = weightedPick(candidates, (p) => {
        if (mem.savedBeforeIds.has(p.id)) return diff === 'HARD' ? 0.15 : 0.35;
        return Math.pow(mem.suspicion[p.id] ?? 1, diff === 'HARD' ? 2.1 : 1.1);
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
    const judge = findCurrentRoleHolder(session, 'JUDGE', true);
    if (judge && topTargets.length > 1) {
      session.tiedCandidateIds = topTargets.map((t) => t.targetId);
      session.judgeSubPhase = 'TIEBREAK';
      if (judge.isHuman) {
        addHostMessage(
          session,
          'HOST',
          'HOST',
          formatRoleReport(
            lang,
            'Voting seri! Sebagai The Judge, pilih seorang calon seri untuk disingkirkan.',
            'Voting tied! As The Judge, select one tied candidate to eliminate.',
          ),
          'gold',
        );
        return;
      }
      const tiedPlayers = topTargets
        .map((t) => getById(session, t.targetId))
        .filter((p): p is InternalAdvPlayer => Boolean(p && p.alive));
      if (tiedPlayers.length > 0) {
        const picked =
          diff === 'EASY'
            ? pickRandom(tiedPlayers)
            : weightedPick(tiedPlayers, (p) => session.botMemory.suspicion[p.id] ?? 1);
        executeTieBreakElimination(session, judge, picked);
        return;
      }
    }

    const ms = 'Voting seri! Tiada pemain tersingkir.';
    const en = 'Voting ended in a tie! No player was eliminated.';
    session.voteOutcomeText = formatRoleReport(lang, ms, en);
    session.lastVoteEliminatedId = null;
    session.phase = 'VOTE_RESULT';
    addAdvArchiveEvent(session, session.round, 'VOTING', 'vote_tie', 'VOTE', ms, en);
    addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'neutral');
    return;
  }

  const eliminated = getById(session, topTargets[0].targetId);
  if (!eliminated) {
    session.phase = 'VOTE_RESULT';
    return;
  }

  const eliminatedRole = roleLabel(eliminated.role, lang);
  const res = processDeathQueue(session, [
    {
      victimId: eliminated.id,
      reason: formatRoleReport(lang, 'Tersingkir melalui Voting', 'Eliminated through Voting'),
      directKillerId: null,
    },
  ]);
  session.lastVoteEliminatedId = eliminated.id;
  for (const note of res.cascadeLogs) addHostMessage(session, 'HOST', 'HOST', note, 'violet');

  if (eliminated.role === 'JOKER') {
    const ms = `Voting menyingkirkan Joker (${highest} undi) — Joker menang secara individu!`;
    const en = `Voting eliminated Joker (${highest} votes) — Joker wins individually!`;
    session.voteOutcomeText = formatRoleReport(lang, ms, en);
    addAdvArchiveEvent(session, session.round, 'VOTING', 'vote_joker', 'VOTE', ms, en, 'JOKER');
    finalizeAdvancedGame(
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
  addAdvArchiveEvent(session, session.round, 'VOTING', 'vote_elim', 'VOTE', ms, en, eliminated.role);
  addHostMessage(session, 'HOST', 'HOST', session.voteOutcomeText, 'danger');

  const voteWin = evaluateAdvancedWinCondition(session);
  if (voteWin) {
    finalizeAdvancedGame(session, voteWin.winner, voteWin.reason);
    return;
  }

  session.phase = 'VOTE_RESULT';
}

export function submitAdvancedHumanVote(
  session: AdvancedGameSession,
  targetId: string | null,
): { ok: boolean; error?: string } {
  const lang = getAdvSessionLang(session);
  if (session.phase !== 'VOTING') {
    return { ok: false, error: formatRoleReport(lang, 'Sekarang bukan fasa Voting.', 'It is not the Voting phase.') };
  }
  if (session.judgeSubPhase !== 'NONE') {
    return {
      ok: false,
      error: formatRoleReport(lang, 'Menunggu keputusan The Judge terlebih dahulu.', 'Waiting for The Judge first.'),
    };
  }

  const human = getHuman(session);
  const humanCanVote =
    human.alive && !(human.role === 'JUDGE' && session.judgeDeclinedThisRound);

  if (humanCanVote) {
    const target = getById(session, targetId);
    if (!target || !target.alive || target.id === human.id) {
      return {
        ok: false,
        error: formatRoleReport(lang, 'Sila pilih seorang pemain hidup lain untuk diundi.', 'Please select another living player to vote for.'),
      };
    }
    session.votes[human.id] = target.id;
  }

  collectAdvBotVotesAndResolve(session);
  return { ok: true };
}

export function advanceAdvancedFromVoteResult(session: AdvancedGameSession): void {
  if (session.phase !== 'VOTE_RESULT') return;
  startAdvancedNightPhase(session);
}

function buildAdvNightPrompt(session: AdvancedGameSession): NightActionPrompt | null {
  if (session.phase !== 'NIGHT_ACTION') return null;
  const activeRole = getCurrentNightRole(session);
  if (!activeRole) return null;
  if (session.nightTurnStatuses[activeRole] !== 'IN_PROGRESS') return null;
  if (!isHumanActiveForRole(session, activeRole)) return null;

  const lang = getAdvSessionLang(session);
  const human = getHuman(session);
  const targets = getValidTargetsForRole(session, human, activeRole).map((p) => ({
    id: p.id,
    name: p.name,
  }));

  if (activeRole === 'THIEF') {
    return {
      active: true,
      role: 'THIEF',
      title: lang === 'en' ? "The Thief's Turn (Night 1)" : 'Giliran The Thief (Malam 1)',
      instruction: lang === 'en'
        ? 'Select one player to steal their role. If you pick Villager, you exchange roles and they steal next.'
        : 'Pilih seorang pemain untuk mencuri role. Jika memilih Villager, anda bertukar tempat dan dia pula akan mencuri.',
      canSkip: false,
      validTargets: targets,
    };
  }
  if (activeRole === 'GUARDIAN') {
    return {
      active: true,
      role: 'GUARDIAN',
      title: lang === 'en' ? "Guardian's Turn" : 'Giliran Guardian',
      instruction: lang === 'en'
        ? 'Protect one other living player tonight (cannot repeat last night). Blocks Killer, Detective & Seer.'
        : 'Pilih seorang pemain hidup lain untuk dilindungi malam ini (tidak boleh ulang sasaran malam lalu). Menghalang Killer, Detective & Seer.',
      canSkip: false,
      validTargets: targets,
    };
  }
  if (activeRole === 'DEVIL') {
    return {
      active: true,
      role: 'DEVIL',
      title: lang === 'en' ? "Devil's Turn (Shadow Bond)" : 'Giliran Devil (Shadow Bond)',
      instruction: lang === 'en'
        ? 'Seal Shadow Bond on another living player. Targeting Guardian’s protected player breaks their shield.'
        : 'Pilih seorang pemain hidup lain untuk diikat Shadow Bond. Memilih sasaran Guardian mematahkan perlindungannya.',
      canSkip: false,
      validTargets: targets,
    };
  }
  if (activeRole === 'PEMBUNUH') {
    return {
      active: true,
      role: 'PEMBUNUH',
      title: lang === 'en' ? "Killer's Turn" : 'Giliran Killer',
      instruction: lang === 'en'
        ? 'Select one living player to attack tonight.'
        : 'Pilih seorang pemain hidup untuk diserang malam ini.',
      canSkip: false,
      validTargets: targets,
    };
  }
  if (activeRole === 'DOKTOR') {
    return {
      active: true,
      role: 'DOKTOR',
      title: lang === 'en' ? "Doctor's Turn" : 'Giliran Doctor',
      instruction: lang === 'en'
        ? (session.doctorSelfHealUsed
            ? 'Save one other living player from Killer (self-heal already used).'
            : 'Save one living player from Killer (self-heal allowed ONCE only).')
        : (session.doctorSelfHealUsed
            ? 'Pilih seorang pemain hidup lain untuk diselamatkan daripada Killer (rawatan diri telah digunakan).'
            : 'Pilih seorang pemain hidup untuk diselamatkan daripada Killer (rawatan diri hanya SEKALI sahaja).'),
      canSkip: false,
      validTargets: targets,
    };
  }
  if (activeRole === 'DETEKTIF') {
    return {
      active: true,
      role: 'DETEKTIF',
      title: lang === 'en' ? "Detective's Turn" : 'Giliran Detective',
      instruction: lang === 'en'
        ? 'Select one suspect to shoot. Guardian protection can block this shot.'
        : 'Pilih seorang suspek untuk ditembak. Perisai Guardian boleh menghalang tembakan ini.',
      canSkip: false,
      validTargets: targets,
    };
  }
  if (activeRole === 'PERAMAL') {
    return {
      active: true,
      role: 'PERAMAL',
      title: lang === 'en' ? "Seer's Turn" : 'Giliran Seer',
      instruction: lang === 'en'
        ? 'Predict a target team (EVIL or NEUTRAL). Correct eliminates target; wrong eliminates you (unless blocked by Guardian).'
        : 'Pilih sama ada mahu meramal pasukan sasaran (EVIL atau NEUTRAL). Jika tepat, sasaran mati; jika salah, anda mati (kecuali dihalang Guardian).',
      canSkip: true,
      requiresConfirmToggle: true,
      requiresPredictionTeam: true,
      predictionTeams: ['EVIL', 'NEUTRAL'],
      validTargets: targets,
    };
  }
  if (activeRole === 'COPIER') {
    return {
      active: true,
      role: 'COPIER',
      title: lang === 'en' ? "Copier's Turn (Night 1)" : 'Giliran Copier (Malam 1)',
      instruction: lang === 'en'
        ? 'Choose one PERMANENT target. You share their fate of death and victory!'
        : 'Pilih satu sasaran KEKAL. Anda akan berkongsi takdir kematian dan kemenangan mereka!',
      canSkip: false,
      validTargets: targets,
    };
  }
  return {
    active: true,
    role: 'ENVIOUS',
    title: lang === 'en' ? 'YOUR TIME HAS COME!' : 'MASA ANDA TELAH TIBA!',
    instruction: lang === 'en'
      ? 'Choose one living player to love.'
      : 'Pilih seorang pemain hidup untuk disayangi.',
    note: lang === 'en'
      ? 'After choosing, you enter Loving State and join Good Team. If that player dies, you return to Envious State (Evil Team).'
      : 'Selepas memilih, anda memasuki Loving State dan menyertai Good Team. Jika pemain itu mati, anda kembali ke Envious State (Evil Team).',
    canSkip: false,
    validTargets: targets,
  };
}

function buildAdvJudgePrompt(session: AdvancedGameSession): JudgePromptState | null {
  if (session.phase !== 'VOTING') return null;
  const judge = findCurrentRoleHolder(session, 'JUDGE', true);
  if (!judge || !judge.isHuman) return null;

  const lang = getAdvSessionLang(session);
  if (session.judgeSubPhase === 'DECISION') {
    return {
      active: true,
      kind: 'DECISION',
      title: lang === 'en' ? "The Judge's Verdict" : 'Kuasa Penghakiman The Judge',
      instruction: lang === 'en'
        ? 'Detective is eliminated! Judge one player (valid: Evil or Copier; wrong: Judge dies; Joker: Joker wins) or decline to normal Voting.'
        : 'Detective telah mati! Pilih untuk menghakimi seorang pemain (sah: Evil atau Copier; salah: Judge mati; Joker: Joker menang) atau tolak ke Voting biasa.',
      validTargets: getLiving(session)
        .filter((p) => p.id !== judge.id)
        .map((p) => ({ id: p.id, name: p.name })),
    };
  }
  if (session.judgeSubPhase === 'TIEBREAK') {
    return {
      active: true,
      kind: 'TIEBREAK',
      title: lang === 'en' ? 'Vote Tie-Break (The Judge)' : 'Pemutus Seri Voting (The Judge)',
      instruction: lang === 'en'
        ? 'Voting ended in a tie! Select one tied candidate to eliminate. No risk to you.'
        : 'Voting berakhir seri! Pilih salah seorang calon seri di bawah untuk disingkirkan tanpa risiko.',
      validTargets: session.tiedCandidateIds
        .map((id) => getById(session, id))
        .filter((p): p is InternalAdvPlayer => Boolean(p && p.alive))
        .map((p) => ({ id: p.id, name: p.name })),
    };
  }
  return null;
}

export function projectAdvancedClientGameState(session: AdvancedGameSession): ClientGameState {
  const lang = getAdvSessionLang(session);
  const human = getHuman(session);
  const finished = session.phase === 'FINISHED';
  const activeRole = getCurrentNightRole(session);
  const nightPrompt = buildAdvNightPrompt(session);
  const judgePrompt = buildAdvJudgePrompt(session);
  const nightStepAwaitingHuman = Boolean(nightPrompt);

  const nightTurns: NightTurnItem[] = session.activeNightSequence.map((role) => {
    const meta = ADV_NIGHT_META[role];
    const currentStatus = session.nightTurnStatuses[role] ?? 'WAITING';
    const dead =
      currentStatus === 'SKIPPED' ||
      (!isAdvRoleCurrentlyAlive(session, role) && currentStatus !== 'COMPLETED');
    const status: NightTurnStatus = dead ? 'SKIPPED' : currentStatus;
    return {
      role,
      displayLabel: meta.displayLabel,
      malayName: roleLabel(role, lang),
      status,
      dead,
      statusLabel: dead
        ? (lang === 'en' ? 'DEAD (SKIPPED)' : 'DAH MATI (SKIPPED)')
        : status === 'COMPLETED'
        ? 'COMPLETED'
        : status === 'IN_PROGRESS'
        ? 'IN PROGRESS'
        : 'WAITING',
      instruction: dead
        ? formatRoleReport(
            lang,
            `${meta.displayLabel} telah mati atau tidak aktif — giliran dilangkau.`,
            `${meta.displayLabel} is dead or inactive — turn skipped.`,
          )
        : meta.hostInstruction,
      isMyTurn:
        session.phase === 'NIGHT_ACTION' &&
        !dead &&
        activeRole === role &&
        status === 'IN_PROGRESS' &&
        isHumanActiveForRole(session, role),
      wasCompletedAtRound: status === 'COMPLETED' ? session.round : null,
    };
  });

  const nightAllTurnsDone =
    session.phase === 'NIGHT_ACTION' &&
    nightTurns.every((t) => t.status === 'COMPLETED' || t.status === 'SKIPPED');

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
      view.originalRole = p.originalRole;
      view.team = p.team;
      view.teamLabel = teamLabelForPlayer(p);
      if (p.enviousState) view.enviousState = p.enviousState;
    }
    return view;
  });

  const detAlive = isDetektifAlive(session);
  const humanCanVote =
    session.phase === 'VOTING' &&
    session.judgeSubPhase === 'NONE' &&
    human.alive &&
    !(human.role === 'JUDGE' && session.judgeDeclinedThisRound);

  const advancedStatus: AdvancedPrivateStatus = {
    doctorSelfHealUsed: human.role === 'DOKTOR' ? session.doctorSelfHealUsed : false,
    guardianLastTargetName:
      human.role === 'GUARDIAN' && session.guardianLastTargetId
        ? getById(session, session.guardianLastTargetId)?.name ?? null
        : null,
    devilBondTargetName:
      human.role === 'DEVIL' && session.devilBondTargetId
        ? getById(session, session.devilBondTargetId)?.name ?? null
        : null,
    copierTargetName:
      human.role === 'COPIER' && session.copierTargetId
        ? getById(session, session.copierTargetId)?.name ?? null
        : null,
    thiefHasStolen: session.thiefHasStolen,
    thiefStolenFromName: session.thiefStolenFromName,
    enviousState: human.role === 'ENVIOUS' ? human.enviousState : null,
    enviousNightsSpent: human.role === 'ENVIOUS' ? human.enviousNightsSpent : 0,
    enviousLovedPlayerName:
      human.role === 'ENVIOUS' && human.enviousLovedPlayerId
        ? getById(session, human.enviousLovedPlayerId)?.name ?? null
        : null,
    enviousBanner: human.role === 'ENVIOUS' ? human.enviousBanner : null,
  };

  // Report Archive Gating:
  // - During ongoing game: ONLY current night section, with hiddenDuringGame events restricted to involved players
  // - After match finishes: FULL chronological archive with all events revealed!
  const currentNightReportKey = `NIGHT_${session.round}`;
  const projectedArchive: GameReportSection[] = finished
    ? session.reportArchive
    : session.reportArchive
        .filter((s) => s.key === currentNightReportKey)
        .map((s) => ({
          ...s,
          events: s.events.filter(
            (ev) =>
              !ev.hiddenDuringGame ||
              (ev.visibleToPlayerIds?.includes(human.id) ?? false),
          ),
        }));

  return {
    id: session.id,
    mode: 'ADVANCED',
    selectedAdvancedRoles: session.selectedAdvancedRoles,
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
    myTeamLabel: teamLabelForPlayer(human),
    myAlive: human.alive,
    myNightActionLog: session.myNightActionLog.slice(-12),
    myPowerUpClues: session.myPowerUpClues.slice(-10),
    canUsePowerUpsNow:
      session.phase === 'NIGHT_ACTION' &&
      nightStepAwaitingHuman &&
      human.alive &&
      activeRole !== null,
    players,
    hostMessages: session.hostMessages,
    lastMorningSummary: session.lastMorningSummary,
    lastMorningRoleReports: session.lastMorningRoleReports,
    nightTurns,
    activeNightRole: activeRole,
    nightStepAwaitingHuman,
    nightStepReadyToAdvance: session.phase === 'NIGHT_ACTION' && !nightStepAwaitingHuman,
    nightAllTurnsDone,
    nightTransitionMessage: session.nightTransitionMessage,
    nightPrompt,
    judgePrompt,
    judgeWaitingForBot: false,
    judgeStatusNote: session.judgeStatusNote,
    advancedStatus,
    canVote: humanCanVote,
    hasVotedThisRound: Boolean(session.votes[human.id]),
    myVoteTargetId: session.votes[human.id] ?? null,
    voteTally: session.lastVoteTally,
    voteOutcomeText: session.voteOutcomeText,
    lastVoteEliminatedId: session.lastVoteEliminatedId,
    result: finished ? session.cachedResult : null,
    createdAt: session.createdAt,
    reportArchive: projectedArchive,
    reportArchiveLocked: !finished,
    currentNightReportKey,
  };
}

// Power-Ups support inside Advanced Mode
export function usePowerUpInAdvancedGame(
  session: AdvancedGameSession,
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

  const livingOthers = session.players.filter((p) => p.alive && p.id !== human.id);
  const mysteryTarget =
    human.team === 'EVIL'
      ? livingOthers.find((p) => p.role === 'DETEKTIF') ??
        livingOthers.find((p) => p.role === 'GUARDIAN') ??
        livingOthers.find((p) => p.role === 'PERAMAL') ??
        livingOthers[0]
      : livingOthers.find((p) => p.role === 'PEMBUNUH') ??
        livingOthers.find((p) => p.team === 'EVIL') ??
        livingOthers[0];

  if (!mysteryTarget) {
    return { ok: false, status: 400, error: 'Tiada sasaran hidup yang sah untuk petunjuk.' };
  }

  if (powerUpId === 'directionArrow') {
    const total = session.players.length;
    const hIdx = session.players.findIndex((p) => p.id === human.id);
    const tIdx = session.players.findIndex((p) => p.id === mysteryTarget.id);
    const dx = Math.sin((tIdx / total) * Math.PI * 2) - Math.sin((hIdx / total) * Math.PI * 2);
    const dy = Math.cos((tIdx / total) * Math.PI * 2) - Math.cos((hIdx / total) * Math.PI * 2);
    let deg = (Math.atan2(dx, dy) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    const direction = COMPASS_DIRECTIONS_MY[Math.round(deg / 45) % 8];

    const consumed = consumePowerUp(
      session.ownerUserId,
      'directionArrow',
      `Menggunakan Direction Arrow pada Malam ${session.round} (Mod Lanjutan).`,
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

  const uniqueLetters = [
    ...new Set(mysteryTarget.name.toUpperCase().replace(/[^A-Z]/g, '').split('')),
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
    `Menggunakan ${POWER_UP_DEFS.wordClue.name} pada Malam ${session.round} (Mod Lanjutan).`,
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
