import { afterEach, expect, it } from "vitest";
import { EDITS_NOT_SAVED_IN_LOCAL_STORAGE } from "./code_edits_not_saved_in_local_storage";

const COMP_PY = "/home/sam/shows/night/comp.py";
const EDITS = { text: "a = 2\n", based_on_version: "1" };

afterEach(() => localStorage.clear());

it("keeps a file's edits once the window's session is gone, until they are forgotten", () => {
  EDITS_NOT_SAVED_IN_LOCAL_STORAGE.keep(COMP_PY, EDITS);
  sessionStorage.clear();
  expect(EDITS_NOT_SAVED_IN_LOCAL_STORAGE.editsOf(COMP_PY)).toEqual(EDITS);
  EDITS_NOT_SAVED_IN_LOCAL_STORAGE.forget(COMP_PY);
  expect(EDITS_NOT_SAVED_IN_LOCAL_STORAGE.editsOf(COMP_PY)).toBeNull();
});

it("answers none for what does not read as edits", () => {
  localStorage.setItem(`tatolab.code.edits_not_saved:${COMP_PY}`, "{");
  expect(EDITS_NOT_SAVED_IN_LOCAL_STORAGE.editsOf(COMP_PY)).toBeNull();
});
