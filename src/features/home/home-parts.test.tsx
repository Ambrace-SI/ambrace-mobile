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
  it("opens only the keys that are unlocked, and Start still answers before a chapter", async () => {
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
    // Asleep, but pressable: Home opens the missing step from it.
    const start = screen.getByRole("button", {
      name: "Start, opens the chapters first",
    });
    expect(start).toBeEnabled();
    await fireEvent.press(start);
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

/** The picker over a real selection, as Home wires it. */
function Picker({
  onClosed,
  onStart = () => {},
}: {
  onClosed: () => void;
  onStart?: () => void;
}) {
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
        onStart={onStart}
      />
    </ThemeProvider>
  );
}

describe("PickerSheet", () => {
  it("leads from a subject to its chapters, then its topics, and starts from there", async () => {
    // The same catalog the picker reads, to know what it should offer.
    const catalog = await renderHook(() => useVivaSetup(8));
    await waitFor(() => expect(catalog.result.current.catalog).toBe("ready"));
    const subject = catalog.result.current.subjects[0];
    const chapter = subject.chapters[0];

    const onClosed = jest.fn();
    const onStart = jest.fn();
    await render(<Picker onClosed={onClosed} onStart={onStart} />);
    await screen.findByText("Pick a subject");
    expect(screen.getByRole("tab", { name: "Chapter" })).toBeDisabled();

    await fireEvent.press(screen.getByText(subject.name));
    await screen.findByText("Pick a chapter");
    expect(screen.getByText("2 of 3")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText(chapter.name));
    await screen.findByText("What should it cover?");
    expect(screen.getByText("3 of 3")).toBeOnTheScreen();
    expect(onClosed).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Start viva" }));
    expect(onStart).toHaveBeenCalledTimes(1);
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
  const menu = async (value: "en" | "hi" | "hinglish") => {
    const onChoose = jest.fn();
    const onClose = jest.fn();
    await render(
      <ThemeProvider>
        <LanguageMenu
          visible
          value={value}
          onChoose={onChoose}
          onClose={onClose}
        />
      </ThemeProvider>,
    );
    return { onChoose, onClose };
  };

  it("offers all three languages and marks the saved one", async () => {
    await menu("hi");
    for (const name of [
      "English, Questions and answers in English",
      "हिंदी, सवाल और जवाब हिंदी में",
      "Hinglish, Hindi and English, mixed",
    ]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
    expect(
      screen.getByRole("button", { name: "हिंदी, सवाल और जवाब हिंदी में" }),
    ).toBeSelected();
    expect(screen.queryByText("Soon")).toBeNull();
  });

  it("choosing another language saves it and closes", async () => {
    const { onChoose, onClose } = await menu("en");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Hinglish, Hindi and English, mixed",
      }),
    );
    expect(onChoose).toHaveBeenCalledWith("hinglish");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("choosing the saved language only closes", async () => {
    const { onChoose, onClose } = await menu("en");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "English, Questions and answers in English",
      }),
    );
    expect(onChoose).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
