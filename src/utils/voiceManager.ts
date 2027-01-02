import type { OnlineVoicePermissions } from '../shared/onlineTypes.ts';
import { onlineWs } from './onlineWs.ts';

export type VoiceConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'ERROR';

export interface VoiceManagerSnapshot {
  joined: boolean;
  muted: boolean;
  speaking: boolean;
  status: VoiceConnectionStatus;
  error: string | null;
  activePeerCount: number;
  speakingSeatIds: string[];
}

type SignalPayload =
  | { kind: 'offer'; sdp: RTCSessionDescriptionInit }
  | { kind: 'answer'; sdp: RTCSessionDescriptionInit }
  | { kind: 'ice'; candidate: RTCIceCandidateInit };

interface PeerRecord {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  mode: 'sendrecv' | 'sendonly' | 'recvonly';
  pendingCandidates: RTCIceCandidateInit[];
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Real-time browser WebRTC peer mesh voice manager using WebSocket (/ws) signalling.
 * Strictly honors server-issued OnlineVoicePermissions:
 * - Never attaches a local microphone track to a peer not listed in permissions.sendToSeatIds.
 * - Immediately tears down / renegotiates peer connections when permissions change (e.g. death).
 */
export class OnlineVoiceManager {
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadTimer: number | null = null;
  private peers = new Map<string, PeerRecord>();
  private mySeatId: string | null = null;
  private permissions: OnlineVoicePermissions | null = null;
  private joined = false;
  private muted = false;
  private speaking = false;
  private status: VoiceConnectionStatus = 'DISCONNECTED';
  private error: string | null = null;
  private speakingPeers = new Set<string>();
  private listeners = new Set<(snap: VoiceManagerSnapshot) => void>();
  private unsubWs: (() => void) | null = null;

  subscribe(fn: (snap: VoiceManagerSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot(): VoiceManagerSnapshot {
    return {
      joined: this.joined,
      muted: this.muted,
      speaking: this.speaking,
      status: this.status,
      error: this.error,
      activePeerCount: this.peers.size,
      speakingSeatIds: Array.from(this.speakingPeers),
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private bindWs(): void {
    if (this.unsubWs) return;
    this.unsubWs = onlineWs.subscribe((ev) => {
      if (ev.type === 'voice:permissions') {
        this.mySeatId = ev.mySeatId;
        this.permissions = ev.permissions;
        if (this.joined) {
          this.syncPeersWithPermissions();
        }
      } else if (ev.type === 'voice:signal' && this.joined) {
        void this.handleIncomingSignal(ev.fromSeatId, ev.signal as SignalPayload, ev.mode);
      } else if (ev.type === 'voice:state') {
        if (ev.speaking) {
          this.speakingPeers.add(ev.seatId);
        } else {
          this.speakingPeers.delete(ev.seatId);
        }
        this.emit();
      } else if (ev.type === 'disconnected') {
        if (this.joined) {
          this.status = 'CONNECTING';
          this.emit();
        }
      } else if (ev.type === 'connected' && this.joined) {
        onlineWs.sendVoiceJoin();
        onlineWs.sendVoiceMute(this.muted);
        this.status = 'CONNECTED';
        this.emit();
      } else if (ev.type === 'room:left') {
        this.leave();
      }
    });
  }

  async join(): Promise<void> {
    if (this.joined) return;
    this.bindWs();
    this.status = 'CONNECTING';
    this.error = null;
    this.emit();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.status = 'ERROR';
      this.error = 'Pelayar ini tidak menyokong mikrofon WebRTC.';
      this.emit();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.joined = true;
      this.muted = false;
      this.status = 'CONNECTED';
      this.startSpeakingDetector(stream);
      onlineWs.sendVoiceJoin();
      onlineWs.sendVoiceMute(false);
      this.syncPeersWithPermissions();
      this.emit();
    } catch (err) {
      this.status = 'ERROR';
      const domErr = err as { name?: string };
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        this.error = 'Akses mikrofon ditolak. Sila benarkan kebenaran mikrofon dalam pelayar anda.';
      } else if (domErr?.name === 'NotFoundError') {
        this.error = 'Tiada peranti mikrofon dikesan.';
      } else {
        this.error = 'Gagal memulakan komunikasi suara WebRTC.';
      }
      this.emit();
    }
  }

  leave(): void {
    const wasJoined = this.joined;
    this.joined = false;
    this.speaking = false;
    this.status = 'DISCONNECTED';
    this.error = null;
    this.speakingPeers.clear();
    this.stopSpeakingDetector();
    for (const peerId of [...this.peers.keys()]) {
      this.closePeer(peerId);
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) track.stop();
      this.localStream = null;
    }
    if (wasJoined) {
      onlineWs.sendVoiceLeave();
    }
    this.emit();
  }

  toggleMute(): void {
    this.setMuted(!this.muted);
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !next;
      }
    }
    if (next && this.speaking) {
      this.speaking = false;
      onlineWs.sendVoiceSpeaking(false);
    }
    if (this.joined) {
      onlineWs.sendVoiceMute(next);
    }
    this.emit();
  }

  updatePermissionsFromSnapshot(mySeatId: string, permissions: OnlineVoicePermissions): void {
    this.bindWs();
    this.mySeatId = mySeatId;
    this.permissions = permissions;
    if (this.joined) {
      this.syncPeersWithPermissions();
    }
  }

  destroy(): void {
    this.leave();
    if (this.unsubWs) {
      this.unsubWs();
      this.unsubWs = null;
    }
  }

