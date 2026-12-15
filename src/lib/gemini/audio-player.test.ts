import {
  AudioPlayer,
  decodePcm16,
  type AudioPlayerCallbacks,
  type PlaybackBufferEvent,
} from "@/lib/gemini/audio-player";
import {
  audioApi,
  finishResumes,
  resetAudioApi,
} from "@/test-helpers/fake-audio-api";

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

/**
 * Switching on call mode moves the sound to the call route, and the phone
 * disconnects an output opened a moment before. One still starting then
 * never starts, so the examiner would talk into silence.
 */
describe("when the phone takes the output away", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  /** Runs `initialize()` through its waits between attempts. */
  async function initializeThroughRetries(audioPlayer: AudioPlayer) {
    const ready = audioPlayer.initialize();
    await jest.runAllTimersAsync();
    await ready;
  }

  test("an output that starts first time is used as it is", async () => {
    const { audioPlayer, types } = player();

    await initializeThroughRetries(audioPlayer);

    expect(audioApi.contexts).toHaveLength(1);
    expect(context().state).toBe("running");
    expect(types()).not.toContain("output_restarted");
  });

  test("one that fails to start is closed, and a fresh one plays the examiner", async () => {
    audioApi.outputStartFailures = 1;
    const { audioPlayer, calls, events } = player();

    await initializeThroughRetries(audioPlayer);
    await audioPlayer.playAudio(chunk(100));

    const [lost, fresh] = audioApi.contexts;
    expect(lost.closed).toBe(true);
    expect(fresh.state).toBe("running");
    expect(fresh.options.androidOutputProfile).toBe("voiceCommunication");
    expect(fresh.nodes[0].queue).toHaveLength(1);
    expect(lost.nodes[0].queue).toHaveLength(0);
    expect(calls).toEqual(["start"]);
    expect(events.filter((event) => event.type === "output_restarted")).toEqual(
      [
        {
          type: "output_restarted",
          generation: 0,
          attempt: 2,
          reason: "start_failed",
        },
      ],
    );
  });

  test("it waits a moment before each fresh output, so the new route can settle", async () => {
    audioApi.outputStartFailures = 2;
    const { audioPlayer } = player();

    const ready = audioPlayer.initialize();
    await jest.advanceTimersByTimeAsync(0);
    expect(audioApi.contexts).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(250);
    expect(audioApi.contexts).toHaveLength(2);
    await jest.advanceTimersByTimeAsync(499);
    expect(audioApi.contexts).toHaveLength(2);
    await jest.advanceTimersByTimeAsync(1);
    await ready;

    expect(audioApi.contexts).toHaveLength(3);
    expect(audioApi.contexts[2].state).toBe("running");
  });

  test("after three outputs fail to start it reports that playback cannot work", async () => {
    audioApi.outputStartFailures = 3;
    const { audioPlayer, calls, types } = player();

    await initializeThroughRetries(audioPlayer);
    await audioPlayer.playAudio(chunk(100));

    expect(audioApi.contexts).toHaveLength(3);
    expect(audioApi.contexts.every((each) => each.closed)).toBe(true);
    expect(calls).toEqual(["error"]);
    expect(types()).toContain("output_failed");
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("a viva left while waiting to retry opens no more outputs", async () => {
    audioApi.outputStartFailures = 1;
    const { audioPlayer, calls } = player();

    const ready = audioPlayer.initialize();
    await jest.advanceTimersByTimeAsync(0);
    audioPlayer.cleanup();
    await jest.runAllTimersAsync();
    await ready;

    expect(audioApi.contexts).toHaveLength(1);
    expect(context().closed).toBe(true);
    expect(calls).toEqual([]);
    expect(audioApi.sessionActivity).toEqual([true, false]);
  });

  test("an output lost mid-viva is resumed after a moment, keeping what was queued", async () => {
    const { audioPlayer, calls, events } = player();
    await initializeThroughRetries(audioPlayer);
    await audioPlayer.playAudio(chunk(100));

    context().failOutput();
    context().failOutput();
    await jest.advanceTimersByTimeAsync(249);
    expect(context().resumes).toBe(1);
    await jest.advanceTimersByTimeAsync(1);

    expect(audioApi.contexts).toHaveLength(1);
    expect(context().resumes).toBe(2);
    expect(node().queue).toHaveLength(1);
    expect(calls).toEqual(["start"]);
    expect(events.filter((event) => event.type === "output_restarted")).toEqual(
      [
        {
          type: "output_restarted",
          generation: 0,
          attempt: 1,
          reason: "output_lost",
        },
      ],
    );
  });

  test("one that cannot be resumed is replaced, and the turn it was playing ends", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer, calls } = player();
    await initializeThroughRetries(audioPlayer);
    await audioPlayer.playAudio(chunk(100));

    context().failOutput();
    await jest.runAllTimersAsync();

    const [lost, fresh] = audioApi.contexts;
    expect(lost.closed).toBe(true);
    expect(fresh.state).toBe("running");
    expect(calls).toEqual(["start", "end"]);
    expect(audioPlayer.hasPendingAudio()).toBe(false);

    await audioPlayer.playAudio(chunk(100));
    expect(fresh.nodes[0].queue).toHaveLength(1);
    expect(calls).toEqual(["start", "end", "start"]);
  });

  test("a lost output that no fresh one can replace ends with a clear error, not silence", async () => {
    const { audioPlayer, calls, types } = player();
    await initializeThroughRetries(audioPlayer);
    audioApi.lostOutputStaysDead = true;
    audioApi.outputStartFailures = 2;

    context().failOutput();
    await jest.runAllTimersAsync();

    expect(audioApi.contexts).toHaveLength(3);
    expect(audioApi.contexts.every((each) => each.closed)).toBe(true);
    expect(calls).toEqual(["error"]);
    expect(types()).toContain("output_failed");
  });

  test("a viva left while a resume is pending keeps no output and recovers nothing", async () => {
    audioApi.holdResumes = true;
    const { audioPlayer, calls } = player();

    const ready = audioPlayer.initialize();
    await jest.advanceTimersByTimeAsync(0);
    audioPlayer.cleanup();
    await finishResumes();
    await jest.runAllTimersAsync();
    await ready;

    expect(audioApi.contexts).toHaveLength(1);
    expect(context().closed).toBe(true);
    expect(calls).toEqual([]);
  });

  test("a failure while waiting to retry stops the retries", async () => {
    audioApi.outputStartFailures = 1;
    const { audioPlayer, calls } = player();

    const ready = audioPlayer.initialize();
    await jest.advanceTimersByTimeAsync(0);
    await audioPlayer.playAudio("not base64!!");
    await jest.runAllTimersAsync();
    await ready;

    expect(calls).toEqual(["error"]);
    expect(audioApi.contexts).toHaveLength(1);
  });

  test("audio arriving while waiting to retry plays on the fresh output", async () => {
    audioApi.outputStartFailures = 1;
    const { audioPlayer, calls } = player();

    const ready = audioPlayer.initialize();
    await jest.advanceTimersByTimeAsync(0);
    await audioPlayer.playAudio(chunk(100));
    await jest.runAllTimersAsync();
    await ready;

    expect(audioApi.contexts).toHaveLength(2);
    expect(audioApi.contexts[1].state).toBe("running");
    expect(audioApi.contexts[1].nodes[0].queue).toHaveLength(1);
    expect(calls).toEqual(["start"]);
  });

  test("audio arriving while a lost output waits to be replaced opens no output early", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer, calls } = player();
    await initializeThroughRetries(audioPlayer);
    await audioPlayer.playAudio(chunk(100));

    context().failOutput();
    await jest.advanceTimersByTimeAsync(250);
    expect(context().closed).toBe(true);
    await audioPlayer.playAudio(chunk(100));
    await audioPlayer.playAudio(chunk(100));
    audioPlayer.completeTurn();

    expect(audioApi.contexts).toHaveLength(1);
    expect(audioPlayer.hasPendingAudio()).toBe(true);
    await jest.advanceTimersByTimeAsync(249);
    expect(audioApi.contexts).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(1);

    const fresh = audioApi.contexts[1];
    expect(fresh.state).toBe("running");
    expect(fresh.nodes[0].queue).toHaveLength(2);
    expect(calls).toEqual(["start", "end", "start"]);
    fresh.nodes[0].finishNext();
    fresh.nodes[0].finishNext();
    expect(calls).toEqual(["start", "end", "start", "end"]);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("audio held for a fresh output that never starts is dropped with a clear error", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer, calls } = player();
    await initializeThroughRetries(audioPlayer);

    context().failOutput();
    await jest.advanceTimersByTimeAsync(250);
    audioApi.outputStartFailures = 2;
    await audioPlayer.playAudio(chunk(100));
    await jest.runAllTimersAsync();

    expect(audioApi.contexts).toHaveLength(3);
    expect(audioApi.contexts.every((each) => each.closed)).toBe(true);
    expect(calls).toEqual(["start", "error"]);
    expect(audioPlayer.hasPendingAudio()).toBe(false);
  });

  test("an output that cannot even be set up at the start counts as a failed try", async () => {
    audioApi.outputSetupFailures = 1;
    const { audioPlayer, calls } = player();

    await initializeThroughRetries(audioPlayer);

    const [broken, fresh] = audioApi.contexts;
    expect(broken.closed).toBe(true);
    expect(fresh.state).toBe("running");
    expect(calls).toEqual([]);
  });

  test("an output that cannot be set up mid-viva is closed and the next try goes on", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer, calls } = player();
    await initializeThroughRetries(audioPlayer);

    audioApi.outputSetupFailures = 1;
    context().failOutput();
    await jest.runAllTimersAsync();

    const [lost, broken, fresh] = audioApi.contexts;
    expect(lost.closed).toBe(true);
    expect(broken.closed).toBe(true);
    expect(fresh.state).toBe("running");
    expect(calls).toEqual([]);
  });

  test("outputs that can never be set up end with a clear error, not a stuck viva", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer, calls, types } = player();
    await initializeThroughRetries(audioPlayer);

    audioApi.outputSetupFailures = 2;
    context().failOutput();
    await jest.runAllTimersAsync();

    expect(audioApi.contexts).toHaveLength(3);
    expect(audioApi.contexts.every((each) => each.closed)).toBe(true);
    expect(calls).toEqual(["error"]);
    expect(types()).toContain("output_failed");
  });

  test("audio held for a fresh output plays in the order it arrived", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer } = player();
    await initializeThroughRetries(audioPlayer);
    const first = pcm(new Array(2400).fill(1000));
    const second = pcm(new Array(2400).fill(2000));

    context().failOutput();
    await jest.advanceTimersByTimeAsync(250);
    await audioPlayer.playAudio(first);
    audioApi.holdResumes = true;
    await jest.advanceTimersByTimeAsync(250);
    expect(audioApi.contexts).toHaveLength(2);
    await audioPlayer.playAudio(second);
    await finishResumes();
    await jest.runAllTimersAsync();

    const played = audioApi.contexts[1].nodes[0].queue.map(
      ({ buffer }) => buffer.samples![0],
    );
    expect(played).toEqual([1000 / 0x8000, 2000 / 0x8000]);
  });

  test("audio held for a fresh output survives a fresh output that fails", async () => {
    audioApi.lostOutputStaysDead = true;
    const { audioPlayer, calls } = player();
    await initializeThroughRetries(audioPlayer);

    context().failOutput();
    await jest.advanceTimersByTimeAsync(250);
    await audioPlayer.playAudio(chunk(100));
    audioApi.outputStartFailures = 1;
    await jest.runAllTimersAsync();

    const [, failed, fresh] = audioApi.contexts;
    expect(failed.closed).toBe(true);
    expect(fresh.state).toBe("running");
    expect(fresh.nodes[0].queue).toHaveLength(1);
    expect(calls).toEqual(["start"]);
    expect(audioPlayer.hasPendingAudio()).toBe(true);
  });

  test("starting twice at once checks the output once", async () => {
    audioApi.outputStartFailures = 1;
    const { audioPlayer } = player();

    const first = audioPlayer.initialize();
    const second = audioPlayer.initialize();
    await jest.runAllTimersAsync();
    await Promise.all([first, second]);

    expect(audioApi.contexts).toHaveLength(2);
    expect(audioApi.contexts[1].state).toBe("running");
  });

  test("a late error from an output already replaced changes nothing", async () => {
    audioApi.outputStartFailures = 1;
    const { audioPlayer, calls } = player();
    await initializeThroughRetries(audioPlayer);

    audioApi.contexts[0].failOutput();

    expect(calls).toEqual([]);
  });
});
