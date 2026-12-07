import assert from "node:assert/strict";
import * as audio from "@/lib/gemini/audio-input-pipeline";

test("input levels report silence, moderate and near-clipping input without infinities", () => {
  const silence = audio.inputLevel(0, 0, 0, 160);
  assert.deepEqual(Object.values(silence), [-120, -120, 0]);
  const moderate = audio.inputLevel(40, 0.5, 0, 160);
  assert.ok(Math.abs(moderate.rmsDbfs + 6.02) < 0.1);
  const loud = audio.inputLevel(160, 1, 24, 160);
  assert.ok(loud.peakDbfs >= -0.1);
  assert.equal(loud.clippedSampleRatio, 0.15);
});

function stream(rate: number, length: number, blocks: number[]) {
  const packets: ArrayBuffer[] = [];
  const pipeline = new audio.AudioInputPipeline(rate, (packet) =>
    packets.push(packet),
  );
  let offset = 0;
  let block = 0;
  while (offset < length) {
    const count = Math.min(blocks[block++ % blocks.length], length - offset);
    const samples = new Float32Array(count);
    for (let i = 0; i < count; i++)
      samples[i] = Math.sin((2 * Math.PI * 440 * (offset + i)) / rate);
    pipeline.push(samples);
    offset += count;
  }
  return { packets, pipeline };
}

test("pass-through packets are exact 20 ms PCM16 and preserve remainders", () => {
  const packets: ArrayBuffer[] = [];
  const pipeline = new audio.AudioInputPipeline(16000, (packet) =>
    packets.push(packet),
  );
  pipeline.push(new Float32Array(319));
  assert.equal(packets.length, 0);
  pipeline.push(new Float32Array(1));
  assert.equal(packets.length, 1);
  assert.equal(packets[0].byteLength, 640);
  pipeline.push(new Float32Array(640));
  assert.equal(packets.length, 3);
  pipeline.push(new Float32Array(17));
  assert.equal(packets.length, 3);
  pipeline.push(new Float32Array(303));
  assert.equal(packets.length, 4);
});

for (const rate of [16000, 32000, 44100, 48000]) {
  test(`${rate} Hz output count is stable over varying blocks and long streams`, () => {
    const seconds = 12;
    const a = stream(rate, rate * seconds, [1, 17, 128, 511, 7]);
    const b = stream(rate, rate * seconds, [2048]);
    assert.equal(a.packets.length, b.packets.length);
    const expected = Math.floor(
      ((rate * seconds - (rate === 16000 ? 0 : 16)) * 16000) / rate / 320,
    );
    assert.ok(Math.abs(a.packets.length - expected) <= 1);
    assert.ok(a.packets.every((packet) => packet.byteLength === 640));
    assert.deepEqual(Buffer.from(a.packets[10]), Buffer.from(b.packets[10]));
  });
}

test("PCM16 is clipped and encoded little-endian", () => {
  const packets: ArrayBuffer[] = [];
  const pipeline = new audio.AudioInputPipeline(16000, (packet) =>
    packets.push(packet),
  );
  const samples = new Float32Array(320);
  samples.set([-2, -1, -0.5, 0, 0.5, 1, 2]);
  pipeline.push(samples);
  const view = new DataView(packets[0]);
  assert.deepEqual(
    Array.from({ length: 7 }, (_, i) => view.getInt16(i * 2, true)),
    [-32768, -32768, -16384, 0, 16384, 32767, 32767],
  );
  assert.deepEqual(
    Array.from(new Uint8Array(packets[0], 0, 8)),
    [0, 128, 0, 128, 0, 192, 0, 0],
  );
});

test("downsampling attenuates speech-band aliases, and a new pipeline starts clean", () => {
  const rms = (frequency: number) => {
    const packets: ArrayBuffer[] = [];
    const pipeline = new audio.AudioInputPipeline(48000, (packet) =>
      packets.push(packet),
    );
    const input = new Float32Array(4800);
    for (let i = 0; i < input.length; i++)
      input[i] = Math.sin((2 * Math.PI * frequency * i) / 48000);
    pipeline.push(input);
    const view = new DataView(packets[1]);
    return Math.sqrt(
      Array.from(
        { length: 320 },
        (_, i) => (view.getInt16(i * 2, true) / 32768) ** 2,
      ).reduce((a, b) => a + b, 0) / 320,
    );
  };
  const reference = rms(1000);
  const attenuationDb = (frequency: number) =>
    20 * Math.log10(rms(frequency) / reference);
  for (const frequency of [4000, 6000])
    assert.ok(attenuationDb(frequency) > -1);
  assert.ok(attenuationDb(7000) > -4);
  assert.ok(attenuationDb(8200) < -20);
  assert.ok(attenuationDb(9000) < -35);
  assert.ok(attenuationDb(10000) < -55);
  assert.ok(attenuationDb(12000) < -55);
  // Each recording gets its own pipeline: nothing of the last one is heard.
  const packets: ArrayBuffer[] = [];
  new audio.AudioInputPipeline(44100, () => {}).push(
    new Float32Array(1000).fill(0.75),
  );
  const pipeline = new audio.AudioInputPipeline(44100, (packet) =>
    packets.push(packet),
  );
  pipeline.push(new Float32Array(1000));
  assert.ok(packets.length >= 1);
  assert.ok(
    Array.from(new Uint8Array(packets.at(-1)!)).every((byte) => byte === 0),
  );
});

test("a source rate that is not a positive number is refused", () => {
  for (const rate of [0, -16000, Number.NaN, Number.POSITIVE_INFINITY])
    assert.throws(
      () => new audio.AudioInputPipeline(rate, () => {}),
      /Invalid source rate/,
    );
});

test("the packet size is 20 ms of 16 kHz audio", () => {
  assert.equal(audio.OUTPUT_RATE, 16000);
  assert.equal(audio.PACKET_MS, 20);
  assert.equal(audio.PACKET_SAMPLES, 320);
});
