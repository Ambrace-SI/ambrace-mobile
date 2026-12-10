import {
  autoSignIn,
  confirmSignUp,
  resendSignUpCode,
  signUp,
} from "aws-amplify/auth";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";

import { AuthScreen } from "@/components/auth/auth-screen";
import { GoogleButton, OrDivider } from "@/components/auth/google-button";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import {
  CODE_LENGTH,
  CodeField,
  PasswordField,
  TextField,
  type TextFieldRef,
} from "@/components/ui/fields";
import { Text } from "@/components/ui/text";
import { track } from "@/lib/analytics/events";
import { runAuthAction, useAuthAction } from "@/lib/auth/auth-action";
import { configureAuth } from "@/lib/auth/client";
import { describeAuthError } from "@/lib/auth/errors";
import { continueWithGoogle } from "@/lib/auth/google";
import { canUseGoogleSheet } from "@/lib/auth/google-native";
import { isPasswordAcceptable, looksLikeEmail } from "@/lib/auth/password";
import { useAuthStore } from "@/lib/auth/session";
import { useCooldown } from "@/lib/hooks/use-cooldown";

const RESEND_COOLDOWN_SECONDS = 30;

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ step?: string; email?: string }>();
  const passwordRef = useRef<TextFieldRef>(null);

  const [step, setStep] = useState<"details" | "confirm">(
    params.step === "confirm" && params.email ? "confirm" : "details",
  );
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    code?: string;
    form?: string;
  }>({});
  const [info, setInfo] = useState<string | null>(null);
  const running = useAuthAction((state) => state.running);
  const pending = running === "password";
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS);

  const google = () =>
    runAuthAction("google", async () => {
      setErrors({});
      const outcome = await continueWithGoogle("sign_up");
      if (outcome.status === "failed") setErrors({ form: outcome.message });
    });

  const createAccount = () =>
    runAuthAction("password", async () => {
      const next: typeof errors = {};
      if (!looksLikeEmail(email))
        next.email = "Enter your email address, like name@example.com.";
      if (!isPasswordAcceptable(password))
        next.password = "Your password doesn't meet all the rules below yet.";
      setErrors(next);
      if (next.email || next.password) return;

      try {
        configureAuth();
        const username = email.trim();
        await signUp({
          username,
          password,
          options: { userAttributes: { email: username }, autoSignIn: true },
        });
        track("account_created", { method: "password" });
        cooldown.start();
        setStep("confirm");
      } catch (error) {
        const problem = describeAuthError(error);
        if (problem.action === "confirm-email") setStep("confirm");
        else setErrors({ form: problem.message });
      }
    });

  const confirm = (entered: string) =>
    runAuthAction("password", async () => {
      if (entered.length !== CODE_LENGTH) {
        setErrors({ code: "Enter all 6 digits of the code." });
        return;
      }
      setInfo(null);
      try {
        configureAuth();
        await confirmSignUp({
          username: email.trim(),
          confirmationCode: entered,
        });
        track("email_confirmed");
        try {
          const result = await autoSignIn();
          if (result.isSignedIn) {
            track("signed_in", { method: "password" });
            useAuthStore.getState().setStatus("signedIn");
            return;
          }
        } catch {
          // Confirmed but not signed in (the app was reopened in between).
        }
        router.replace("/");
      } catch (error) {
        setCode("");
        setErrors({ code: describeAuthError(error).message });
      }
    });

  const resend = async () => {
    setErrors({});
    try {
      configureAuth();
      await resendSignUpCode({ username: email.trim() });
      cooldown.start();
      setInfo("We've sent a new code.");
    } catch (error) {
      setErrors({ form: describeAuthError(error).message });
    }
  };

  if (step === "confirm") {
    return (
      <AuthScreen
        title="Check your email"
        description={`We sent a 6-digit code to ${email.trim()}. It can take a minute to arrive.`}
        footer={
          <>
            <Button
              label="Confirm email"
              busyLabel="Checking…"
              busy={pending}
              onPress={() => confirm(code)}
            />
            <Button
              variant="ghost"
              label={
                cooldown.active
                  ? `Send again in ${cooldown.secondsLeft}s`
                  : "Send a new code"
              }
              disabled={cooldown.active || pending}
              onPress={resend}
            />
          </>
        }
      >
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        {info ? <Notice>{info}</Notice> : null}
        <CodeField
          label="Confirmation code"
          value={code}
          autoFocus
          error={errors.code}
          onChangeCode={(next) => {
            setCode(next);
            // A complete code needs no extra tap.
            if (next.length === CODE_LENGTH && !pending) void confirm(next);
          }}
        />
        <Button
          variant="ghost"
          compact
          label="Use a different email"
          onPress={() => {
            setCode("");
            setErrors({});
            setStep("details");
          }}
          style={{ alignSelf: "flex-start" }}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Create your account"
      description="It takes about a minute."
      footer={
        <>
          <Button
            label="Create account"
            busyLabel="Creating your account…"
            busy={pending}
            disabled={running === "google"}
            onPress={createAccount}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}
          >
            <Text variant="small" tone="muted">
              Already have an account?
            </Text>
            <Link href="/" accessibilityRole="link">
              <Text variant="small" style={{ textDecorationLine: "underline" }}>
                Sign in
              </Text>
            </Link>
          </View>
        </>
      }
    >
      {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
      {canUseGoogleSheet() ? (
        <>
          <GoogleButton
            onPress={google}
            pending={running === "google"}
            disabled={pending}
          />
          <OrDivider />
        </>
      ) : null}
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
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={createAccount}
      />
      <PasswordChecklist password={password} />
    </AuthScreen>
  );
}
