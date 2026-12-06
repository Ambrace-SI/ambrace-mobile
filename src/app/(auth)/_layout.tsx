import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { InkTheme } from "@/theme/theme";
import { darkColors } from "@/theme/tokens";

export default function AuthLayout() {
  return (
    <InkTheme>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          contentStyle: { backgroundColor: darkColors.background },
        }}
      />
    </InkTheme>
  );
}

export { CrashScreen as ErrorBoundary } from "@/components/app/crash-screen";
