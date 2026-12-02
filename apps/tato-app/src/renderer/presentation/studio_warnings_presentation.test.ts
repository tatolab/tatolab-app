import { expect, test } from "vitest";
import type { StudioWarning } from "../../shared/tatolab_backend_contract";
import { presentStudioWarning, studioWarningsButtonWordsOf, studioWarningWhoseDialogIsDue } from "./studio_warnings_presentation";

const X11_WARNING_SHOWN: StudioWarning = { kind: "viewer_frames_copied_on_x11", first_open_dialog_due: false, detail: null };

test("the X11 warning names the session and how to leave it", () => {
  expect(presentStudioWarning(X11_WARNING_SHOWN)).toEqual({
    title: "Running on X11",
    explanation:
      "Tato Studio is running on X11. Viewer performance may be reduced. Log in with the “Ubuntu” session (Wayland) from the gear on the login screen for full-speed viewers.",
    remedy: null,
  });
});

test("Tato Studio Camera waiting for approval opens where it is allowed", () => {
  expect(presentStudioWarning({ kind: "tato_studio_camera_waiting_for_approval", detail: null })).toEqual({
    title: "Allow Tato Studio Camera",
    explanation: "Other apps can't see Tato Studio Camera until you turn it on in System Settings › General › Login Items & Extensions › Camera Extensions.",
    remedy: { kind: "open_where_tato_studio_camera_is_allowed", words: "Open System Settings" },
  });
});

test("Tato Studio Camera that macOS did not start says to turn it off and on, and opens where", () => {
  expect(presentStudioWarning({ kind: "tato_studio_camera_not_running", detail: null })).toEqual({
    title: "Tato Studio Camera didn't start",
    explanation:
      "macOS didn't start Tato Studio Camera, so other apps can't see it. Turn it off and on again in System Settings › General › Login Items & Extensions › Camera Extensions.",
    remedy: { kind: "open_where_tato_studio_camera_is_allowed", words: "Open System Settings" },
  });
});

test("Tato Studio Camera refused says what macOS said", () => {
  expect(presentStudioWarning({ kind: "tato_studio_camera_refused", detail: "Move Tato Studio to the Applications folder and open it again" }).explanation).toBe(
    "Move Tato Studio to the Applications folder and open it again.",
  );
});

test("the warnings button counts what holds", () => {
  expect(studioWarningsButtonWordsOf([X11_WARNING_SHOWN])).toBe("1 warning");
  expect(studioWarningsButtonWordsOf([X11_WARNING_SHOWN, X11_WARNING_SHOWN])).toBe("2 warnings");
});

test("a warning's dialog is due only until it has been shown", () => {
  expect(studioWarningWhoseDialogIsDue([])).toBeNull();
  expect(studioWarningWhoseDialogIsDue([X11_WARNING_SHOWN])).toBeNull();
  expect(studioWarningWhoseDialogIsDue([{ ...X11_WARNING_SHOWN, first_open_dialog_due: true }])).toEqual({ ...X11_WARNING_SHOWN, first_open_dialog_due: true });
});
