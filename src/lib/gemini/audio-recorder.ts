/**
 * Microphone capture on the phone. The same interface as the web app's
 * recorder, so the voice engine above it is unchanged; underneath, the
 * browser microphone and AudioWorklet are replaced by the native recorder.
 */
import {
  AudioManager,
  AudioRecorder as NativeRecorder,
} from "react-native-audio-api";

import {
  AudioInputPipeline,
  inputLevel,
  OUTPUT_RATE,
  PACKET_MS,
  PACKET_SAMPLES,
} from "./audio-input-pipeline";

export interface MicrophoneFormat {
  processingSampleRate: number;
  trackSampleRate: number | null;
  outputSampleRate: number;
  packetTargetMs: number;
  resamplingActive: boolean;
}

/** What was asked of the phone's capture chain. Nothing here names a person. */
export type MicrophoneDiagnostics = {
  requested: {
    channelCount: number;
    sampleRate: number;
    androidInputPreset: string;
    iosVoiceProcessing: boolean;
  };
  applied: { sampleRate: number | null; channelCount: number | null };
};
export type MicrophoneLevel = {
  rmsDbfs: number;
  peakDbfs: number;
  clippedSampleRatio: number;
};
export type MicrophoneDropReason =
  | "worklet_backpressure"
  | "stale_main"
  | "forwarding_failure"
  | "transport_unready"
  | "send_failure";
export interface MicrophonePacketTiming {
  sequence: number;
  captureToMainAgeMs: number;
}
export type MicrophoneErrorCode =
  | "permission_denied"
  | "not_found"
  | "unavailable"
  | "constraint"
  | "unsupported"
  | "processing"
  | "unexpected"
  | "ended";

export class MicrophoneError extends Error {
  constructor(public readonly code: MicrophoneErrorCode) {
    super(
      {
        permission_denied:
          "Microphone access is blocked. Allow the microphone for Ambrace in your phone's settings and try again.",
        not_found: "No microphone was found.",
        unavailable:
          "The microphone is unavailable. Close other apps using it and try again.",
        constraint:
          "The microphone could not satisfy the requested audio settings.",
        unsupported: "This phone cannot capture audio for a viva.",
        processing: "Audio could not be started. Please try again.",
        unexpected: "The microphone could not be started. Try again.",
        ended: "The microphone stopped. Start a new viva to continue.",
      }[code],
    );
    this.name = "MicrophoneError";
  }
}

/**
 * The voice-communication preset turns on the phone's own echo cancellation
 * and noise suppression, so the examiner's voice from the speaker is not
 * heard as the student talking.
 */
const REQUESTED = {
  channelCount: 1,
  sampleRate: OUTPUT_RATE,
  androidInputPreset: "voiceCommunication",
  iosVoiceProcessing: true,
} as const;

/** Half a second of audio per level reading, as on the web. */
const LEVEL_WINDOW_SECONDS = 0.5;

export class AudioRecorder {
  private recorder: NativeRecorder | null = null;
  private isRecording = false;
  private onUnexpectedEnd: (() => void) | null = null;
  private diagnostics: MicrophoneDiagnostics | null = null;

  getMicrophoneDiagnostics(): MicrophoneDiagnostics | null {
    return this.diagnostics;
  }

  async initialize(onUnexpectedEnd?: () => void): Promise<void> {
    let permission: Awaited<
      ReturnType<typeof AudioManager.requestRecordingPermissions>
    >;
    try {
      permission = await AudioManager.requestRecordingPermissions();
    } catch {
      throw new MicrophoneError("unexpected");
    }
    if (permission !== "Granted")
      throw new MicrophoneError("permission_denied");

    try {
      this.recorder = new NativeRecorder({
        androidInputPreset: REQUESTED.androidInputPreset,
        iosVoiceProcessing: REQUESTED.iosVoiceProcessing,
      });
      this.onUnexpectedEnd = onUnexpectedEnd ?? null;
      this.diagnostics = {
        requested: { ...REQUESTED },
        applied: { sampleRate: null, channelCount: null },
      };
    } catch {
      this.cleanup();
      throw new MicrophoneError("processing");
    }
  }

