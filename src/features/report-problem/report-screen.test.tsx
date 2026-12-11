/**
 * Where "Report a problem" sits on the report screen (AMBRACE-114): under a
 * written report, and on the empty state of a viva left before it ended.
 * A report is a PostHog event, so with analytics off neither is offered.
 */
import { fireEvent, render, screen } from "@testing-library/react-native";

import { analyticsOn, track } from "@/lib/analytics/events";
import { useVivaFeedback } from "@/lib/hooks/use-viva-result";
import { ThemeProvider } from "@/theme/theme";
import type { VivaSession } from "@/types/viva";

import ReportScreen from "@/app/(app)/report/[id]";

const SESSION = "20261211093000000000-" + "a".repeat(32);

jest.mock("expo-router", () => ({
  useRouter: () => ({ dismissTo: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({
    id: "20261211093000000000-" + "a".repeat(32),
  }),
}));
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("@/lib/hooks/use-viva-result", () => ({
  useVivaFeedback: jest.fn(),
}));
jest.mock("@/lib/analytics/events", () => ({
  ...jest.requireActual("@/lib/analytics/events"),
  track: jest.fn(() => true),
  analyticsOn: jest.fn(() => true),
}));

const feedbackHook = jest.mocked(useVivaFeedback);
const sent = jest.mocked(track);
const analytics = jest.mocked(analyticsOn);

const session = (changes: Partial<VivaSession> = {}): VivaSession => ({
  viva_session_id: SESSION,
  student_name: "Riya",
  title: "Friction",
  topic: "Friction",
  class_level: "8",
  status: "completed",
  started_at: "2026-12-11T09:30:00Z",
  feedback: {
    overview: "You explained friction well.",
    next_goal: "Compare rolling and sliding friction.",
    concepts: [],
    strengths: [],
    areas_to_work_on: [],
    next_steps: [],
    coverage_note: "",
    evidence_status: "assessed",
    progress: { starting: 0, building: 0, secure: 0, extending: 0 },
    generator_id: "test",
  },
  ...changes,
});

function showing(data: VivaSession, preparation = "ready") {
  feedbackHook.mockReturnValue({
    data,
    isPending: false,
    error: null,
    refetch: jest.fn(),
    isFetching: false,
    preparation,
    retry: jest.fn(),
  } as unknown as ReturnType<typeof useVivaFeedback>);
}

beforeEach(() => {
  sent.mockClear();
  analytics.mockReturnValue(true);
});

async function show() {
  await render(
    <ThemeProvider>
      <ReportScreen />
    </ThemeProvider>,
  );
}

test("a written report can be reported, as the conversation or the report", async () => {
  showing(session());
  await show();

  await fireEvent.press(
    screen.getByRole("button", { name: "Report a problem" }),
  );
  await fireEvent.press(screen.getByLabelText("It got a fact wrong"));
  await fireEvent.press(screen.getByLabelText("In this report"));
  await fireEvent.press(screen.getByRole("button", { name: "Send" }));

  await screen.findByText("Thanks, we'll look into it");
  expect(sent).toHaveBeenCalledWith("ai_content_reported", {
    viva_session_id: SESSION,
    reason: "wrong",
    where: "report",
  });
});

test("a viva left before it ended can still be reported", async () => {
  showing(session({ status: "abandoned", feedback: null }), "none");
  await show();

  await fireEvent.press(
    screen.getByRole("button", { name: "Report a problem with this viva" }),
  );
  // It can only be about the conversation: there is no report.
  expect(screen.queryByText("Where was it?")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Something else"));
  await fireEvent.press(screen.getByRole("button", { name: "Send" }));

  await screen.findByText("Thanks, we'll look into it");
  expect(sent).toHaveBeenCalledWith("ai_content_reported", {
    viva_session_id: SESSION,
    reason: "other",
    where: "live",
  });
});

test("with analytics off, no report is offered that would go nowhere", async () => {
  analytics.mockReturnValue(false);
  showing(session());
  await show();
  expect(screen.queryByRole("button", { name: "Report a problem" })).toBeNull();
});

test("with analytics off, a viva left early offers no report either", async () => {
  analytics.mockReturnValue(false);
  showing(session({ status: "abandoned", feedback: null }), "none");
  await show();
  expect(
    screen.queryByRole("button", { name: "Report a problem with this viva" }),
  ).toBeNull();
});
