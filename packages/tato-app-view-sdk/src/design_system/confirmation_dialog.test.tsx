// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmationDialog } from "./confirmation_dialog";

afterEach(cleanup);

function RemovalQuestion({ onConfirmed }: { onConfirmed: () => void }) {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <ConfirmationDialog
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      question={{ title: "Remove camera?", explanation: "The runtime unloads it and forgets it.", confirmWords: "Remove" }}
      isDestructive
      onConfirmed={() => {
        onConfirmed();
        setIsOpen(false);
      }}
    />
  );
}

describe("the confirmation dialog", () => {
  it("asks its question with Cancel holding focus, so Return never confirms by accident", async () => {
    render(<RemovalQuestion onConfirmed={() => {}} />);
    const dialog = await waitFor(() => screen.getByRole("dialog", { name: "Remove camera?" }));

    expect(dialog.textContent).toContain("The runtime unloads it and forgets it.");
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Cancel"));
  });

  it("confirms with its button, and closes with Cancel without confirming", async () => {
    const onConfirmed = vi.fn();
    render(<RemovalQuestion onConfirmed={onConfirmed} />);

    fireEvent.click(await waitFor(() => screen.getByRole("button", { name: "Cancel" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onConfirmed).not.toHaveBeenCalled();

    cleanup();
    render(<RemovalQuestion onConfirmed={onConfirmed} />);
    fireEvent.click(await waitFor(() => screen.getByRole("button", { name: "Remove" })));
    expect(onConfirmed).toHaveBeenCalledOnce();
  });

  it("names its no button with the question's own words, which still holds focus and closes without confirming", async () => {
    const onConfirmed = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmationDialog
        isOpen
        onOpenChange={onOpenChange}
        question={{ title: "Tato Studio is now version 0.69.0", explanation: "Each project's dependencies update on their own.", confirmWords: "Release Notes", dismissWords: "OK" }}
        onConfirmed={onConfirmed}
      />,
    );

    await waitFor(() => expect(document.activeElement?.textContent).toBe("OK"));
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("stays open with its pending words in the confirm button's place while its action runs, Cancel and Escape doing nothing", async () => {
    const onOpenChange = vi.fn();
    const onConfirmed = vi.fn();
    render(
      <ConfirmationDialog
        isOpen
        onOpenChange={onOpenChange}
        question={{ title: "Update “camera” and open it?", explanation: "Updating reinstalls its packages.", confirmWords: "Update and open" }}
        onConfirmed={onConfirmed}
        pendingWords="Updating…"
        otherAction={{ words: "Open anyway", onPressed: () => {} }}
      />,
    );
    const dialog = await waitFor(() => screen.getByRole("dialog", { name: "Update “camera” and open it?" }));

    expect(dialog.textContent).toContain("Updating…");
    expect(screen.queryByText("Update and open")).toBeNull();
    expect(screen.queryByText("Open anyway")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel: Updating…" }));
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("says why its action was refused, with another way on between its two buttons", async () => {
    const onOtherActionPressed = vi.fn();
    render(
      <ConfirmationDialog
        isOpen
        onOpenChange={() => {}}
        question={{ title: "Update “camera” and open it?", explanation: "Updating reinstalls its packages.", confirmWords: "Update and open" }}
        onConfirmed={() => {}}
        refusal={{ lead: "The project wasn't updated:", words: "No solution found" }}
        otherAction={{ words: "Open anyway", onPressed: onOtherActionPressed, dataAttributes: { "data-project-update-action": "open-anyway" } }}
      />,
    );
    await waitFor(() => screen.getByRole("dialog"));

    expect(document.querySelector("[data-confirmation-dialog-refusal]")?.textContent).toBe("The project wasn't updated: No solution found");
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Cancel", "Open anyway", "Update and open"]);
    fireEvent.click(document.querySelector<HTMLElement>('[data-project-update-action="open-anyway"]') ?? expect.unreachable("no other action"));
    expect(onOtherActionPressed).toHaveBeenCalledOnce();
  });
});
