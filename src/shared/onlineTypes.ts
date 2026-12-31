import type {
  MorningRoleReportItem,
  NightActionPrompt,
  NightSequenceRole,
  NightTurnItem,
  RoleId,
  TeamId,
  VoteTallyItem,
  WinnerOutcome,
} from './types.ts';

export type OnlineGameMode = 'NORMAL' | 'CRAZY';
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
export const BOTS_ROOM_MIN_HUMANS = 2;
export const BOTS_ROOM_MAX_HUMANS = 8;
export const BOTS_ROOM_MIN_BOTS = 4;

export const DISCUSSION_DURATION_SECONDS = 90; // 01:30
export const VOTING_DURATION_SECONDS = 30; // 00:30
export const NIGHT_TURN_TIMEOUT_SECONDS = 35; // Prevents stalled online night turns
export const ROLE_REVEAL_SECONDS = 8;
export const MORNING_REPORT_SECONDS = 10;
export const VOTE_RESULT_SECONDS = 8;

export const SKIP_VOTE_ID = '__SKIP__';

export interface OnlineChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  isSystem?: boolean;
}

export interface OnlinePlayerView {
  id: string; // seat player ID
  userId?: string; // only present for self or public minimal identity? Never leak secrets
  name: string;
  isHuman: boolean;
  isHost: boolean;
  connected: boolean;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  stayedForRematch?: boolean;
  eliminatedAtRound?: number | null;
  eliminatedReason?: string | null;
  // Revealed ONLY to self OR when phase === 'FINISHED' (or evil teammate in CRAZY mode for Killers)
  role?: RoleId;
  team?: TeamId;
}

export interface OnlineRoomSummary {
  roomId: string;
  code: string;
  hostName: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  status: OnlineRoomStatus;
  humanCount: number;
  botCount: number;
  maxPlayers: number;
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
  winner: WinnerOutcome;
  winnerTitle: string;
  reason: string;
  userWon: boolean;
  starsEarned: number; // +10 win, 0 loss
}

export interface OnlineRoomSnapshot {
  roomId: string;
  code: string;
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  isPublic: boolean;
  status: OnlineRoomStatus;
  maxPlayers: number;
  hostPlayerId: string;
  canStart: boolean;
  startBlockedReason: string | null;
  humanCount: number;
  botCount: number;
  plannedBotCount: number;
  // Viewer-specific projection (server enforced!)
  myPlayerId: string;
  isHost: boolean;
  myRole: RoleId | null;
  myTeam: TeamId | null;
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
  activeNightRole: NightSequenceRole | null;
  nightAllTurnsDone: boolean;
  nightPrompt: NightActionPrompt | null;
  nightActionSubmitted: boolean;
  // Morning
  lastMorningRoleReports: MorningRoleReportItem[];
  detektifAlive: boolean;
  // Voting
  canVote: boolean;
  hasVotedThisRound: boolean;
  myVoteTargetId: string | null;
  voteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  // STRICT server-authorized chat channel for this viewer ONLY
  allowedChatChannel: ChatChannel | null;
  canSendChat: boolean;
  chatMessages: OnlineChatMessage[];
  // Result
  result: OnlineGameResult | null;
}

export interface OnlineRoomCreateInput {
  roomType: OnlineRoomType;
  gameMode: OnlineGameMode;
  maxPlayers: number;
  isPublic?: boolean;
}
