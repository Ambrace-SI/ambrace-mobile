import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { ReactNode } from "react";

import { saveProfile } from "@/lib/api/me";
import { ME_KEY } from "@/lib/hooks/use-me";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { Me, ProfileUpdate } from "@/types/profile";

import { HomeScreen } from "./home-screen";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));
jest.mock("@/lib/api/me", () => ({
  getMe: jest.fn(),
  saveProfile: jest.fn(),
}));
jest.mock("@/lib/analytics/events", () => ({ track: jest.fn() }));
// Home's own parts are tested on their own (home-parts.test.tsx). Here only
// the language key and the Start key matter.
jest.mock("./app-drawer", () => ({
  AppDrawer: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("./picker-sheet", () => ({ PickerSheet: () => null }));
jest.mock("./use-home-selection", () => ({
  useHomeSelection: () => ({
    setup: { catalog: "ready", subjects: [{ id: "science" }] },
    pending: [],
    teacher: null,
    choice: {
      subject: { id: "science", name: "Science" },
      chapter: { id: "light", name: "Light" },
      topics: [],
    },
    launch: { kind: "practice" },
    loadTeacher: jest.fn(),
    clearTeacher: jest.fn(),
    reset: jest.fn(),
  }),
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

const PROFILE = {
  name: "Asha Rao",
  phone_number: "+919876543210",
  account_type: "student" as const,
  class_level: 9,
  board: null,
  school_name: null,
  school_address: null,
  preferred_language: "en" as const,
  created_at: "2026-11-21T10:00:00Z",
  updated_at: "2026-11-21T10:00:00Z",
};
const ME: Me = { user_id: "u1", onboarding_complete: true, profile: PROFILE };

/** A save that answers only when the test says so: a slow connection. */
function slowSave() {
  let finish: (language: ProfileUpdate["preferred_language"]) => void = () =>
    undefined;
  jest.mocked(saveProfile).mockImplementation(
    (update) =>
      new Promise((resolve) => {
        finish = (language) =>
          resolve({
            ...ME,
            profile: { ...PROFILE, preferred_language: language ?? "en" },
          });
        void update;
      }),
  );
  return async (language: ProfileUpdate["preferred_language"]) => {
    await act(async () => finish(language));
    // The save has landed once the language key takes a choice again.
    await waitFor(() =>
      expect(
        screen.getByLabelText(/^Ambrace speaks:/).props.accessibilityState
          ?.disabled,
      ).toBe(false),
    );
  };
}

async function renderHome() {
  const { client, wrapper: Wrapper } = createQueryWrapper();
  client.setQueryData(ME_KEY, ME);
  await render(
    <Wrapper>
      <ThemeProvider>
        <HomeScreen />
      </ThemeProvider>
    </Wrapper>,
  );
  return client;
}

async function chooseLanguage(name: string) {
  await fireEvent.press(screen.getByLabelText(/^Ambrace speaks:/));
  await fireEvent.press(
    screen.getByRole("button", { name: new RegExp(`^${name},`) }),
  );
}

beforeEach(() => {
  mockPush.mockReset();
  jest.mocked(saveProfile).mockReset();
});

describe("changing the language on a slow connection", () => {
  it("holds Start until the new language is saved, so the viva uses it", async () => {
    const finish = slowSave();
    const client = await renderHome();

    await chooseLanguage("हिंदी");
    expect(screen.getByLabelText("Ambrace speaks: हिंदी")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Start viva" }));
    expect(mockPush).not.toHaveBeenCalled();

    await finish("hi");
    expect(client.getQueryData<Me>(ME_KEY)?.profile?.preferred_language).toBe(
      "hi",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Start viva" }));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("takes no second choice until the first is saved", async () => {
    const finish = slowSave();
    await renderHome();

    await chooseLanguage("हिंदी");
    const key = screen.getByLabelText("Ambrace speaks: हिंदी");
    expect(key.props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(key);
    expect(screen.queryByRole("button", { name: /^Hinglish,/ })).toBeNull();
    expect(saveProfile).toHaveBeenCalledTimes(1);

    await finish("hi");
    await chooseLanguage("Hinglish");
    expect(saveProfile).toHaveBeenCalledTimes(2);
    expect(jest.mocked(saveProfile).mock.calls[1][0]).toMatchObject({
      preferred_language: "hinglish",
    });
  });
});
