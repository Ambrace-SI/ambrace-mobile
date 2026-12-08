import type { ErrorBoundaryProps } from "expo-router";
import { useEffect } from "react";

import { StatePanel } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { track } from "@/lib/analytics/events";

/**
 * Shown by Expo Router in place of a screen that failed to draw, so a fault
 * in one screen never leaves a student looking at a blank page.
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    track("app_crashed", { error_name: error.name });
  }, [error]);

  return (
    <Screen ground scroll={false}>
      <StatePanel
        title="Something went wrong"
        body="This screen could not open. Your vivas and reports are safe."
        action={{ label: "Try again", onPress: () => void retry() }}
      />
    </Screen>
  );
}
