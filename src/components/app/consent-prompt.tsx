import { useState } from "react";

import {
  CONSENT_MISSING,
  ConsentCheck,
} from "@/components/forms/consent-check";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";
import { leaveAmbrace } from "@/lib/auth/session";
import { useMe, useSaveProfile } from "@/lib/hooks/use-me";
import {
  draftFromProfile,
  toProfileUpdate,
} from "@/lib/onboarding/profile-form";
import { CONSENT_VERSION } from "@/types/profile";

/**
 * Accounts from before the consent box existed are asked to tick it once. It
 * cannot be dismissed: signing out is the way to leave without answering.
 */
export function ConsentPrompt({ visible }: { visible: boolean }) {
  const me = useMe();
  const save = useSaveProfile();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profile = me.data?.profile;

  if (!visible || !profile) return null;

  const submit = () => {
    if (!checked) {
      setError(CONSENT_MISSING);
      return;
    }
    const request = toProfileUpdate(draftFromProfile(profile), {
      includeOptional: true,
    });
    // The language may have been changed on the web meanwhile: left out, the
    // server keeps the saved one.
    delete request.preferred_language;
    save.mutate({ ...request, consent_version: CONSENT_VERSION });
  };

  return (
    <Sheet
      visible
      dismissable={false}
      onClose={() => {}}
      title="Before you carry on"
    >
      {save.isError ? (
        <Notice tone="danger">
          We couldn&apos;t save that. Check your connection and try again.
        </Notice>
      ) : null}
      <ConsentCheck
        accountType={profile.account_type}
        checked={checked}
        onChange={(next) => {
          setChecked(next);
          setError(null);
        }}
        error={error}
      />
      <Button
        label="Continue"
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
