import { act, renderHook, waitFor } from "@testing-library/react-native";

import * as meApi from "@/lib/api/me";
import * as account from "@/lib/auth/account";
import {
  ME_KEY,
  useChangeProfile,
  useMe,
  useSaveProfile,
} from "@/lib/hooks/use-me";
import { useSignInAccount } from "@/lib/hooks/use-sign-in-account";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import type { Me } from "@/types/profile";

jest.mock("@/lib/api/me", () => ({
  changeProfile: jest.fn(),
  getMe: jest.fn(),
  saveProfile: jest.fn(),
}));
jest.mock("@/lib/auth/account", () => ({ getSignInAccount: jest.fn() }));

const getMe = jest.mocked(meApi.getMe);
const saveProfile = jest.mocked(meApi.saveProfile);
const getSignInAccount = jest.mocked(account.getSignInAccount);

// An invented student.
const NEW: Me = {
  user_id: "user-1",
  onboarding_complete: false,
  profile: null,
};
const SAVED: Me = {
  user_id: "user-1",
  onboarding_complete: true,
  profile: {
    name: "Test Student",
    phone_number: "+910000000000",
    account_type: "student",
    class_level: 9,
    board: null,
    school_name: null,
    school_address: null,
    preferred_language: "en" as const,
    created_at: "2026-11-21T10:00:00Z",
    updated_at: "2026-11-21T10:00:00Z",
  },
};

beforeEach(() => jest.resetAllMocks());

describe("the signed-in student's profile", () => {
  test("is fetched and shared by every screen that asks", async () => {
    getMe.mockResolvedValue(SAVED);
    const { wrapper } = createQueryWrapper();

    const first = await renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(first.result.current.data).toEqual(SAVED));
    const second = await renderHook(() => useMe(), { wrapper });

    expect(second.result.current.data).toEqual(SAVED);
  });

  test("is not asked for while nobody is signed in", async () => {
    const { wrapper } = createQueryWrapper();

    const { result } = await renderHook(() => useMe({ enabled: false }), {
      wrapper,
    });

    expect(result.current.fetchStatus).toBe("idle");
    expect(getMe).not.toHaveBeenCalled();
  });

  test("saving it updates every screen from the server's answer, with no second fetch", async () => {
    getMe.mockResolvedValue(NEW);
    saveProfile.mockResolvedValue(SAVED);
    const { wrapper } = createQueryWrapper();
    const { result } = await renderHook(
      () => ({ me: useMe(), save: useSaveProfile() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.me.data).toEqual(NEW));
    const update = {
      name: "Test Student",
      phone_number: "+910000000000",
      account_type: "student" as const,
      class_level: 9,
    };

    await act(() => result.current.save.mutateAsync(update));

    expect(saveProfile).toHaveBeenCalledWith(update);
    await waitFor(() => expect(result.current.me.data).toEqual(SAVED));
    expect(getMe).toHaveBeenCalledTimes(1);
  });

  test("a refused save leaves the profile as it was", async () => {
    saveProfile.mockRejectedValue(new Error("refused"));
    const { client, wrapper } = createQueryWrapper();
    client.setQueryData(ME_KEY, NEW);
    const { result } = await renderHook(() => useSaveProfile(), { wrapper });

    await act(async () => {
      await result.current
        .mutateAsync({
          name: "Test Student",
          phone_number: "+910000000000",
          account_type: "student",
        })
        .catch(() => undefined);
    });

    expect(client.getQueryData(ME_KEY)).toEqual(NEW);
  });

  test("a refused change fetches the profile again: it changed on another device", async () => {
    const newer = { ...SAVED, profile: { ...SAVED.profile!, class_level: 10 } };
    getMe.mockResolvedValueOnce(SAVED).mockResolvedValue(newer);
    jest.mocked(meApi.changeProfile).mockRejectedValue(new Error("409"));
    const { wrapper } = createQueryWrapper();
    const { result } = await renderHook(
      () => ({ me: useMe(), change: useChangeProfile() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.me.data).toEqual(SAVED));

    await act(async () => {
      await result.current.change
        .mutateAsync({ subject_ids: ["science"], expected_class_level: 9 })
        .catch(() => undefined);
    });

    await waitFor(() => expect(result.current.me.data).toEqual(newer));
  });
});

describe("the sign-in account, for a screen", () => {
  test("is read once and not asked for again", async () => {
    getSignInAccount.mockResolvedValue({
      email: "student@example.test",
      method: "password",
    });
    const { wrapper } = createQueryWrapper();

    const first = await renderHook(() => useSignInAccount(), { wrapper });
    await waitFor(() => expect(first.result.current.data).toBeDefined());
    const second = await renderHook(() => useSignInAccount(), { wrapper });

    expect(second.result.current.data?.email).toBe("student@example.test");
    expect(getSignInAccount).toHaveBeenCalledTimes(1);
  });

  test("a failure is reported once, not retried, whatever the app retries elsewhere", async () => {
    getSignInAccount.mockRejectedValue(new Error("no session"));
    const { client, wrapper } = createQueryWrapper();
    client.setDefaultOptions({ queries: { retry: 3, retryDelay: 0 } });

    const { result } = await renderHook(() => useSignInAccount(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getSignInAccount).toHaveBeenCalledTimes(1);
  });
});
