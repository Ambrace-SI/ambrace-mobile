import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { ME_KEY } from "@/lib/hooks/use-me";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import { owesConsent, type Consent, type Profile } from "@/types/profile";

import { ConsentPrompt } from "./consent-prompt";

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
const mockLeave = jest.fn();
jest.mock("@/lib/auth/session", () => ({ leaveAmbrace: () => mockLeave() }));
const mockSave = jest.fn();
const mockGetMe = jest.fn();
jest.mock("@/lib/api/me", () => ({
  getMe: () => mockGetMe(),
  saveConsent: (consent: Consent) => mockSave(consent),
}));

const PROFILE: Profile = {
  name: "Asha Rao",
  phone_number: "+919876543210",
  account_type: "student",
  class_level: 9,
  board: "CBSE",
  school_name: null,
  school_address: null,
  preferred_language: "hi",
  consent_at: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
};
const me = (profile: Profile) => ({
  user_id: "u1",
  onboarding_complete: true,
  profile,
});

async function show() {
  const { client, wrapper: Queries } = createQueryWrapper();
  client.setQueryData(ME_KEY, me(PROFILE));
  await render(
    <Queries>
      <ThemeProvider>
        <ConsentPrompt visible />
      </ThemeProvider>
    </Queries>,
  );
}
const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));

beforeEach(() => {
  mockSave.mockReset();
  mockGetMe.mockReset();
  mockGetMe.mockReturnValue(new Promise(() => undefined));
});

test("an empty box sends nothing; a ticked one sends the consent alone", async () => {
  mockSave.mockResolvedValue(
    me({ ...PROFILE, consent_at: "2026-12-25T10:00:00Z" }),
  );
  await show();

  await press("Continue");
  expect(screen.getByText("Tick the box to continue.")).toBeOnTheScreen();
  expect(mockSave).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("checkbox"));
  await press("Continue");
  // Never the profile: this copy may be older than one saved on the web.
  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith({
      account_type: "student",
      consent_version: "2026-12",
    }),
  );
});

test("if the account became a teacher's elsewhere, that sentence is asked, unticked", async () => {
  mockSave.mockRejectedValue(new Error("409"));
  mockGetMe.mockResolvedValue(
    me({ ...PROFILE, account_type: "teacher", class_level: null }),
  );
  await show();

  await fireEvent.press(screen.getByRole("checkbox"));
  await press("Continue");

  expect(
    await screen.findByRole("checkbox", {
      name: "I'm 18 or older, and I agree to the Privacy policy.",
    }),
  ).not.toBeChecked();
});

test("a failed save says so and can be tried again, and signing out is the way to leave", async () => {
  mockSave.mockRejectedValue(new Error("offline"));
  await show();

  await fireEvent.press(screen.getByRole("checkbox"));
  await press("Continue");
  expect(await screen.findByText(/couldn't save that/)).toBeOnTheScreen();

  await press("Continue");
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));

  await press("Sign out");
  expect(mockLeave).toHaveBeenCalled();
});

test("only a profile the backend says has no consent owes it", () => {
  expect(owesConsent(PROFILE)).toBe(true);
  expect(owesConsent({ ...PROFILE, consent_at: "2026-12-25T10:00:00Z" })).toBe(
    false,
  );
  // A backend from before consent does not send the field.
  expect(owesConsent({ ...PROFILE, consent_at: undefined })).toBe(false);
});
