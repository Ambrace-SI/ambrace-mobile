import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, BackHandler, StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Screen, TopBar } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { deleteAccount } from "@/lib/account/delete-account";
import {
  AccountDeletionFailed,
  DELETION_PROBLEM_MESSAGES as PROBLEMS,
  type DeletionProblem,
} from "@/lib/account/deletion-problems";
import { fonts, spacing } from "@/theme/tokens";

/** What the student types to confirm. Read the same way on the web app. */
const CONFIRM_WORD = "DELETE";

const WHAT_GOES = [
  "your profile",
  "your vivas and their reports",
  "your place in any groups you joined",
  "the copies of your reports your teachers can see",
];

/**
 * Deleting the account, for good. A whole screen rather than a sheet: the
 * words, a field and the keyboard must fit at the largest text size.
 *
 * Typing DELETE is the one confirm step. It works the same with TalkBack, a
 * keyboard or switch access, has no timer (a press-and-hold needs a held
 * double-tap under TalkBack, which few people find), and is a real pause for
 * a child who taps without reading.
 */
export function DeleteAccountScreen() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const [problem, setProblem] = useState<DeletionProblem | null>(null);
  const [pending, setPending] = useState(false);

  // While it runs, Back does nothing: the request cannot be called back, and
  // leaving would only hide how it ended.
  useEffect(() => {
    if (!pending) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );
    return () => subscription.remove();
  }, [pending]);

  const leave = () => {
    if (pending) return;
    if (router.canGoBack()) router.back();
    else router.replace("/profile");
  };

  const submit = async () => {
    if (pending) return;
    if (typed.trim().toUpperCase() !== CONFIRM_WORD) {
      setTypedError(`Type ${CONFIRM_WORD} to confirm.`);
      return;
    }
    setTypedError(null);
    setProblem(null);
    setPending(true);
    AccessibilityInfo.announceForAccessibility("Deleting your account");
    try {
      await deleteAccount();
      // Signing out has already swapped this screen for sign-in.
    } catch (error) {
      const found =
        error instanceof AccountDeletionFailed ? error.problem : "server";
      setProblem(found);
      setPending(false);
      AccessibilityInfo.announceForAccessibility(PROBLEMS[found]);
    }
  };

  return (
    <Screen
      ground
      bar={<TopBar title="Delete account" onBack={leave} />}
      footer={
        <View style={styles.actions}>
          <Button
            variant="danger"
            label={problem ? "Try again" : "Delete my account"}
            busyLabel="Deleting your account…"
            busy={pending}
            onPress={() => void submit()}
          />
          <Button
            variant="ghost"
            label="Keep my account"
            disabled={pending}
            onPress={leave}
          />
        </View>
      }
    >
      <Text variant="title" accessibilityRole="header">
        Delete your account?
      </Text>
      {problem ? <Notice tone="danger">{PROBLEMS[problem]}</Notice> : null}
      <View style={styles.summary}>
        <Text>This deletes your Ambrace account and everything in it:</Text>
        <View accessibilityRole="list" style={styles.list}>
          {WHAT_GOES.map((item) => (
            // The bullet sits in its own column, so a long item wraps under
            // its words, not under the bullet. Read as one item.
            <View
              key={item}
              accessible
              accessibilityLabel={item}
              style={styles.item}
            >
              <Text aria-hidden>{"•"}</Text>
              <Text style={styles.itemText}>{item}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.strong}>This can&apos;t be undone.</Text>
        <Text tone="muted">
          If you sign in with Google again later, you&apos;ll start a new
          account from the beginning.
        </Text>
      </View>
      <TextField
        label={`Type ${CONFIRM_WORD} to confirm`}
        value={typed}
        onChangeText={setTyped}
        error={typedError}
        editable={!pending}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: spacing.sm },
  list: { gap: spacing.xs, paddingLeft: spacing.sm },
  item: { flexDirection: "row", gap: spacing.sm },
  itemText: { flex: 1 },
  strong: { fontFamily: fonts.bodySemiBold },
  actions: { gap: spacing.sm },
});
