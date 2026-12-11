import { routeName } from "./screen";

test("a screen is named by its route, never by the ids in it", () => {
  expect(routeName(["(app)", "report", "[id]"])).toBe("/(app)/report/[id]");
  expect(routeName([])).toBe("/");
});