  private computePeerMode(peerSeatId: string): 'sendrecv' | 'sendonly' | 'recvonly' | null {
    const perms = this.permissions;
    if (!perms) return null;
    const canSend = perms.sendToSeatIds.includes(peerSeatId);
    const canRecv = perms.receiveFromSeatIds.includes(peerSeatId);
    if (canSend && canRecv) return 'sendrecv';
    if (canSend) return 'sendonly';
    if (canRecv) return 'recvonly';
    return null;
  }

  private syncPeersWithPermissions(): void {
    if (!this.joined || !this.permissions || !this.mySeatId) return;
    const allowed = new Set<string>([
      ...this.permissions.sendToSeatIds,
      ...this.permissions.receiveFromSeatIds,
    ]);

    // Close unauthorized or mode-changed peers immediately
    for (const [peerId, rec] of [...this.peers.entries()]) {
      const targetMode = this.computePeerMode(peerId);
      if (!allowed.has(peerId) || !targetMode || rec.mode !== targetMode) {
        this.closePeer(peerId);
        this.speakingPeers.delete(peerId);
      }
    }

    // Create peers deterministically (lower seatId initiates offer)
    for (const peerId of allowed) {
      if (this.peers.has(peerId)) continue;
      const mode = this.computePeerMode(peerId);
      if (!mode) continue;
      const rec = this.createPeer(peerId, mode);
      if (this.mySeatId < peerId) {
        void this.sendOffer(peerId, rec);
      }
    }
    this.emit();
  }

  private createPeer(peerSeatId: string, mode: 'sendrecv' | 'sendonly' | 'recvonly'): PeerRecord {
    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');

    // Strict client-side transceiver enforcement matching server permissions:
    // Dead players NEVER attach a local microphone track when connecting to Living players.
    const canSend = mode === 'sendrecv' || mode === 'sendonly';
    const canRecv = mode === 'sendrecv' || mode === 'recvonly';
    if (canSend && this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else if (canRecv) {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    const rec: PeerRecord = { pc, audioEl, mode, pendingCandidates: [] };
    this.peers.set(peerSeatId, rec);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        onlineWs.sendVoiceSignal(peerSeatId, {
          kind: 'ice',
          candidate: ev.candidate.toJSON(),
        } satisfies SignalPayload);
      }
    };

    pc.ontrack = (ev) => {
      if (!canRecv) return;
      const [remoteStream] = ev.streams;
      if (remoteStream && audioEl.srcObject !== remoteStream) {
        audioEl.srcObject = remoteStream;
        void audioEl.play().catch(() => {
          // Autoplay may be blocked until next gesture
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        this.closePeer(peerSeatId);
        this.emit();
      }
    };

    return rec;
  }

  private async sendOffer(peerSeatId: string, rec: PeerRecord): Promise<void> {
    try {
      const offer = await rec.pc.createOffer();
      await rec.pc.setLocalDescription(offer);
      onlineWs.sendVoiceSignal(peerSeatId, {
        kind: 'offer',
        sdp: rec.pc.localDescription!,
      } satisfies SignalPayload);
    } catch {
      this.closePeer(peerSeatId);
    }
  }

  private async handleIncomingSignal(
    fromSeatId: string,
    payload: SignalPayload,
    _serverMode: 'sendrecv' | 'sendonly' | 'recvonly',
  ): Promise<void> {
    if (!payload || !this.permissions) return;
    const expectedMode = this.computePeerMode(fromSeatId);
    if (!expectedMode) return;

    let rec = this.peers.get(fromSeatId);
    if (!rec || rec.mode !== expectedMode) {
      if (rec) this.closePeer(fromSeatId);
      rec = this.createPeer(fromSeatId, expectedMode);
    }

    try {
      if (payload.kind === 'offer') {
        await rec.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const c of rec.pendingCandidates.splice(0)) {
          await rec.pc.addIceCandidate(new RTCIceCandidate(c));
        }
        const answer = await rec.pc.createAnswer();
        await rec.pc.setLocalDescription(answer);
        onlineWs.sendVoiceSignal(fromSeatId, {
          kind: 'answer',
          sdp: rec.pc.localDescription!,
        } satisfies SignalPayload);
      } else if (payload.kind === 'answer') {
        await rec.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const c of rec.pendingCandidates.splice(0)) {
          await rec.pc.addIceCandidate(new RTCIceCandidate(c));
        }
      } else if (payload.kind === 'ice') {
        if (rec.pc.remoteDescription) {
          await rec.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        } else {
          rec.pendingCandidates.push(payload.candidate);
        }
      }
    } catch {
      // Ignore transient negotiation race
    }
  }

  private closePeer(peerSeatId: string): void {
    const rec = this.peers.get(peerSeatId);
    if (!rec) return;
    try {
      rec.pc.close();
    } catch {
      // ignore
    }
    rec.audioEl.srcObject = null;
    this.peers.delete(peerSeatId);
  }

  private startSpeakingDetector(stream: MediaStream): void {
    this.stopSpeakingDetector();
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.audioCtx = ctx;
      this.analyser = analyser;
      const data = new Uint8Array(analyser.frequencyBinCount);

      this.vadTimer = window.setInterval(() => {
        if (!this.joined || this.muted || !this.analyser) {
          if (this.speaking) {
            this.speaking = false;
            onlineWs.sendVoiceSpeaking(false);
            this.emit();
          }
          return;
        }
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const isNowSpeaking = avg > 16;
        if (isNowSpeaking !== this.speaking) {
          this.speaking = isNowSpeaking;
          onlineWs.sendVoiceSpeaking(isNowSpeaking);
          this.emit();
        }
      }, 180);
    } catch {
      // Speaking detector unavailable in headless/restricted contexts
    }
  }

  private stopSpeakingDetector(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    this.analyser = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

export const voiceManager = new OnlineVoiceManager();
