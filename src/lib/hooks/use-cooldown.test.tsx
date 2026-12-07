import { act, renderHook } from "@testing-library/react-native";

import { useCooldown } from "@/lib/hooks/use-cooldown";

const pass = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

/** The hook's own quarter-second clocks still running. */
function runningClocks(): number {
  const started = jest
    .mocked(setInterval)
    .mock.results.filter(
      (_, index) => jest.mocked(setInterval).mock.calls[index][1] === 250,
    )
    .map((result) => result.value as unknown);
  const stopped = jest.mocked(clearInterval).mock.calls.map(([id]) => id);
  return started.filter((id) => !stopped.includes(id as never)).length;
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-11-23T10:00:00Z") });
  jest.spyOn(globalThis, "setInterval");
  jest.spyOn(globalThis, "clearInterval");
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("the wait before asking again", () => {
  test("is not running until it is started", async () => {
    const { result } = await renderHook(() => useCooldown(30));

    expect(result.current.active).toBe(false);
    expect(result.current.secondsLeft).toBe(0);
  });

  test("counts down in whole seconds, never showing zero while it runs", async () => {
    const { result } = await renderHook(() => useCooldown(3));

    await act(() => result.current.start());
    expect(result.current).toMatchObject({ active: true, secondsLeft: 3 });

    await pass(1_000);
    expect(result.current.secondsLeft).toBe(2);

    await pass(1_750);
    expect(result.current).toMatchObject({ active: true, secondsLeft: 1 });
  });

  test("ends by itself, and stops its clock", async () => {
    const { result } = await renderHook(() => useCooldown(2));
    await act(() => result.current.start());

    await pass(2_000);

    expect(result.current).toMatchObject({ active: false, secondsLeft: 0 });
    expect(runningClocks()).toBe(0);
  });

  test("starting again restarts the full wait", async () => {
    const { result } = await renderHook(() => useCooldown(10));
    await act(() => result.current.start());
    await pass(8_000);
    expect(result.current.secondsLeft).toBe(2);

    await act(() => result.current.start());

    expect(result.current.secondsLeft).toBe(10);
  });

  test("leaving the screen stops the clock", async () => {
    const { result, unmount } = await renderHook(() => useCooldown(30));
    await act(() => result.current.start());
    await pass(250);
    expect(runningClocks()).toBe(1);

    await unmount();

    expect(runningClocks()).toBe(0);
  });
});
