import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, BackHandler } from "react-native";

import { AccountDeletionFailed } from "@/lib/account/deletion-problems";
import { ThemeProvider } from "@/theme/theme";

import { DeleteAccountScreen } from "./delete-account-screen";

/**
 * The delete-account screen, used the way a student uses it. Only the edges
 * are stand-ins: the router, the safe area and the deletion itself, which has
 * its own tests.
 */
const mockRouter = {
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(),
};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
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

const mockDeleteAccount = jest.fn();
jest.mock("@/lib/account/delete-account", () => ({
  deleteAccount: () => mockDeleteAccount(),
}));

const field = () => screen.getByLabelText("Type DELETE to confirm");
const confirm = () => fireEvent.press(screen.getByText("Delete my account"));

async function show() {
  await render(
    <ThemeProvider>
      <DeleteAccountScreen />
    </ThemeProvider>,
  );
}

let announce: jest.SpyInstance;

beforeEach(() => {
  mockDeleteAccount.mockReset();
  mockDeleteAccount.mockReturnValue(new Promise(() => undefined));
  mockRouter.back.mockReset();
  mockRouter.replace.mockReset();
  mockRouter.canGoBack.mockReset();
  mockRouter.canGoBack.mockReturnValue(true);
  announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => undefined);
});

afterEach(() => announce.mockRestore());

test("says what goes, that it can't be undone, and what happens with Google", async () => {
  await show();

  expect(screen.getByText("Delete your account?")).toBeTruthy();
  for (const item of [
    "your profile",
    "your vivas and their reports",
    "your place in any groups you joined",
    "the copies of your reports your teachers can see",
  ])
    expect(screen.getByLabelText(item)).toBeTruthy();
  expect(screen.getByText("This can't be undone.")).toBeTruthy();
  expect(screen.getByText(/Google again later/)).toBeTruthy();
});

test("nothing is sent until DELETE is typed, and the field says why", async () => {
  await show();

  await confirm();
  expect(screen.getByText("Type DELETE to confirm.")).toBeTruthy();
  await fireEvent.changeText(field(), "delet");
  await confirm();

  expect(mockDeleteAccount).not.toHaveBeenCalled();
});

test("typed in any case, with spaces around it, it deletes once and says it is working", async () => {
  await show();

  await fireEvent.changeText(field(), " delete ");
  await confirm();
  await fireEvent(field(), "submitEditing");

  expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Deleting your account…")).toBeTruthy();
  expect(field().props.editable).toBe(false);
  expect(announce).toHaveBeenCalledWith("Deleting your account");
});

test("while it runs, Back and Keep my account do nothing", async () => {
  const listen = jest.spyOn(BackHandler, "addEventListener");
  await show();

  await fireEvent.changeText(field(), "DELETE");
  await confirm();
  const onBack = listen.mock.calls.at(-1)![1] as unknown as () => boolean;
  await fireEvent.press(screen.getByText("Keep my account"));
  await fireEvent.press(screen.getByLabelText("Back"));

  expect(onBack()).toBe(true);
  expect(mockRouter.back).not.toHaveBeenCalled();
  listen.mockRestore();
});

test.each([
  ["offline", "Couldn't reach Ambrace. Check your connection and try again."],
  ["server", "Your account couldn't be deleted just now. Please try again."],
  ["too-many", "Too many tries. Wait a minute, then try again."],
] as const)(
  "a %s failure says so, is announced, and offers Try again",
  async (problem, message) => {
    mockDeleteAccount.mockRejectedValueOnce(new AccountDeletionFailed(problem));
    await show();

    await fireEvent.changeText(field(), "DELETE");
    await confirm();

    expect(screen.getByText(message)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(message);
    expect(field().props.value).toBe("DELETE");
    mockDeleteAccount.mockResolvedValueOnce("deleted");
    await fireEvent.press(screen.getByText("Try again"));
    expect(mockDeleteAccount).toHaveBeenCalledTimes(2);
  },
);

test("an unexpected failure is reported as a server one", async () => {
  mockDeleteAccount.mockRejectedValueOnce(new Error("boom"));
  await show();

  await fireEvent.changeText(field(), "DELETE");
  await confirm();

  expect(screen.getByText(/couldn't be deleted just now/)).toBeTruthy();
});

test("Keep my account goes back, or to Profile when there is nowhere to go back to", async () => {
  await show();
  await fireEvent.press(screen.getByText("Keep my account"));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);

  mockRouter.canGoBack.mockReturnValue(false);
  await fireEvent.press(screen.getByText("Keep my account"));
  expect(mockRouter.replace).toHaveBeenCalledWith("/profile");
  expect(mockDeleteAccount).not.toHaveBeenCalled();
});
