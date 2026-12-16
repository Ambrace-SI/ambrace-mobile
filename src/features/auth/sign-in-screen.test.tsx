import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";

import SignInScreen from "@/app/(auth)/index";
import ResetPasswordScreen from "@/app/(auth)/reset-password";
import SignUpScreen from "@/app/(auth)/sign-up";
import { useAuthAction } from "@/lib/auth/auth-action";
import { useAuthStore } from "@/lib/auth/session";
import { ThemeProvider } from "@/theme/theme";

/**
 * Sign-in and sign-up, used the way a student uses them: taps, and the
 * keyboard's "Go" key, which no disabled button can stop. Google's sheet and
 * the sign-in library are stand-ins.
 */
jest.mock("expo-router", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    Link: Text,
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
    useLocalSearchParams: () => ({}),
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

const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
const mockResetPassword = jest.fn();
const mockConfirmResetPassword = jest.fn();
jest.mock("aws-amplify/auth", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
  signUp: (...args: unknown[]) => mockSignUp(...args),
  resetPassword: (...args: unknown[]) => mockResetPassword(...args),
  confirmResetPassword: (...args: unknown[]) =>
    mockConfirmResetPassword(...args),
  autoSignIn: jest.fn(),
  confirmSignUp: jest.fn(),
  resendSignUpCode: jest.fn(),
}));
jest.mock("aws-amplify/utils", () => ({ Hub: { listen: jest.fn() } }));
const mockRemoveStoredSession = jest.fn();
jest.mock("@/lib/auth/client", () => ({
  configureAuth: jest.fn(),
  getAccessToken: jest.fn(),
  removeStoredSession: () => mockRemoveStoredSession(),
}));
const mockContinueWithGoogle = jest.fn();
jest.mock("@/lib/auth/google", () => ({
  continueWithGoogle: (...args: unknown[]) => mockContinueWithGoogle(...args),
}));
jest.mock("@/lib/auth/google-native", () => ({
  canUseGoogleSheet: () => true,
  forgetGoogleAccount: jest.fn(),
}));
jest.mock("@/lib/analytics/events", () => ({ track: jest.fn() }));
jest.mock("@/lib/analytics/identity", () => ({ forgetStudent: jest.fn() }));

type GoogleOutcome = { status: string; message?: string };

/** Google's sheet, left open until the test closes it. */
function openSheet() {
  let close: (outcome: GoogleOutcome) => void = () => undefined;
  mockContinueWithGoogle.mockReturnValue(
    new Promise<GoogleOutcome>((resolve) => {
      close = resolve;
    }),
  );
  return (outcome: GoogleOutcome) => act(async () => close(outcome));
}

async function show(Screen: () => React.JSX.Element) {
  await render(
    <ThemeProvider>
      <Screen />
    </ThemeProvider>,
  );
}

async function typeEmailAndPassword(password: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByLabelText("Email"), "asha@example.com");
    fireEvent.changeText(screen.getByLabelText("Password"), password);
  });
}

const pressGo = () =>
  act(async () => {
    fireEvent(screen.getByLabelText("Password"), "submitEditing");
  });
const tapGoogle = () =>
  act(async () => {
    fireEvent.press(screen.getByText("Continue with Google"));
  });

let announce: jest.SpyInstance;

beforeEach(() => {
  for (const mock of [mockSignIn, mockSignUp, mockContinueWithGoogle])
    mock.mockReset();
  mockResetPassword.mockReset().mockResolvedValue({});
  mockConfirmResetPassword.mockReset().mockResolvedValue(undefined);
  mockRemoveStoredSession.mockReset().mockResolvedValue(undefined);
  useAuthAction.setState({ running: null });
  useAuthStore.getState().setStatus("signedOut");
  announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => undefined);
});
afterEach(() => announce.mockRestore());

