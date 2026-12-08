import { fireEvent, render, screen } from "@testing-library/react-native";
import { type ComponentRef, createRef, type ReactNode } from "react";
import { BackHandler, Text, type View } from "react-native";

import * as groupsApi from "@/lib/groups/api";
import * as historyApi from "@/lib/api/history";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { StudentAssignment } from "@/types/assignments";
import type { Profile } from "@/types/profile";

import { AppDrawer } from "./app-drawer";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));
// The library's own sliding and gestures need a phone. Here it only shows
// its content when open, which is all these tests ask of it.
jest.mock("react-native-drawer-layout", () => {
  const { View: Box } = jest.requireActual("react-native");
  return {
    Drawer: ({
      open,
      renderDrawerContent,
      children,
    }: {
      open: boolean;
      renderDrawerContent: () => ReactNode;
      children: ReactNode;
    }) => (
      <Box>
        {children}
        {open ? renderDrawerContent() : null}
      </Box>
    ),
  };
});
jest.mock("@/lib/groups/api", () => ({
  listJoinedGroups: jest.fn(),
  listAssigned: jest.fn(),
}));
jest.mock("@/lib/api/history", () => ({
  getHistory: jest.fn(),
  renameViva: jest.fn(),
  deleteViva: jest.fn(),
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const api = jest.mocked(groupsApi);

const profile = {
  name: "aarav sharma",
  class_level: 8,
  board: "CBSE",
} as Profile;

const setViva = {
  assignment_id: "a1",
  group_id: "g1",
  group_name: "8A Science",
  title: "Friction",
  due_on: null,
  status: "pending",
} as StudentAssignment;

async function show({ open = true, pending = [] as StudentAssignment[] } = {}) {
  api.listJoinedGroups.mockResolvedValue([
    {
      group_id: "g1",
      name: "8A Science",
      owner_name: "Test Teacher",
      class_level: 8,
      joined_at: "2026-12-01T10:00:00Z",
    },
  ]);
  api.listAssigned.mockResolvedValue(pending);
  jest.mocked(historyApi).getHistory.mockResolvedValue({
    sessions: [
      {
        viva_session_id: "v1",
        title: "Light and shadows",
        topic: "Light",
        class_level: "8",
        started_at: new Date().toISOString(),
        session_type: "viva",
        status: "completed",
      },
    ],
    next_cursor: null,
  });
  const onClose = jest.fn();
  const onNew = jest.fn();
  const onTeacherViva = jest.fn();
  const { wrapper: Queries } = createQueryWrapper();
  await render(
    <Queries>
      <ThemeProvider>
        <AppDrawer
          open={open}
          onOpen={jest.fn()}
          onClose={onClose}
          swipeEnabled
          menuKey={createRef<ComponentRef<typeof View>>()}
          profile={profile}
          pending={pending}
          onNew={onNew}
          onTeacherViva={onTeacherViva}
        >
          <Text>Home</Text>
        </AppDrawer>
      </ThemeProvider>
    </Queries>,
  );
  return { onClose, onNew, onTeacherViva };
}

afterEach(() => jest.clearAllMocks());

describe("AppDrawer", () => {
  it("shows who is signed in and their groups, with no teacher block when nothing is set", async () => {
    await show();
    expect(screen.getByText("Aarav")).toBeOnTheScreen();
    expect(screen.getByText("Class 8 · CBSE")).toBeOnTheScreen();
    expect(screen.queryByText("Set by teacher")).toBeNull();
    expect(await screen.findByText("8A Science")).toBeOnTheScreen();
  });

  it("starts afresh on Home from the New key", async () => {
    const { onClose, onNew } = await show();
    await fireEvent.press(screen.getByRole("button", { name: "New" }));
    expect(onNew).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("folds a list away from its title and brings it back", async () => {
    await show();
    await screen.findByText("8A Science");
    const title = screen.getByRole("button", { name: "Your groups" });
    await fireEvent.press(title);
    expect(screen.queryByText("8A Science")).toBeNull();
    expect(title).toBeCollapsed();
    await fireEvent.press(title);
    expect(screen.getByText("8A Science")).toBeOnTheScreen();
  });

  it("closes first, then opens the screen a row leads to", async () => {
    const { onClose } = await show();
    await fireEvent.press(screen.getByRole("button", { name: "Join group" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/join");

    // A past viva is listed in the menu itself and opens its report.
    await fireEvent.press(await screen.findByText("Light and shadows"));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(mockPush).toHaveBeenLastCalledWith("/report/v1");
  });

  it("hands a teacher's viva to Home and closes", async () => {
    const { onClose, onTeacherViva } = await show({ pending: [setViva] });
    expect(screen.getByText("Set by teacher")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Friction"));
    expect(onTeacherViva).toHaveBeenCalledWith(setViva);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("is closed by the phone's Back only while it is open", async () => {
    const listen = jest.spyOn(BackHandler, "addEventListener");
    const { onClose } = await show({ open: false });
    expect(listen).not.toHaveBeenCalled();

    listen.mockClear();
    const opened = await show();
    const onBack = listen.mock.calls[0][1] as unknown as () => boolean;
    expect(onBack()).toBe(true);
    expect(opened.onClose).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
