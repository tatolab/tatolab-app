import path from "node:path";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { SUPPLIED_MODULES_IMPORT_MAP_TEXT } from "@tatolab/tato-app-view-sdk/supplied_modules";
import { expect, test } from "vitest";
import {
  builtWindowFileForRequest,
  inlineScriptHashSources,
  isASuppliedModuleUrl,
  isACommandFromTheWindowsOwnPage,
  isAPermissionTheWindowLetsAViewAsk,
  mediaTypesOfAPermissionCheck,
  isAViewPageTheWindowFrames,
  isOnTheWindowPagesOwnLocation,
  TATOLAB_WINDOW_PAGE_URL,
  windowPageContentSecurityPolicy,
} from "./tatolab_window_page_source.js";

test("a request on the app's origin reads its file from the built window, and the root reads index.html", () => {
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://app/index.html")).toBe(path.normalize("/app/out/renderer/index.html"));
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://app/")).toBe(path.normalize("/app/out/renderer/index.html"));
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://app/assets/index-1a2b.js?v=1")).toBe(path.normalize("/app/out/renderer/assets/index-1a2b.js"));
});

test("a request off the app's origin or out of the built window reads nothing", () => {
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://elsewhere/index.html")).toBeNull();
  expect(builtWindowFileForRequest("/app/out/renderer", "https://app/index.html")).toBeNull();
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://app/%2F..%2F..%2Fetc%2Fpasswd")).toBeNull();
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://app/%E0%A4%A")).toBeNull();
});

test("an encoded dot-segment is folded by the URL and stays inside the built window", () => {
  expect(builtWindowFileForRequest("/app/out/renderer", "tatolab-app://app/%2e%2e/%2e%2e/etc/passwd")).toBe(path.normalize("/app/out/renderer/etc/passwd"));
});

test("the window navigates only on its own page's scheme and host, never to a file, data, another host or a web page", () => {
  const windowPageUrl = "tatolab-app://app/index.html";
  expect(isOnTheWindowPagesOwnLocation(windowPageUrl, "tatolab-app://app/index.html?comp=main")).toBe(true);
  expect(isOnTheWindowPagesOwnLocation(windowPageUrl, "tatolab-app://app/assets/index.js")).toBe(true);
  for (const navigationUrl of ["file:///etc/passwd", "data:text/html,hi", "tatolab-app://elsewhere/", "https://app/", "not a url"]) {
    expect(isOnTheWindowPagesOwnLocation(windowPageUrl, navigationUrl)).toBe(false);
  }
  expect(isOnTheWindowPagesOwnLocation("http://localhost:1420/", "http://localhost:1420/?state=stopped")).toBe(true);
  expect(isOnTheWindowPagesOwnLocation("http://localhost:1420/", "http://localhost:1421/")).toBe(false);
});

test("the policy allows an inline script only by its hash: the window page holds none, and each core view's page holds the supplied modules' import map", () => {
  const windowPageHtml = readFileSync(new URL("../renderer/index.html", import.meta.url), "utf8");
  const importMapHashSource = `'sha256-${createHash("sha256").update(SUPPLIED_MODULES_IMPORT_MAP_TEXT).digest("base64")}'`;
  expect(inlineScriptHashSources(windowPageHtml)).toEqual([]);
  expect(windowPageContentSecurityPolicy(windowPageHtml)).toBe(
    `default-src 'self'; script-src 'self' ${importMapHashSource}; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; frame-src tatolab-app://app/core_views/ tatolab-app://app/project_views/; object-src 'none'; base-uri 'self'`,
  );
  const pageWithAnInlineScript = "<script>document.title = 'x';</script>";
  expect(inlineScriptHashSources(pageWithAnInlineScript)).toEqual([`'sha256-${createHash("sha256").update("document.title = 'x';").digest("base64")}'`]);
});


test("the supplied modules are asked for at /studio_sdk/ on the window page's scheme, and nowhere else", () => {
  expect(isASuppliedModuleUrl("tatolab-app://app/studio_sdk/index.js")).toBe(true);
  expect(isASuppliedModuleUrl("tatolab-app://app/studio_sdk/chunks/pin_type_readings-dLOFjpCe.js")).toBe(true);
  expect(isASuppliedModuleUrl("tatolab-app://app/core_views/outliner/index.html")).toBe(false);
  expect(isASuppliedModuleUrl("tatolab-app://elsewhere/studio_sdk/index.js")).toBe(false);
  expect(isASuppliedModuleUrl("http://localhost:5173/studio_sdk/index.js")).toBe(false);
});

