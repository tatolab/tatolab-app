import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { lastHitWords, SpawnLastHit } from "./spawn_last_hit";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const mountedRoots: Root[] = [];

beforeEach(() => void vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] }));
afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
});

test("reads tenths, then seconds, then minutes", () => {
  expect([0, 0.24, 9.94, 12.9, 119, 185].map(lastHitWords)).toEqual(["hit 0.0 s ago", "hit 0.2 s ago", "hit 9.9 s ago", "hit 12 s ago", "hit 119 s ago", "hit 3 min ago"]);
});

test("counts from each hit it sees, stands still while the project's time is held, and calls a hit from before it was shown earlier", () => {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  const show = (lastSpawnedAtSeconds: number, isTimeHeld = false) => act(() => root.render(<SpawnLastHit lastSpawnedAtSeconds={lastSpawnedAtSeconds} isTimeHeld={isTimeHeld} />));
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  show(3);
  wait(1000);
  expect(holder.textContent).toBe("hit earlier");
  show(5);
  expect(holder.textContent).toBe("hit 0.0 s ago");
  wait(200);
  expect(holder.textContent).toBe("hit 0.2 s ago");
  show(5, true);
  wait(5000);
  expect(holder.textContent, "held").toBe("hit 0.2 s ago");
  show(5);
  wait(1000);
  expect(holder.textContent, "carried on").toBe("hit 1.2 s ago");
  show(9);
  expect(holder.textContent, "hit again").toBe("hit 0.0 s ago");
});
