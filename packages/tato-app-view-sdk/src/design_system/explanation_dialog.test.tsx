// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExplanationDialog } from "./explanation_dialog";

afterEach(cleanup);

function renderTheDialog({ disabledReason, onPressed, onOpenChange }: { disabledReason: string | null; onPressed: () => void; onOpenChange: (isOpen: boolean) => void }) {
  render(
    <ExplanationDialog
      isOpen
      onOpenChange={onOpenChange}
      title="Global clock"
      tag="Experimental"
      picture={<span>Running</span>}
      paragraphs={["The clock your nodes run on.", "Still experimental."]}
      action={{ words: "Pause clock", disabledReason, onPressed }}
    />,
  );
}

describe("the explanation dialog", () => {
  it("says its title, tag, picture and paragraphs, and stays open after its action", () => {
    const onPressed = vi.fn();
    const onOpenChange = vi.fn();
    renderTheDialog({ disabledReason: null, onPressed, onOpenChange });
    const dialog = screen.getByRole("dialog");
    for (const words of ["Global clock", "Experimental", "Running", "The clock your nodes run on.", "Still experimental."]) expect(dialog.textContent).toContain(words);
    fireEvent.click(screen.getByRole("button", { name: "Pause clock" }));
    expect(onPressed).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes from its Close button", () => {
    const onOpenChange = vi.fn();
    renderTheDialog({ disabledReason: null, onPressed: vi.fn(), onOpenChange });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("keeps an action that cannot act now from acting, and says why", () => {
    const onPressed = vi.fn();
    renderTheDialog({ disabledReason: "No stream is loaded yet", onPressed, onOpenChange: vi.fn() });
    const action = screen.getByRole("button", { name: /Pause clock/ });
    expect(action.getAttribute("aria-disabled")).toBe("true");
    expect(action.getAttribute("aria-label")).toContain("No stream is loaded yet");
    fireEvent.click(action);
    expect(onPressed).not.toHaveBeenCalled();
  });
});
