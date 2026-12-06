import {
  AudioRecorder,
  MicrophoneError,
  type MicrophoneDropReason,
  type MicrophoneFormat,
  type MicrophoneLevel,
} from "@/lib/gemini/audio-recorder";
import { audioApi, resetAudioApi } from "@/test-helpers/fake-audio-api";

/**
 * The phone's recorder is a stand-in a test drives by hand: it hands over
 * buffers of samples and raises errors the way the native one does.
 */
jest.mock("react-native-audio-api", () =>
  jest.requireActual("@/test-helpers/fake-audio-api"),
);

const native = () => audioApi.recorders[0];

/** A tone, so a packet is recognisably not silence. */
function tone(samples: number, rate: number, amplitude = 0.5): Float32Array {
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++)
    out[i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / rate);
  return out;
}

async function recording() {
  const recorder = new AudioRecorder();
  const ended = jest.fn();
  await recorder.initialize(ended);
  const packets: { bytes: number; sequence: number; ageMs: number }[] = [];
  const dropped: [number, MicrophoneDropReason, number][] = [];
  const formats: MicrophoneFormat[] = [];
  const levels: MicrophoneLevel[] = [];
  const observed: number[] = [];
  await recorder.startRecording(
    (packet, timing) =>
      packets.push({
        bytes: packet.byteLength,
        sequence: timing.sequence,
        ageMs: timing.captureToMainAgeMs,
      }),
    (...drop) => dropped.push(drop),
    (format) => formats.push(format),
    (level) => levels.push(level),
    (timing) => observed.push(timing.sequence),
  );
  return { recorder, ended, packets, dropped, formats, levels, observed };
}

async function failure(attempt: Promise<unknown>): Promise<unknown> {
  return attempt.then(
    () => {
      throw new Error("expected a failure");
    },
    (error: unknown) => error,
  );
}

beforeEach(() => resetAudioApi());

describe("asking for the microphone", () => {
  test.each(["Denied", "Undetermined"] as const)(
    "a student who has not allowed it (%s) is told how to",
    async (permission) => {
      audioApi.permission = permission;

      const error = await failure(new AudioRecorder().initialize());

      expect(error).toBeInstanceOf(MicrophoneError);
      expect((error as MicrophoneError).code).toBe("permission_denied");
      expect((error as MicrophoneError).message).toMatch(
        /Allow the microphone for Ambrace/,
      );
      expect(audioApi.recorders).toHaveLength(0);
    },
  );

  test("a permission request that breaks is an unexpected failure, not a refusal", async () => {
    audioApi.permission = new Error("no activity");

    const error = await failure(new AudioRecorder().initialize());

    expect((error as MicrophoneError).code).toBe("unexpected");
  });

  test("a phone that cannot make a recorder fails cleanly", async () => {
    audioApi.recorderConstructorFails = true;
    const recorder = new AudioRecorder();

    const error = await failure(recorder.initialize());

    expect((error as MicrophoneError).code).toBe("processing");
    expect(recorder.getMicrophoneDiagnostics()).toBeNull();
  });

  test("capture asks for the phone's own echo cancellation", async () => {
    const recorder = new AudioRecorder();
    expect(recorder.getMicrophoneDiagnostics()).toBeNull();

    await recorder.initialize();

    expect(native().options).toEqual({
      androidInputPreset: "voiceCommunication",
      iosVoiceProcessing: true,
    });
    expect(recorder.getMicrophoneDiagnostics()).toEqual({
      requested: {
        channelCount: 1,
        sampleRate: 16000,
        androidInputPreset: "voiceCommunication",
        iosVoiceProcessing: true,
      },
      // Nothing is known about what the phone applied until audio arrives.
      applied: { sampleRate: null, channelCount: null },
    });
  });
});

