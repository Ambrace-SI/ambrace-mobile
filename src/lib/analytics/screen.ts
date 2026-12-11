import { useSegments } from "expo-router";
import { useEffect } from "react";

import { withPostHog } from "./posthog";

/**
 * The route a screen is drawn from, such as `/(app)/report/[id]`. Expo
 * Router gives the route's own segments, so the ids in an address (a viva,
 * a group) never appear.
 */
export function routeName(segments: readonly string[]): string {
  return `/${segments.join("/")}`;
}

/**
 * Keeps `screen` on every event, error reports included (AMBRACE-115), so a
 * crash says where it happened. Registering sends nothing by itself.
 */
export function useScreenTag(): void {
  const route = routeName(useSegments());
  useEffect(() => {
    withPostHog((client) => client.register({ screen: route }));
  }, [route]);
}
