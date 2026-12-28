import { useEffect, useRef, useState } from "react";

/** How often the seconds since the last hit are read again. */
const READ_EACH_MS = 100;

/** `seconds` since the last hit in words: "hit 0.2 s ago", then "hit 12 s ago" and "hit 3 min ago" as the tenths and the seconds stop mattering. */
export function lastHitWords(seconds: number): string {
  if (seconds < 10) return `hit ${seconds.toFixed(1)} s ago`;
  if (seconds < 120) return `hit ${Math.floor(seconds)} s ago`;
  return `hit ${Math.floor(seconds / 60)} min ago`;
}

/**
 * How long ago an Instances node's Spawn last fired, counting while it is shown: `lastSpawnedAtSeconds` is the project time the node reports
 * it fired at, so the count starts over each time that changes. Nothing states the project's time now, so a hit from before this was shown
 * is said to be earlier. While the project's time is held, the count stands still with it.
 */
export function SpawnLastHit({ lastSpawnedAtSeconds, isTimeHeld }: { lastSpawnedAtSeconds: number; isTimeHeld: boolean }) {
  const [hitShown, setHitShown] = useState(lastSpawnedAtSeconds);
  const [secondsSince, setSecondsSince] = useState<number | null>(null);
  if (hitShown !== lastSpawnedAtSeconds) {
    setHitShown(lastSpawnedAtSeconds);
    setSecondsSince(0);
  }
  const readLastAtMs = useRef<number | null>(null);
  useEffect(() => {
    if (isTimeHeld) return;
    readLastAtMs.current = performance.now();
    const reading = setInterval(() => {
      const nowMs = performance.now();
      const elapsedSeconds = (nowMs - (readLastAtMs.current ?? nowMs)) / 1000;
      readLastAtMs.current = nowMs;
      setSecondsSince((before) => (before === null ? null : before + elapsedSeconds));
    }, READ_EACH_MS);
    return () => clearInterval(reading);
  }, [isTimeHeld, lastSpawnedAtSeconds]);
  return (
    <span className="truncate text-xs text-fg-2 tabular-nums" data-properties-spawn-last-hit="">
      {secondsSince === null ? "hit earlier" : lastHitWords(secondsSince)}
    </span>
  );
}
