import { useEffect, useMemo, useRef, useState } from "react";
import { instanceNearest, instancesSeenFlat, numbersOfTheInstance, type InstancesColumnRead } from "./instances_rows";

/** How much of the drawing's shorter side the instances fill, and how wide a dot and the ring around the one selected are, in points. */
const FILLED_SHARE = 0.86;
const DOT_WIDTH = 5;
const RING_WIDTH = 13;
/** How far from a dot, in points, a click still selects it. */
const CLICK_REACH = 12;

/** `share` of the light, as one of a color's channels in CSS. */
const channelOf = (share: number | undefined): number => Math.round(Math.min(1, Math.max(0, share ?? 1)) * 255);

/** Each instance as a dot where `positions` places it, seen flat along the axis they spread the least along, in its color where `colors` gives one; a click on a dot selects it. */
export function InstancesDots({
  positions,
  colors,
  count,
  selectedInstance,
  onInstanceSelected,
}: {
  positions: InstancesColumnRead;
  colors: InstancesColumnRead | null;
  count: number;
  selectedInstance: number | null;
  onInstanceSelected: (instance: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const seen = useMemo(() => instancesSeenFlat(positions, count), [positions, count]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const observer = new ResizeObserver(() => setSize({ width: canvas.clientWidth, height: canvas.clientHeight }));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  const filled = Math.min(size.width, size.height) * FILLED_SHARE;
  const leftOfThem = (size.width - filled) / 2;
  const topOfThem = (size.height - filled) / 2;

  useEffect(() => {
    const canvas = canvasRef.current;
    const drawing = canvas?.getContext("2d") ?? null;
    if (canvas === null || drawing === null) return;
    const pixelsPerPoint = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * pixelsPerPoint);
    canvas.height = Math.round(size.height * pixelsPerPoint);
    drawing.setTransform(pixelsPerPoint, 0, 0, pixelsPerPoint, 0, 0);
    if (seen === null) return;
    const textColor = getComputedStyle(canvas).color;
    for (let row = 0; row * 2 < seen.places.length; row += 1) {
      const across = leftOfThem + (seen.places[row * 2] ?? 0) * filled;
      const down = topOfThem + (1 - (seen.places[row * 2 + 1] ?? 0)) * filled;
      const [red, green, blue] = colors === null ? [] : numbersOfTheInstance(colors, row);
      drawing.fillStyle = red === undefined ? textColor : `rgb(${channelOf(red)} ${channelOf(green)} ${channelOf(blue)})`;
      drawing.fillRect(across - DOT_WIDTH / 2, down - DOT_WIDTH / 2, DOT_WIDTH, DOT_WIDTH);
      if (row !== selectedInstance) continue;
      drawing.strokeStyle = textColor;
      drawing.lineWidth = 2;
      drawing.strokeRect(across - RING_WIDTH / 2, down - RING_WIDTH / 2, RING_WIDTH, RING_WIDTH);
    }
  }, [seen, colors, selectedInstance, size, filled, leftOfThem, topOfThem]);

  return (
    <div className="relative min-h-0 flex-1">
      <canvas
        ref={canvasRef}
        aria-label={`${count} instances as dots`}
        className="absolute inset-0 h-full w-full text-fg"
        data-viewer-instances-dots={count}
        onClick={(event) => {
          if (seen === null || filled <= 0) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          const instance = instanceNearest(seen, (event.clientX - bounds.left - leftOfThem) / filled, 1 - (event.clientY - bounds.top - topOfThem) / filled, CLICK_REACH / filled);
          if (instance !== null) onInstanceSelected(instance);
        }}
      />
      <span className="pointer-events-none absolute bottom-2 left-3 text-2xs text-fg-3">
        {seen === null ? "Positions can't be drawn as dots." : `${seen.across_axis} across, ${seen.up_axis} ${seen.up_axis === "Z" ? "down" : "up"}`}
      </span>
    </div>
  );
}
