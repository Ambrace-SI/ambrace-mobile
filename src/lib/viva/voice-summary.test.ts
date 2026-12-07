import { logVoiceSummary, summariseVoice } from "@/lib/viva/voice-summary";

const mockSnapshot = {
  connectionState: "connected",
  currentTurn: 3,
  totalInputPackets: 1500,
  inputPacketsDropped: 12,
  inputContinuity: {
    dropCounts: {
      worklet_backpressure: 2,
      stale_main: 10,
      forwarding_failure: 0,
      transport_unready: 0,
      send_failure: 0,
    },
    maxCaptureToMainAgeMs: 180,
    maxAcceptedSendIntervalMs: 240,
  },
  microphoneLevel: { rmsDbfs: -42, peakDbfs: -20, clippedSampleRatio: 0 },
  microphoneFormat: { processingSampleRate: 48000 },
  microphoneErrorCode: null,
  totalOutputChunks: 90,
  sessionPlaybackUnderrunCount: 1,
  connectionRetryCount: 0,
  // Present on the real snapshot, and never to be copied into a log.
  recentEvents: [{ name: "server_speech_start" }],
};

jest.mock("@/lib/telemetry/voice-telemetry", () => ({
  voiceTelemetry: { getSnapshot: () => mockSnapshot },
}));

const env = process.env as Record<string, string | undefined>;
const originalNodeEnv = env.NODE_ENV;

afterEach(() => {
  env.NODE_ENV = originalNodeEnv;
  jest.restoreAllMocks();
});

describe("the voice summary", () => {
  test("says how much audio left, how much was lost and why, and how loud it was", () => {
    expect(summariseVoice(mockSnapshot as never)).toEqual({
      connection: "connected",
      turns: 3,
      packetsSent: 1500,
      packetsDropped: 12,
      dropsByReason: mockSnapshot.inputContinuity.dropCounts,
      worstPacketAgeMs: 180,
      worstSendGapMs: 240,
      microphoneRmsDbfs: -42,
      microphoneRateHz: 48000,
      microphoneError: null,
      replyChunks: 90,
      playbackUnderruns: 1,
      reconnects: 0,
    });
  });

  test("copes with a session that never opened the microphone", () => {
    const summary = summariseVoice({
      ...mockSnapshot,
      microphoneLevel: null,
      microphoneFormat: null,
    } as never);

    expect(summary.microphoneRmsDbfs).toBeNull();
    expect(summary.microphoneRateHz).toBeNull();
  });

  test("is written to the console while developing, with the occasion", () => {
    const info = jest
      .spyOn(console, "info")
      .mockImplementation(() => undefined);

    logVoiceSummary("viva over");

    expect(info).toHaveBeenCalledWith(
      "[Viva] voice summary (viva over)",
      expect.objectContaining({ packetsSent: 1500 }),
    );
  });

  test("is never written in production", () => {
    env.NODE_ENV = "production";
    const info = jest
      .spyOn(console, "info")
      .mockImplementation(() => undefined);

    logVoiceSummary("viva over");

    expect(info).not.toHaveBeenCalled();
  });
});
