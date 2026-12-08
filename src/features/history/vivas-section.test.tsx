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

import { VivasSection } from "./vivas-section";

jest.mock("@/lib/api/history", () => ({
  getHistory: jest.fn(),
  renameViva: jest.fn(),
  deleteViva: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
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

async function show() {
  const onOpenReport = jest.fn();
  const { wrapper: Queries } = createQueryWrapper();
  await render(
    <Queries>
      <ThemeProvider>
        <VivasSection onOpenReport={onOpenReport} />
      </ThemeProvider>
    </Queries>,
  );
  return onOpenReport;
}

const list = (
  sessions: VivaSessionSummary[],
  next_cursor: string | null = null,
) => api.getHistory.mockResolvedValue({ sessions, next_cursor });

afterEach(() => jest.clearAllMocks());

describe("VivasSection", () => {
  it("opens a finished viva's report and has none for one cut short", async () => {
    list([viva("a"), viva("b", { status: "abandoned" })]);
    const onOpenReport = await show();
    expect(await screen.findByText("Ended early")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Viva b"));
    expect(onOpenReport).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Viva a"));
    expect(onOpenReport).toHaveBeenCalledWith("a");
  });

  it("folds the list away and brings it back", async () => {
    list([viva("a")]);
    await show();
    await screen.findByText("Viva a");
    const key = screen.getByRole("button", {
      name: "Your vivas, Past vivas and their reports",
    });
    expect(key).toBeExpanded();

    await fireEvent.press(key);
    expect(screen.queryByText("Viva a")).toBeNull();
    expect(key).toBeCollapsed();

    await fireEvent.press(key);
    expect(screen.getByText("Viva a")).toBeOnTheScreen();
  });

  it("deletes a viva from its more key, after asking", async () => {
    api.deleteViva.mockResolvedValue(undefined as never);
    list([viva("a"), viva("b")]);
    await show();
    await fireEvent.press(
      await screen.findByRole("button", { name: "More options for Viva a" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
    expect(api.deleteViva).not.toHaveBeenCalled();

    // The server no longer lists it once it is gone.
    list([viva("b")]);
    // The question's own "Delete" is the last one on the screen.
    await fireEvent.press(
      screen.getAllByRole("button", { name: "Delete" }).at(-1)!,
    );
    await waitFor(() => expect(api.deleteViva).toHaveBeenCalledWith("a"));
    await waitFor(() => expect(screen.queryByText("Viva a")).toBeNull());
  });

  it("loads older vivas only when asked", async () => {
    list([viva("a")], "next");
    await show();
    await screen.findByText("Viva a");
    list([viva("z")]);
    await fireEvent.press(
      screen.getByRole("button", { name: "Show older vivas" }),
    );
    expect(await screen.findByText("Viva z")).toBeOnTheScreen();
    expect(api.getHistory).toHaveBeenLastCalledWith("next");
  });

  it("says so when there are none yet", async () => {
    list([]);
    await show();
    expect(
      await screen.findByText(
        "Your vivas will appear here, each with its report.",
      ),
    ).toBeOnTheScreen();
  });
});
