import { confirmResetPassword, resetPassword, signIn } from "aws-amplify/auth";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { AuthScreen } from "@/components/auth/auth-screen";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import {
  CODE_LENGTH,
  CodeField,
  PasswordField,
  TextField,
} from "@/components/ui/fields";
import { Text } from "@/components/ui/text";
import { track } from "@/lib/analytics/events";
import { runAuthAction, useAuthAction } from "@/lib/auth/auth-action";
import { configureAuth, removeStoredSession } from "@/lib/auth/client";
import { authErrorName, describeAuthError } from "@/lib/auth/errors";
import { isPasswordAcceptable, looksLikeEmail } from "@/lib/auth/password";
import { useAuthStore } from "@/lib/auth/session";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{
    email?: string;
    code?: string;
    password?: string;
    form?: string;
  }>({});
  const [pending, setPending] = useState(false);
  const saving = useAuthAction((state) => state.running !== null);

  const requestCode = async () => {
    if (!looksLikeEmail(email)) {
      setErrors({ email: "Enter your email address, like name@example.com." });
      return;
    }
    setErrors({});
    setPending(true);
    try {
      configureAuth();
      await resetPassword({ username: email.trim() });
      setStep("confirm");
    } catch (error) {
      // An unknown address moves on too, so this screen cannot be used to
      // find out which emails have accounts.
      if (authErrorName(error) === "UserNotFoundException") setStep("confirm");
      else setErrors({ form: describeAuthError(error).message });
    } finally {
      setPending(false);
    }
  };

  const save = async () => {
    const next: typeof errors = {};
    if (code.length !== CODE_LENGTH)
      next.code = "Enter all 6 digits of the code.";
    if (!isPasswordAcceptable(password))
      next.password = "Your password doesn't meet all the rules below yet.";
    setErrors(next);
    if (next.code || next.password) return;

    // It ends in a sign-in, so it takes its turn with the other ways in.
    await runAuthAction("password", async () => {
      try {
        configureAuth();
        const username = email.trim();
        await confirmResetPassword({
          username,
          confirmationCode: code,
          newPassword: password,
        });
        try {
          await removeStoredSession();
          const result = await signIn({ username, password });
          if (result.isSignedIn) {
            track("signed_in", { method: "password" });
            useAuthStore.getState().setStatus("signedIn");
            return;
          }
        } catch {
          // The password is saved; signing in by hand still works.
        }
        router.replace("/");
      } catch (error) {
        const name = authErrorName(error);
        const message = describeAuthError(error).message;
        if (
          name === "CodeMismatchException" ||
          name === "ExpiredCodeException"
        ) {
          setCode("");
          setErrors({ code: message });
        } else {
          setErrors({ form: message });
        }
      }
    });
  };

  const backToSignIn = (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
      <Text variant="small" tone="muted">
        Remembered it?
      </Text>
      <Link href="/" accessibilityRole="link">
        <Text variant="small" style={{ textDecorationLine: "underline" }}>
          Back to sign in
        </Text>
      </Link>
    </View>
  );

  if (step === "confirm") {
    return (
      <AuthScreen
        title="Choose a new password"
        description={`If there's an account for ${email.trim()}, we've sent it a 6-digit code.`}
        footer={
          <>
            <Button
              label="Save and sign in"
              busyLabel="Saving…"
              busy={saving}
              onPress={save}
            />
            {backToSignIn}
          </>
        }
      >
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <CodeField
          label="Code from your email"
          value={code}
          autoFocus
          error={errors.code}
          onChangeCode={setCode}
        />
        <PasswordField
          label="New password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <PasswordChecklist password={password} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Forgot your password?"
      description="Tell us your email and we'll send a code to reset it."
      footer={
        <>
          <Button
            label="Send the code"
            busyLabel="Sending…"
            busy={pending}
            onPress={requestCode}
          />
          {backToSignIn}
        </>
      }
    >
      {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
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
        returnKeyType="go"
        onSubmitEditing={requestCode}
      />
    </AuthScreen>
  );
}
