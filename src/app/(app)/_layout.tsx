import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { ConsentPrompt } from "@/components/app/consent-prompt";
import { PhoneNumberPrompt } from "@/components/app/phone-number-prompt";
import { MarkLoader } from "@/components/brand/mark-loader";
import { StatePanel } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { deleteAccount } from "@/lib/account/delete-account";
import {
  AccountDeletionFailed,
  DELETION_PROBLEM_MESSAGES,
  type DeletionProblem,
} from "@/lib/account/deletion-problems";
import { identifyStudent } from "@/lib/analytics/identity";
import { isAccountDeletedError, isSignedOutError } from "@/lib/api/errors";
import { leaveAmbrace } from "@/lib/auth/session";
import { useMe } from "@/lib/hooks/use-me";
import { useSignInAccount } from "@/lib/hooks/use-sign-in-account";
import { useLaunch } from "@/lib/launch/launch";
import { useVivaStore } from "@/lib/store/viva-store";
import { useTheme } from "@/theme/theme";
import { spacing } from "@/theme/tokens";
import { owesConsent, type Profile, sideOf } from "@/types/profile";
import { SessionState } from "@/types/viva";

/**
 * Decides what a signed-in person may see:
 * 1. The backend refuses the session: sign out. If it refuses because the
 *    account is marked deleted, finish the deletion first.
 * 2. No profile yet: onboarding, and nothing else.
 * 3. A teacher: a notice that teaching happens on the web.
 * 4. A student: the app.
 */
export default function AppLayout() {
  const { colors } = useTheme();
  const me = useMe();
  const account = useSignInAccount();
  const refused = isSignedOutError(me.error);

  // The launch screen waits for the profile to answer or fail, so the first
  // thing a signed-in student sees is their own screen, not a loader.
  const settleProfile = useLaunch((state) => state.settleProfile);
  const profileSettled = !me.isPending;
  useEffect(() => {
    if (profileSettled) settleProfile();
  }, [profileSettled, settleProfile]);

  // Marked deleted: here (maybe still running), on another device, or here
  // just before the app was closed, possibly stopped part-way.
  const deleted = isAccountDeletedError(me.error);
  const [unfinished, setUnfinished] = useState<DeletionProblem | null>(null);
  const [finishTry, setFinishTry] = useState(0);
  useEffect(() => {
    if (refused && !deleted) void leaveAmbrace({ forced: true });
  }, [refused, deleted]);

  // Only this phone's token can finish the deletion, so it is used for that
  // before it is thrown away: DELETE /me picks up where the server stopped.
  // A deletion already running here is joined, not raced. Success signs out
  // and sign-in says the account was deleted; a failure keeps the session and
  // offers Try again, and the next launch would try again by itself.
  useEffect(() => {
    if (!deleted) return;
    void deleteAccount({ resuming: true }).catch((failure: unknown) =>
      setUnfinished(
        failure instanceof AccountDeletionFailed ? failure.problem : "server",
      ),
    );
  }, [deleted, finishTry]);

  const email = account.isPending ? undefined : (account.data?.email ?? null);
  useEffect(() => {
    if (me.data && email !== undefined) identifyStudent(me.data, email);
  }, [me.data, email]);

  if (deleted && unfinished) {
    return (
      <Screen scroll={false}>
        <StatePanel
          title="We couldn't finish deleting your account"
          body={DELETION_PROBLEM_MESSAGES[unfinished]}
          action={{
            label: "Try again",
            onPress: () => {
              setUnfinished(null);
              setFinishTry((count) => count + 1);
            },
          }}
        />
      </Screen>
    );
  }

  if (me.isPending || refused) return <OneMoment />;

  if (me.isError) {
    return (
      <Screen scroll={false}>
        <StatePanel
          title="We can't reach Ambrace"
          body="Your account is fine. Check your connection and try again."
          action={{
            label: "Try again",
            busyLabel: "Trying…",
            busy: me.isFetching,
            onPress: () => void me.refetch(),
          }}
          secondaryAction={{
            label: "Sign out",
            onPress: () => void leaveAmbrace(),
          }}
        />
      </Screen>
    );
  }

  const onboarded = me.data.onboarding_complete;
  const student =
    onboarded &&
    sideOf(me.data.profile?.account_type ?? "student") === "student";

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          // Forward slides in from the right and Back slides out, so a screen
          // change says which way the student went. Android skips it when
          // the phone is set to remove animations.
          animation: "slide_from_right",
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded && !student}>
          <Stack.Screen name="teacher" />
        </Stack.Protected>
        <Stack.Protected guard={student}>
          <Stack.Screen name="index" />
          {/* A viva is left with its own button, never by a stray swipe. */}
          <Stack.Screen name="viva" options={{ gestureEnabled: false }} />
          <Stack.Screen name="report/[id]" />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="delete-account" />
          <Stack.Screen name="join" options={{ presentation: "modal" }} />
        </Stack.Protected>
      </Stack>
      {student && me.data.profile ? (
        <MissingDetailsGate profile={me.data.profile} />
      ) : null}
    </>
  );
}

/**
 * Asks for a missing phone number, then for missing consent, but never over a
 * live viva, and not until the launch screen has gone (the prompt is a system
 * window and would sit on top of it).
 */
function MissingDetailsGate({ profile }: { profile: Profile }) {
  const launched = useLaunch((state) => state.done);
  const inViva = useVivaStore(
    (state) =>
      state.sessionState === SessionState.STARTING ||
      state.sessionState === SessionState.ACTIVE ||
      state.sessionState === SessionState.CONCLUDING,
  );
  if (inViva || !launched) return null;
  if (!profile.phone_number) return <PhoneNumberPrompt visible />;
  return <ConsentPrompt visible={owesConsent(profile)} />;
}

function OneMoment() {
  return (
    <Screen scroll={false}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.md,
        }}
      >
        <MarkLoader label="One moment" />
        <Text tone="muted">One moment</Text>
      </View>
    </Screen>
  );
}

export { CrashScreen as ErrorBoundary } from "@/components/app/crash-screen";
