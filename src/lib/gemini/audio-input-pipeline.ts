/**
 * Microphone samples in, 20 ms packets of 16 kHz 16-bit PCM out: the format
 * Gemini Live expects. The same maths as the web app's
 * `public/audio-input-pipeline.js`, so both clients send identical audio.
 * No device or transport dependencies.
 */
export const OUTPUT_RATE = 16000;
export const PACKET_MS = 20;
export const PACKET_SAMPLES = (OUTPUT_RATE * PACKET_MS) / 1000;

// 64-tap Hann-windowed sinc: flat through 6 kHz, with useful rejection
// immediately above the 8 kHz output Nyquist boundary.
const FILTER_RADIUS = 32;
const PHASES = 256;

export function pcm16(sample: number): number {
  const clipped = Math.max(-1, Math.min(1, sample));
  return clipped < 0
    ? Math.round(clipped * 32768)
    : Math.round(clipped * 32767);
}

export type InputLevel = {
  rmsDbfs: number;
  peakDbfs: number;
  clippedSampleRatio: number;
};

export function inputLevel(
  sumSquares: number,
  peak: number,
  clipped: number,
  count: number,
): InputLevel {
  const db = (amplitude: number) =>
    amplitude > 0 ? Math.max(-120, 20 * Math.log10(amplitude)) : -120;
  return {
    rmsDbfs: db(Math.sqrt(sumSquares / count)),
    peakDbfs: db(peak),
    clippedSampleRatio: clipped / count,
  };
}

export class AudioInputPipeline {
  private readonly weights: Float32Array | null;
  private inputCount = 0;
  private outputCount = 0;
  private ring = new Float32Array(128);
  private packet = new Float32Array(PACKET_SAMPLES);
  private packetLength = 0;

  constructor(
    private readonly sourceRate: number,
    private readonly emit: (packet: ArrayBuffer) => void,
  ) {
    if (!Number.isFinite(sourceRate) || sourceRate <= 0)
      throw new Error("Invalid source rate");
    this.weights = sourceRate === OUTPUT_RATE ? null : this.makeWeights();
  }

  private makeWeights(): Float32Array {
    const weights = new Float32Array((PHASES + 1) * FILTER_RADIUS * 2);
    const cutoff = Math.min(1, OUTPUT_RATE / this.sourceRate) * 0.92;
    for (let phase = 0; phase <= PHASES; phase++) {
      const fraction = phase / PHASES;
      let sum = 0;
      for (let tap = 0; tap < FILTER_RADIUS * 2; tap++) {
        const distance = tap - FILTER_RADIUS + 1 - fraction;
        if (Math.abs(distance) >= FILTER_RADIUS) continue;
        const x = Math.PI * cutoff * distance;
        const sinc = x === 0 ? 1 : Math.sin(x) / x;
        const window =
          0.5 + 0.5 * Math.cos((Math.PI * distance) / FILTER_RADIUS);
        const weight = cutoff * sinc * window;
        weights[phase * FILTER_RADIUS * 2 + tap] = weight;
        sum += weight;
      }
      for (let tap = 0; tap < FILTER_RADIUS * 2; tap++) {
        weights[phase * FILTER_RADIUS * 2 + tap] /= sum;
      }
    }
    return weights;
  }

  push(input: Float32Array): void {
    const weights = this.weights;
    if (!weights) {
      for (let i = 0; i < input.length; i++) this.addOutput(input[i]);
      return;
    }
    for (let i = 0; i < input.length; i++) {
      this.ring[this.inputCount % this.ring.length] = input[i];
      this.inputCount++;
      // Absolute output positions prevent block-boundary rounding drift.
      while (
        (this.outputCount * this.sourceRate) / OUTPUT_RATE + FILTER_RADIUS <
        this.inputCount
      ) {
        const position = (this.outputCount * this.sourceRate) / OUTPUT_RATE;
        const center = Math.floor(position);
        const phase = Math.round((position - center) * PHASES);
        const weightOffset = phase * FILTER_RADIUS * 2;
        let sum = 0;
        for (let tap = 0; tap < FILTER_RADIUS * 2; tap++) {
          const sourceIndex = center + tap - FILTER_RADIUS + 1;
          if (sourceIndex >= 0)
            sum +=
              this.ring[sourceIndex % this.ring.length] *
              weights[weightOffset + tap];
        }
        this.addOutput(sum);
        this.outputCount++;
      }
    }
  }

  private addOutput(sample: number): void {
    this.packet[this.packetLength++] = sample;
    if (this.packetLength !== PACKET_SAMPLES) return;
    const buffer = new ArrayBuffer(PACKET_SAMPLES * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < PACKET_SAMPLES; i++)
      view.setInt16(i * 2, pcm16(this.packet[i]), true);
    this.packetLength = 0;
    this.emit(buffer);
  }
}
