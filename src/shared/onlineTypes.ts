import type {
  AdvancedPrivateStatus,
  AdvancedRoleId,
  AnyNightSequenceRole,
  AnyRoleId,
  GameReportSection,
  JudgePromptState,
  MorningRoleReportItem,
  NightActionPrompt,
  NightTurnItem,
  TeamId,
  VoteTallyItem,
  WinnerOutcome,
} from './types.ts';

// Crazy Mode has been removed. Online Mode supports strictly BASIC and ADVANCED.
export type OnlineGameMode = 'BASIC' | 'ADVANCED';
export type OnlineRoomType = 'HUMANS_ONLY' | 'HUMANS_AND_BOTS';
export type OnlineRoomStatus = 'WAITING' | 'IN_GAME' | 'FINISHED';
export type OnlineGamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT_ACTION'
  | 'MORNING_REPORT'
  | 'DISCUSSION'
  | 'VOTING'
  | 'VOTE_RESULT'
  | 'FINISHED';

export type ChatChannel = 'LOBBY' | 'ALIVE' | 'DEAD';

export const ONLINE_MIN_PLAYERS = 6;
export const ONLINE_MAX_PLAYERS = 12;
export const ONLINE_ADV_BASE_MIN_PLAYERS = 7;
export const ONLINE_ADV_MAX_PLAYERS = 20;

export const BOTS_ROOM_MIN_HUMANS = 2;
export const BOTS_ROOM_MAX_HUMANS = 8;
export const BOTS_ROOM_MIN_BOTS = 4;

export const DISCUSSION_DURATION_SECONDS = 90; // 01:30
export const VOTING_DURATION_SECONDS = 30; // 00:30
export const JUDGE_DURATION_SECONDS = 30; // 00:30 for Judge decision / tiebreak
export const NIGHT_TURN_TIMEOUT_SECONDS = 35; // Prevents stalled online night turns
export const ROLE_REVEAL_SECONDS = 8;
export const MORNING_REPORT_SECONDS = 10;
export const VOTE_RESULT_SECONDS = 8;

export const SKIP_VOTE_ID = '__SKIP__';

export function getOnlineAdvancedMinPlayers(selectedAdvancedRoles: AdvancedRoleId[]): number {
  const uniqueCount = new Set(selectedAdvancedRoles).size;
  return Math.min(ONLINE_ADV_MAX_PLAYERS, ONLINE_ADV_BASE_MIN_PLAYERS + uniqueCount);
}

export function getOnlineMaxAllowedHumans(
  roomType: OnlineRoomType,
  gameMode: OnlineGameMode,
  maxPlayers: number,
): number {
  if (roomType !== 'HUMANS_AND_BOTS') return maxPlayers;
  const maxByBots = Math.max(BOTS_ROOM_MIN_HUMANS, maxPlayers - BOTS_ROOM_MIN_BOTS);
  if (gameMode === 'ADVANCED') {
    return maxByBots;
  }
  return Math.min(BOTS_ROOM_MAX_HUMANS, maxByBots);
}

export function normalizeOnlineGameMode(raw: unknown): OnlineGameMode {
  return raw === 'ADVANCED' ? 'ADVANCED' : 'BASIC';
}

export interface OnlineChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  isSystem?: boolean;
}

export type VoiceAudienceChannel = 'LOBBY' | 'ALIVE' | 'DEAD';

export interface OnlineVoicePermissions {
  channel: VoiceAudienceChannel;
  canSpeakLiving: boolean;
  canListenLiving: boolean;
  canSpeakDead: boolean;
  canListenDead: boolean;
  // Server-authorized peer IDs this viewer may receive audio from / send audio to
  sendToSeatIds: string[];
  receiveFromSeatIds: string[];
}

export interface OnlineVoiceParticipant {
  seatId: string;
  name: string;
  joined: boolean;
  muted: boolean;
  speaking: boolean;
  channel: VoiceAudienceChannel;
  alive: boolean;
}

export interface OnlinePlayerView {
  id: string; // seat player ID
  userId?: string; // only present for self
  name: string;
  isHuman: boolean;
  isHost: boolean;
  isRoomCreator?: boolean;
  connected: boolean;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  stayedForRematch?: boolean;
  eliminatedAtRound?: number | null;
  eliminatedReason?: string | null;
  // Revealed ONLY to self OR when phase === 'FINISHED'
  role?: AnyRoleId;
  originalRole?: AnyRoleId;
  team?: TeamId;
  teamLabel?: string;
  enviousState?: 'ENVIOUS' | 'LOVING';
  // Voice status (filtered by server audience permissions)
  voiceJoined?: boolean;
  voiceMuted?: boolean;
  voiceSpeaking?: boolean;
}

