import * as Linking from "expo-linking";

import { StatePanel } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { leaveAmbrace } from "@/lib/auth/session";
import { readAppVariant } from "@/lib/config/env";

/** The app is for students in this version; teachers set vivas on the web. */
export default function TeacherScreen() {
  const webUrl =
    readAppVariant() === "prod"
      ? "https://app.ambrace.in"
      : "https://app-dev.ambrace.in";
  return (
    <Screen scroll={false}>
      <StatePanel
        label="Teacher account"
        title="Teaching happens on the web"
        body="This app is for students taking vivas. To set vivas for your class and read their reports, open Ambrace in a browser."
        action={{
          label: "Open Ambrace on the web",
          onPress: () => void Linking.openURL(webUrl),
        }}
        secondaryAction={{
          label: "Sign out",
          onPress: () => void leaveAmbrace(),
        }}
      />
    </Screen>
  );
}
