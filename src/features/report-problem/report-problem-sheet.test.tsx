import { fireEvent, render, screen } from "@testing-library/react-native";

import { track } from "@/lib/analytics/events";
import { ThemeProvider } from "@/theme/theme";

import { ReportProblemSheet } from "./report-problem-sheet";

jest.mock("@/lib/analytics/events", () => ({ track: jest.fn(() => true) }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

const sent = jest.mocked(track);
const SESSION = "20261211093000000000-" + "a".repeat(32);

async function open(
  props: Partial<Parameters<typeof ReportProblemSheet>[0]> = {},
) {
  const onClose = jest.fn();
  await render(
    <ThemeProvider>
      <ReportProblemSheet
        visible
        sessionId={SESSION}
        onClose={onClose}
        {...props}
      />
    </ThemeProvider>,
  );
  return onClose;
}

const sendButton = () => screen.getByRole("button", { name: "Send" });

beforeEach(() => sent.mockClear());

test("tells the student they did nothing wrong and who reads it", async () => {
  await open();

  expect(screen.getByText(/You haven't done anything wrong/)).toBeTruthy();
  expect(screen.getByText(/Only the Ambrace team reads this/)).toBeTruthy();
});

test("there is nothing to type: only fixed choices leave the phone", async () => {
  await open();

  expect(JSON.stringify(screen.toJSON())).not.toContain('"type":"TextInput"');
});

test("two quick taps on Send report once", async () => {
  await open({ where: "live", atSeconds: 5 });

  await fireEvent.press(screen.getByLabelText("Something else"));
  const send = sendButton();
  await fireEvent.press(send);
  await fireEvent.press(send);

  expect(sent).toHaveBeenCalledTimes(1);
});

test("from the live screen: one reason and Send is all it takes", async () => {
  await open({ where: "live", live: true, atSeconds: 90.4 });

  expect(screen.getByText(/Your viva keeps going/)).toBeTruthy();
  expect(screen.queryByText("Where was it?")).toBeNull();
  expect(sendButton()).toBeDisabled();

  await fireEvent.press(screen.getByLabelText("It was rude or unkind"));
  await fireEvent.press(sendButton());

  expect(sent).toHaveBeenCalledWith("ai_content_reported", {
    viva_session_id: SESSION,
    reason: "inappropriate",
    where: "live",
    at_seconds: 90,
  });
  expect(screen.getByText("Thanks, we'll look into it")).toBeTruthy();
  expect(screen.getByText("You can carry on with your viva.")).toBeTruthy();
});

test("a viva that ended early: the conversation, but nothing to carry on with", async () => {
  await open({ where: "live" });

  expect(screen.queryByText(/Your viva keeps going/)).toBeNull();
  expect(screen.queryByText("Where was it?")).toBeNull();

  await fireEvent.press(screen.getByLabelText("It was rude or unkind"));
  await fireEvent.press(sendButton());

  expect(sent).toHaveBeenCalledWith("ai_content_reported", {
    viva_session_id: SESSION,
    reason: "inappropriate",
    where: "live",
  });
  expect(screen.getByText("Thanks, we'll look into it")).toBeTruthy();
  expect(screen.queryByText("You can carry on with your viva.")).toBeNull();
});

test("from the report: asks whether it was the conversation or the report", async () => {
  await open();

  await fireEvent.press(screen.getByLabelText("It got a fact wrong"));
  // A reason alone is not enough: where it was decides what is read.
  expect(sendButton()).toBeDisabled();

  await fireEvent.press(screen.getByLabelText("In this report"));
  await fireEvent.press(sendButton());

  // No time: only the live screen knows how far in the viva was.
  expect(sent).toHaveBeenCalledWith("ai_content_reported", {
    viva_session_id: SESSION,
    reason: "wrong",
    where: "report",
  });
  expect(screen.queryByText("You can carry on with your viva.")).toBeNull();
});

test("a report PostHog did not take says so, keeps the choice, and can be sent again", async () => {
  await open({ where: "live", atSeconds: 30 });
  sent.mockReturnValueOnce(false);

  await fireEvent.press(screen.getByLabelText("It got a fact wrong"));
  await fireEvent.press(sendButton());

  expect(screen.getByText(/We couldn't send this/)).toBeTruthy();
  expect(screen.queryByText("Thanks, we'll look into it")).toBeNull();
  expect(screen.getByLabelText("It got a fact wrong")).toBeSelected();

  await fireEvent.press(sendButton());
  expect(sent).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Thanks, we'll look into it")).toBeTruthy();
});

test("Done closes the sheet, and the next report starts empty", async () => {
  const onClose = await open({ where: "live", atSeconds: 10 });

  await fireEvent.press(screen.getByLabelText("Something else"));
  await fireEvent.press(sendButton());
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));

  expect(onClose).toHaveBeenCalled();
  expect(screen.getByText("Report a problem")).toBeTruthy();
  expect(screen.getByLabelText("Something else")).not.toBeSelected();
  expect(sendButton()).toBeDisabled();
});
