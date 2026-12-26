import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import OnboardingScreen from "@/app/(app)/onboarding";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";
import type { ProfileUpdate } from "@/types/profile";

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
jest.mock("aws-amplify/auth", () => ({
  fetchUserAttributes: () => Promise.resolve({ name: "Asha Rao" }),
}));
jest.mock("@/lib/auth/session", () => ({ leaveAmbrace: jest.fn() }));
jest.mock("@/lib/analytics/events", () => ({ track: jest.fn() }));
const mockSave = jest.fn();
jest.mock("@/lib/api/me", () => ({
  saveProfile: (request: ProfileUpdate) => mockSave(request),
}));

async function start(who: string) {
  mockSave.mockReset().mockResolvedValue({
    user_id: "u1",
    onboarding_complete: true,
    profile: null,
  });
  const { wrapper: Queries } = createQueryWrapper();
  await render(
    <Queries>
      <ThemeProvider>
        <OnboardingScreen />
      </ThemeProvider>
    </Queries>,
  );
  await fireEvent.press(screen.getByRole("button", { name: who }));
}
const next = () =>
  fireEvent.press(screen.getByRole("button", { name: "Continue" }));

const STUDENT = "I'm a student. Practise vivas and see how you're doing.";
const TEACHER =
  "I'm a teacher. Set vivas for your class and read their reports.";

async function answerStudentQuestions() {
  await next(); // The name from the account is already there.
  await fireEvent.changeText(
    screen.getByLabelText("WhatsApp / phone number"),
    "9876543210",
  );
  await next();
  await fireEvent.press(screen.getByRole("radio", { name: "9" }));
  await next(); // The language already has an answer; the box is under it.
}

test("the box is under the last required question, and an empty box saves nothing", async () => {
  await start(STUDENT);
  await answerStudentQuestions();

  expect(
    screen.getByRole("checkbox", {
      name: "I'm 18 or older, or my parent or guardian agrees to me using Ambrace. I agree to the Privacy policy.",
    }),
  ).not.toBeChecked();
  await next();

  expect(screen.getByText("Tick the box to continue.")).toBeOnTheScreen();
  expect(mockSave).not.toHaveBeenCalled();
});

test("a student's tick saves the details with it", async () => {
  await start(STUDENT);
  await answerStudentQuestions();
  await fireEvent.press(screen.getByRole("checkbox"));
  await next();

  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
  expect(mockSave).toHaveBeenCalledWith({
    name: "Asha Rao",
    phone_number: "+919876543210",
    account_type: "student",
    class_level: 9,
    preferred_language: "en",
    consent_version: "2026-12",
  });
});

test("a teacher finishes on their own sentence", async () => {
  await start(TEACHER);
  await next();
  await fireEvent.changeText(
    screen.getByLabelText("WhatsApp / phone number"),
    "9876543210",
  );
  await fireEvent.press(
    screen.getByRole("checkbox", {
      name: "I'm 18 or older, and I agree to the Privacy policy.",
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  await waitFor(() =>
    expect(mockSave).toHaveBeenCalledWith({
      name: "Asha Rao",
      phone_number: "+919876543210",
      account_type: "teacher",
      consent_version: "2026-12",
    }),
  );
});
