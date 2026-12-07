import { act, renderHook } from "@testing-library/react-native";

import { useMicrophoneUnheard } from "@/lib/hooks/use-microphone-unheard";
import { UNHEARD_AFTER_SECONDS } from "@/lib/viva/microphone-health";

const mockMicrophone = {
  packets: 0,
  flowing: true,
  rmsDbfs: -30 as number | null,
};
jest.mock("@/lib/telemetry/voice-telemetry", () => ({
  voiceTelemetry: {
    getSnapshot: () => {
      if (mockMicrophone.flowing) mockMicrophone.packets += 50;
      return {
        totalInputPackets: mockMicrophone.packets,
        microphoneLevel:
          mockMicrophone.rmsDbfs === null
            ? null
            : { rmsDbfs: mockMicrophone.rmsDbfs },
      };
    },
  },
}));

const pass = (seconds: number) =>
  act(() => void jest.advanceTimersByTime(seconds * 1000));

beforeEach(() => {
  jest.useFakeTimers();
  mockMicrophone.packets = 0;
  mockMicrophone.flowing = true;
  mockMicrophone.rmsDbfs = -30;
});
afterEach(() => jest.useRealTimers());

describe("noticing a microphone that is not reaching us", () => {
  test("a student who can be heard is never told otherwise", async () => {
    const { result } = await renderHook(() => useMicrophoneUnheard(true));

    await pass(UNHEARD_AFTER_SECONDS * 3);

    expect(result.current).toBe(false);
  });

  test("a silent microphone is noticed after several seconds, not at once", async () => {
    mockMicrophone.rmsDbfs = -120;
    const { result } = await renderHook(() => useMicrophoneUnheard(true));

    await pass(UNHEARD_AFTER_SECONDS);
    expect(result.current).toBe(false);

    await pass(1);
    expect(result.current).toBe(true);
  });

  test("audio that stops leaving the browser is noticed too", async () => {
    mockMicrophone.flowing = false;
    const { result } = await renderHook(() => useMicrophoneUnheard(true));

    await pass(UNHEARD_AFTER_SECONDS + 1);

    expect(result.current).toBe(true);
  });

  test("it clears as soon as sound returns", async () => {
    mockMicrophone.rmsDbfs = -120;
    const { result } = await renderHook(() => useMicrophoneUnheard(true));
    await pass(UNHEARD_AFTER_SECONDS + 1);
    expect(result.current).toBe(true);

    mockMicrophone.rmsDbfs = -30;
    await pass(1);

    expect(result.current).toBe(false);
  });

  test("nothing is measured while it is not the student's turn", async () => {
    mockMicrophone.flowing = false;
    const { result } = await renderHook(() => useMicrophoneUnheard(false));

    await pass(UNHEARD_AFTER_SECONDS * 2);

    expect(result.current).toBe(false);
    expect(mockMicrophone.packets).toBe(0);
  });

  test("each turn is judged afresh", async () => {
    mockMicrophone.rmsDbfs = -120;
    const { result, rerender } = await renderHook(
      ({ listening }: { listening: boolean }) =>
        useMicrophoneUnheard(listening),
      { initialProps: { listening: true } },
    );
    await pass(UNHEARD_AFTER_SECONDS + 1);
    expect(result.current).toBe(true);

    await rerender({ listening: false });
    expect(result.current).toBe(false);

    await rerender({ listening: true });
    expect(result.current).toBe(false);
    await pass(UNHEARD_AFTER_SECONDS);
    expect(result.current).toBe(false);
  });
});
