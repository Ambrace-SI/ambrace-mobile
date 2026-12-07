import {
  AudioPlayer,
  decodePcm16,
  type AudioPlayerCallbacks,
  type PlaybackBufferEvent,
} from "@/lib/gemini/audio-player";
import { audioApi, resetAudioApi } from "@/test-helpers/fake-audio-api";

/**
 * The phone's audio output is a stand-in a test drives by hand: it holds the
 * buffers it was given and reports each one finished when the test says so.
 */
jest.mock("react-native-audio-api", () =>
  jest.requireActual("@/test-helpers/fake-audio-api"),
);

/** Base64 16-bit little-endian PCM, as Gemini sends it. */
function pcm(values: number[]): string {
  return Buffer.from(new Int16Array(values).buffer).toString("base64");
}
/** `ms` of audio at the examiner's 24 kHz. */
const chunk = (ms: number) => pcm(new Array((24000 * ms) / 1000).fill(1000));

function player(extra: AudioPlayerCallbacks = {}) {
  const events: PlaybackBufferEvent[] = [];
  const calls: string[] = [];
  const scheduled: number[] = [];
  const audioPlayer = new AudioPlayer({
    onPlayStart: () => calls.push("start"),
    onPlayEnd: () => calls.push("end"),
    onUnderrun: () => calls.push("underrun"),
    onPlaybackError: () => calls.push("error"),
    onAudioScheduled: (queueMs) => scheduled.push(queueMs),
    onBufferEvent: (event) => events.push(event),
    ...extra,
  });
  const types = () => events.map((event) => event.type);
  return { audioPlayer, events, types, calls, scheduled };
}

const context = () => audioApi.contexts[0];
const node = () => context().nodes[0];

beforeEach(() => resetAudioApi());

describe("decoding the examiner's audio", () => {
  test("16-bit little-endian samples become floats between -1 and 1", () => {
    const samples = decodePcm16(pcm([0, 16384, -16384, 32767, -32768]));

    expect(Array.from(samples!)).toEqual([0, 0.5, -0.5, 32767 / 32768, -1]);
  });

  test.each([
    ["nothing", ""],
    ["text that is not base64", "not base64!!"],
    ["base64 of the wrong length", "AAA"],
    ["padding in the wrong place", "A=AA"],
    ["half a sample", Buffer.from([1, 2, 3]).toString("base64")],
    ["more than four seconds in one chunk", pcm(new Array(96001).fill(0))],
  ])("%s is refused", (_, base64) => {
    expect(decodePcm16(base64)).toBeNull();
  });

  test("four seconds exactly is still accepted", () => {
    expect(decodePcm16(pcm(new Array(96000).fill(0)))).toHaveLength(96000);
  });
});

