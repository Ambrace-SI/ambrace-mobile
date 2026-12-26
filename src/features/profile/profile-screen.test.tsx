/**
 * Changing the phone number and the subjects on the Profile screen: each is
 * sent alone, and neither may be held up by, or undo, anything else.
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import ProfileScreen from "@/app/(app)/profile";
import { changeProfile, getMe, saveProfile } from "@/lib/api/me";
import { ME_KEY } from "@/lib/hooks/use-me";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { Me, Profile } from "@/types/profile";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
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
jest.mock("@/lib/auth/session", () => ({ leaveAmbrace: jest.fn() }));
jest.mock("@/lib/auth/account", () => ({
  getSignInAccount: () => new Promise(() => undefined),
  changePassword: jest.fn(),
}));
jest.mock("@/lib/api/me", () => ({
  getMe: jest.fn(),
  saveProfile: jest.fn(),
  changeProfile: jest.fn(),
}));

const change = jest.mocked(changeProfile);

function me(changes: Partial<Profile>): Me {
  return {
    user_id: "u1",
    onboarding_complete: true,
    profile: {
      name: "Asha Rao",
      phone_number: "+919876543210",
      account_type: "student",
      class_level: 11,
      board: "CBSE",
      school_name: null,
      school_address: null,
      preferred_language: "en",
      subject_ids: [],
      created_at: "2026-11-01T10:00:00Z",
      updated_at: "2026-11-01T10:00:00Z",
      ...changes,
    },
    // Classes 11 and 12 offer the same ones.
    curriculum: {
      catalog_version: "v1",
      subjects: [
        { id: "mathematics", name: "Mathematics", streams: [] },
        { id: "physics", name: "Physics", streams: [] },
      ],
    },
  };
}

async function show(saved: Me) {
  const { client, wrapper: Queries } = createQueryWrapper();
  client.setQueryData(ME_KEY, saved);
  await render(
    <Queries>
      <ThemeProvider>
        <ProfileScreen />
      </ThemeProvider>
    </Queries>,
  );
  return client;
}
const press = (name: string | RegExp) =>
  fireEvent.press(screen.getByRole("button", { name }));
const box = (name: string) => screen.getByRole("checkbox", { name });

beforeEach(() => {
  jest.mocked(getMe).mockReset();
  jest.mocked(getMe).mockReturnValue(new Promise(() => undefined));
  jest.mocked(saveProfile).mockReset();
  change.mockReset();
});

test("the phone number is saved whatever else is wrong with the profile", async () => {
  change.mockReturnValue(new Promise(() => undefined));
  await show(me({ school_name: "x".repeat(200) }));

  await press(/^WhatsApp \/ phone number:/);
  await fireEvent.changeText(
    screen.getByLabelText("WhatsApp / phone number"),
    "91234 56780",
  );
  await press("Save");

  await waitFor(() =>
    expect(change).toHaveBeenCalledWith({ phone_number: "+919123456780" }),
  );
  expect(saveProfile).not.toHaveBeenCalled();
});

test("a malformed phone number is refused and nothing is sent", async () => {
  await show(me({}));

  await press(/^WhatsApp \/ phone number:/);
  await fireEvent.changeText(
    screen.getByLabelText("WhatsApp / phone number"),
    "12345",
  );
  await press("Save");

  expect(screen.getByText("Enter a valid mobile number.")).toBeOnTheScreen();
  expect(change).not.toHaveBeenCalled();
});

test("refused subjects start again from what is saved for the new class", async () => {
  change.mockRejectedValueOnce({
    status: 409,
    response: { data: { detail: "Your class has changed." } },
  });
  await show(me({}));
  jest
    .mocked(getMe)
    .mockResolvedValue(me({ class_level: 12, subject_ids: ["physics"] }));

  await press(/^My subjects:/);
  await fireEvent.press(box("Mathematics"));
  await press("Save");

  expect(change).toHaveBeenLastCalledWith({
    subject_ids: ["mathematics"],
    expected_class_level: 11,
  });
  expect(await screen.findByText("Your class has changed.")).toBeOnTheScreen();
  await waitFor(() => expect(box("Physics")).toBeChecked());
  expect(box("Mathematics")).not.toBeChecked();

  change.mockReturnValue(new Promise(() => undefined));
  await fireEvent.press(box("Mathematics"));
  await press("Save");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(change.mock.calls[1][0]).toEqual({
    subject_ids: ["physics", "mathematics"],
    expected_class_level: 12,
  });
});

test("ticks made before the class changed are never sent for the new one", async () => {
  change.mockReturnValue(new Promise(() => undefined));
  const client = await show(me({}));
  await press(/^My subjects:/);
  await fireEvent.press(box("Mathematics"));

  // The profile is fetched again while the list is open.
  await act(async () =>
    client.setQueryData(
      ME_KEY,
      me({ class_level: 12, subject_ids: ["physics"] }),
    ),
  );

  await waitFor(() => expect(box("Physics")).toBeChecked());
  expect(box("Mathematics")).not.toBeChecked();
});
