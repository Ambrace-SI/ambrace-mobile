import { useState } from "react";

import { PhoneField } from "@/components/forms/phone-field";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";
import { leaveAmbrace } from "@/lib/auth/session";
import { useMe, useSaveProfile } from "@/lib/hooks/use-me";
import {
  DEFAULT_PHONE_COUNTRY,
  draftFromProfile,
  toE164,
  toProfileUpdate,
} from "@/lib/onboarding/profile-form";

/**
 * Accounts from before the phone number was required are asked for it once.
 * It cannot be dismissed: every profile must carry a number.
 */
export function PhoneNumberPrompt({ visible }: { visible: boolean }) {
  const me = useMe();
  const save = useSaveProfile();
  const [phone, setPhone] = useState({
    country: DEFAULT_PHONE_COUNTRY,
    number: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const profile = me.data?.profile;

  if (!visible || !profile) return null;

  const submit = () => {
    setFailed(false);
    if (!phone.number.trim()) {
      setError("Enter your WhatsApp / phone number.");
      return;
    }
    if (!toE164(phone.number, phone.country)) {
      setError("Enter a valid mobile number.");
      return;
    }
    setError(null);
    save.mutate(
      toProfileUpdate(
        {
          ...draftFromProfile(profile),
          phoneCountry: phone.country,
          phoneNumber: phone.number,
        },
        { includeOptional: true },
      ),
      { onError: () => setFailed(true) },
    );
  };

  return (
    <Sheet
      visible
      dismissable={false}
      onClose={() => {}}
      title="Enter your WhatsApp / phone number"
      description="We use it to reach you about your account."
    >
      {failed ? (
        <Notice tone="danger">
          We couldn&apos;t save that. Check your connection and try again.
        </Notice>
      ) : null}
      <PhoneField
        country={phone.country}
        number={phone.number}
        onChange={setPhone}
        error={error}
      />
      <Button
        label="Save"
        busyLabel="Saving…"
        busy={save.isPending}
        onPress={submit}
      />
      <Button
        variant="ghost"
        label="Sign out"
        onPress={() => void leaveAmbrace()}
      />
    </Sheet>
  );
}
