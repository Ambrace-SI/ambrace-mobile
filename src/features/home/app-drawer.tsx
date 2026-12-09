import { type Href, useRouter } from "expo-router";
import {
  type ComponentRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  BackHandler,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Drawer } from "react-native-drawer-layout";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconKey } from "@/components/ui/icon-key";
import { Text } from "@/components/ui/text";
import { VivasSection } from "@/features/history/vivas-section";
import {
  JOIN_PATH,
  PROFILE_PATH,
  reportPath,
  studentGroupPath,
} from "@/lib/auth/routes";
import { useAssigned, useJoinedGroups } from "@/lib/groups/use-groups";
import { useHistory } from "@/lib/hooks/use-history";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";
import type { StudentAssignment } from "@/types/assignments";
import type { Profile } from "@/types/profile";

import {
  GroupsSection,
  MenuActions,
  ProfileFoot,
  TeacherSection,
} from "./drawer-sections";

/** The menu covers most of the screen, but never grows past a comfortable column. */
const WIDTH_SHARE = 0.86;
const MAX_WIDTH = 340;

type Focusable = RefObject<ComponentRef<typeof View> | null>;

function focusForScreenReader(target: Focusable) {
  if (target.current)
    AccessibilityInfo.sendAccessibilityEvent(target.current, "focus");
}

/**
 * The menu that slides over Home from the left: a fresh start, joining a
 * group, then three lists that fold away (what a teacher set, the student's
 * groups, everything they have done), and their profile.
 *
 * It opens with the menu key or a swipe to the right from anywhere on Home,
 * and closes with a swipe back, a tap outside, or the phone's Back.
 */
export function AppDrawer({
  open,
  onOpen,
  onClose,
  swipeEnabled,
  menuKey,
  profile,
  pending,
  onNew,
  onTeacherViva,
  children,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** Off while a sheet or menu is open over Home. */
  swipeEnabled: boolean;
  /** Where a screen reader returns to when the menu closes. */
  menuKey: Focusable;
  profile: Profile;
  pending: StudentAssignment[];
  /** "New" was pressed: Home goes back to nothing chosen. */
  onNew: () => void;
  onTeacherViva: (assignment: StudentAssignment) => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const title = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [open, onClose]);

  return (
    <Drawer
      open={open}
      onOpen={onOpen}
      onClose={onClose}
      drawerType="front"
      // The whole screen, not just the edge: on Android the left edge
      // belongs to the system Back gesture.
      swipeEdgeWidth={width}
      swipeEnabled={swipeEnabled}
      overlayStyle={{ backgroundColor: colors.scrim }}
      overlayAccessibilityLabel="Close menu"
      onTransitionEnd={(closing) =>
        focusForScreenReader(closing ? menuKey : title)
      }
      drawerStyle={[
        styles.drawer,
        {
          width: Math.min(width * WIDTH_SHARE, MAX_WIDTH),
          backgroundColor: colors.ground,
        },
      ]}
      renderDrawerContent={() => (
        <DrawerContent
          titleRef={title}
          profile={profile}
          pending={pending}
          onClose={onClose}
          onNew={onNew}
          onTeacherViva={onTeacherViva}
        />
      )}
    >
      {children}
    </Drawer>
  );
}

function DrawerContent({
  titleRef,
  profile,
  pending,
  onClose,
  onNew,
  onTeacherViva,
}: {
  titleRef: Focusable;
  profile: Profile;
  pending: StudentAssignment[];
  onClose: () => void;
  onNew: () => void;
  onTeacherViva: (assignment: StudentAssignment) => void;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const groups = useJoinedGroups();
  const assigned = useAssigned();
  const history = useHistory();
  const [pulled, setPulled] = useState(false);

  // The menu closes first, so Back from the next screen lands on a clean Home.
  const go = (path: string) => {
    onClose();
    router.push(path as Href);
  };

  const refresh = () => {
    setPulled(true);
    void Promise.all([
      groups.refetch(),
      assigned.refetch(),
      history.refetch(),
    ]).finally(() => setPulled(false));
  };

  return (
    <View
      style={[
        styles.content,
        {
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + 14,
        },
      ]}
    >
      <View style={styles.top}>
        <View ref={titleRef} accessible accessibilityRole="header">
          <Text style={styles.menuTitle}>Menu</Text>
        </View>
        <IconKey
          icon="close"
          size={48}
          accessibilityLabel="Close menu"
          onPress={onClose}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.sections}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            tintColor={colors.foreground}
            onRefresh={refresh}
          />
        }
      >
        <MenuActions
          onNew={() => {
            onNew();
            onClose();
          }}
          onJoin={() => go(JOIN_PATH)}
        />
        <TeacherSection
          pending={pending}
          onPick={(assignment) => {
            onTeacherViva(assignment);
            onClose();
          }}
        />
        <GroupsSection onOpenGroup={(id) => go(studentGroupPath(id))} />
        <VivasSection onOpenReport={(id) => go(reportPath(id))} />
      </ScrollView>

      <ProfileFoot profile={profile} onOpenProfile={() => go(PROFILE_PATH)} />
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: {
    borderTopRightRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: "hidden",
  },
  content: { flex: 1, paddingHorizontal: spacing.md, gap: spacing.md },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: spacing.xs,
  },
  menuTitle: { fontFamily: fonts.headingLight, fontSize: 22, lineHeight: 28 },
  // The keys' shadows need room inside the scroller's own edges.
  scroll: { flex: 1, margin: -spacing.sm },
  sections: { padding: spacing.sm, gap: spacing.md },
});
