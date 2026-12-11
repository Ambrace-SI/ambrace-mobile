import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";

import * as reportApi from "@/lib/api/report-problem";
import { ThemeProvider } from "@/theme/theme";

import { ReportProblemSheet } from "./report-problem-sheet";

jest.mock("@/lib/api/report-problem", () => ({
  ...jest.requireActual("@/lib/api/report-problem"),
  reportProblem: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

const send = jest.mocked(reportApi.reportProblem);
const SESSION = "20261211093000000000-" + "a".repeat(32);

function failure(status?: number) {
  const error = new AxiosError("Request failed");
  if (status)
    error.response = {
      status,
      statusText: "",
      data: {},
      headers: {},
      config: { headers: new AxiosHeaders() },
    };
  return error;
}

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

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue(undefined);
});

test("tells the student they did nothing wrong and who reads it", async () => {
  await open({ where: "live" });

  expect(screen.getByText(/You haven't done anything wrong/)).toBeTruthy();
  expect(screen.getByText(/Only the Ambrace team reads this/)).toBeTruthy();
});

test("from the live screen: one reason and Send is all it takes", async () => {
  await open({ where: "live", atSeconds: () => 95 });
  expect(sendButton()).toBeDisabled();
  expect(screen.getByText(/Your viva keeps going/)).toBeTruthy();
  // Where it happened is known, so it is not asked.
  expect(screen.queryByText("Where was it?")).toBeNull();

  await fireEvent.press(screen.getByLabelText("It got a fact wrong"));
  await fireEvent.press(sendButton());

  await screen.findByText("Thanks, we'll look into it");
  expect(send).toHaveBeenCalledWith(SESSION, {
    reason: "wrong",
    where: "live",
    note: "",
    at_seconds: 95,
  });
});

test("from the report: asks whether it was the conversation or the report", async () => {
  await open();

  await fireEvent.press(
    screen.getByRole("radio", {
      name: "It said something that made me uncomfortable",
    }),
  );
  expect(sendButton()).toBeDisabled();
  await fireEvent.press(screen.getByLabelText("In the conversation"));
  await fireEvent.changeText(
    screen.getByLabelText("Tell us more"),
    "It was scary",
  );
  await fireEvent.press(sendButton());

  await screen.findByText("Thanks, we'll look into it");
  expect(send).toHaveBeenCalledWith(SESSION, {
    reason: "unsafe",
    where: "live",
    note: "It was scary",
  });
});

test("the note is limited to what the server keeps", async () => {
  await open({ where: "report" });

  expect(screen.getByLabelText("Tell us more").props.maxLength).toBe(
    reportApi.NOTE_LIMIT,
  );
});

test("a failed send keeps what was written and can be sent again", async () => {
  send.mockRejectedValueOnce(failure());
  await open({ where: "report" });

  await fireEvent.press(screen.getByLabelText("It was rude or unkind"));
  await fireEvent.changeText(
    screen.getByLabelText("Tell us more"),
    "Mean words",
  );
  await fireEvent.press(sendButton());

  await screen.findByText(/couldn't send this/);
  expect(screen.getByLabelText("Tell us more").props.value).toBe("Mean words");
  expect(screen.getByLabelText("It was rude or unkind")).toBeSelected();

  await fireEvent.press(sendButton());
  await screen.findByText("Thanks, we'll look into it");
  expect(send).toHaveBeenCalledTimes(2);
});

test("a viva that already has its reports thanks the student all the same", async () => {
  send.mockRejectedValueOnce(failure(429));
  await open({ where: "report" });

  await fireEvent.press(screen.getByLabelText("Something else"));
  await fireEvent.press(sendButton());

  await screen.findByText(/already have your reports/);
});

test("a viva the server cannot find says so instead of retrying", async () => {
  send.mockRejectedValueOnce(failure(404));
  await open({ where: "report" });

  await fireEvent.press(screen.getByLabelText("Something else"));
  await fireEvent.press(sendButton());

  await screen.findByText(/couldn't find this viva/);
});

test("Done closes the sheet, and the next report starts empty", async () => {
  const onClose = await open({ where: "report" });
  await fireEvent.press(screen.getByLabelText("Something else"));
  await fireEvent.changeText(screen.getByLabelText("Tell us more"), "hello");
  await fireEvent.press(sendButton());
  await screen.findByText("Thanks, we'll look into it");

  await fireEvent.press(screen.getByRole("button", { name: "Done" }));

  expect(onClose).toHaveBeenCalled();
  await waitFor(() =>
    expect(screen.getByLabelText("Tell us more").props.value).toBe(""),
  );
  expect(sendButton()).toBeDisabled();
});
