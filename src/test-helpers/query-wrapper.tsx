import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, type ReactNode } from "react";

// React Query tells its hooks about a change from a timer. When React expects
// updates to be inside `act` (the testing library turns that off while it
// waits), the update is wrapped, or React warns on every refetch.
notifyManager.setNotifyFunction((notify) => {
  if (globalThis.IS_REACT_ACT_ENVIRONMENT) act(notify);
  else notify();
});

/** A fresh cache for one test, with retries off so a failure shows at once. */
export function createQueryWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      // Nothing is collected on a timer, so no timer outlives the test.
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}
