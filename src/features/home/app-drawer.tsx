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

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import type { IconName } from "@/components/ui/icon-paths";
import { OptionKey } from "@/components/ui/option-key";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import {
  HISTORY_PATH,
  JOIN_PATH,
  PROFILE_PATH,
  studentGroupPath,
} from "@/lib/auth/routes";
import { useAssigned, useJoinedGroups } from "@/lib/groups/use-groups";
import { describeGroup } from "@/lib/groups/wording";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";
import type { StudentAssignment } from "@/types/assignments";
import { BOARD_LABELS, type Profile } from "@/types/profile";

import { assignedMeta, firstNameOf } from "./home-view";

/** The menu covers most of the screen, but never grows past a comfortable column. */
const WIDTH_SHARE = 0.86;
const MAX_WIDTH = 340;

type Focusable = RefObject<ComponentRef<typeof View> | null>;

function focusForScreenReader(target: Focusable) {
  if (target.current)
    AccessibilityInfo.sendAccessibilityEvent(target.current, "focus");
}

/**
 * The menu that slides over Home from the left: what a teacher set, the
 * student's groups, their past vivas and their profile.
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
  onTeacherViva,
}: {
  titleRef: Focusable;
  profile: Profile;
  pending: StudentAssignment[];
  onClose: () => void;
  onTeacherViva: (assignment: StudentAssignment) => void;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const groups = useJoinedGroups();
  const assigned = useAssigned();
  const [pulled, setPulled] = useState(false);

  // The menu closes first, so Back from the next screen lands on a clean Home.
  const go = (path: string) => {
    onClose();
    router.push(path as Href);
  };

  const firstName = firstNameOf(profile.name);
  const about = [
    profile.class_level === null ? null : `Class ${profile.class_level}`,
    profile.board ? BOARD_LABELS[profile.board] : null,
  ]
    .filter(Boolean)
    .join(" · ");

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
            onRefresh={() => {
              setPulled(true);
              void Promise.all([groups.refetch(), assigned.refetch()]).finally(
                () => setPulled(false),
              );
            }}
          />
        }
      >
        <Section title="From your teacher">
          {pending.length > 0 ? (
            pending.map((assignment) => (
              <OptionKey
                key={assignment.assignment_id}
                title={assignment.title}
                subtitle={assignedMeta(assignment)}
                accessibilityHint="Sets this viva up on Home"
                leading={<Well icon="assignment" ink />}
                onPress={() => {
                  onTeacherViva(assignment);
                  onClose();
                }}
              />
            ))
          ) : (
            <Surface look="sunkenSmall" style={styles.nothing}>
              <Text variant="heading" style={styles.rowTitle}>
                Nothing set right now
              </Text>
              <Text variant="small" tone="muted">
                When a teacher sets a viva, it shows up here.
              </Text>
            </Surface>
          )}
        </Section>

        <Section title="Your groups">
          {groups.isPending ? (
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Loading your groups"
            >
              <Skeleton />
            </View>
          ) : groups.isError ? (
            <View style={styles.failed}>
              <Text variant="small" tone="muted">
                We can&apos;t load your groups.
              </Text>
              <Button
                compact
                variant="secondary"
                label="Try again"
                busy={groups.isFetching}
                busyLabel="Trying…"
                onPress={() => void groups.refetch()}
              />
            </View>
          ) : groups.data.length === 0 ? (
            <Text variant="small" tone="muted" style={styles.inset}>
              You&apos;re not in a group yet. Your teacher can give you a code.
            </Text>
          ) : (
            groups.data.map((group) => (
              <OptionKey
                key={group.group_id}
                title={group.name}
                subtitle={describeGroup(group)}
                leading={<Well icon="groups" />}
                onPress={() => go(studentGroupPath(group.group_id))}
              />
            ))
          )}
          <OptionKey
            title="Join with a code"
            look="flat"
            leading={<Icon name="qr_code_scanner" size={20} />}
            onPress={() => go(JOIN_PATH)}
            style={[styles.join, { borderColor: colors.dashed }]}
          />
        </Section>

        <Section title="Your vivas">
          <OptionKey
            title="Your vivas"
            subtitle="Past vivas and their reports"
            leading={<Well icon="history" />}
            trailing={
              <Icon
                name="chevron_right"
                size={20}
                color={colors.mutedForeground}
              />
            }
            onPress={() => go(HISTORY_PATH)}
          />
        </Section>
      </ScrollView>

      <View style={[styles.foot, { borderTopColor: colors.hairline }]}>
        <Surface look="sunkenSmall" radius="lg" style={styles.profile}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={[styles.initial, { color: colors.primaryForeground }]}>
              {firstName.charAt(0)}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="heading" numberOfLines={1} style={styles.rowTitle}>
              {firstName}
            </Text>
            {about ? (
              <Text variant="small" tone="muted" numberOfLines={1}>
                {about}
              </Text>
            ) : null}
          </View>
          <IconKey
            icon="settings"
            size={48}
            accessibilityLabel="Your profile and settings"
            onPress={() => go(PROFILE_PATH)}
          />
        </Surface>
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text
        variant="label"
        tone="muted"
        accessibilityRole="header"
        style={styles.inset}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A small square that holds a row's icon: sunken, or Ink for what a teacher set. */
function Well({ icon, ink = false }: { icon: IconName; ink?: boolean }) {
  const { colors } = useTheme();
  if (ink)
    return (
      <View style={[styles.well, { backgroundColor: colors.primary }]}>
        <Icon name={icon} size={20} color={colors.primaryForeground} />
      </View>
    );
  return (
    <Surface look="sunkenSmall" radius="md" style={styles.well}>
      <Icon name={icon} size={21} />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  sections: { padding: spacing.sm, gap: 20 },
  section: { gap: 10 },
  inset: { paddingHorizontal: spacing.xs },
  rowTitle: { fontSize: 15, lineHeight: 21 },
  nothing: { padding: spacing.md, gap: spacing.xs },
  failed: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  join: {
    minHeight: 52,
    justifyContent: "center",
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  foot: { paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - spacing.xs,
    padding: spacing.sm,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22 },
});
