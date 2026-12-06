/**
 * The curriculum module, with its class files loaded by `require`.
 *
 * Metro runs the `import()` each class file is loaded with; Jest cannot. The
 * same cache is built here over `require`, so every rule in it is still real.
 * Use it with:
 *
 *   jest.mock("@/lib/curriculum/selectors", () =>
 *     require("@/test-helpers/curriculum-over-require").selectorsOverRequire(),
 *   );
 */
export function selectorsOverRequire() {
  const actual = jest.requireActual<
    typeof import("@/lib/curriculum/selectors")
  >("@/lib/curriculum/selectors");
  const { classLevels } = jest.requireActual<{ classLevels: number[] }>(
    "@/data/curriculum/manifest.json",
  );
  const loaders = Object.fromEntries(
    classLevels.map((level) => [
      level,
      async () => ({
        default: jest.requireActual<object>(
          `@/data/curriculum/class-${level}.json`,
        ),
      }),
    ]),
  );
  return {
    ...actual,
    curriculum: actual.createClassCatalogCache(loaders, classLevels),
  };
}