describe("signing in", () => {
  test("the keyboard's Go key does not start a password sign-in while Google's sheet is open", async () => {
    const closeSheet = openSheet();
    await show(SignInScreen);
    await typeEmailAndPassword("Secret123");

    await tapGoogle();
    await pressGo();
    await pressGo();

    expect(mockSignIn).not.toHaveBeenCalled();
    await closeSheet({ status: "canceled" });
  });

  test("tapping Google twice opens one sheet", async () => {
    const closeSheet = openSheet();
    await show(SignInScreen);

    await tapGoogle();
    await tapGoogle();

    expect(mockContinueWithGoogle).toHaveBeenCalledTimes(1);
    await closeSheet({ status: "canceled" });
  });

  test("Google cannot be started while a password sign-in is running", async () => {
    mockSignIn.mockReturnValue(new Promise(() => undefined));
    await show(SignInScreen);
    await typeEmailAndPassword("Secret123");

    await pressGo();
    await tapGoogle();

    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(mockContinueWithGoogle).not.toHaveBeenCalled();
  });

  test("after Google fails, its message is shown and a password sign-in works", async () => {
    const closeSheet = openSheet();
    mockSignIn.mockResolvedValue({ isSignedIn: true, nextStep: {} });
    await show(SignInScreen);
    await typeEmailAndPassword("Secret123");

    await tapGoogle();
    await closeSheet({ status: "failed", message: "Google didn't finish." });
    expect(screen.getByText("Google didn't finish.")).toBeTruthy();
    expect(useAuthAction.getState().running).toBeNull();

    await pressGo();

    expect(mockSignIn).toHaveBeenCalledWith({
      username: "asha@example.com",
      password: "Secret123",
    });
    expect(useAuthStore.getState().status).toBe("signedIn");
  });

  test("a password sign-in first removes whoever was signed in on this phone", async () => {
    mockSignIn.mockResolvedValue({ isSignedIn: true, nextStep: {} });
    await show(SignInScreen);
    await typeEmailAndPassword("Secret123");

    await pressGo();

    expect(mockRemoveStoredSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockSignIn.mock.invocationCallOrder[0],
    );
  });

  test("if the last student's tokens cannot be removed, the new one is not let into their session", async () => {
    mockRemoveStoredSession.mockRejectedValue(new Error("keystore"));
    await show(SignInScreen);
    await typeEmailAndPassword("Secret123");

    await pressGo();

    expect(mockSignIn).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("signedOut");
    expect(useAuthAction.getState().running).toBeNull();
  });

  test("leaving the screen while Google's sheet is open breaks nothing", async () => {
    const closeSheet = openSheet();
    await show(SignInScreen);
    await tapGoogle();

    await screen.unmount();
    await closeSheet({ status: "failed", message: "Google didn't finish." });

    expect(useAuthAction.getState().running).toBeNull();
  });
});

describe("signing up", () => {
  test("the keyboard's Go key does not create an account while Google's sheet is open", async () => {
    const closeSheet = openSheet();
    await show(SignUpScreen);
    await typeEmailAndPassword("Secret123x");

    await tapGoogle();
    await pressGo();

    expect(mockSignUp).not.toHaveBeenCalled();
    await closeSheet({ status: "canceled" });
  });

  test("Google's sheet opened on the sign-in screen also holds back sign-up", async () => {
    useAuthAction.setState({ running: "google" });
    await show(SignUpScreen);
    await typeEmailAndPassword("Secret123x");

    await pressGo();

    expect(mockSignUp).not.toHaveBeenCalled();
  });
});

describe("choosing a new password", () => {
  /** The screen with the emailed code and a new password typed in. */
  async function readyToSave() {
    await show(ResetPasswordScreen);
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText("Email"), "asha@example.com");
    });
    await act(async () => {
      fireEvent.press(screen.getByText("Send the code"));
    });
    await act(async () => {
      fireEvent.changeText(
        screen.getByLabelText("Code from your email"),
        "123456",
      );
      fireEvent.changeText(screen.getByLabelText("New password"), "Secret123x");
    });
  }
  const tapSave = () =>
    act(async () => {
      fireEvent.press(screen.getByText("Save and sign in"));
    });

  test("signs in with it, after removing whoever was signed in on this phone", async () => {
    mockSignIn.mockResolvedValue({ isSignedIn: true, nextStep: {} });
    await readyToSave();

    await tapSave();

    expect(mockConfirmResetPassword).toHaveBeenCalledTimes(1);
    expect(mockRemoveStoredSession.mock.invocationCallOrder[0]).toBeLessThan(
      mockSignIn.mock.invocationCallOrder[0],
    );
    expect(useAuthStore.getState().status).toBe("signedIn");
    expect(useAuthAction.getState().running).toBeNull();
  });

  test("does nothing while a Google sign-in is running", async () => {
    await readyToSave();
    useAuthAction.setState({ running: "google" });

    await tapSave();

    expect(mockConfirmResetPassword).not.toHaveBeenCalled();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  test("holds back Google while it is saving", async () => {
    mockConfirmResetPassword.mockReturnValue(new Promise(() => undefined));
    await readyToSave();

    await tapSave();

    expect(useAuthAction.getState().running).toBe("password");
  });
});

describe("the privacy policy", () => {
  it.each([
    ["sign in", SignInScreen],
    ["sign up", SignUpScreen],
    ["a new password", ResetPasswordScreen],
  ])("opens from %s, before any account exists", async (_name, Screen) => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await show(Screen);

    await act(async () => {
      fireEvent.press(screen.getByRole("link", { name: "Privacy policy" }));
    });

    expect(openURL).toHaveBeenCalledWith("https://ambrace.in/privacy");
    openURL.mockRestore();
  });
});
