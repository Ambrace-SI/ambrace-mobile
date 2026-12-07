import { act, renderHook, waitFor } from "@testing-library/react-native";

import * as groupsApi from "@/lib/groups/api";
import {
  ASSIGNED_KEY,
  JOINED_GROUPS_KEY,
  useAssigned,
  useInvitePreview,
  useJoinedGroups,
  useJoinGroup,
  useLeaveGroup,
  usePendingAssigned,
} from "@/lib/groups/use-groups";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import type { StudentAssignment } from "@/types/assignments";
import type { JoinedGroup } from "@/types/groups";

jest.mock("@/lib/groups/api", () => ({
  previewInvite: jest.fn(),
  joinGroup: jest.fn(),
  listJoinedGroups: jest.fn(),
  leaveGroup: jest.fn(),
  listAssigned: jest.fn(),
}));

const api = jest.mocked(groupsApi);

const group = (group_id: string): JoinedGroup => ({
  group_id,
  name: `Group ${group_id}`,
  owner_name: "Test Teacher",
  class_level: 9,
  joined_at: "2026-11-25T10:00:00Z",
});

const setViva = (
  assignment_id: string,
  status: StudentAssignment["status"],
): StudentAssignment => ({
  assignment_id,
  group_id: "g1",
  group_name: "Group g1",
  owner_name: "Test Teacher",
  title: assignment_id,
  subject_name: "Science",
  curriculum_selection: {
    catalog_id: "ncert-cbse",
    catalog_version: "v1",
    class_level: 9,
    subject_id: "science",
    subject_name: "Science",
    chapters: [{ id: "motion", name: "Motion", topics: [] }],
  },
  due_on: null,
  created_at: "2026-11-25T10:00:00Z",
  status,
  session_id: status === "done" ? "session-1" : null,
});

beforeEach(() => {
  jest.resetAllMocks();
});

describe("an invite", () => {
  test("is not looked up until there is a code", async () => {
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useInvitePreview(null), {
      wrapper,
    });

    expect(result.current.fetchStatus).toBe("idle");
    expect(api.previewInvite).not.toHaveBeenCalled();
  });

  test("is previewed by its code", async () => {
    const preview = {
      group_name: "Group g1",
      owner_name: "Test Teacher",
      class_level: 9,
      already_member: false,
    };
    api.previewInvite.mockResolvedValue(preview);
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useInvitePreview("K7QX2M"), {
      wrapper,
    });

    await waitFor(() => expect(result.current.data).toEqual(preview));
    expect(api.previewInvite).toHaveBeenCalledWith("K7QX2M");
  });

  test("a dead code is asked about once, whatever the app retries elsewhere", async () => {
    api.previewInvite.mockRejectedValue(new Error("not found"));
    const { client, wrapper } = createQueryWrapper();
    client.setDefaultOptions({ queries: { retry: 3, retryDelay: 0 } });

    const { result } = await renderHook(() => useInvitePreview("DEAD00"), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(api.previewInvite).toHaveBeenCalledTimes(1);
  });
});

describe("the groups a student is in", () => {
  test("are listed", async () => {
    api.listJoinedGroups.mockResolvedValue([group("g1")]);
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useJoinedGroups(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual([group("g1")]));
  });

  test("joining one fetches the list again", async () => {
    api.listJoinedGroups.mockResolvedValueOnce([group("g1")]);
    api.listJoinedGroups.mockResolvedValue([group("g1"), group("g2")]);
    api.joinGroup.mockResolvedValue({ ...group("g2"), already_member: false });
    const { wrapper } = createQueryWrapper();
    const { result } = await renderHook(
      () => ({ joined: useJoinedGroups(), join: useJoinGroup() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.joined.data).toHaveLength(1));

    await act(() => result.current.join.mutateAsync("K7QX2M"));

    expect(api.joinGroup).toHaveBeenCalledWith("K7QX2M");
    await waitFor(() => expect(result.current.joined.data).toHaveLength(2));
  });

  test("leaving one fetches the list again", async () => {
    api.listJoinedGroups.mockResolvedValueOnce([group("g1"), group("g2")]);
    api.listJoinedGroups.mockResolvedValue([group("g2")]);
    api.leaveGroup.mockResolvedValue(undefined);
    const { wrapper } = createQueryWrapper();
    const { result } = await renderHook(
      () => ({ joined: useJoinedGroups(), leave: useLeaveGroup() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.joined.data).toHaveLength(2));

    await act(() => result.current.leave.mutateAsync("g1"));

    expect(api.leaveGroup).toHaveBeenCalledWith("g1");
    await waitFor(() =>
      expect(result.current.joined.data).toEqual([group("g2")]),
    );
  });

  test("a refused join leaves the list alone", async () => {
    api.joinGroup.mockRejectedValue(new Error("full"));
    const { client, wrapper } = createQueryWrapper();
    client.setQueryData(JOINED_GROUPS_KEY, [group("g1")]);
    const invalidate = jest.spyOn(client, "invalidateQueries");
    const { result } = await renderHook(() => useJoinGroup(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync("K7QX2M").catch(() => undefined);
    });

    expect(invalidate).not.toHaveBeenCalled();
    expect(client.getQueryData(JOINED_GROUPS_KEY)).toEqual([group("g1")]);
  });
});

describe("vivas set for the student", () => {
  test("are all listed, done or not", async () => {
    const all = [setViva("a1", "pending"), setViva("a2", "done")];
    api.listAssigned.mockResolvedValue(all);
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useAssigned(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(all));
  });

  test("are checked again on every visit, never served from memory alone", async () => {
    api.listAssigned.mockResolvedValue([setViva("a2", "pending")]);
    const { client, wrapper } = createQueryWrapper();
    client.setQueryData(ASSIGNED_KEY, [setViva("a1", "pending")]);

    const { result } = await renderHook(() => useAssigned(), { wrapper });

    await waitFor(() =>
      expect(result.current.data?.[0].assignment_id).toBe("a2"),
    );
  });

  test("only the ones still waiting count as pending", async () => {
    api.listAssigned.mockResolvedValue([
      setViva("a1", "pending"),
      setViva("a2", "done"),
      setViva("a3", "pending"),
    ]);
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => usePendingAssigned(), {
      wrapper,
    });

    expect(result.current).toEqual([]);
    await waitFor(() =>
      expect(result.current.map((a) => a.assignment_id)).toEqual(["a1", "a3"]),
    );
  });
});
