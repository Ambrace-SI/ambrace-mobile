/**
 * Examiner audio playback on the phone. The same interface as the web app's
 * player, so the voice engine above it is unchanged; underneath, the
 * AudioWorklet ring buffer is replaced by the native buffer queue.
 *
 * One spoken turn is: first chunk arrives ("started"), chunks play in order,
 * the engine says the turn is complete, the last chunk finishes ("ended").
 * A queue that runs dry before the turn is complete is an "underrun", not
 * an end: the examiner is still mid-sentence and more audio is coming.
 */
import {
  AudioContext,
  AudioManager,
  type AudioBufferQueueSourceNode,
} from "react-native-audio-api";

export interface PlaybackBufferStats {
  receivedSamples: number;
  storedSamples: number;
  playedSamples: number;
  clearedSamples: number;
  rejectedSamples: number;
  waitingSilenceSamples: number;
}

export type PlaybackBufferEventType =
  | "pending"
  | "transferred"
  | "accepted"
  | "rejected"
  | "stale"
  | "started"
  | "ended"
  | "underrun"
  | "stats"
  | "overflow"
  | "cleared"
  | "clear_requested"
  | "main_overflow"
  | "output_restarted"
  | "output_failed";

export interface PlaybackBufferEvent {
  type: PlaybackBufferEventType;
  generation: number;
  /** Which output this is, counting from 1, when one had to be replaced. */
  attempt?: number;
  chunkId?: number;
  samples?: number;
  queueDepthMs?: number;
  pendingEncodedBytes?: number;
  inFlightBytes?: number;
  clearAcknowledgmentMs?: number;
  reason?: string;
  stats?: PlaybackBufferStats;
  admissionToTransferMs?: number;
  capacityWaitMs?: number;
  conversionTransferMs?: number;
  setupWaitMs?: number;
  resumeWaitMs?: number;
  admissionToFirstRenderMs?: number;
}

export interface AudioPlayerCallbacks {
  onPlayStart?: () => void;
  onPlayEnd?: () => void;
  onAudioScheduled?: (queueDurationMs: number) => void;
  onUnderrun?: () => void;
  onPlaybackError?: () => void;
  onBufferEvent?: (event: PlaybackBufferEvent) => void;
}

const OUTPUT_SAMPLE_RATE_HZ = 24000;
/** Four seconds of 16-bit audio: no single chunk from Gemini is this long. */
const MAX_CHUNK_BYTES = OUTPUT_SAMPLE_RATE_HZ * 2 * 4;
/** Thirty seconds queued means something upstream has gone wrong. */
const MAX_QUEUED_SAMPLES = OUTPUT_SAMPLE_RATE_HZ * 30;
/**
 * How long to wait before each fresh output, giving the phone time to settle
 * on the call route. One entry per retry: three outputs in all.
 */
const OUTPUT_RETRY_DELAYS_MS = [250, 500];

/** Why an output is being checked: at the start, or lost while playing. */
type OutputLoss = "start_failed" | "output_lost";

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Decodes base64 16-bit little-endian PCM into float samples, or null. */
export function decodePcm16(base64: string): Float32Array<ArrayBuffer> | null {
  if (
    !base64.length ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)
  )
    return null;
  const binary = atob(base64);
  if (!binary.length || binary.length % 2 || binary.length > MAX_CHUNK_BYTES)
    return null;
  const samples = new Float32Array(binary.length / 2);
  for (let i = 0; i < samples.length; i++) {
    const low = binary.charCodeAt(i * 2);
    const high = binary.charCodeAt(i * 2 + 1);
    const value = (high << 8) | low;
    samples[i] = (value >= 0x8000 ? value - 0x10000 : value) / 0x8000;
  }
  return samples;
}

export class AudioPlayer {
  private context: AudioContext | null = null;
  private node: AudioBufferQueueSourceNode | null = null;
  /** Buffers handed to the phone and not yet finished, by their native id. */
  private queued = new Map<string, number>();
  private queuedSamples = 0;
  private generation = 0;
  private nextChunkId = 0;
  private started = false;
  private completionRequested = false;
  private failed = false;
  private destroyed = false;
  private inCall = false;
  private recovery: Promise<void> | null = null;
  /**
   * Audio that arrived while the output was being replaced. Only the
   * recovery opens the next output, after the route has settled; it plays
   * these once that output is running.
   */
  private held: Float32Array<ArrayBuffer>[] = [];

  constructor(private callbacks: AudioPlayerCallbacks = {}) {}

