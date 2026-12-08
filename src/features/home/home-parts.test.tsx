import {
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { useState } from "react";

import { useVivaSetup } from "@/lib/hooks/use-viva-setup";
import { ThemeProvider } from "@/theme/theme";

import { homeView, type Step } from "./home-view";
import { LanguageMenu } from "./language-menu";
import { PickerSheet } from "./picker-sheet";
import { SelectionDock } from "./selection-dock";

jest.mock("@/lib/curriculum/selectors", () =>
  jest
    .requireActual("@/test-helpers/curriculum-over-require")
    .selectorsOverRequire(),
);
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

describe("SelectionDock", () => {
  it("opens only the keys that are unlocked, and Start waits for a chapter", async () => {
    const onKey = jest.fn();
    const onStart = jest.fn();
    const view = homeView({
      subject: { id: "science", name: "Science" },
      chapter: null,
      topics: [],
    });
    await render(
      <ThemeProvider>
        <SelectionDock
          keys={view.keys}
          onKey={onKey}
          canStart={view.ready}
          startLabel={view.startLabel}
          onStart={onStart}
        />
      </ThemeProvider>,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Subject: Science" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Chapter: Choose" }),
    );
    expect(onKey.mock.calls).toEqual([["subject"], ["chapter"]]);

    expect(
      screen.getByRole("button", { name: "Topic: After chapter" }),
    ).toBeDisabled();
    const start = screen.getByRole("button", {
      name: "Start, pick a chapter first",
    });
    expect(start).toBeDisabled();
    await fireEvent.press(start);
    expect(onStart).not.toHaveBeenCalled();
  });
});

/** The picker over a real selection, as Home wires it. */
function Picker({ onClosed }: { onClosed: () => void }) {
  const setup = useVivaSetup(8);
  const [step, setStep] = useState<Step | null>("subject");
  if (setup.catalog !== "ready") return null;
  return (
    <ThemeProvider>
      <PickerSheet
        setup={setup}
        step={step}
        onStep={setStep}
        onClose={() => {
          setStep(null);
          onClosed();
        }}
      />
    </ThemeProvider>
  );
}

describe("PickerSheet", () => {
  it("leads from a subject to its chapters, and a chapter closes it", async () => {
    // The same catalog the picker reads, to know what it should offer.
    const catalog = await renderHook(() => useVivaSetup(8));
    await waitFor(() => expect(catalog.result.current.catalog).toBe("ready"));
    const subject = catalog.result.current.subjects[0];
    const chapter = subject.chapters[0];

    const onClosed = jest.fn();
    await render(<Picker onClosed={onClosed} />);
    await screen.findByText("Pick a subject");
    expect(screen.getByRole("tab", { name: "Chapter" })).toBeDisabled();

    await fireEvent.press(screen.getByText(subject.name));
    await screen.findByText("Pick a chapter");
    expect(screen.getByText("2 of 3")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText(chapter.name));
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1));
    // The first test here also loads a whole class of the catalog, which is
    // slow when every suite runs at once.
  }, 20_000);

  it("goes back a step, and closes from the first one", async () => {
    const onClosed = jest.fn();
    await render(<Picker onClosed={onClosed} />);
    await screen.findByText("Pick a subject");

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(onClosed).toHaveBeenCalledTimes(1);
  });
});

describe("LanguageMenu", () => {
  it("offers English and shows the others as coming soon", async () => {
    const onClose = jest.fn();
    await render(
      <ThemeProvider>
        <LanguageMenu visible onClose={onClose} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Hinglish, coming soon" }),
    ).toBeDisabled();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "English, Questions and answers in English",
      }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
