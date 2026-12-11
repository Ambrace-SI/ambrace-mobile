import api from "@/lib/api/axios";

import { reportProblem } from "./report-problem";

jest.mock("@/lib/api/axios", () => ({
  __esModule: true,
  default: { post: jest.fn(() => Promise.resolve({ data: {} })) },
}));

const post = jest.mocked(api.post);
const SESSION = "20261211093000000000-" + "a".repeat(32);

beforeEach(() => post.mockClear());

test("sends the reason and where, and leaves out a blank note", async () => {
  await reportProblem(SESSION, {
    reason: "wrong",
    where: "report",
    note: "  ",
  });

  expect(post).toHaveBeenCalledWith(`/api/v1/viva/${SESSION}/report-problem`, {
    reason: "wrong",
    where: "report",
  });
});

test("sends a trimmed note and whole seconds inside the server's range", async () => {
  await reportProblem(SESSION, {
    reason: "unsafe",
    where: "live",
    note: " It said a rude word \n",
    at_seconds: 95.6,
  });
  await reportProblem(SESSION, {
    reason: "other",
    where: "live",
    at_seconds: 9000,
  });

  expect(post.mock.calls[0][1]).toEqual({
    reason: "unsafe",
    where: "live",
    note: "It said a rude word",
    at_seconds: 96,
  });
  expect(post.mock.calls[1][1]).toMatchObject({ at_seconds: 3600 });
});
