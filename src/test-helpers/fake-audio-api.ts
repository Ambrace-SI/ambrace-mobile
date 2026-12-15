/**
 * A stand-in for `react-native-audio-api` that tests drive by hand: they
 * deliver microphone buffers, finish playback buffers and raise native errors.
 * Use it with:
 *
 *   jest.mock("react-native-audio-api", () =>
 *     require("@/test-helpers/fake-audio-api"),
 *   );
 */

type Result = { status: "success" } | { status: "error"; message: string };
const OK: Result = { status: "success" };

type AudioReadyEvent = {
  buffer: {
    sampleRate: number;
    numberOfChannels: number;
    length: number;
    getChannelData: (channel: number) => Float32Array;
  };
  numFrames: number;
  when: number;
};

/** What the next recorder or player will do. Reset between tests. */
export const audioApi = {
  permission: "Granted" as "Granted" | "Denied" | "Undetermined" | Error,
  recorderConstructorFails: false,
  registerResult: OK as Result,
  startResult: OK as Result | Error,
  enqueueFails: false,
  /**
   * How many of the next outputs fail to start, as when switching on call
   * mode disconnects a stream while it is still starting.
   */
  outputStartFailures: 0,
  /** How many of the next outputs throw while their source is created. */
  outputSetupFailures: 0,
  /** A lost output cannot be resumed either, so it must be replaced. */
  lostOutputStaysDead: false,
  /** Resumes wait until the test calls `finishResumes()`. */
  holdResumes: false,
  heldResumes: [] as (() => void)[],
  /** Android 11 and older refuse call mode. */
  callModeRefused: false,
  systemOptions: null as unknown,
  /** Each time call mode was switched on (true) or off (false). */
  sessionActivity: [] as boolean[],
  recorders: [] as AudioRecorder[],
  contexts: [] as AudioContext[],
};

export function resetAudioApi(): void {
  audioApi.permission = "Granted";
  audioApi.recorderConstructorFails = false;
  audioApi.registerResult = OK;
  audioApi.startResult = OK;
  audioApi.enqueueFails = false;
  audioApi.outputStartFailures = 0;
  audioApi.outputSetupFailures = 0;
  audioApi.lostOutputStaysDead = false;
  audioApi.holdResumes = false;
  audioApi.heldResumes = [];
  audioApi.callModeRefused = false;
  audioApi.systemOptions = null;
  audioApi.sessionActivity = [];
  audioApi.recorders = [];
  audioApi.contexts = [];
}

/** Lets every held resume go on. */
export async function finishResumes(): Promise<void> {
  const held = audioApi.heldResumes.splice(0);
  held.forEach((release) => release());
  await Promise.resolve();
}

export const AudioManager = {
  requestRecordingPermissions: async () => {
    if (audioApi.permission instanceof Error) throw audioApi.permission;
    return audioApi.permission;
  },
  setSystemOptions: (options: unknown) => {
    audioApi.systemOptions = options;
  },
  setAudioSessionActivity: async (enabled: boolean) => {
    if (enabled && audioApi.callModeRefused) throw new Error("refused");
    audioApi.sessionActivity.push(enabled);
  },
};

export class AudioRecorder {
  audioReadyOptions: unknown = null;
  starts = 0;
  stops = 0;
  private audioReady: ((event: AudioReadyEvent) => void) | null = null;
  private errorListener: ((event: { message: string }) => void) | null = null;

  constructor(public readonly options: unknown) {
    if (audioApi.recorderConstructorFails) throw new Error("no recorder");
    audioApi.recorders.push(this);
  }

  onAudioReady(
    options: unknown,
    callback: (event: AudioReadyEvent) => void,
  ): Result {
    this.audioReadyOptions = options;
    this.audioReady = callback;
    return audioApi.registerResult;
  }

  onError(callback: (event: { message: string }) => void): void {
    this.errorListener = callback;
  }

  clearOnAudioReady(): void {
    this.audioReady = null;
  }

  clearOnError(): void {
    this.errorListener = null;
  }