describe("recording", () => {
  test("cannot start before the microphone was asked for", async () => {
    await expect(new AudioRecorder().startRecording(() => {})).rejects.toThrow(
      "Audio not initialized",
    );
  });

  test("asks the phone for 20 ms buffers of 16 kHz mono and starts it", async () => {
    await recording();

    expect(native().audioReadyOptions).toEqual({
      sampleRate: 16000,
      bufferLength: 320,
      channelCount: 1,
    });
    expect(native().starts).toBe(1);
  });

  test("starting twice does not start the phone's recorder twice", async () => {
    const { recorder } = await recording();

    await recorder.startRecording(() => {});

    expect(native().starts).toBe(1);
  });

  test("audio at the requested rate goes out as numbered 20 ms packets, untouched", async () => {
    const { recorder, packets, formats, observed } = await recording();

    native().deliver(tone(320, 16000));
    native().deliver(tone(320, 16000));

    expect(packets).toEqual([
      { bytes: 640, sequence: 1, ageMs: 0 },
      { bytes: 640, sequence: 2, ageMs: 0 },
    ]);
    expect(observed).toEqual([1, 2]);
    // The format is reported once, from the first buffer.
    expect(formats).toEqual([
      {
        processingSampleRate: 16000,
        trackSampleRate: 16000,
        outputSampleRate: 16000,
        packetTargetMs: 20,
        resamplingActive: false,
      },
    ]);
    expect(recorder.getMicrophoneDiagnostics()?.applied).toEqual({
      sampleRate: 16000,
      channelCount: 1,
    });
  });

  test("a buffer that is not a whole packet is kept until the rest arrives", async () => {
    const { packets } = await recording();

    native().deliver(tone(200, 16000));
    expect(packets).toHaveLength(0);

    native().deliver(tone(200, 16000));
    expect(packets).toHaveLength(1);
  });

  test("a phone that ignores the requested rate is resampled to 16 kHz", async () => {
    const { packets, formats } = await recording();

    // One second of audio at 48 kHz, in the phone's own block size.
    for (let block = 0; block < 100; block++)
      native().deliver(tone(480, 48000), 48000);

    expect(formats[0]).toMatchObject({
      processingSampleRate: 48000,
      outputSampleRate: 16000,
      resamplingActive: true,
    });
    // 50 packets a second, less the filter's short start-up delay.
    expect(packets.length).toBeGreaterThanOrEqual(48);
    expect(packets.length).toBeLessThanOrEqual(50);
    expect(packets.every((packet) => packet.bytes === 640)).toBe(true);
  });

  test("how loud the microphone is gets reported every half second", async () => {
    const { levels } = await recording();

    // 0.4 s: not yet a full window.
    for (let block = 0; block < 20; block++)
      native().deliver(tone(320, 16000, 0.5), 16000);
    expect(levels).toHaveLength(0);

    for (let block = 0; block < 5; block++)
      native().deliver(tone(320, 16000, 0.5), 16000);
    expect(levels).toHaveLength(1);
    // A 0.5 sine: peak -6 dBFS, RMS 3 dB below that.
    expect(levels[0].peakDbfs).toBeCloseTo(-6.02, 1);
    expect(levels[0].rmsDbfs).toBeCloseTo(-9.03, 1);
    expect(levels[0].clippedSampleRatio).toBe(0);

    // The next window starts from nothing: silence reads as silence.
    for (let block = 0; block < 25; block++)
      native().deliver(new Float32Array(320), 16000);
    expect(levels[1]).toEqual({
      rmsDbfs: -120,
      peakDbfs: -120,
      clippedSampleRatio: 0,
    });
  });

  test("clipped samples are counted", async () => {
    const { levels } = await recording();

    for (let block = 0; block < 25; block++)
      native().deliver(new Float32Array(320).fill(1), 16000);

    expect(levels[0].clippedSampleRatio).toBe(1);
    expect(levels[0].peakDbfs).toBe(0);
  });

  test("a packet the engine cannot take is counted as dropped, and the next one still goes", async () => {
    const recorder = new AudioRecorder();
    await recorder.initialize();
    const delivered: number[] = [];
    const dropped: [number, MicrophoneDropReason, number][] = [];
    await recorder.startRecording(
      (_packet, timing) => {
        if (timing.sequence === 1) throw new Error("line busy");
        delivered.push(timing.sequence);
      },
      (...drop) => dropped.push(drop),
    );

    native().deliver(tone(640, 16000));

    expect(dropped).toEqual([[1, "forwarding_failure", 1]]);
    expect(delivered).toEqual([2]);
  });

  test("a failure in a measurement never costs the student's audio", async () => {
    const recorder = new AudioRecorder();
    await recorder.initialize();
    const delivered: number[] = [];
    const broken = () => {
      throw new Error("diagnostics failed");
    };
    await recorder.startRecording(
      (_packet, timing) => delivered.push(timing.sequence),
      undefined,
      undefined,
      broken,
      broken,
    );

    for (let block = 0; block < 25; block++) native().deliver(tone(320, 16000));

    expect(delivered).toHaveLength(25);
  });

  test("only the callbacks a caller needs have to be given", async () => {
    const recorder = new AudioRecorder();
    await recorder.initialize();
    await recorder.startRecording(() => {
      throw new Error("line busy");
    });

    expect(() => {
      for (let block = 0; block < 25; block++)
        native().deliver(tone(320, 16000));
    }).not.toThrow();
  });
});

