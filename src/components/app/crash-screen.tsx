import { type ErrorBoundaryProps, useSegments } from "expo-router";
import { useEffect } from "react";

import { StatePanel } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { track } from "@/lib/analytics/events";
import { captureError } from "@/lib/analytics/posthog";
import { routeName } from "@/lib/analytics/screen";

/**
 * Shown by Expo Router in place of a screen that failed to draw, so a fault
 * in one screen never leaves a student looking at a blank page.
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const screen = routeName(useSegments());
  useEffect(() => {
    // The error itself, with its stack, scrubbed on its way out
    // (AMBRACE-115). The route is passed here because this effect can run
    // before the root layout registers the new screen.
    captureError(error, { handled_by: "screen", screen });
    track("app_crashed", { error_name: error.name });
    // Report once per error, not again if the route changes after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
