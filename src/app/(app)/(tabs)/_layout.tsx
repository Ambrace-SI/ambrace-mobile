import { BlurTargetView } from "expo-blur";
import { Tabs } from "expo-router/js-tabs";
import { type ComponentRef, useRef } from "react";
import { StyleSheet, View } from "react-native";

import { FloatingTabBar } from "@/components/app/tab-bar";
import { usePendingAssigned } from "@/lib/groups/use-groups";
import { useTheme } from "@/theme/theme";

/**
 * The three places a student goes, one tap away at the bottom of the screen:
 * start a viva, past vivas, and groups.
 *
 * The bar is drawn outside the navigator, over the screens, so that the
 * screens can be the thing it blurs.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const waiting = usePendingAssigned().length;
  const screens = useRef<ComponentRef<typeof View>>(null);

  return (
    <View style={styles.flex}>
      <BlurTargetView ref={screens} style={styles.flex}>
        <Tabs
          tabBar={() => null}
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: colors.background },
          }}
        >
          <Tabs.Screen name="index" options={{ title: "Home" }} />
          <Tabs.Screen name="history" options={{ title: "Your vivas" }} />
          <Tabs.Screen name="groups" options={{ title: "Groups" }} />
        </Tabs>
      </BlurTargetView>
      <FloatingTabBar blurTarget={screens} waiting={waiting} />
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
