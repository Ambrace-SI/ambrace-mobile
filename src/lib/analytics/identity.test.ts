import { freshAnalytics } from "@/test-helpers/fake-posthog";
import type { Me } from "@/types/profile";

jest.mock("posthog-react-native", () => ({
  __esModule: true,
  default: jest.requireActual("@/test-helpers/fake-posthog").FakePostHog,
}));

// An invented student. Nothing here belongs to a real person.
const ME: Me = {
  user_id: "user-1",
  onboarding_complete: true,
  profile: {
    name: " Test Student ",
    phone_number: "+910000000000",
    account_type: "student",
    class_level: 9,
    board: "CBSE",
    school_name: "Example School",
    school_address: "1 Example Road",
    preferred_language: "en",
    created_at: "2026-11-21T10:00:00Z",
    updated_at: "2026-11-21T10:00:00Z",
  },
};
const EMAIL = "student@example.test";

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
});

describe("the fingerprint that notices a change", () => {
  test("is the same for the same text and different for different text", () => {
    const { identity } = freshAnalytics();

    expect(identity.fingerprint("abc")).toBe(identity.fingerprint("abc"));
    expect(identity.fingerprint("abc")).not.toBe(identity.fingerprint("abd"));
    expect(identity.fingerprint("")).toMatch(/^[0-9a-f]{8}$/);
    expect(identity.fingerprint("a longer piece of text")).toMatch(
      /^[0-9a-f]{8}$/,
    );
  });
});

describe("what PostHog keeps about a student", () => {
  test("name, email, class, board and school, each picked by hand", () => {
    const { identity } = freshAnalytics();

    expect(identity.personProperties(ME, EMAIL)).toEqual({
      onboarding_complete: true,
      name: "Test Student",
      account_type: "student",
      class_level: 9,
      board: "CBSE",
      school_name: "Example School",
      email: EMAIL,
    });
  });

  test("the phone number and the school's address are never sent", () => {
    const { identity } = freshAnalytics();

    const sent = JSON.stringify(identity.personProperties(ME, EMAIL));

    expect(sent).not.toContain("+910000000000");
    expect(sent).not.toContain("1 Example Road");
  });

  test("an email not yet known is left out, so it never erases one already stored", () => {
    const { identity } = freshAnalytics();

    expect(identity.personProperties(ME, null)).not.toHaveProperty("email");
    expect(identity.personProperties(ME, "")).not.toHaveProperty("email");
  });

  test("before onboarding there is no name, class or school to give", () => {
    const { identity } = freshAnalytics();

    expect(
      identity.personProperties(
        { user_id: "user-1", onboarding_complete: false, profile: null },
        null,
      ),
    ).toEqual({
      onboarding_complete: false,
      name: null,
      account_type: null,
      class_level: null,
      board: null,
      school_name: null,
    });
  });

  test("a name of only spaces is no name", () => {
    const { identity } = freshAnalytics();

    expect(
      identity.personProperties(
        { ...ME, profile: { ...ME.profile!, name: "   " } },
        null,
      ).name,
    ).toBeNull();
  });
});

describe("what error reports must not repeat (AMBRACE-115)", () => {
  test("the student's own details are removed from errors until they sign out", () => {
    const { identity, privacy } = freshAnalytics();

    identity.identifyStudent(ME, EMAIL);
    const text =
      "Test Student of Example School, 1 Example Road, +910000000000, student@example.test";
    expect(privacy.scrubPersonalText(text)).toBe(
      "[PERSONAL] of [PERSONAL], [PERSONAL], [PHONE], [EMAIL]",
    );

    identity.forgetStudent();
    expect(privacy.scrubPersonalText("Test Student")).toBe("Test Student");
    // Parts of the name go on their own; the school's words do not.
    identity.identifyStudent(ME, EMAIL);
    expect(privacy.scrubPersonalText("Student at the School")).toBe(
      "[PERSONAL] at the School",
    );
  });
});

describe("who the events belong to", () => {
  test("a student is a person: their account ID, with their details beside it", () => {
    const { identity, vendor } = freshAnalytics();

    identity.identifyStudent(ME, EMAIL);

    expect(vendor.clients[0].identify).toHaveBeenCalledWith(
      "user-1",
      identity.personProperties(ME, EMAIL),
    );
  });

  test("a profile refetch that changed nothing is not announced again", () => {
    const { identity, vendor } = freshAnalytics();
    identity.identifyStudent(ME, EMAIL);

    identity.identifyStudent(ME, EMAIL);
    identity.identifyStudent({ ...ME }, EMAIL);

    expect(vendor.clients[0].identify).toHaveBeenCalledTimes(1);
  });

  test("a changed detail is sent", () => {
    const { identity, vendor } = freshAnalytics();
    identity.identifyStudent(ME, null);

    identity.identifyStudent(ME, EMAIL);
    identity.identifyStudent(
      { ...ME, profile: { ...ME.profile!, class_level: 10 } },
      EMAIL,
    );

    const { identify } = vendor.clients[0];
    expect(identify).toHaveBeenCalledTimes(3);
    expect(identify.mock.calls[2]).toEqual([
      "user-1",
      expect.objectContaining({ class_level: 10, email: EMAIL }),
    ]);
  });

  test("if PostHog's own memory was cleared, it is told again", () => {
    const { identity, vendor } = freshAnalytics();
    identity.identifyStudent(ME, EMAIL);
    vendor.identified = null;

    identity.identifyStudent(ME, EMAIL);

    expect(vendor.clients[0].identify).toHaveBeenCalledTimes(2);
  });

  test("on the next launch a student PostHog still remembers is told once more, then no more", () => {
    const { identity, vendor } = freshAnalytics();
    // PostHog keeps who it identified between launches; our note does not.
    vendor.identified = "user-1";

    identity.identifyStudent(ME, EMAIL);
    identity.identifyStudent(ME, EMAIL);

    expect(vendor.clients[0].identify).toHaveBeenCalledTimes(1);
  });

  test("signing out forgets the student, and the next sign-in is announced afresh", () => {
    const { identity, vendor } = freshAnalytics();
    identity.identifyStudent(ME, EMAIL);

    identity.forgetStudent();

    const client = vendor.clients[0];
    expect(client.reset).toHaveBeenCalledTimes(1);
    expect(vendor.identified).toBeNull();

    identity.identifyStudent(ME, EMAIL);
    expect(client.identify).toHaveBeenCalledTimes(2);
  });

  test("with analytics off nobody is identified and nothing fails", () => {
    const { identity, vendor } = freshAnalytics({});

    expect(() => {
      identity.identifyStudent(ME, EMAIL);
      identity.forgetStudent();
    }).not.toThrow();
    expect(vendor.clients).toHaveLength(0);
  });
});