  /**
   * Puts the phone in call mode on the loudspeaker before any sound is made.
   * The phone's echo canceller removes only call audio from the microphone;
   * played as media, the examiner's voice is heard as the student talking
   * and the examiner interrupts itself.
   */
  async initialize(): Promise<void> {
    AudioManager.setSystemOptions({
      android: { mode: "inCommunication", communicationDevice: "speaker" },
      ios: {
        category: "playAndRecord",
        mode: "voiceChat",
        options: ["defaultToSpeaker", "allowBluetoothHFP"],
      },
    });
    // Android 11 and older refuse call mode. They keep the media output:
    // call audio without call mode would come out of the earpiece.
    this.inCall = await AudioManager.setAudioSessionActivity(true).then(
      () => true,
      () => false,
    );
    if (this.destroyed) return this.leaveCall();
    await this.recover("start_failed");
  }

  /**
   * Makes sure the output is really playing, and replaces it if not.
   *
   * Switching on call mode moves the sound to the call route, and the phone
   * disconnects an output opened a moment before. One that had started is
   * rebuilt by the audio library; one still starting fails, stays suspended
   * and can never start again, so the only way back is a fresh output.
   *
   * A playing output the library could not rebuild reports an error. It has
   * already let go of its stream, so resuming it opens a new one and keeps
   * what was queued; a fresh output comes only if that fails too.
   *
   * Every output failure is a failed try, and the last one ends in
   * `onPlaybackError`.
   */
  private recover(loss: OutputLoss): Promise<void> {
    this.recovery ??= this.recoverOutput(loss).finally(() => {
      this.recovery = null;
    });
    return this.recovery;
  }

  private async recoverOutput(loss: OutputLoss): Promise<void> {
    // The phone needs a moment to settle on its new route.
    if (loss === "output_lost") {
      await wait(OUTPUT_RETRY_DELAYS_MS[0]);
      if (this.destroyed || this.failed) return;
    }
    for (let attempt = 1; ; attempt++) {
      const context = this.tryPrepare();
      const playing =
        context !== null &&
        (await context
          .resume()
          .then(() => context.state === "running")
          .catch(() => false));
      // Left, failed or replaced meanwhile: whoever did that owns the output.
      if (this.destroyed || this.failed) return;
      if (context && this.context !== context) return;
      if (playing) {
        if (!this.playHeld()) return;
        if (attempt > 1 || loss === "output_lost")
          this.notify({
            type: "output_restarted",
            generation: this.generation,
            attempt,
            reason: loss,
          });
        return;
      }

      this.replaceOutput();
      const delay = OUTPUT_RETRY_DELAYS_MS[attempt - 1];
      if (delay === undefined) {
        this.notify({
          type: "output_failed",
          generation: this.generation,
          attempt,
          reason: loss,
        });
        this.failPlayback();
        return;
      }
      await wait(delay);
      if (this.destroyed || this.failed) return;
    }
  }

  /**
   * Gives up on the current output. Its queued audio can never play or
   * report its end, so a turn it was playing ends here; otherwise the engine
   * would wait for the examiner to finish forever, with the microphone off.
   */
  private replaceOutput(): void {
    // Held audio never reached this output: it waits for the next one.
    if (this.held.length > 0) return this.discardOutput();
    const wasPlaying = this.started;
    if (this.queued.size > 0 || wasPlaying) this.stop("output_lost");
    this.discardOutput();
    if (wasPlaying) {
      this.notify({ type: "ended", generation: this.generation });
      this.callbacks.onPlayEnd?.();
    }
  }

  /** Opens an output if there is none; null if setting it up failed. */
  private tryPrepare(): AudioContext | null {
    try {
      this.prepare();
      return this.context;
    } catch {
      return null;
    }
  }

  /** Plays what arrived while the output was replaced; false if it failed. */
  private playHeld(): boolean {
    const held = this.held.splice(0);
    try {
      for (const samples of held) this.enqueue(samples);
      return true;
    } catch {
      this.failPlayback();
      return false;
    }
  }

  /** Closes the current output; the next one is opened from scratch. */
  private discardOutput(): void {
    const { node, context } = this;
    this.node = null;
    this.context = null;
    try {
      if (node) {
        node.onbufferended = null;
        node.stop();
        node.disconnect();
      }
    } catch {
      /* Already stopped. */
    }
    if (context) context.onerror = null;
    void context?.close().catch(() => {});
  }

  private leaveCall(): void {
    if (!this.inCall) return;
    this.inCall = false;
    void AudioManager.setAudioSessionActivity(false).catch(() => {});
  }

  private notify(event: PlaybackBufferEvent): void {
    try {
      this.callbacks.onBufferEvent?.(event);
    } catch {
      /* Diagnostics must not interrupt playback. */
    }
  }

  private notifyMetric(callback: (() => void) | undefined): void {
    try {
      callback?.();
    } catch {
      /* Diagnostics must not interrupt playback. */
    }
  }

  private queueDepthMs(): number {
    return (this.queuedSamples / OUTPUT_SAMPLE_RATE_HZ) * 1000;
  }