  async startRecording(
    onAudioData: (
      audioData: ArrayBuffer,
      timing: MicrophonePacketTiming,
    ) => void,
    onPacketsDropped: (
      count: number,
      reason: MicrophoneDropReason,
      sequence: number,
    ) => void = () => {},
    onFormat: (format: MicrophoneFormat) => void = () => {},
    onLevel: (level: MicrophoneLevel) => void = () => {},
    onPacketObserved: (timing: MicrophonePacketTiming) => void = () => {},
  ): Promise<void> {
    const recorder = this.recorder;
    if (!recorder) {
      throw new Error("Audio not initialized. Call initialize() first.");
    }
    if (this.isRecording) return;

    let pipeline: AudioInputPipeline | null = null;
    let sequence = 0;
    let levelSumSquares = 0;
    let levelPeak = 0;
    let levelClipped = 0;
    let levelCount = 0;

    const emit = (packet: ArrayBuffer) => {
      // Packets are handed over on the same thread they are made on, so
      // there is no queue between capture and send to grow stale.
      const timing = { sequence: ++sequence, captureToMainAgeMs: 0 };
      try {
        onPacketObserved(timing);
      } catch {
        /* Diagnostics must not block audio delivery. */
      }
      try {
        onAudioData(packet, timing);
      } catch {
        onPacketsDropped(1, "forwarding_failure", timing.sequence);
      }
    };

    try {
      const registered = recorder.onAudioReady(
        {
          sampleRate: OUTPUT_RATE,
          bufferLength: PACKET_SAMPLES,
          channelCount: REQUESTED.channelCount,
        },
        ({ buffer }) => {
          if (!this.isRecording) return;
          const samples = buffer.getChannelData(0);
          if (!pipeline) {
            // The phone may not honour the requested rate; the pipeline
            // resamples from whatever it actually delivers.
            pipeline = new AudioInputPipeline(buffer.sampleRate, emit);
            if (this.diagnostics)
              this.diagnostics.applied = {
                sampleRate: buffer.sampleRate,
                channelCount: buffer.numberOfChannels,
              };
            onFormat({
              processingSampleRate: buffer.sampleRate,
              trackSampleRate: buffer.sampleRate,
              outputSampleRate: OUTPUT_RATE,
              packetTargetMs: PACKET_MS,
              resamplingActive: buffer.sampleRate !== OUTPUT_RATE,
            });
          }

          for (let i = 0; i < samples.length; i++) {
            const sample = samples[i];
            const absolute = Math.abs(sample);
            levelSumSquares += sample * sample;
            if (absolute > levelPeak) levelPeak = absolute;
            if (absolute >= 0.98) levelClipped++;
          }
          levelCount += samples.length;
          if (levelCount >= buffer.sampleRate * LEVEL_WINDOW_SECONDS) {
            try {
              onLevel(
                inputLevel(
                  levelSumSquares,
                  levelPeak,
                  levelClipped,
                  levelCount,
                ),
              );
            } catch {
              /* Diagnostics must not block audio delivery. */
            }
            levelSumSquares = levelPeak = levelClipped = levelCount = 0;
          }

          pipeline.push(samples);
        },
      );
      if (registered.status === "error") throw new Error(registered.message);

      recorder.onError(() => {
        if (!this.isRecording) return;
        const ended = this.onUnexpectedEnd;
        this.cleanup();
        ended?.();
      });

      this.isRecording = true;
      const started = await recorder.start();
      if (started.status === "error") throw new Error(started.message);
    } catch {
      this.stopRecording();
      throw new MicrophoneError("processing");
    }
  }

  stopRecording(): void {
    const wasRecording = this.isRecording;
    this.isRecording = false;
    const recorder = this.recorder;
    if (!recorder) return;
    recorder.clearOnAudioReady();
    recorder.clearOnError();
    if (wasRecording) void recorder.stop().catch(() => {});
  }

  cleanup(): void {
    this.stopRecording();
    this.recorder = null;
    this.onUnexpectedEnd = null;
    this.diagnostics = null;
  }
}
