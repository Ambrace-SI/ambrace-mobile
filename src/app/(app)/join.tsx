import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Notice, StatePanel, toast } from "@/components/ui/feedback";
import { CODE_LENGTH, TextField } from "@/components/ui/fields";
import { BackLink, Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { track } from "@/lib/analytics/events";
import { httpStatus } from "@/lib/api/errors";
import { describeGroup } from "@/lib/groups/wording";
import {
  ASSIGNED_KEY,
  useInvitePreview,
  useJoinGroup,
} from "@/lib/groups/use-groups";
import { spacing } from "@/theme/tokens";

/** Codes are typed from a board or a message: spaces and dashes are noise. */
function cleanCode(typed: string): string {
  return typed.replace(/[\s-]/g, "").toUpperCase();
}

function describeJoinError(error: unknown): string {
  const status = httpStatus(error);
  if (status === 409) return "This group is full. Ask whoever shared the code.";
  if (status === 404)
    return "This code has just been changed. Ask for the new one.";
  if (status === 429) return "Too many tries. Wait a minute and try again.";
  return "We couldn't join you. Check your connection and try again.";
}

/**
 * Joining a group, in two steps: the code, then an explicit yes. Joining lets
 * the teacher read the student's reports, so it is never automatic.
 */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [code, setCode] = useState<string | null>(() => {
    const given = cleanCode(params.code ?? "");
    return given.length === CODE_LENGTH ? given : null;
  });
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const invite = useInvitePreview(code);
  const join = useJoinGroup();

  // Once per invite: whether the code led anywhere.
  const reported = useRef<string | null>(null);
  const settled = invite.isSuccess || invite.isError;
  const dead = invite.isError && httpStatus(invite.error) === 404;
  useEffect(() => {
    if (!code || !settled || reported.current === code) return;
    if (invite.isError && !dead) return;
    reported.current = code;
    track("group_invite_opened", { found: invite.isSuccess });
  }, [code, settled, dead, invite.isError, invite.isSuccess]);

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/");

  if (!code || dead) {
    const submit = () => {
      const cleaned = cleanCode(typed);
      if (cleaned.length !== CODE_LENGTH) {
        setTypedError("A code has 6 letters and numbers.");
        return;
      }
      setTypedError(null);
      setJoinError(null);
      setCode(cleaned);
    };
    return (
      <Screen footer={<Button label="Continue" onPress={submit} />}>
        <BackLink label="Close" onPress={close} />
        <View style={styles.head}>
          <Text variant="display" accessibilityRole="header">
            Enter your group code
          </Text>
          <Text tone="muted">Your teacher will have shared it with you.</Text>
        </View>
        {dead && !typedError ? (
          <Notice tone="danger">
            That code doesn&apos;t match a group. Check it with whoever shared
            it.
          </Notice>
        ) : null}
        <TextField
          label="Code"
          value={typed}
          onChangeText={(text) => {
            setTyped(text.toUpperCase());
            setTypedError(null);
          }}
          error={typedError}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          maxLength={9}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </Screen>
    );
  }

  if (invite.isPending) {
    return (
      <Screen scroll={false}>
        <BackLink label="Close" onPress={close} />
        <View
          style={styles.waiting}
          accessibilityRole="progressbar"
          accessibilityLabel="Opening the invite"
        >
          <ActivityIndicator />
          <Text tone="muted">One moment</Text>
        </View>
      </Screen>
    );
  }

  if (invite.isError) {
    return (
      <Screen scroll={false}>
        <BackLink label="Close" onPress={close} />
        <StatePanel
          title="We can't open this invite"
          body="Check your connection and try again."
          action={{
            label: "Try again",
            busy: invite.isFetching,
            busyLabel: "Trying…",
            onPress: () => void invite.refetch(),
          }}
        />
      </Screen>
    );
  }

  const preview = invite.data;
  const details = describeGroup(preview);

  if (preview.already_member) {
    return (
      <Screen scroll={false}>
        <BackLink label="Close" onPress={close} />
        <StatePanel
          label={details}
          title={`You're already part of ${preview.group_name}`}
          body={`There's nothing more to do. Vivas ${preview.owner_name} sets for this group will appear on your home page.`}
          action={{ label: "Go to home", onPress: () => router.dismissTo("/") }}
        />
      </Screen>
    );
  }

  const confirm = () => {
    setJoinError(null);
    join.mutate(code, {
      onSuccess: (result) => {
        if (result.already_member)
          toast.info(`You're already part of ${result.name}`);
        else {
          toast.success(`You're in ${result.name}`);
          track("group_joined");
        }
        void queryClient.invalidateQueries({ queryKey: ASSIGNED_KEY });
        router.dismissTo("/");
      },
      onError: (error) => setJoinError(describeJoinError(error)),
    });
  };

  return (
    <Screen
      footer={
        <>
          <Button
            variant="ember"
            label="Join group"
            busyLabel="Joining…"
            busy={join.isPending}
            onPress={confirm}
          />
          <Button variant="ghost" label="Not now" onPress={close} />
        </>
      }
    >
      <BackLink label="Close" onPress={close} />
      <View style={styles.head}>
        <Text variant="label" tone="muted">
          {details}
        </Text>
        <Text variant="display" accessibilityRole="header">
          Join {preview.group_name}
        </Text>
        <Text tone="muted">
          {preview.owner_name} will be able to set vivas for you and read the
          reports of those vivas. They never hear or read what you said, only
          the report.
        </Text>
      </View>
      {joinError ? <Notice tone="danger">{joinError}</Notice> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.sm, marginTop: spacing.md },
  waiting: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
});
