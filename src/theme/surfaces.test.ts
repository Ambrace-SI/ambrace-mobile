import { SURFACE_LOOKS, surfaceStyle } from "./surfaces";

const SCHEMES = ["light", "dark"] as const;

describe("surface recipes", () => {
  it("never uses boxShadow on the lite tier", () => {
    // Android 9 and earlier draw it partly or not at all.
    for (const scheme of SCHEMES)
      for (const look of SURFACE_LOOKS)
        expect(surfaceStyle(look, scheme, "lite").boxShadow).toBeUndefined();
  });

  it("never uses elevation on the full tier", () => {
    for (const scheme of SCHEMES)
      for (const look of SURFACE_LOOKS)
        expect(surfaceStyle(look, scheme, "full").elevation).toBeUndefined();
  });

  it("gives every look a solid fill in both themes and tiers", () => {
    for (const scheme of SCHEMES)
      for (const look of SURFACE_LOOKS)
        for (const tier of ["full", "lite"] as const)
          expect(surfaceStyle(look, scheme, tier).backgroundColor).toEqual(
            expect.any(String),
          );
  });

  it("keeps glass free of the system shadow, which would show through it", () => {
    for (const scheme of SCHEMES) {
      expect(surfaceStyle("glass", scheme, "lite").elevation).toBeUndefined();
      expect(
        surfaceStyle("glassLocked", scheme, "lite").elevation,
      ).toBeUndefined();
    }
  });

  it("draws raised and sunken shapes differently on lite", () => {
    const raised = surfaceStyle("raisedSmall", "light", "lite");
    const sunken = surfaceStyle("sunkenSmall", "light", "lite");
    expect(raised.elevation).toBeGreaterThan(0);
    expect(sunken.elevation).toBeUndefined();
    expect(raised.borderTopColor).not.toBe(sunken.borderTopColor);
  });

  it("returns the same object each time, so styles stay cheap", () => {
    expect(surfaceStyle("raised", "dark", "full")).toBe(
      surfaceStyle("raised", "dark", "full"),
    );
  });
});