test("a command is answered only from the window page's own top frame, never a frame it embeds, a frame already gone or another page", () => {
  const windowPageUrl = "tatolab-app://app/index.html";
  expect(isACommandFromTheWindowsOwnPage(windowPageUrl, "tatolab-app://app/index.html", true)).toBe(true);
  expect(isACommandFromTheWindowsOwnPage(windowPageUrl, "tatolab-app://app/index.html", false)).toBe(false);
  expect(isACommandFromTheWindowsOwnPage(windowPageUrl, null, true)).toBe(false);
  expect(isACommandFromTheWindowsOwnPage(windowPageUrl, "https://example.com/", true)).toBe(false);
});

test("the window frames its core views' pages on its own location, and project views' files served on its scheme, and nothing else", () => {
  expect(isAViewPageTheWindowFrames(TATOLAB_WINDOW_PAGE_URL, "tatolab-app://app/core_views/outliner/index.html")).toBe(true);
  expect(isAViewPageTheWindowFrames("http://localhost:5173/", "http://localhost:5173/core_views/library/index.html")).toBe(true);
  expect(isAViewPageTheWindowFrames(TATOLAB_WINDOW_PAGE_URL, "tatolab-app://app/project_views/L2hvbWUvc2FtL3N0cmVhbXMvbmlnaHQtc2hvdw/views/deck/index.html")).toBe(true);
  expect(isAViewPageTheWindowFrames("http://localhost:5173/", "tatolab-app://app/project_views/L2hvbWUvc2FtL3N0cmVhbXMvbmlnaHQtc2hvdw/views/deck/index.html")).toBe(true);
  expect(isAViewPageTheWindowFrames(TATOLAB_WINDOW_PAGE_URL, "tatolab-app://app/index.html")).toBe(false);
  expect(isAViewPageTheWindowFrames(TATOLAB_WINDOW_PAGE_URL, "tatolab-app://app/views/deck/index.html")).toBe(false);
  expect(isAViewPageTheWindowFrames("http://localhost:5173/", "http://localhost:5173/project_views/L2hvbWU/views/deck/index.html")).toBe(false);
  expect(isAViewPageTheWindowFrames(TATOLAB_WINDOW_PAGE_URL, "https://example.com/core_views/outliner/index.html")).toBe(false);
  expect(isAViewPageTheWindowFrames(TATOLAB_WINDOW_PAGE_URL, "not a url")).toBe(false);
});

test("the window lets a view's page ask the system for a camera and a microphone, and nothing else, and never the window page itself", () => {
  const projectViewPage = "tatolab-app://app/project_views/L2hvbWUvc2FtL3N0cmVhbXMvbmlnaHQtc2hvdw/views/deck/index.html";
  const coreViewPage = "tatolab-app://app/core_views/viewer/index.html";
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "media", projectViewPage, ["video", "audio"])).toBe(true);
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "media", coreViewPage, ["audio"])).toBe(true);
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "media", projectViewPage, [])).toBe(false);
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "display-capture", projectViewPage, [])).toBe(false);
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "geolocation", projectViewPage, [])).toBe(false);
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "media", TATOLAB_WINDOW_PAGE_URL, ["video"])).toBe(false);
  expect(isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "media", "https://example.com/", ["video"])).toBe(false);
});

test("a permission check for a camera or a microphone is let through, and one for any other capture or for no capture is refused", () => {
  const projectViewPage = "tatolab-app://app/project_views/L2hvbWUvc2FtL3N0cmVhbXMvbmlnaHQtc2hvdw/views/deck/index.html";
  const checkOf = (mediaType: string | undefined) => isAPermissionTheWindowLetsAViewAsk(TATOLAB_WINDOW_PAGE_URL, "media", projectViewPage, mediaTypesOfAPermissionCheck(mediaType));
  expect(checkOf("video")).toBe(true);
  expect(checkOf("audio")).toBe(true);
  expect(checkOf("unknown")).toBe(false);
  expect(checkOf(undefined)).toBe(false);
});
