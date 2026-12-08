import "@/lib/platform/polyfills";

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import {
  Sora_300Light,
  Sora_400Regular,
  Sora_600SemiBold,
} from "@expo-google-fonts/sora";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastHost } from "@/components/ui/feedback";
import { setTokenGetter, setUnauthorizedHandler } from "@/lib/api/axios";
import { isWorthRetrying } from "@/lib/api/errors";
import { getAccessToken } from "@/lib/auth/client";
import { useAuthStore, watchAuthSession } from "@/lib/auth/session";
import { readAppVariant } from "@/lib/config/env";
import { ME_KEY } from "@/lib/hooks/use-me";
import { ThemeProvider, useTheme } from "@/theme/theme";

// The splash stays until fonts are loaded and the stored session is read,
// so the first thing a student sees is the right screen, not a flash of another.
void SplashScreen.preventAutoHideAsync();

const SHOW_GALLERY = readAppVariant() === "dev";

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // Retry only when asking again could help: no answer, or a server fault.
        retry: (failureCount, error) =>
          isWorthRetrying(error) && failureCount < 2,
      },
    },
  });
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Sora_300Light,
    Sora_400Regular,
    Sora_600SemiBold,
  });
  const status = useAuthStore((state) => state.status);

  useEffect(() => {
    setTokenGetter(getAccessToken);
    // One refused request never signs anyone out. The profile is asked for
    // again, and only if that is refused too does the session gate sign out.
    setUnauthorizedHandler((path) => {
      if (path === "/api/v1/me") return;
      void queryClient.invalidateQueries({ queryKey: ME_KEY });
    });
    watchAuthSession();
    return () => setUnauthorizedHandler(null);
  }, [queryClient]);

  // The next student on this phone must never see the last one's data.
  useEffect(() => {
    if (status === "signedOut") queryClient.clear();
  }, [status, queryClient]);

  // A font that fails to load falls back to the system font; the app still opens.
  const ready = (fontsLoaded || fontError !== null) && status !== "checking";
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RootStack signedIn={status === "signedIn"} />
          <ToastHost />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootStack({ signedIn }: { signedIn: boolean }) {
  const { colors, scheme } = useTheme();
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        {/* The UI v2 gallery: in the test app only, never in the store app. */}
        <Stack.Protected guard={SHOW_GALLERY}>
          <Stack.Screen name="gallery" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
