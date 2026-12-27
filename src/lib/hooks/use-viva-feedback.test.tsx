import { act, renderHook, waitFor } from "@testing-library/react-native";

import * as api from "@/lib/api/axios";
import { useVivaFeedback, useVivaResult } from "@/lib/hooks/use-viva-result";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import type { FeedbackResponse, VivaFeedback, VivaSession } from "@/types/viva";

/**
 * The report screen's view of one viva: the session, and its feedback being
 * prepared when it is not written yet. The server is a stand-in; the waits
 * between attempts are real timers, moved by hand.
 */
jest.mock("@/lib/api/axios", () => ({
  ...jest.requireActual("@/lib/api/axios"),
  getVivaSession: jest.fn(),
  requestFeedback: jest.fn(),
}));

const getVivaSession = jest.mocked(api.getVivaSession);
const requestFeedback = jest.mocked(api.requestFeedback);

const FEEDBACK = {
  overview: "You explained why leaves need light.",
  next_goal: "Explain why a plant in the dark turns pale.",
} as VivaFeedback;

const session = (changes: Partial<VivaSession>): VivaSession =>
  ({
    viva_session_id: "session-1",
    status: "completed",
    feedback: null,
    ...changes,
  }) as VivaSession;

const refusal = (status: number) => new api.APIError("refused", status);

/** Lets the first waits between attempts pass (the whole round is 150 s). */
const waitsPass = () =>
  act(async () => void (await jest.advanceTimersByTimeAsync(60_000)));

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe("one viva", () => {
  test("is fetched by its id", async () => {
    getVivaSession.mockResolvedValue(session({ feedback: FEEDBACK }));
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useVivaResult("session-1"), {
      wrapper,
    });

    await waitFor(() => expect(result.current.data?.feedback).toBe(FEEDBACK));
    expect(getVivaSession).toHaveBeenCalledWith("session-1");
  });

  test("with its feedback written, it is never fetched again; without, it is", async () => {
    const { client, wrapper } = createQueryWrapper();
    getVivaSession.mockResolvedValue(session({ feedback: FEEDBACK }));
    client.setQueryData(
      ["viva-session", "written"],
      session({ feedback: FEEDBACK }),
    );
    client.setQueryData(
      ["viva-session", "waiting"],
      session({ status: "active" }),
    );

    await renderHook(() => useVivaResult("written"), { wrapper });
    expect(getVivaSession).not.toHaveBeenCalled();

    await renderHook(() => useVivaResult("waiting"), { wrapper });
    await waitFor(() => expect(getVivaSession).toHaveBeenCalledWith("waiting"));
  });
});

describe("the report's feedback", () => {
  test("still pending when the whole wait is over: it fails, once", async () => {
    getVivaSession.mockResolvedValue(session({}));
    requestFeedback.mockResolvedValue({ status: "pending", feedback: null });
    const onFailed = jest.fn();
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(
      () => useVivaFeedback("session-1", onFailed),
      { wrapper },
    );
    await waitFor(() => expect(result.current.preparation).toBe("preparing"));
    await act(async () => void (await jest.advanceTimersByTimeAsync(149_000)));
    expect(result.current.preparation).toBe("preparing");
    await act(async () => void (await jest.advanceTimersByTimeAsync(2_000)));

    expect(result.current.preparation).toBe("failed");
    expect(onFailed).toHaveBeenCalledTimes(1);
  });

  test("already written: nothing is prepared", async () => {
    getVivaSession.mockResolvedValue(session({ feedback: FEEDBACK }));
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useVivaFeedback("session-1"), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.preparation).toBe("idle");
    expect(requestFeedback).not.toHaveBeenCalled();
  });

  test("a viva that was never concluded has no feedback to prepare", async () => {
    getVivaSession.mockResolvedValue(session({ status: "abandoned" }));
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useVivaFeedback("session-1"), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.preparation).toBe("idle");
    expect(requestFeedback).not.toHaveBeenCalled();
  });

  test("not written yet: it shows as being prepared, then appears", async () => {
    getVivaSession.mockResolvedValue(session({}));
    requestFeedback
      .mockResolvedValueOnce({ status: "pending", feedback: null })
      .mockResolvedValueOnce({ status: "ready", feedback: FEEDBACK });
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useVivaFeedback("session-1"), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBeDefined());
    // Never "no report" for the moment before the first answer.
    expect(result.current.preparation).toBe("preparing");

    await waitsPass();

    expect(result.current.data?.feedback).toBe(FEEDBACK);
    expect(result.current.preparation).toBe("idle");
    expect(requestFeedback).toHaveBeenCalledTimes(2);
    expect(requestFeedback).toHaveBeenCalledWith("session-1");
  });

  test("a viva with nothing to write from says so, and is not asked about again", async () => {
    getVivaSession.mockResolvedValue(session({}));
    requestFeedback.mockRejectedValue(refusal(409));
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useVivaFeedback("session-1"), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBeDefined());

    await waitsPass();

    expect(result.current.preparation).toBe("unavailable");
    expect(requestFeedback).toHaveBeenCalledTimes(1);
  });

  test("a failed attempt is reported at once, and the student can try again", async () => {
    getVivaSession.mockResolvedValue(session({}));
    requestFeedback.mockRejectedValue(refusal(503));
    const onFailed = jest.fn();
    const { wrapper } = createQueryWrapper();
    const { result } = await renderHook(
      () => useVivaFeedback("session-1", onFailed),
      { wrapper },
    );
    await waitFor(() => expect(result.current.data).toBeDefined());

    await waitsPass();

    expect(result.current.preparation).toBe("failed");
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onFailed).toHaveBeenCalledWith(1);
    // The server already retried its model call: no second ask behind the spinner.
    expect(requestFeedback).toHaveBeenCalledTimes(1);

    let answer: (response: FeedbackResponse) => void = () => undefined;
    requestFeedback.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await act(() => result.current.retry());
    expect(result.current.preparation).toBe("preparing");

    await act(async () => answer({ status: "ready", feedback: FEEDBACK }));

    expect(result.current.data?.feedback).toBe(FEEDBACK);
    expect(result.current.preparation).toBe("idle");
    expect(requestFeedback).toHaveBeenCalledTimes(2);
  });

  test("leaving the report stops the asking", async () => {
    getVivaSession.mockResolvedValue(session({}));
    requestFeedback.mockResolvedValue({ status: "pending", feedback: null });
    const onFailed = jest.fn();
    const { wrapper } = createQueryWrapper();
    const { unmount } = await renderHook(
      () => useVivaFeedback("session-1", onFailed),
      { wrapper },
    );
    await waitFor(() => expect(requestFeedback).toHaveBeenCalledTimes(1));

    await unmount();
    await waitsPass();

    expect(requestFeedback).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
  });
});
