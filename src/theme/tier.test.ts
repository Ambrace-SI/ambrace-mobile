import { tierFor } from "./tier";

describe("tierFor", () => {
  it("is full from Android 10, where inset shadows are drawn", () => {
    expect(tierFor("android", 29)).toBe("full");
    expect(tierFor("android", 36)).toBe("full");
  });

  it("is lite on Android 9 and earlier", () => {
    expect(tierFor("android", 28)).toBe("lite");
    expect(tierFor("android", 24)).toBe("lite");
  });

  it("is full on iOS, whatever the version", () => {
    expect(tierFor("ios", "17.4")).toBe("full");
  });
});