export interface OnlineRoomSummary {
  roomId: string;
  code: string;
  hostName: string;
  creatorName: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  selectedAdvancedRoles: AdvancedRoleId[];
  status: OnlineRoomStatus;
  humanCount: number;
  botCount: number;
  maxPlayers: number;
  availableSlots: number;
  maxAllowedHumans?: number;
  isFull?: boolean;
  joinable?: boolean;
  joinBlockedReason?: string | null;
  isPublic: boolean;
  createdAt: string;
}

export interface ServerInfoResponse {
  serverId: string;
  port: number;
  hostname: string;
  lanAddresses: string[];
  lanUrls: string[];
  activeRoomCount: number;
  publicRoomCount: number;
  uptimeSec: number;
  serverNow: number;
}

export interface OnlineHostLogItem {
  id: string;
  text: string;
  tone: 'neutral' | 'danger' | 'gold' | 'violet';
  phaseLabel: string;
  timestamp: string;
}

export interface OnlineGameResult {
  matchId: string;
  gameMode: OnlineGameMode;
  winner: WinnerOutcome;
  winnerTitle: string;
  reason: string;
  userWon: boolean;
  starsEarned: number;
  diamondsEarned: number;
  isRoomCreator?: boolean;
  copierWinnerName?: string | null;
}

export interface OnlineRoomSnapshot {
  roomId: string;
  code: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  selectedAdvancedRoles: AdvancedRoleId[];
  isPublic: boolean;
  status: OnlineRoomStatus;
  maxPlayers: number;
  hostPlayerId: string;
  creatorName: string;
  canStart: boolean;
  startBlockedReason: string | null;
  humanCount: number;
  botCount: number;
  plannedBotCount: number;
  // Viewer-specific projection (server enforced!)
  myPlayerId: string;
  isHost: boolean;
  isRoomCreator: boolean;
  myRole: AnyRoleId | null;
  myTeam: TeamId | null;
  myTeamLabel: string | null;
  myAlive: boolean;
  // Live phase & timers
  phase: OnlineGamePhase;
  round: number;
  phaseEndsAtMs: number | null;
  serverNow: number;
  // Lists
  players: OnlinePlayerView[];
  hostLogs: OnlineHostLogItem[];
  // Night tracker & prompt
  nightTurns: NightTurnItem[];
  activeNightRole: AnyNightSequenceRole | null;
  nightAllTurnsDone: boolean;
  nightPrompt: NightActionPrompt | null;
  nightActionSubmitted: boolean;
  // Morning
  lastMorningRoleReports: MorningRoleReportItem[];
  detektifAlive: boolean;
  // Judge & Advanced private state
  judgePrompt: JudgePromptState | null;
  judgeStatusNote: string | null;
  advancedStatus: AdvancedPrivateStatus | null;
  // Voting
  canVote: boolean;
  hasVotedThisRound: boolean;
  myVoteTargetId: string | null;
  voteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  // Chronological report archive (locked to current night during active match, full archive after FINISHED)
  reportArchive: GameReportSection[];
  reportArchiveLocked: boolean;
  currentNightReportKey: string | null;
  // STRICT server-authorized chat payloads for this viewer ONLY:
  // - Living viewers receive livingChatMessages (r/w) and empty deadChatMessages.
  // - Dead viewers receive livingChatMessages (read-only) AND deadChatMessages (r/w).
  // - Lobby/Finished viewers receive lobbyChatMessages (r/w).
  allowedChatChannel: ChatChannel | null;
  canSendChat: boolean;
  canReadLivingChat: boolean;
  canReadDeadChat: boolean;
  chatMessages: OnlineChatMessage[]; // active writable channel (backward compatible)
  livingChatMessages: OnlineChatMessage[];
  deadChatMessages: OnlineChatMessage[];
  lobbyChatMessages: OnlineChatMessage[];
  // Server-authorized voice state
  voiceParticipants: OnlineVoiceParticipant[];
  myVoicePermissions: OnlineVoicePermissions;
  // Result
  result: OnlineGameResult | null;
}

export interface OnlineRoomCreateInput {
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  maxPlayers: number;
  isPublic?: boolean;
  selectedAdvancedRoles?: AdvancedRoleId[];
}
