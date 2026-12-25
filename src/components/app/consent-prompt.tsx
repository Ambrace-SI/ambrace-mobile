import { useState } from "react";

import {
  CONSENT_MISSING,
  ConsentCheck,
} from "@/components/forms/consent-check";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";
import { leaveAmbrace } from "@/lib/auth/session";
import { useMe, useSaveConsent } from "@/lib/hooks/use-me";
import { CONSENT_VERSION, type AccountType } from "@/types/profile";

/**
 * Accounts from before the consent box existed are asked to tick it once. It
 * cannot be dismissed: signing out is the way to leave without answering.
 */
export function ConsentPrompt({ visible }: { visible: boolean }) {
  const profile = useMe().data?.profile;
  if (!visible || !profile) return null;
  // A new account type is a new sentence: it starts unticked.
  return (
    <ConsentSheet
      key={profile.account_type}
      accountType={profile.account_type}
    />
  );
}

function ConsentSheet({ accountType }: { accountType: AccountType }) {
  const save = useSaveConsent();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!checked) {
      setError(CONSENT_MISSING);
      return;
    }
    save.mutate({
      account_type: accountType,
      consent_version: CONSENT_VERSION,
    });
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
        accountType={accountType}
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
