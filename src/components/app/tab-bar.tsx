import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { type Href, usePathname, useRouter } from "expo-router";
import { type ComponentRef, type RefObject, useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";

const BAR_HEIGHT = 68;
const BAR_LIFT = 12;
/** Android draws a real blur cheaply from version 12; older phones get a near-solid bar. */
const CAN_BLUR = Platform.OS === "android" && Number(Platform.Version) >= 31;

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const TABS: readonly {
  path: string;
  label: string;
  icon: IconName;
  iconCurrent: IconName;
}[] = [
  { path: "/", label: "Home", icon: "home-outline", iconCurrent: "home" },
  {
    path: "/history",
    label: "Your vivas",
    icon: "time-outline",
    iconCurrent: "time",
  },
  {
    path: "/groups",
    label: "Groups",
    icon: "people-outline",
    iconCurrent: "people",
  },
];

/** Room a tab screen leaves at the bottom so its last row clears the bar. */
export function useTabBarSpace(): number {
  return useSafeAreaInsets().bottom + BAR_LIFT + BAR_HEIGHT + spacing.md;
}

/**
 * The three places a student goes, floating over the page. It is the one
 * see-through surface in the app: content scrolls under it, so it blurs what
 * passes behind instead of hiding it.
 */
export function FloatingTabBar({
  blurTarget,
  waiting,
}: {
  /** The view holding the tab screens, which is what gets blurred. */
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  /** Vivas a teacher has set and the student has not done. */
  waiting: number;
}) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const [typing, setTyping] = useState(false);

  // The keyboard takes the space the bar floats in.
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () =>
      setTyping(true),
    );
    const hidden = Keyboard.addListener("keyboardDidHide", () =>
      setTyping(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  if (typing) return null;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          bottom: insets.bottom + BAR_LIFT,
          borderColor: colors.rule,
          backgroundColor: CAN_BLUR ? "transparent" : colors.barSolid,
        },
      ]}
    >
      {CAN_BLUR ? (
        <BlurView
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={40}
          tint={scheme}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.bar }]}
        />
      ) : null}
      {TABS.map((tab) => {
        const current = pathname === tab.path;
        const badge = tab.path === "/" && waiting > 0 ? waiting : null;
        return (
          <Pressable
            key={tab.path}
            accessibilityRole="tab"
            accessibilityState={{ selected: current }}
            accessibilityLabel={
              badge ? `${tab.label}, ${badge} waiting` : tab.label
            }
            onPress={() => router.navigate(tab.path as Href)}
            style={styles.tab}
          >
            <View
              // Drawn afresh when the tab changes: Android loses the rounded
              // corners of a fill added to a view that is already on screen.
              key={current ? "current" : "other"}
              style={[styles.pill, current && { backgroundColor: colors.pill }]}
            >
              <Ionicons
                name={current ? tab.iconCurrent : tab.icon}
                size={22}
                color={current ? colors.foreground : colors.mutedForeground}
              />
              {badge ? (
                <View style={[styles.badge, { backgroundColor: colors.ember }]}>
                  <Text
                    style={[
                      styles.badgeText,
                      { color: colors.emberForeground },
                    ]}
                  >
                    {badge > 9 ? "9+" : badge}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: current ? colors.foreground : colors.mutedForeground,
                  fontFamily: current ? fonts.bodySemiBold : fonts.bodyMedium,
                },
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: spacing.md + 4,
    right: spacing.md + 4,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
  },
  tab: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  pill: {
    width: 56,
    height: 30,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 12, lineHeight: 16 },
  badge: {
    position: "absolute",
    top: -2,
    right: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: fonts.bodySemiBold, fontSize: 11, lineHeight: 14 },
});
