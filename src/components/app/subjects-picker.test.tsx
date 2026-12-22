import { fireEvent, render, screen } from "@testing-library/react-native";

import { TEST_CURRICULUM } from "@/test-helpers/catalog";
import { ThemeProvider } from "@/theme/theme";

import { MAX_SUBJECTS, SubjectsPicker } from "./subjects-picker";

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

const picker = async (value: string[], subjects = TEST_CURRICULUM.subjects) => {
  const onChange = jest.fn();
  await render(
    <ThemeProvider>
      <SubjectsPicker subjects={subjects} value={value} onChange={onChange} />
    </ThemeProvider>,
  );
  return onChange;
};

describe("SubjectsPicker", () => {
  it("says every subject is shown until one is ticked, and ticks one", async () => {
    const onChange = await picker([]);
    expect(
      screen.getByText("None chosen: every subject is shown."),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Science" }));
    expect(onChange).toHaveBeenCalledWith(["science"]);
  });

  it("unticks a chosen subject", async () => {
    const onChange = await picker(["science", "mathematics"]);
    expect(screen.getByText("2 chosen")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "Science" })).toBeChecked();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Science" }));
    expect(onChange).toHaveBeenCalledWith(["mathematics"]);
  });

  it("takes no more once the most a profile can hold are chosen", async () => {
    const many = Array.from({ length: MAX_SUBJECTS + 1 }, (_, index) => ({
      id: `subject-${index}`,
      name: `Subject ${index}`,
      streams: [],
    }));
    await picker(
      many.slice(0, MAX_SUBJECTS).map((subject) => subject.id),
      many,
    );

    expect(
      screen.getByRole("checkbox", { name: `Subject ${MAX_SUBJECTS}` }),
    ).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Subject 0" })).toBeEnabled();
  });
});
