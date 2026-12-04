// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProgressDialog } from "./progress_dialog";

afterEach(cleanup);

describe("ProgressDialog", () => {
  it("holds its work's sweep, name and detail over the window, and stays up through Escape until the work closes it", async () => {
    const { rerender } = render(<ProgressDialog isOpen label="Closing Night Show" detail="Ending its streams." data-dialog-under-test="" />);
    expect(screen.getByRole("dialog", { name: "Closing Night Show" })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Closing Night Show" }).getAttribute("aria-valuenow")).toBeNull();
    expect(screen.getByText("Ending its streams.")).toBeTruthy();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Closing Night Show" })).toBeTruthy();

    rerender(<ProgressDialog isOpen={false} label="Closing Night Show" detail="Ending its streams." />);
    await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
  });
});
