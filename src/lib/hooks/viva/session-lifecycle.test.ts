import assert from "node:assert/strict";
import {
  applyAbandonOutcome,
  endSessionForMicrophoneFailure,
} from "@/lib/hooks/viva/session-lifecycle";
import { AudioRecorder, MicrophoneError } from "@/lib/gemini/audio-recorder";
import { SessionState } from "@/types/viva";
import { audioApi, resetAudioApi } from "@/test-helpers/fake-audio-api";

jest.mock("react-native-audio-api", () =>
  jest.requireActual("@/test-helpers/fake-audio-api"),
);

for (const [status, expectedState, expectedPath] of [
  ["abandoned", SessionState.IDLE, "/"],
  ["completed", SessionState.COMPLETED, "/report/session-one"],
] as const) {
  test(`abandon response ${status} follows the authoritative session status`, () => {
    const effects: string[] = [];
    applyAbandonOutcome({ status }, "session-one", {
      setSessionState: (state) => effects.push(`state:${state}`),
      cleanupResources: () => effects.push("cleanup"),
      navigate: (path) => effects.push(`navigate:${path}`),
    });
    assert.deepEqual(effects, [
      `state:${expectedState}`,
      "cleanup",
      `navigate:${expectedPath}`,
    ]);
  });
}

test("a native capture error ends the session once, then tries to abandon it", async () => {
  resetAudioApi();
  const effects: string[] = [];
  const recorder = new AudioRecorder();
  const handled = { current: false };
  const actions = {
    recordError: (code: string) => effects.push(`mic:${code}`),
    setError: (message: string) => effects.push(`error:${message}`),
    setSessionState: (state: SessionState) => effects.push(`state:${state}`),
    cleanupResources: () => {
      effects.push("cleanup");
      recorder.cleanup();
    },
    abandonSession: async () => {
      effects.push("abandon_attempt");
      throw new Error("offline");
    },
  };
  const onEnded = () =>
    endSessionForMicrophoneFailure(
      new MicrophoneError("ended"),
      handled,
      actions,
    );
  await recorder.initialize(onEnded);
  await recorder.startRecording(() => {});
  const native = audioApi.recorders[0];

  native.fail();
  // A second report, from the phone or from another owner, changes nothing.
  native.fail();
  onEnded();
  await Promise.resolve();

  assert.deepEqual(effects, [
    "mic:ended",
    "error:The microphone stopped. Start a new viva to continue.",
    "state:error",
    "cleanup",
    "abandon_attempt",
  ]);
  assert.equal(native.stops, 1);
  assert.equal(native.listening, false);
});
