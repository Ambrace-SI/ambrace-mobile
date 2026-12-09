import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";

import { AccountDeletionFailed } from "@/lib/account/deletion-problems";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import { ThemeProvider } from "@/theme/theme";

import AppLayout from "@/app/(app)/_layout";

/**
 * The gate around the signed-in app, for an account the server refuses. The
 * profile request, signing out and the deletion are stand-ins.
 */
jest.mock("expo-router", () => {
  // The screens themselves are not under test: none is drawn.
  const nothing = () => null;
  return {
    Stack: Object.assign(nothing, { Protected: nothing, Screen: nothing }),
  };
});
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

const mockGetMe = jest.fn();
jest.mock("@/lib/api/me", () => ({ getMe: () => mockGetMe() }));
jest.mock("@/lib/hooks/use-sign-in-account", () => ({
  useSignInAccount: () => ({ isPending: true }),
}));
jest.mock("@/lib/analytics/identity", () => ({ identifyStudent: jest.fn() }));

const mockLeaveAmbrace = jest.fn();
jest.mock("@/lib/auth/session", () => ({
  leaveAmbrace: (options: unknown) => mockLeaveAmbrace(options),
}));

const mockDeleteAccount = jest.fn();
jest.mock("@/lib/account/delete-account", () => ({
  deleteAccount: (options: unknown) => mockDeleteAccount(options),
}));

function refused(data: unknown = {}) {
  return new AxiosError("failed", undefined, undefined, undefined, {
    status: 401,
    statusText: "",
    data,
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
}
const DELETED = refused({ detail: { code: "ACCOUNT_DELETED" } });

async function show() {
  const { wrapper: Queries } = createQueryWrapper();
  await render(
    <Queries>
      <ThemeProvider>
        <AppLayout />
      </ThemeProvider>
    </Queries>,
  );
}

beforeEach(() => {
  for (const mock of [mockGetMe, mockLeaveAmbrace, mockDeleteAccount])
    mock.mockReset();
  mockLeaveAmbrace.mockResolvedValue(undefined);
  mockDeleteAccount.mockReturnValue(new Promise(() => undefined));
});

test("an ended session signs out", async () => {
  mockGetMe.mockRejectedValue(refused());
  await show();

  // "One moment" shows while loading too, so wait for what the gate does.
  await waitFor(() =>
    expect(mockLeaveAmbrace).toHaveBeenCalledWith({ forced: true }),
  );
  expect(screen.getByText("One moment")).toBeTruthy();
  expect(mockDeleteAccount).not.toHaveBeenCalled();
});

test("an account marked deleted is finished with this phone's token before signing out", async () => {
  mockGetMe.mockRejectedValue(DELETED);
  await show();

  await waitFor(() =>
    expect(mockDeleteAccount).toHaveBeenCalledWith({ resuming: true }),
  );
  expect(screen.getByText("One moment")).toBeTruthy();
  expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
  // Signing out, and the note for sign-in, are left to the deletion.
  expect(mockLeaveAmbrace).not.toHaveBeenCalled();
});

test("a deletion stopped part-way stays signed in and can be finished with Try again", async () => {
  mockGetMe.mockRejectedValue(DELETED);
  mockDeleteAccount.mockRejectedValueOnce(new AccountDeletionFailed("offline"));
  await show();

  await screen.findByText("We couldn't finish deleting your account");
  expect(screen.getByText(/Couldn't reach Ambrace/)).toBeTruthy();
  expect(mockLeaveAmbrace).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText("Try again"));

  expect(mockDeleteAccount).toHaveBeenCalledTimes(2);
  await screen.findByText("One moment");
});
