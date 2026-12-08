import { type ComponentRef, forwardRef, type ReactNode, useState } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";

import { useTheme } from "@/theme/theme";
import { fonts, MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

import { useSurfaceStyle } from "./surface";
import { Text } from "./text";

/** What a ref to one of these fields points at. */
export type TextFieldRef = ComponentRef<typeof TextInput>;

export type TextFieldProps = TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  trailing?: ReactNode;
};

/**
 * A labelled input. The label stays visible above the field (a placeholder
 * disappears as soon as the student types) and an error is read out by
 * screen readers when it appears.
 */
export const TextField = forwardRef<TextFieldRef, TextFieldProps>(
  function TextField(
    { label, hint, error, optional, trailing, style, onFocus, onBlur, ...rest },
    ref,
  ) {
    const { colors } = useTheme();
    const well = useSurfaceStyle("sunkenSmall");
    const [focused, setFocused] = useState(false);
    // The well has no outline of its own; one appears for focus or an error.
    const outline = error
      ? colors.destructive
      : focused
        ? colors.foreground
        : null;

    return (
      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text variant="small" style={styles.label}>
            {label}
          </Text>
          {optional ? (
            <Text variant="small" tone="muted">
              Optional
            </Text>
          ) : null}
        </View>
        <View
          style={[
            styles.inputWrap,
            well,
            outline && { borderColor: outline, borderTopColor: outline },
            rest.multiline && styles.multilineWrap,
          ]}
        >
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            placeholderTextColor={colors.mutedForeground}
            selectionColor={colors.ember}
            {...rest}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            style={[
              styles.input,
              { color: colors.foreground },
              rest.multiline && styles.multiline,
              style,
            ]}
          />
          {trailing}
        </View>
        {error ? (
          <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : hint ? (
          <Text variant="small" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
    );
  },
);

export const PasswordField = forwardRef<TextFieldRef, TextFieldProps>(
  function PasswordField(props, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <TextField
        ref={ref}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={!visible}
        {...props}
        trailing={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Hide password" : "Show password"}
            hitSlop={8}
            onPress={() => setVisible((shown) => !shown)}
            style={styles.trailingButton}
          >
            <Text variant="label" tone="muted">
              {visible ? "Hide" : "Show"}
            </Text>
          </Pressable>
        }
      />
    );
  },
);

export const CODE_LENGTH = 6;

/** The 6-digit code from an email. Offers the code from the keyboard's suggestion bar. */
export const CodeField = forwardRef<
  TextFieldRef,
  Omit<TextFieldProps, "onChangeText"> & {
    onChangeCode: (code: string) => void;
  }
>(function CodeField({ onChangeCode, ...rest }, ref) {
  return (
    <TextField
      ref={ref}
      keyboardType="number-pad"
      inputMode="numeric"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={CODE_LENGTH}
      {...rest}
      onChangeText={(text) =>
        onChangeCode(text.replace(/\D/g, "").slice(0, CODE_LENGTH))
      }
      style={styles.code}
    />
  );
});

const styles = StyleSheet.create({
  field: { gap: spacing.xs + 2 },
  labelRow: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontFamily: fonts.bodyMedium },
  inputWrap: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: radius.key,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
  },
  multilineWrap: { alignItems: "flex-start" },
  input: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  multiline: {
    minHeight: 96,
    paddingVertical: spacing.sm + 4,
    textAlignVertical: "top",
  },
  trailingButton: {
    minWidth: MIN_TOUCH_TARGET + 12,
    height: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  code: { fontSize: 22, letterSpacing: 8, fontFamily: fonts.bodySemiBold },
});
