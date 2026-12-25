import { describe, expect, it } from "vitest";
import { fileOfUri, fileUriOf, lastNameOfThePath, namesInThePath, pathInsideTheFolder, projectVenvPythonOf } from "./paths_on_this_computer";

describe("a path's names", () => {
  it("are read between the separators of the system the path is from", () => {
    expect(namesInThePath("/home/ada/my projects/lens/")).toEqual(["home", "ada", "my projects", "lens"]);
    expect(namesInThePath("C:\\Users\\ada\\my projects\\lens")).toEqual(["C:", "Users", "ada", "my projects", "lens"]);
    expect(namesInThePath("\\\\studio-nas\\shows\\lens")).toEqual(["studio-nas", "shows", "lens"]);
  });

  it("end with the file's or the folder's own", () => {
    expect(lastNameOfThePath("/home/ada/lens")).toBe("lens");
    expect(lastNameOfThePath("C:\\Users\\ada\\lens\\")).toBe("lens");
    expect(lastNameOfThePath("nodes/tint.py")).toBe("tint.py");
    expect(lastNameOfThePath("/")).toBe("/");
  });

  it("may hold a backslash where / separates them", () => {
    expect(lastNameOfThePath("/home/ada/left\\right")).toBe("left\\right");
  });
});

describe("a path inside a folder", () => {
  it("takes the folder's own separator", () => {
    expect(pathInsideTheFolder("/home/ada/lens/", "nodes/tint.py")).toBe("/home/ada/lens/nodes/tint.py");
    expect(pathInsideTheFolder("C:\\Users\\ada\\lens", "nodes/tint.py")).toBe("C:\\Users\\ada\\lens\\nodes\\tint.py");
    expect(pathInsideTheFolder("C:\\", "/lens")).toBe("C:\\lens");
  });
});

describe("a project's interpreter", () => {
  it("sits where each system's virtual environments keep it", () => {
    expect(projectVenvPythonOf("/home/ada/lens")).toBe("/home/ada/lens/.venv/bin/python");
    expect(projectVenvPythonOf("C:\\Users\\ada\\lens")).toBe("C:\\Users\\ada\\lens\\.venv\\Scripts\\python.exe");
  });
});

describe("a file URI", () => {
  it.each([
    ["/home/ada/my projects/tint.py", "file:///home/ada/my%20projects/tint.py"],
    ["C:\\Users\\ada\\my projects\\tint.py", "file:///C%3A/Users/ada/my%20projects/tint.py"],
    ["\\\\studio-nas\\shows\\tint.py", "file://studio-nas/shows/tint.py"],
  ])("names %s and is read back as the same path", (file, uri) => {
    expect(fileUriOf(file)).toBe(uri);
    expect(fileOfUri(uri)).toBe(file);
  });

  it("naming its drive in lower case, as Pyright does, is read back in upper case", () => {
    expect(fileOfUri("file:///c%3A/Users/ada/tint.py")).toBe("C:\\Users\\ada\\tint.py");
  });

  it("is told from any other, and from one that does not decode", () => {
    expect(fileOfUri("untitled:Untitled-1")).toBeNull();
    expect(fileOfUri("file:///home/%E0%A4%A")).toBeNull();
  });
});
