import type {
  ChatChannel,
  OnlineChatMessage,
  OnlineGameMode,
  OnlineRoomCreateInput,
  OnlineRoomSnapshot,
  OnlineRoomSummary,
  OnlineVoiceParticipant,
  OnlineVoicePermissions,
} from '../shared/onlineTypes.ts';
import type { AdvancedRoleId, PublicUserProfile } from '../shared/types.ts';
import { getAuthToken } from './api.ts';
import { buildWsUrl } from './serverConfig.ts';

export type OnlineWsEvent =
  | { type: 'connected'; rooms: OnlineRoomSummary[]; serverNow: number; serverId?: string }
  | { type: 'disconnected' }
  | { type: 'rooms:list'; rooms: OnlineRoomSummary[] }
  | { type: 'room:state'; snapshot: OnlineRoomSnapshot }
  | { type: 'room:left' }
  | { type: 'chat:message'; message: OnlineChatMessage }
  | {
      type: 'voice:permissions';
      roomId: string;
      mySeatId: string;
      permissions: OnlineVoicePermissions;
      participants: OnlineVoiceParticipant[];
    }
  | {
      type: 'voice:signal';
      roomId: string;
      fromSeatId: string;
      signal: unknown;
      senderAllowedToSendAudio: boolean;
      mode: 'sendrecv' | 'sendonly' | 'recvonly';
    }
  | {
      type: 'voice:state';
      roomId: string;
      seatId: string;
      speaking: boolean;
      muted: boolean;
    }
  | { type: 'user:updated'; user: PublicUserProfile }
  | { type: 'moderation:warning'; label: string; warnings: number; banned: boolean; reason: string }
  | { type: 'moderation:banned'; message: string }
  | { type: 'error'; message: string };

type Listener = (ev: OnlineWsEvent) => void;

class OnlineWsClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private shouldReconnect = false;
  public isConnected = false;
  public lastServerId: string | null = null;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(ev: OnlineWsEvent): void {
    for (const fn of this.listeners) {
      fn(ev);
    }
  }

  connect(): void {
    const token = getAuthToken();
    if (!token) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.shouldReconnect = true;
    const url = buildWsUrl(token);

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.isConnected = true;
      this.startPing();
      this.send({ type: 'room:sync' }, true);
      this.send({ type: 'rooms:get' }, true);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as OnlineWsEvent & { type?: string };
        if (data.type === 'connected') {
          this.isConnected = true;
          if (data.serverId) {
            this.lastServerId = data.serverId;
          }
        }
        this.emit(data);
      } catch {
        // ignore malformed frame
      }
    };

    ws.onclose = () => {
      this.isConnected = false;
      this.ws = null;
      this.stopPing();
      this.emit({ type: 'disconnected' });
      if (this.shouldReconnect && getAuthToken()) {
        this.scheduleReconnect();
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.lastServerId = null;
  }

  forceReconnect(): void {
    this.disconnect();
    this.connect();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect && getAuthToken()) {
        this.connect();
      }
    }, 2200);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping' }, true);
    }, 20000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  send(payload: Record<string, unknown>, silent = false): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (!silent) {
        this.emit({
          type: 'error',
          message: 'Sambungan langsung (WebSocket) sedang disambung semula. Sila cuba sebentar lagi.',
        });
      }
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  requestRooms() {
    return this.send({ type: 'rooms:get' }, true);
  }

  syncRoom() {
    return this.send({ type: 'room:sync' }, true);
  }

  createRoom(input: OnlineRoomCreateInput) {
    return this.send({ type: 'room:create', ...input });
  }

  joinRoom(roomId: string) {
    return this.send({ type: 'room:join', roomId });
  }

  joinByCode(code: string) {
    const normalized = code.trim().toUpperCase().replace(/[\s\-_]+/g, '');
    return this.send({ type: 'room:join-code', code: normalized });
  }

  leaveRoom() {
    return this.send({ type: 'room:leave' });
  }

  updateRoomSettings(settings: {
    gameMode?: OnlineGameMode;
    maxPlayers?: number;
    isPublic?: boolean;
    selectedAdvancedRoles?: AdvancedRoleId[];
  }) {
    return this.send({ type: 'room:update-settings', ...settings });
  }

  startGame() {
    return this.send({ type: 'game:start' });
  }

  sendNightAction(payload: {
    skip?: boolean;
    targetId?: string | null;
    wantsPredict?: boolean;
    predictedTeam?: 'EVIL' | 'NEUTRAL' | null;
  }) {
    return this.send({ type: 'game:night-action', ...payload });
  }

  sendJudgeAction(payload: { action: 'DECLINE' | 'JUDGE' | 'TIEBREAK'; targetId?: string | null }) {
    return this.send({ type: 'judge:action', ...payload });
  }

  sendVote(targetId: string) {
    return this.send({ type: 'game:vote', targetId });
  }

  sendChat(text: string, channel?: ChatChannel) {
    return this.send({ type: 'chat:send', text, channel });
  }

  stayInRoom() {
    return this.send({ type: 'room:stay' });
  }

  returnToLobby() {
    return this.send({ type: 'room:return-lobby' });
  }

  // Real-time WebRTC Voice Signalling
  sendVoiceJoin() {
    return this.send({ type: 'voice:join' }, true);
  }

  sendVoiceLeave() {
    return this.send({ type: 'voice:leave' }, true);
  }

  sendVoiceMute(muted: boolean) {
    return this.send({ type: 'voice:mute', muted }, true);
  }

  sendVoiceSpeaking(speaking: boolean) {
    return this.send({ type: 'voice:speaking', speaking }, true);
  }

  sendVoiceSignal(targetSeatId: string, signal: unknown) {
    return this.send({ type: 'voice:signal', targetSeatId, signal }, true);
  }
}

export const onlineWs = new OnlineWsClient();
