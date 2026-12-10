import { runAuthAction, useAuthAction } from "@/lib/auth/auth-action";

/** One sign-in or sign-up at a time, whichever screen or key started it. */
const running = () => useAuthAction.getState().running;

function held() {
  let release: () => void = () => undefined;
  const work = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  return { work, release: () => release() };
}

test("what is running is shown while it runs, and cleared when it ends", async () => {
  const google = held();

  const done = runAuthAction("google", google.work);
  expect(running()).toBe("google");
  google.release();
  await done;

  expect(running()).toBeNull();
});

test("a second sign-in is not started while one is running", async () => {
  const google = held();
  const password = jest.fn();

  const first = runAuthAction("google", google.work);
  await runAuthAction("password", password);
  await runAuthAction("google", password);

  expect(password).not.toHaveBeenCalled();
  expect(running()).toBe("google");
  google.release();
  await first;
});

test("after a sign-in fails, the next one can start", async () => {
  await expect(
    runAuthAction("google", () => Promise.reject(new Error("broken"))),
  ).rejects.toThrow("broken");
  expect(running()).toBeNull();

  const password = jest.fn().mockResolvedValue(undefined);
  await runAuthAction("password", password);

  expect(password).toHaveBeenCalledTimes(1);
});
