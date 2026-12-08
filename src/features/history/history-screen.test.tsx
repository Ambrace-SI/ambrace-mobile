import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import * as historyApi from "@/lib/api/history";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { VivaSessionSummary } from "@/types/viva";

import { HistoryScreen } from "./history-screen";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    navigate: mockNavigate,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock("@/lib/api/history", () => ({
  getHistory: jest.fn(),
  renameViva: jest.fn(),
  deleteViva: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

const api = jest.mocked(historyApi);

const viva = (
  id: string,
  changes: Partial<VivaSessionSummary> = {},
): VivaSessionSummary => ({
  viva_session_id: id,
  title: `Viva ${id}`,
  topic: "Friction",
  class_level: "8",
  started_at: new Date().toISOString(),
  session_type: "viva",
  status: "completed",
  ...changes,
});

async function show(sessions: VivaSessionSummary[]) {
  api.getHistory.mockResolvedValue({ sessions, next_cursor: null });
  const { wrapper: Queries } = createQueryWrapper();
  await render(
    <Queries>
      <ThemeProvider>
        <HistoryScreen />
      </ThemeProvider>
    </Queries>,
  );
}

afterEach(() => jest.clearAllMocks());

describe("HistoryScreen", () => {
  it("opens a finished viva's report and has no report for one cut short", async () => {
    await show([viva("a"), viva("b", { status: "abandoned" })]);
    expect(await screen.findByText("This week")).toBeOnTheScreen();
    expect(screen.getByText("Ended early")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Viva b"));
    expect(mockPush).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Viva a"));
    expect(mockPush).toHaveBeenCalledWith("/report/a?from=vivas");
  });

  it("offers search only once the list is long enough to need it", async () => {
    await show([viva("a")]);
    await screen.findByText("Viva a");
    expect(
      screen.queryByRole("button", { name: "Search your vivas" }),
    ).toBeNull();
  });

  it("searches by name from the search key", async () => {
    await show(
      ["a", "b", "c", "d", "e"]
        .map((id) => viva(id))
        .concat(viva("f", { title: "Light and shadows" })),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "Search your vivas" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Search your vivas"),
      "shadow",
    );
    expect(screen.getByText("Light and shadows")).toBeOnTheScreen();
    expect(screen.queryByText("Viva a")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Close search" }));
    expect(screen.getByText("Viva a")).toBeOnTheScreen();
  });

  it("deletes a viva from its more key, after asking", async () => {
    api.deleteViva.mockResolvedValue(undefined as never);
    await show([viva("a"), viva("b")]);
    await fireEvent.press(
      await screen.findByRole("button", { name: "More options for Viva a" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
    expect(api.deleteViva).not.toHaveBeenCalled();

    // The server no longer lists it once it is gone.
    api.getHistory.mockResolvedValue({
      sessions: [viva("b")],
      next_cursor: null,
    });
    // The question's own "Delete" is the last one on the screen.
    await fireEvent.press(
      screen.getAllByRole("button", { name: "Delete" }).at(-1)!,
    );
    await waitFor(() => expect(api.deleteViva).toHaveBeenCalledWith("a"));
    await waitFor(() => expect(screen.queryByText("Viva a")).toBeNull());
  });

  it("points a student with no vivas back to Home", async () => {
    await show([]);
    expect(
      await screen.findByText("Your vivas will appear here"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Start a viva, goes to Home" }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/");
  });

  it("says so when the list cannot be loaded", async () => {
    api.getHistory.mockRejectedValue(new Error("offline"));
    const { wrapper: Queries } = createQueryWrapper();
    await render(
      <Queries>
        <ThemeProvider>
          <HistoryScreen />
        </ThemeProvider>
      </Queries>,
    );
    expect(
      await screen.findByText("We couldn't load your vivas"),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
  });
});
