import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { MAX_HOLD_MS, useLaunch } from "@/lib/launch/launch";
import { duration } from "@/theme/motion";
import { ThemeProvider } from "@/theme/theme";

import { LaunchScreen } from "./launch-screen";
import { MarkLoader } from "./mark-loader";

const LABEL = "Ambrace is opening";

async function show(ready: boolean, onShown = jest.fn()) {
  const view = await render(
    <ThemeProvider>
      <LaunchScreen ready={ready} onShown={onShown} />
    </ThemeProvider>,
  );
  return {
    onShown,
    setReady: (next: boolean) =>
      view.rerender(
        <ThemeProvider>
          <LaunchScreen ready={next} onShown={onShown} />
        </ThemeProvider>,
      ),
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  useLaunch.setState({ done: false, profileSettled: false });
});

afterEach(() => jest.useRealTimers());

describe("LaunchScreen", () => {
  it("says it has been drawn, so the native splash can leave", async () => {
    const { onShown } = await show(false);
    fireEvent(screen.getByLabelText(LABEL), "layout");
    expect(onShown).toHaveBeenCalled();
  });

  it("stays for as long as the app is loading", async () => {
    await show(false);
    await act(() => jest.advanceTimersByTime(10_000));
    expect(screen.getByLabelText(LABEL)).toBeOnTheScreen();
    expect(useLaunch.getState().done).toBe(false);
  });

  it("leaves after its short hold and a fade when the app is ready at once", async () => {
    await show(true);
    await act(() => jest.advanceTimersByTime(MAX_HOLD_MS - 1));
    expect(useLaunch.getState().done).toBe(false);

    await act(() => jest.advanceTimersByTime(1 + duration.fade));
    expect(useLaunch.getState().done).toBe(true);
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });

  it("leaves with only the fade when loading took longer than the hold", async () => {
    const { setReady } = await show(false);
    await act(() => jest.advanceTimersByTime(3000));
    await setReady(true);
    await act(() => jest.advanceTimersByTime(duration.fade));
    expect(useLaunch.getState().done).toBe(true);
  });

  it("is not drawn again once the launch is over", async () => {
    useLaunch.setState({ done: true });
    await show(true);
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });
});

describe("MarkLoader", () => {
  it("tells a screen reader what is being waited for", async () => {
    await render(
      <ThemeProvider>
        <MarkLoader label="Loading your vivas" />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("progressbar", { name: "Loading your vivas" }),
    ).toBeOnTheScreen();
  });
});
