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
  audioApi.callModeRefused = false;
  audioApi.systemOptions = null;
  audioApi.sessionActivity = [];
  audioApi.recorders = [];
  audioApi.contexts = [];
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

  constructor(
    public readonly options: {
      sampleRate: number;
      androidOutputProfile?: string;
    },
  ) {
    this.sampleRate = options.sampleRate;
    audioApi.contexts.push(this);
  }

  createBufferQueueSource(): FakeQueueNode {
    const node = new FakeQueueNode();
    this.nodes.push(node);
    return node;
  }

  createBuffer(channels: number, length: number, rate: number): FakeBuffer {
    return new FakeBuffer(channels, length, rate);
  }

  async close(): Promise<void> {
    this.closed = true;
  }
}
