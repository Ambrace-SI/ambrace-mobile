import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { ReactNode } from "react";

import { changeProfile } from "@/lib/api/me";
import { ME_KEY } from "@/lib/hooks/use-me";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { Me, ProfileChange } from "@/types/profile";

import { HomeScreen } from "./home-screen";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));
jest.mock("@/lib/api/me", () => ({
  getMe: jest.fn(),
  changeProfile: jest.fn(),
}));
jest.mock("@/lib/analytics/events", () => ({ track: jest.fn() }));
// Home's own parts are tested on their own (home-parts.test.tsx). Here only
// the language key and the Start key matter.
jest.mock("./app-drawer", () => ({
  AppDrawer: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("./picker-sheet", () => ({ PickerSheet: () => null }));
// Counts each fresh start of Home's choice: the hook's state is new then.
const mockChoiceStarted = jest.fn();
jest.mock("./use-home-selection", () => ({
  useHomeSelection: () => {
    jest.requireActual("react").useEffect(() => {
      mockChoiceStarted();
    }, []);
    return mockHome;
  },
}));
const mockHome = {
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
};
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
const CURRICULUM = {
  catalog_version: "v1",
  subjects: [
    { id: "science", name: "Science", streams: [] },
    { id: "mathematics", name: "Mathematics", streams: [] },
  ],
};
const ME: Me = {
  user_id: "u1",
  onboarding_complete: true,
  profile: PROFILE,
  curriculum: CURRICULUM,
};

/** A save that answers only when the test says so: a slow connection. */
function slowSave() {
  let finish: (language: ProfileChange["preferred_language"]) => void = () =>
    undefined;
  jest.mocked(changeProfile).mockImplementation(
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
  return async (language: ProfileChange["preferred_language"]) => {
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
  mockChoiceStarted.mockReset();
  jest.mocked(changeProfile).mockReset();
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
    expect(changeProfile).toHaveBeenCalledTimes(1);

    await finish("hi");
    await chooseLanguage("Hinglish");
    expect(changeProfile).toHaveBeenCalledTimes(2);
    expect(jest.mocked(changeProfile).mock.calls[1][0]).toEqual({
      preferred_language: "hinglish",
    });
  });
});

describe("when what is offered changes", () => {
  const change = async (
    client: Awaited<ReturnType<typeof renderHome>>,
    me: Me,
  ) =>
    act(async () => {
      client.setQueryData(ME_KEY, me);
    });

  it("starts the choice again when the student's subjects change, so a removed subject cannot stay chosen", async () => {
    const client = await renderHome();
    expect(mockChoiceStarted).toHaveBeenCalledTimes(1);

    await change(client, {
      ...ME,
      profile: { ...PROFILE, subject_ids: ["mathematics"] },
    });
    await waitFor(() => expect(mockChoiceStarted).toHaveBeenCalledTimes(2));
  });

  it("starts the choice again on a new catalog version, so a retired topic cannot stay chosen", async () => {
    const client = await renderHome();

    await change(client, {
      ...ME,
      curriculum: { ...CURRICULUM, catalog_version: "v2" },
    });
    await waitFor(() => expect(mockChoiceStarted).toHaveBeenCalledTimes(2));
  });

  it("keeps the choice when only another detail of the profile changes", async () => {
    const client = await renderHome();

    await change(client, {
      ...ME,
      profile: { ...PROFILE, name: "Asha R", preferred_language: "hi" },
    });
    await screen.findByLabelText("Ambrace speaks: हिंदी");
    expect(mockChoiceStarted).toHaveBeenCalledTimes(1);
  });
});
