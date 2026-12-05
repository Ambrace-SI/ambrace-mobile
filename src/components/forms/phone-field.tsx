import { Feather } from "@expo/vector-icons";
import {
  type CountryCode,
  getCountries,
  getCountryCallingCode,
} from "libphonenumber-js/mobile";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import { TextField } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_MAX_LENGTH,
} from "@/lib/onboarding/profile-form";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, spacing } from "@/theme/tokens";

type Country = { code: CountryCode; name: string; dial: string };

/** Country names in the phone's language where it can provide them, else the country code. */
function countryName(code: CountryCode): string {
  try {
    const names = new Intl.DisplayNames(undefined, { type: "region" });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** India first, then every other country by name. */
export function listCountries(): Country[] {
  const all = getCountries().map((code) => ({
    code,
    name: countryName(code),
    dial: `+${getCountryCallingCode(code)}`,
  }));
  const rest = all
    .filter((country) => country.code !== DEFAULT_PHONE_COUNTRY)
    .sort((a, b) => a.name.localeCompare(b.name));
  const first = all.find((country) => country.code === DEFAULT_PHONE_COUNTRY);
  return first ? [first, ...rest] : rest;
}

type PhoneFieldProps = {
  country: CountryCode;
  number: string;
  onChange: (next: { country: CountryCode; number: string }) => void;
  error?: string | null;
  autoFocus?: boolean;
};

export function PhoneField({
  country,
  number,
  onChange,
  error,
  autoFocus,
}: PhoneFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const countries = useMemo(() => listCountries(), []);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return countries;
    return countries.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.dial.includes(needle) ||
        item.code.toLowerCase() === needle,
    );
  }, [countries, query]);
  const dial = `+${getCountryCallingCode(country)}`;

  return (
    <>
      <View style={styles.row}>
        <View style={styles.country}>
          <Text variant="small" style={styles.countryLabel}>
            Country
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Country code ${dial}. Change country`}
            onPress={() => setOpen(true)}
            style={[
              styles.countryButton,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text>{dial}</Text>
            <Feather
              name="chevron-down"
              size={16}
              color={colors.mutedForeground}
            />
          </Pressable>
        </View>
        <View style={styles.number}>
          <TextField
            label="WhatsApp / phone number"
            value={number}
            onChangeText={(text) => onChange({ country, number: text })}
            keyboardType="phone-pad"
            inputMode="tel"
            autoComplete="tel-national"
            textContentType="telephoneNumber"
            maxLength={PHONE_MAX_LENGTH}
            autoFocus={autoFocus}
          />
        </View>
      </View>
      {error ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Choose your country"
      >
        <TextField
          label="Search"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          placeholder="India"
        />
        <FlatList
          data={matches}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          initialNumToRender={12}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: item.code === country }}
              onPress={() => {
                onChange({ country: item.code, number });
                setQuery("");
                setOpen(false);
              }}
              style={styles.option}
            >
              <Text style={styles.optionName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text tone="muted">{item.dial}</Text>
            </Pressable>
          )}
          ListEmptyComponent={
            <Text tone="muted">No country matches that.</Text>
          }
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  country: { gap: spacing.xs + 2 },
  countryLabel: { fontFamily: "Inter_500Medium" },
  countryButton: {
    minHeight: 52,
    minWidth: 84,
    paddingHorizontal: spacing.sm + 4,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  number: { flex: 1 },
  list: { maxHeight: 320 },
  option: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  optionName: { flex: 1 },
});
