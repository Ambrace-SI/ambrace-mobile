/**
 * Stand-ins for the three parts a live viva is made of: the line to the
 * examiner, the microphone and the speaker. Each records what the session
 * hook asked of it and lets a test play its part.
 */
import type { GeminiLiveEventHandlers } from "@/lib/gemini/live-client-sdk";

type AudioCallback = (data: ArrayBuffer, timing: { sequence: number }) => void;

export const parts = {
  clients: [] as FakeClient[],
  recorders: [] as FakeRecorder[],
  players: [] as FakePlayer[],
  /** Set by a test to make the next part fail the way a real one would. */
  recorderInitialize: null as null | (() => Promise<void>),
  connect: null as null | (() => Promise<void>),
  sendText: null as null | ((text: string) => boolean),
};

export function resetParts(): void {
  parts.clients.length = 0;
  parts.recorders.length = 0;
  parts.players.length = 0;
  parts.recorderInitialize = null;
  parts.connect = null;
  parts.sendText = null;
}

export class FakeClient {
  sent: string[] = [];
  audio: ArrayBuffer[] = [];
  disconnect = jest.fn();
  stopRecovery = jest.fn();
  endAudioStream = jest.fn(() => true);
  constructor(
    public token: string,
    public handlers: GeminiLiveEventHandlers,
    public model: string | undefined,
    _unused: unknown,
    public options: Record<string, unknown>,
  ) {
    parts.clients.push(this);
  }
  connect() {
    return parts.connect ? parts.connect() : Promise.resolve();
  }
  sendText(text: string) {
    this.sent.push(text);
    return parts.sendText ? parts.sendText(text) : true;
  }
  sendAudio(data: ArrayBuffer) {
    this.audio.push(data);
    return true;
  }
}

export class FakeRecorder {
  onUnexpectedEnd: (() => void) | undefined;
  onAudio: AudioCallback | undefined;
  cleanup = jest.fn();
  constructor() {
    parts.recorders.push(this);
  }
  async initialize(onUnexpectedEnd?: () => void) {
    this.onUnexpectedEnd = onUnexpectedEnd;
    if (parts.recorderInitialize) await parts.recorderInitialize();
  }
  getMicrophoneDiagnostics() {
    return {
      requested: {
        channelCount: 1,
        sampleRate: 16000,
        androidInputPreset: "voiceCommunication",
        iosVoiceProcessing: true,
      },
      applied: { sampleRate: null, channelCount: null },
    };
  }
  async startRecording(onAudio: AudioCallback) {
    this.onAudio = onAudio;
  }
}

export class FakePlayer {
  pending = false;
  played: string[] = [];
  stop = jest.fn();
  completeTurn = jest.fn();
  cleanup = jest.fn();
  constructor(public callbacks: Record<string, (...input: never[]) => void>) {
    parts.players.push(this);
  }
  async initialize() {}
  async playAudio(audio: string) {
    this.played.push(audio);
  }
  hasPendingAudio() {
    return this.pending;
  }
}
