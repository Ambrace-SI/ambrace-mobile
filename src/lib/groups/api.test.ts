import api from "@/lib/api/axios";
import {
  joinGroup,
  leaveGroup,
  listAssigned,
  listJoinedGroups,
  previewInvite,
  startAssignment,
} from "@/lib/groups/api";
import { describeGroup } from "@/lib/groups/wording";

jest.mock("@/lib/api/axios", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

const client = jest.mocked(api);

beforeEach(() => {
  for (const method of [client.get, client.post, client.delete]) {
    method.mockReset();
    method.mockResolvedValue({ data: "answer" });
  }
});

describe("the groups client calls the documented routes", () => {
  test.each([
    [previewInvite, ["K7QX2M"], "get", ["/api/v1/groups/invite/K7QX2M"]],
    [
      joinGroup,
      ["K7QX2M"],
      "post",
      ["/api/v1/groups/join", { code: "K7QX2M" }],
    ],
    [listJoinedGroups, [], "get", ["/api/v1/groups/joined"]],
    [listAssigned, [], "get", ["/api/v1/groups/assigned"]],
    [
      startAssignment,
      ["g1", "a1", "hi"],
      "post",
      ["/api/v1/groups/g1/assignments/a1/start", { language: "hi" }],
    ],
  ] as const)("%p", async (route, args, method, expected) => {
    const call = route as (...a: unknown[]) => Promise<unknown>;

    await expect(call(...args)).resolves.toBe("answer");

    expect(client[method]).toHaveBeenCalledWith(...expected);
  });

  test("leaving sends DELETE and answers nothing", async () => {
    await expect(leaveGroup("g1")).resolves.toBeUndefined();

    expect(client.delete).toHaveBeenCalledWith("/api/v1/groups/joined/g1");
  });

  test("codes and ids are escaped, so none can change the route", async () => {
    await previewInvite("a/b?c");
    await leaveGroup("g 1");
    await startAssignment("g/1", "a 1", "en");

    expect(client.get).toHaveBeenCalledWith("/api/v1/groups/invite/a%2Fb%3Fc");
    expect(client.delete).toHaveBeenCalledWith("/api/v1/groups/joined/g%201");
    expect(client.post).toHaveBeenCalledWith(
      "/api/v1/groups/g%2F1/assignments/a%201/start",
      { language: "en" },
    );
  });

  test("a refused call is passed on to the caller", async () => {
    client.post.mockRejectedValue(new Error("refused"));

    await expect(joinGroup("K7QX2M")).rejects.toThrow("refused");
  });
});

describe("how a group is described to its student", () => {
  test("names the teacher and the class", () => {
    expect(describeGroup({ owner_name: "Test Teacher", class_level: 9 })).toBe(
      "Teacher · Test Teacher · Class 9",
    );
  });

  test("the class is left out when the group has none", () => {
    expect(
      describeGroup({ owner_name: "Test Teacher", class_level: null }),
    ).toBe("Teacher · Test Teacher");
  });

  test("a teacher with no name yet leaves no gap", () => {
    expect(describeGroup({ owner_name: "", class_level: 7 })).toBe(
      "Teacher · Class 7",
    );
  });
});
