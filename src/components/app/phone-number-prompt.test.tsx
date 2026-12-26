import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { ME_KEY } from "@/lib/hooks/use-me";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { ProfileChange } from "@/types/profile";

import { PhoneNumberPrompt } from "./phone-number-prompt";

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
const mockChange = jest.fn();
jest.mock("@/lib/api/me", () => ({
  getMe: () => new Promise(() => undefined),
  changeProfile: (changes: ProfileChange) => mockChange(changes),
}));

/** An account from before phone numbers were required. */
const ME = {
  user_id: "u1",
  onboarding_complete: true,
  profile: {
    name: "Asha Rao",
    phone_number: null,
    account_type: "student" as const,
    class_level: 9,
    board: "CBSE" as const,
    school_name: null,
    school_address: null,
    preferred_language: "hi" as const,
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
  },
};

async function show() {
  const { client, wrapper: Queries } = createQueryWrapper();
  client.setQueryData(ME_KEY, ME);
  await render(
    <Queries>
      <ThemeProvider>
        <PhoneNumberPrompt visible />
      </ThemeProvider>
    </Queries>,
  );
}
const type = (number: string) =>
  fireEvent.changeText(
    screen.getByLabelText("WhatsApp / phone number"),
    number,
  );
const save = () =>
  fireEvent.press(screen.getByRole("button", { name: "Save" }));

beforeEach(() => mockChange.mockReset());

test("sends the number alone", async () => {
  mockChange.mockResolvedValue(ME);
  await show();

  await type("98765 43210");
  await save();

  // Never the profile: this copy may be older than one saved on the web.
  await waitFor(() =>
    expect(mockChange).toHaveBeenCalledWith({ phone_number: "+919876543210" }),
  );
});

test("a malformed number is refused and nothing is sent", async () => {
  await show();

  await type("12345");
  await save();

  expect(screen.getByText("Enter a valid mobile number.")).toBeOnTheScreen();
  expect(mockChange).not.toHaveBeenCalled();
});