  async start(): Promise<Result> {
    this.starts++;
    if (audioApi.startResult instanceof Error) throw audioApi.startResult;
    return audioApi.startResult;
  }

  async stop(): Promise<Result> {
    this.stops++;
    return OK;
  }

  get listening(): boolean {
    return this.audioReady !== null;
  }

  /** The phone hands over one buffer of microphone samples. */
  deliver(samples: Float32Array, sampleRate = 16000): void {
    this.audioReady?.({
      buffer: {
        sampleRate,
        numberOfChannels: 1,
        length: samples.length,
        getChannelData: () => samples,
      },
      numFrames: samples.length,
      when: 0,
    });
  }

  /** The phone reports that capture broke. */
  fail(): void {
    this.errorListener?.({ message: "capture failed" });
  }
}

export class FakeBuffer {
  samples: Float32Array | null = null;
  constructor(
    public readonly numberOfChannels: number,
    public readonly length: number,
    public readonly sampleRate: number,
  ) {}
  copyToChannel(samples: Float32Array): void {
    this.samples = samples;
  }
}

export class FakeQueueNode {
  onbufferended: ((event: { bufferId: string }) => void) | null = null;
  queue: { bufferId: string; buffer: FakeBuffer }[] = [];
  connectedTo: unknown = null;
  started = false;
  stopped = false;
  clears = 0;
  private nextId = 0;

  connect(destination: unknown): void {
    this.connectedTo = destination;
  }
  disconnect(): void {
    this.connectedTo = null;
  }
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
  enqueueBuffer(buffer: FakeBuffer): string {
    if (audioApi.enqueueFails) throw new Error("queue refused the buffer");
    const bufferId = String(++this.nextId);
    this.queue.push({ bufferId, buffer });
    return bufferId;
  }
  clearBuffers(): void {
    this.clears++;
    this.queue = [];
  }

  /** The phone finished playing the oldest queued buffer. */
  finishNext(): void {
    const next = this.queue.shift();
    if (!next) throw new Error("nothing is queued");
    this.onbufferended?.({ bufferId: next.bufferId });
  }

  /** A late end report for a buffer the queue no longer holds. */
  reportEnded(bufferId: string): void {
    this.onbufferended?.({ bufferId });
  }
}

export class AudioContext {
  readonly destination = { name: "speaker" };
  readonly sampleRate: number;
  nodes: FakeQueueNode[] = [];
  closed = false;
  state: "suspended" | "running" | "closed" = "suspended";
  resumes = 0;
  onerror: (() => void) | null = null;
  private readonly failsToStart: boolean;

  constructor(
    public readonly options: {
      sampleRate: number;
      androidOutputProfile?: string;
    },
  ) {
    this.sampleRate = options.sampleRate;
    this.failsToStart = audioApi.outputStartFailures > 0;
    if (this.failsToStart) audioApi.outputStartFailures--;
    audioApi.contexts.push(this);
  }

  private lost = false;

  /**
   * Like the native output: a stream that failed to start never starts. A
   * lost one has let go of its stream, so resuming opens a new one.
   */
  async resume(): Promise<void> {
    this.resumes++;
    if (audioApi.holdResumes)
      await new Promise<void>((release) => audioApi.heldResumes.push(release));
    if (this.state === "closed") throw new Error("closed");
    if (this.failsToStart) throw new Error("Failed to resume audio context.");
    if (this.lost && audioApi.lostOutputStaysDead)
      throw new Error("Failed to resume audio context.");
    this.lost = false;
    this.state = "running";
  }

  /** The phone loses the running output and the library could not rebuild it. */
  failOutput(): void {
    this.lost = true;
    this.onerror?.();
  }

  createBufferQueueSource(): FakeQueueNode {
    if (audioApi.outputSetupFailures > 0) {
      audioApi.outputSetupFailures--;
      throw new Error("could not create the source");
    }
    const node = new FakeQueueNode();
    this.nodes.push(node);
    return node;
  }

  createBuffer(channels: number, length: number, rate: number): FakeBuffer {
    return new FakeBuffer(channels, length, rate);
  }

  async close(): Promise<void> {
    this.closed = true;
    this.state = "closed";
  }
}