  /**
   * Opens the output if there is none. Starting its source opens the
   * phone's stream. A failure part way closes what was opened, then throws.
   */
  private prepare(): void {
    if (this.destroyed || this.node) return;
    const context = new AudioContext({
      sampleRate: OUTPUT_SAMPLE_RATE_HZ,
      androidOutputProfile: this.inCall ? "voiceCommunication" : "media",
    });
    try {
      context.onerror = () => {
        if (this.context === context) void this.recover("output_lost");
      };
      const node = context.createBufferQueueSource();
      node.onbufferended = ({ bufferId }) => this.onBufferEnded(bufferId);
      node.connect(context.destination);
      node.start();
      this.context = context;
      this.node = node;
    } catch (error) {
      context.onerror = null;
      void context.close().catch(() => {});
      throw error;
    }
  }

  /** Hands samples to the current output; throws if the phone refuses. */
  private enqueue(samples: Float32Array<ArrayBuffer>): void {
    const { node, context } = this;
    if (!node || !context) throw new Error("No audio output.");
    const buffer = context.createBuffer(
      1,
      samples.length,
      OUTPUT_SAMPLE_RATE_HZ,
    );
    buffer.copyToChannel(samples, 0);
    this.queued.set(node.enqueueBuffer(buffer), samples.length);
  }

  playAudio(base64: string): Promise<void> {
    if (this.destroyed || this.failed) return Promise.resolve();
    const samples = decodePcm16(base64);
    if (!samples || this.queuedSamples + samples.length > MAX_QUEUED_SAMPLES) {
      this.notify({ type: "main_overflow", generation: this.generation });
      this.failPlayback();
      return Promise.resolve();
    }

    try {
      // While recovering, audio joins the output only behind audio already
      // queued there. Otherwise it waits, in order, for a running output:
      // only the recovery opens a replacement, once the route settles.
      if (this.recovery && this.queued.size === 0) {
        this.held.push(samples);
      } else {
        this.prepare();
        this.enqueue(samples);
      }
      this.queuedSamples += samples.length;
    } catch {
      this.failPlayback();
      return Promise.resolve();
    }

    const chunkId = ++this.nextChunkId;
    const queueDepthMs = this.queueDepthMs();
    this.notify({
      type: "accepted",
      generation: this.generation,
      chunkId,
      samples: samples.length,
      queueDepthMs,
    });
    if (!this.started) {
      this.started = true;
      this.completionRequested = false;
      this.notify({ type: "started", generation: this.generation });
      this.callbacks.onPlayStart?.();
    }
    this.notifyMetric(() => this.callbacks.onAudioScheduled?.(queueDepthMs));
    return Promise.resolve();
  }

  private onBufferEnded(bufferId: string): void {
    // A buffer cleared by an interruption can still report its end.
    const samples = this.queued.get(bufferId);
    if (samples === undefined || this.destroyed) return;
    this.queued.delete(bufferId);
    this.queuedSamples -= samples;
    if (this.queued.size > 0) return;

    if (this.completionRequested) {
      this.endTurn();
    } else if (this.started) {
      this.notify({ type: "underrun", generation: this.generation });
      this.notifyMetric(this.callbacks.onUnderrun);
    }
  }

  private endTurn(): void {
    const wasPlaying = this.started;
    this.started = false;
    this.completionRequested = false;
    this.notify({ type: "ended", generation: this.generation });
    if (wasPlaying) this.callbacks.onPlayEnd?.();
  }

  completeTurn(): void {
    if (this.destroyed || this.failed) return;
    if (!this.hasPendingAudio()) return;
    // The queue may already have run dry while the turn was still open.
    if (this.queued.size === 0 && this.held.length === 0) this.endTurn();
    else this.completionRequested = true;
  }

  hasPendingAudio(): boolean {
    return (
      !this.destroyed &&
      (this.queued.size > 0 || this.held.length > 0 || this.started)
    );
  }

  private failPlayback(): void {
    if (this.destroyed || this.failed) return;
    this.failed = true;
    this.stop("failure");
    this.callbacks.onPlaybackError?.();
  }

  stop(reason = "interruption"): void {
    if (this.destroyed) return;
    this.generation++;
    this.queued.clear();
    this.held = [];
    this.queuedSamples = 0;
    this.completionRequested = false;
    this.started = false;
    this.notify({
      type: "clear_requested",
      generation: this.generation,
      reason,
      queueDepthMs: 0,
    });
    try {
      this.node?.clearBuffers();
    } catch {
      /* Nothing was queued, or the node is already gone. */
    }
    this.notify({
      type: "cleared",
      generation: this.generation,
      reason,
      // The native queue is cleared synchronously.
      ...(reason === "interruption" ? { clearAcknowledgmentMs: 0 } : {}),
    });
  }

  cleanup(): void {
    if (this.destroyed) return;
    this.stop("cleanup");
    this.destroyed = true;
    this.discardOutput();
    this.leaveCall();
  }
}