describe("when recording cannot start", () => {
  test.each([
    [
      "the phone refuses the audio callback",
      () => {
        audioApi.registerResult = { status: "error", message: "busy" };
      },
      0,
    ],
    [
      "the phone's recorder reports it could not start",
      () => {
        audioApi.startResult = { status: "error", message: "busy" };
      },
      1,
    ],
    [
      "the phone's recorder breaks while starting",
      () => {
        audioApi.startResult = new Error("native crash");
      },
      1,
    ],
  ])(
    "%s: the student is told, and nothing is left listening",
    async (_, breakIt, stops) => {
      const recorder = new AudioRecorder();
      await recorder.initialize();
      breakIt();

      const error = await failure(recorder.startRecording(() => {}));

      expect(error).toBeInstanceOf(MicrophoneError);
      expect((error as MicrophoneError).code).toBe("processing");
      expect(native().listening).toBe(false);
      // The recorder is only stopped if it was asked to start.
      expect(native().stops).toBe(stops);
    },
  );

  test("it can be tried again afterwards", async () => {
    const recorder = new AudioRecorder();
    await recorder.initialize();
    audioApi.startResult = { status: "error", message: "busy" };
    await failure(recorder.startRecording(() => {}));
    audioApi.startResult = { status: "success" };
    const packets: number[] = [];

    await recorder.startRecording((packet) => packets.push(packet.byteLength));
    native().deliver(tone(320, 16000));

    expect(packets).toEqual([640]);
  });
});

describe("stopping", () => {
  test("stops the phone's recorder once and hears nothing more", async () => {
    const { recorder, packets } = await recording();
    native().deliver(tone(320, 16000));

    recorder.stopRecording();
    recorder.stopRecording();
    native().deliver(tone(320, 16000));

    expect(native().stops).toBe(1);
    expect(native().listening).toBe(false);
    expect(packets).toHaveLength(1);
  });

  test("a recorder that was never started is not asked to stop", async () => {
    const recorder = new AudioRecorder();
    await recorder.initialize();

    recorder.stopRecording();

    expect(native().stops).toBe(0);
  });

  test("stopping before the microphone was asked for does nothing", () => {
    expect(() => new AudioRecorder().stopRecording()).not.toThrow();
  });

  test("a new recording starts its packet numbers and its audio afresh", async () => {
    const { recorder } = await recording();
    native().deliver(tone(200, 16000));
    recorder.stopRecording();
    const sequences: number[] = [];

    await recorder.startRecording((_packet, timing) =>
      sequences.push(timing.sequence),
    );
    // The 200 samples left over from the first recording are not carried in.
    native().deliver(tone(200, 16000));
    expect(sequences).toEqual([]);
    native().deliver(tone(120, 16000));

    expect(sequences).toEqual([1]);
  });

  test("cleaning up releases the recorder, and it must be asked for again", async () => {
    const { recorder } = await recording();
    const used = native();

    recorder.cleanup();

    expect(used.stops).toBe(1);
    expect(recorder.getMicrophoneDiagnostics()).toBeNull();
    await expect(recorder.startRecording(() => {})).rejects.toThrow(
      "Audio not initialized",
    );
  });
});

describe("when the phone's capture breaks mid-recording", () => {
  test("the recorder is released and its owner is told, once", async () => {
    const { recorder, ended, packets } = await recording();
    const used = native();

    used.fail();
    used.fail();
    used.deliver(tone(320, 16000));

    expect(ended).toHaveBeenCalledTimes(1);
    expect(used.stops).toBe(1);
    expect(packets).toHaveLength(0);
    expect(recorder.getMicrophoneDiagnostics()).toBeNull();
  });

  test("with nobody to tell, it is still released", async () => {
    const recorder = new AudioRecorder();
    await recorder.initialize();
    await recorder.startRecording(() => {});

    expect(() => native().fail()).not.toThrow();
    expect(native().stops).toBe(1);
  });
});

describe("what the student is told", () => {
  test.each([
    ["not_found", /No microphone was found/],
    ["unavailable", /Close other apps/],
    ["constraint", /requested audio settings/],
    ["unsupported", /cannot capture audio/],
    ["processing", /could not be started/],
    ["unexpected", /Try again/],
    ["ended", /The microphone stopped/],
  ] as const)("%s", (code, message) => {
    const error = new MicrophoneError(code);

    expect(error.name).toBe("MicrophoneError");
    expect(error.code).toBe(code);
    expect(error.message).toMatch(message);
  });
});
