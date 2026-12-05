import { Feather } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import type { ColorValue } from "react-native";

import { usePendingAssigned } from "@/lib/groups/use-groups";
import { useTheme } from "@/theme/theme";
import { fonts } from "@/theme/tokens";

type IconName = React.ComponentProps<typeof Feather>["name"];

function icon(name: IconName) {
  return function TabIcon({
    color,
    size,
  }: {
    color: ColorValue;
    size: number;
  }) {
    return <Feather name={name} color={color as string} size={size} />;
  };
}

/**
 * The four places a student goes, always one tap away at the bottom of the
 * screen: start a viva, past vivas, groups, and their own settings.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const waiting = usePendingAssigned().length;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.foreground,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontFamily: fonts.bodyMedium, fontSize: 12 },
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: icon("home"),
          tabBarBadge: waiting > 0 ? waiting : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.ember,
            color: colors.emberForeground,
          },
        }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: "Your vivas", tabBarIcon: icon("clock") }}
      />
      <Tabs.Screen
        name="groups"
        options={{ title: "Groups", tabBarIcon: icon("users") }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: "Settings", tabBarIcon: icon("settings") }}
      />
    </Tabs>
  );
}
