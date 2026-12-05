import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { type BackendHealth, checkBackendHealth } from "@/lib/api/health";
import { ConfigError, getApiBaseUrl, readAppVariant } from "@/lib/config/env";
import { colors, MIN_TOUCH_TARGET, spacing } from "@/theme/tokens";

type Config = { ok: true; apiBaseUrl: string } | { ok: false; message: string };

function readConfig(): Config {
  try {
    return { ok: true, apiBaseUrl: getApiBaseUrl() };
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    return { ok: false, message: error.message };
  }
}

const FAILURE_TEXT: Record<
  Exclude<BackendHealth, { reachable: true }>["reason"],
  string
> = {
  timeout: "The backend did not answer in time.",
  network: "Could not connect. Check the address and the connection.",
  bad_status: "The backend answered with an error.",
  bad_body: "Something answered, but it is not the Ambrace backend.",
};

/**
 * Milestone 1 status screen: proves the app builds, runs and can reach the
 * backend. Replaced by sign-in in milestone 2.
 */
export default function StatusScreen() {
  const [config] = useState(readConfig);
  // null while a check is running. Each press of "Check again" is a new attempt.
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!config.ok) return;
    let cancelled = false;
    void checkBackendHealth(config.apiBaseUrl).then((result) => {
      if (!cancelled) setHealth(result);
    });
    return () => {
      cancelled = true;
    };
  }, [config, attempt]);

  const checking = config.ok && health === null;
  const checkAgain = () => {
    setHealth(null);
    setAttempt((n) => n + 1);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.body}>
        <Text style={styles.wordmark}>ambrace</Text>
        <Text style={styles.caption}>
          {readAppVariant() === "dev" ? "Dev build" : "Store build"}
        </Text>

        <View style={styles.card} accessibilityLiveRegion="polite">
          <StatusBody config={config} health={health} />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={checking || !config.ok}
        onPress={checkAgain}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonLabel}>Check again</Text>
      </Pressable>
    </SafeAreaView>
  );
}

function StatusBody({
  config,
  health,
}: {
  config: Config;
  health: BackendHealth | null;
}) {
  if (!config.ok) {
    return (
      <>
        <Text style={styles.title}>The app is not configured</Text>
        <Text style={styles.detail}>{config.message}</Text>
      </>
    );
  }

  if (health === null) {
    return (
      <View style={styles.row}>
        <ActivityIndicator color={colors.paper} />
        <Text style={styles.title}>Checking the backend</Text>
      </View>
    );
  }

  return (
    <>
      <Text style={styles.title}>
        {health.reachable ? "Backend reachable" : "Backend not reachable"}
      </Text>
      <Text style={styles.detail}>{config.apiBaseUrl}</Text>
      <Text style={styles.detail}>
        {health.reachable
          ? `Database: ${health.database}`
          : `${FAILURE_TEXT[health.reason]}${
              health.status ? ` (HTTP ${health.status})` : ""
            }`}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.ink,
    padding: spacing.lg,
  },
  body: { flex: 1, justifyContent: "center", gap: spacing.sm },
  wordmark: {
    color: colors.paper,
    fontSize: 40,
    fontWeight: "600",
    letterSpacing: -1,
  },
  caption: { color: colors.mutedOnInk, fontSize: 14 },
  card: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderOnInk,
    borderRadius: 12,
    gap: spacing.sm,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { color: colors.paper, fontSize: 18, fontWeight: "600" },
  detail: { color: colors.mutedOnInk, fontSize: 14, lineHeight: 20 },
  button: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.paper,
  },
  pressed: { opacity: 0.8 },
  buttonLabel: { color: colors.ink, fontSize: 16, fontWeight: "600" },
});