describe("getting ready", () => {
  test("opens the output at 24 kHz and connects a queue to the speaker", async () => {
    const { audioPlayer } = player();

    await audioPlayer.initialize();
    await audioPlayer.initialize();

    expect(audioApi.contexts).toHaveLength(1);
    expect(context().sampleRate).toBe(24000);
    expect(context().nodes).toHaveLength(1);
    expect(node().connectedTo).toBe(context().destination);
    expect(node().started).toBe(true);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("the examiner's voice is played as call audio on the loudspeaker, so the phone removes it from the microphone", async () => {
    const { audioPlayer } = player();

    await audioPlayer.initialize();

    expect(audioApi.systemOptions).toMatchObject({
      android: { mode: "inCommunication", communicationDevice: "speaker" },
    });
    expect(audioApi.sessionActivity).toEqual([true]);
    expect(context().options.androidOutputProfile).toBe("voiceCommunication");

    audioPlayer.cleanup();

    expect(audioApi.sessionActivity).toEqual([true, false]);
  });

  test("a phone that refuses call mode still plays, as media", async () => {
    audioApi.callModeRefused = true;
    const { audioPlayer } = player();

    await audioPlayer.initialize();
    audioPlayer.cleanup();

    expect(context().options.androidOutputProfile).toBe("media");
    expect(audioApi.sessionActivity).toEqual([]);
  });

  test("a viva left while call mode was being switched on leaves it off", async () => {
    const { audioPlayer } = player();

    const ready = audioPlayer.initialize();
    audioPlayer.cleanup();
    await ready;

    expect(audioApi.sessionActivity).toEqual([true, false]);
    expect(audioApi.contexts).toHaveLength(0);
  });

  test("audio that arrives before that still plays", async () => {
    const { audioPlayer, calls } = player();

    await audioPlayer.playAudio(chunk(100));

    expect(node().queue).toHaveLength(1);
    expect(calls).toEqual(["start"]);
  });
});

describe("one spoken turn", () => {
  test("starts on the first chunk, plays every chunk in order, and reports how much is queued", async () => {
    const { audioPlayer, calls, scheduled, events } = player();
    await audioPlayer.initialize();

    await audioPlayer.playAudio(pcm([100, 200, 300]));
    await audioPlayer.playAudio(chunk(100));

    expect(calls).toEqual(["start"]);
    expect(node().queue.map(({ buffer }) => buffer.length)).toEqual([3, 2400]);
    expect(node().queue[0].buffer).toMatchObject({
      numberOfChannels: 1,
      sampleRate: 24000,
    });
    expect(Array.from(node().queue[0].buffer.samples!)).toEqual([
      100 / 32768,
      200 / 32768,
      300 / 32768,
    ]);
    expect(scheduled[0]).toBeCloseTo(0.125, 5);
    expect(scheduled[1]).toBeCloseTo(100.125, 5);
    expect(events).toEqual([
      expect.objectContaining({ type: "accepted", chunkId: 1, samples: 3 }),
      { type: "started", generation: 0 },
      expect.objectContaining({ type: "accepted", chunkId: 2, samples: 2400 }),
    ]);
    expect(audioPlayer.hasPendingAudio()).toBe(true);
  });

  test("ends when the last chunk has played, once the engine said the turn is complete", async () => {
    const { audioPlayer, calls, types } = player();
    await audioPlayer.playAudio(chunk(100));
    await audioPlayer.playAudio(chunk(100));

    audioPlayer.completeTurn();
    node().finishNext();
    expect(calls).toEqual(["start"]);
    expect(audioPlayer.hasPendingAudio()).toBe(true);

    node().finishNext();

    expect(calls).toEqual(["start", "end"]);
    expect(types().at(-1)).toBe("ended");
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("a queue that runs dry mid-sentence is an underrun, not an end", async () => {
    const { audioPlayer, calls, types } = player();
    await audioPlayer.playAudio(chunk(100));

    node().finishNext();

    expect(calls).toEqual(["start", "underrun"]);
    expect(types().at(-1)).toBe("underrun");
    // The examiner is still speaking: more audio is coming.
    expect(audioPlayer.hasPendingAudio()).toBe(true);

    await audioPlayer.playAudio(chunk(100));
    audioPlayer.completeTurn();
    node().finishNext();

    // It was one turn throughout: one start, one end.
    expect(calls).toEqual(["start", "underrun", "end"]);
  });

  test("a turn completed after its audio already ran out ends at once", async () => {
    const { audioPlayer, calls } = player();
    await audioPlayer.playAudio(chunk(100));
    node().finishNext();

    audioPlayer.completeTurn();

    expect(calls).toEqual(["start", "underrun", "end"]);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("completing a turn that had no audio says nothing", async () => {
    const { audioPlayer, calls, events } = player();
    await audioPlayer.initialize();

    audioPlayer.completeTurn();

    expect(calls).toEqual([]);
    expect(events).toEqual([]);
  });

  test("the next turn starts afresh", async () => {
    const { audioPlayer, calls } = player();
    await audioPlayer.playAudio(chunk(100));
    audioPlayer.completeTurn();
    node().finishNext();

    await audioPlayer.playAudio(chunk(100));
    // The first turn's completion must not end the second one early.
    node().finishNext();

    expect(calls).toEqual(["start", "end", "start", "underrun"]);
  });
});

describe("when the student talks over the examiner", () => {
  test("everything queued is dropped at once and acknowledged", async () => {
    const { audioPlayer, calls, events } = player();
    await audioPlayer.playAudio(chunk(100));
    await audioPlayer.playAudio(chunk(100));
    events.length = 0;

    audioPlayer.stop();

    expect(node().queue).toHaveLength(0);
    expect(node().clears).toBe(1);
    expect(events).toEqual([
      {
        type: "clear_requested",
        generation: 1,
        reason: "interruption",
        queueDepthMs: 0,
      },
      {
        type: "cleared",
        generation: 1,
        reason: "interruption",
        clearAcknowledgmentMs: 0,
      },
    ]);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
    // An interrupted turn is cut off, not finished.
    expect(calls).toEqual(["start"]);
  });

  test("a late report from a dropped buffer changes nothing", async () => {
    const { audioPlayer, calls, types } = player();
    await audioPlayer.playAudio(chunk(100));
    const [{ bufferId }] = node().queue;
    audioPlayer.stop();
    const before = types().length;

    node().reportEnded(bufferId);

    expect(calls).toEqual(["start"]);
    expect(types()).toHaveLength(before);
  });

  test("what the examiner says next plays as a new turn", async () => {
    const { audioPlayer, calls, events, scheduled } = player();
    await audioPlayer.playAudio(chunk(200));
    audioPlayer.stop();

    await audioPlayer.playAudio(chunk(100));

    expect(calls).toEqual(["start", "start"]);
    expect(events.at(-1)).toEqual({ type: "started", generation: 1 });
    // The dropped audio no longer counts towards the queue.
    expect(scheduled.at(-1)).toBeCloseTo(100, 5);
  });

  test("stopping before anything was set up is harmless", () => {
    const { audioPlayer, types } = player();

    expect(() => audioPlayer.stop()).not.toThrow();
    expect(types()).toEqual(["clear_requested", "cleared"]);
  });
});

describe("when playback cannot continue", () => {
  test("a chunk that is not audio stops playback and is reported once", async () => {
    const { audioPlayer, calls, types } = player();
    await audioPlayer.playAudio(chunk(100));

    await audioPlayer.playAudio("not base64!!");
    await audioPlayer.playAudio("not base64!!");
    await audioPlayer.playAudio(chunk(100));

    expect(calls).toEqual(["start", "error"]);
    expect(types()).toEqual([
      "accepted",
      "started",
      "main_overflow",
      "clear_requested",
      "cleared",
    ]);
    expect(node().queue).toHaveLength(0);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("the reason for the clear is the failure, with no interruption timing", async () => {
    const { audioPlayer, events } = player();

    await audioPlayer.playAudio("");

    expect(events.at(-1)).toEqual({
      type: "cleared",
      generation: 1,
      reason: "failure",
    });
  });

  test("thirty seconds queued and unplayed means something upstream is wrong", async () => {
    const { audioPlayer, calls } = player();
    const fourSeconds = chunk(4000);
    for (let i = 0; i < 7; i++) await audioPlayer.playAudio(fourSeconds);
    expect(calls).toEqual(["start"]);

    // 28 s are queued; this one would pass 30 s.
    await audioPlayer.playAudio(fourSeconds);

    expect(calls).toEqual(["start", "error"]);
  });

  test("a phone that refuses a buffer stops playback", async () => {
    const { audioPlayer, calls } = player();
    await audioPlayer.initialize();
    audioApi.enqueueFails = true;

    await expect(audioPlayer.playAudio(chunk(100))).resolves.toBeUndefined();

    expect(calls).toEqual(["error"]);
  });

  test("a turn completed after a failure does not report an ending", async () => {
    const { audioPlayer, calls } = player();
    await audioPlayer.playAudio(chunk(100));
    await audioPlayer.playAudio("");

    audioPlayer.completeTurn();

    expect(calls).toEqual(["start", "error"]);
  });
});

describe("measurements never interrupt the examiner", () => {
  test("a failing diagnostics callback is ignored", async () => {
    const broken = () => {
      throw new Error("diagnostics failed");
    };
    const { audioPlayer, calls } = player({
      onBufferEvent: broken,
      onAudioScheduled: broken,
      onUnderrun: broken,
    });

    await audioPlayer.playAudio(chunk(100));
    node().finishNext();
    await audioPlayer.playAudio(chunk(100));
    audioPlayer.completeTurn();
    node().finishNext();

    expect(calls).toEqual(["start", "end"]);
  });

  test("a player given no callbacks still plays", async () => {
    const audioPlayer = new AudioPlayer();

    await audioPlayer.playAudio(chunk(100));
    node().finishNext();
    audioPlayer.completeTurn();
    await audioPlayer.playAudio("");

    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });
});

describe("leaving the viva", () => {
  test("drops what is queued, stops the output and closes it", async () => {
    const { audioPlayer, events } = player();
    await audioPlayer.playAudio(chunk(100));
    const used = node();
    const output = context();

    audioPlayer.cleanup();
    audioPlayer.cleanup();

    expect(used.clears).toBe(1);
    expect(used.stopped).toBe(true);
    expect(used.connectedTo).toBeNull();
    expect(used.onbufferended).toBeNull();
    expect(output.closed).toBe(true);
    expect(events.at(-1)).toEqual({
      type: "cleared",
      generation: 1,
      reason: "cleanup",
    });
  });

  test("nothing plays or is reported afterwards", async () => {
    const { audioPlayer, calls, types } = player();
    await audioPlayer.playAudio(chunk(100));
    audioPlayer.cleanup();
    const before = types().length;

    await audioPlayer.initialize();
    await audioPlayer.playAudio(chunk(100));
    audioPlayer.completeTurn();
    audioPlayer.stop();

    expect(audioApi.contexts).toHaveLength(1);
    expect(calls).toEqual(["start"]);
    expect(types()).toHaveLength(before);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("a player that never played has nothing to close", () => {
    const { audioPlayer } = player();

    expect(() => audioPlayer.cleanup()).not.toThrow();
    expect(audioApi.contexts).toHaveLength(0);
  });

  test("an output that is already gone does not stop the cleanup", async () => {
    const { audioPlayer } = player();
    await audioPlayer.initialize();
    const used = node();
    used.clearBuffers = () => {
      throw new Error("already released");
    };
    used.stop = () => {
      throw new Error("already stopped");
    };
    context().close = () => Promise.reject(new Error("already closed"));

    expect(() => audioPlayer.cleanup()).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
  });
});
