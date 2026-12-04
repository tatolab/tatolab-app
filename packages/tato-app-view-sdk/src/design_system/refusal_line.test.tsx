// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { RefusalLine } from "./refusal_line";

afterEach(() => {
  cleanup();
});

it("shows the refusal's own words at once, after the lead", () => {
  render(<RefusalLine layout="bar" lead="camera:" words="/dev/video0 is busy" data-refusal="busy" />);
  const line = document.querySelector("[data-refusal='busy']");
  expect(line?.textContent).toBe("camera: /dev/video0 is busy");
  expect(line?.querySelector("details")).toBeNull();
});

it("keeps the refusal's own words behind Details, under the plain lead and what recovers from it, until the person opens it", () => {
  render(<RefusalLine layout="bar" lead="tint: A value it computes failed to build." words="the build of its computed value kernel failed: shader.wgsl:12" whatRecoversFromIt="Change an input the build read." wordsBehindDetails data-refusal="build" />);
  const line = document.querySelector("[data-refusal='build']");
  const details = line?.querySelector("details");
  expect(line?.getAttribute("role")).toBe("alert");
  expect(line?.textContent?.startsWith("tint: A value it computes failed to build. Change an input the build read.")).toBe(true);
  expect(details?.open).toBe(false);
  fireEvent.click(screen.getByText("Details"));
  expect(details?.open).toBe(true);
  expect(details?.textContent).toBe("Detailsthe build of its computed value kernel failed: shader.wgsl:12");
});
