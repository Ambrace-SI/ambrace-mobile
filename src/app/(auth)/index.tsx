import { signIn } from "aws-amplify/auth";
import { Link, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { AuthScreen } from "@/components/auth/auth-screen";
import { GoogleButton, OrDivider } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import {
  PasswordField,
  TextField,
  type TextFieldRef,
} from "@/components/ui/fields";
import { Text } from "@/components/ui/text";
import { track } from "@/lib/analytics/events";
import { configureAuth } from "@/lib/auth/client";
import { authErrorName, describeAuthError } from "@/lib/auth/errors";
import { continueWithGoogle } from "@/lib/auth/google";
import { useSignInNotice, type SignInNotice } from "@/lib/auth/notice";
import { looksLikeEmail } from "@/lib/auth/password";
import { useAuthStore } from "@/lib/auth/session";

type Errors = { email?: string; password?: string; form?: string };

const NOTICES: Record<SignInNotice, string> = {
  "account-deleted": "Your account was deleted.",
  "session-ended":
    "Your session ended before your account could be deleted. Sign in again, then delete it from Profile.",
  "google-interrupted":
    "Google sign-in was interrupted. Tap Continue with Google to try again.",
};

export default function SignInScreen() {
  const router = useRouter();
  const passwordRef = useRef<TextFieldRef>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  // Shown once, then forgotten: one waiting when the screen opens, or one
  // that arrives while it is open (a Google sign-in that could not finish).
  const [notice, setNotice] = useState<SignInNotice | null>(
    () => useSignInNotice.getState().notice,
  );
  useEffect(() => {
    const announce = (next: SignInNotice) =>
      AccessibilityInfo.announceForAccessibility(NOTICES[next]);
    const waiting = useSignInNotice.getState().notice;
    if (waiting) {
      useSignInNotice.getState().setNotice(null);
      announce(waiting);
    }
    return useSignInNotice.subscribe(({ notice: next }) => {
      if (!next) return;
      useSignInNotice.getState().setNotice(null);
      setNotice(next);
      announce(next);
    });
  }, []);

  const confirmEmail = () =>
    router.push({
      pathname: "/sign-up",
      params: { step: "confirm", email: email.trim() },
    });

  const google = async () => {
    setErrors({});
    setNotice(null);
    setGooglePending(true);
    const outcome = await continueWithGoogle("sign_in");
    // Signed in: this screen is about to be replaced, so leave it as it is.
    if (outcome.status === "signed-in") return;
    setGooglePending(false);
    if (outcome.status === "failed") setErrors({ form: outcome.message });
  };

  const submit = async () => {
    const next: Errors = {};
    if (!looksLikeEmail(email))
      next.email = "Enter your email address, like name@example.com.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (next.email || next.password) return;

    setPending(true);
    try {
      configureAuth();
      const result = await signIn({ username: email.trim(), password });
      if (result.isSignedIn) {
        track("signed_in", { method: "password" });
        useAuthStore.getState().setStatus("signedIn");
      } else if (result.nextStep.signInStep === "CONFIRM_SIGN_UP") {
        confirmEmail();
      } else {
        setErrors({
          form: "We couldn't finish signing you in. Please try again.",
        });
      }
    } catch (error) {
      const problem = describeAuthError(error);
      if (problem.action === "already-signed-in") {
        useAuthStore.getState().setStatus("signedIn");
      } else if (problem.action === "confirm-email") {
        confirmEmail();
      } else {
        track("sign_in_failed", {
          method: "password",
          reason: authErrorName(error),
        });
        setErrors({ form: problem.message });
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthScreen
      title="Welcome back"
      description="Sign in to carry on practising."
      footer={
        <>
          <Button
            label="Sign in"
            busyLabel="Signing in…"
            busy={pending}
            disabled={googlePending}
            onPress={submit}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}
          >
            <Text variant="small" tone="muted">
              New to Ambrace?
            </Text>
            <Link href="/sign-up" accessibilityRole="link">
              <Text variant="small" style={{ textDecorationLine: "underline" }}>
                Create an account
              </Text>
            </Link>
          </View>
        </>
      }
    >
      {notice && !errors.form ? <Notice>{NOTICES[notice]}</Notice> : null}
      {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
      <GoogleButton
        onPress={google}
        pending={googlePending}
        disabled={pending}
      />
      <OrDivider />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
      />
      <PasswordField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Link href="/reset-password" accessibilityRole="link">
        <Text variant="small" style={{ textDecorationLine: "underline" }}>
          Forgot your password?
        </Text>
      </Link>
    </AuthScreen>
  );
}
