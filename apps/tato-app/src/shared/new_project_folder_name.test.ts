import { expect, test } from "vitest";
import { newProjectFolderNameRefusal, newProjectFolderNameSuggestedBy } from "./new_project_folder_name.js";

test("a_name_every_system_takes_as_a_folder_is_a_projects_name", () => {
  for (const name of ["lens", "Untitled project 2", "été 2027", "console", "com10", "v1.2"]) expect(newProjectFolderNameRefusal(name)).toBeNull();
});

test("a_name_windows_takes_for_no_folder_is_refused_on_every_system", () => {
  expect(newProjectFolderNameRefusal("lights\\left")).toBe("A project's name can't hold a \\, which Windows refuses.");
  expect(newProjectFolderNameRefusal("take 1:2")).toBe("A project's name can't hold a :, which Windows refuses.");
  expect(newProjectFolderNameRefusal("lights\tleft")).toBe("A project's name can't hold a control character.");
  expect(newProjectFolderNameRefusal("lens.")).toBe("A project's name can't end with a dot, which Windows drops.");
  expect(newProjectFolderNameRefusal("aux")).toBe("A project can't be named aux, which Windows keeps for a device.");
  expect(newProjectFolderNameRefusal("COM1.old")).toBe("A project can't be named COM1.old, which Windows keeps for a device.");
});

test("a_name_from_elsewhere_is_suggested_as_one_a_folder_takes", () => {
  expect(newProjectFolderNameSuggestedBy("Camera halftone")).toBe("Camera halftone");
  expect(newProjectFolderNameSuggestedBy("Take 2: lights")).toBe("Take 2 lights");
  expect(newProjectFolderNameSuggestedBy("What's next?")).toBe("What's next");
  expect(newProjectFolderNameSuggestedBy(".Vol. 1/2.")).toBe("Vol. 1 2");
  expect(newProjectFolderNameSuggestedBy("???")).toBeNull();
  expect(newProjectFolderNameSuggestedBy("Aux")).toBeNull();
});
