import { VIEW_SIDES, type CameraPlacement, type ViewSide } from "./orbit_camera";
import { dot, normalized } from "./vectors";

const WIDGET_PIXELS = 84;
const AXIS_PIXELS = 30;
const AXES = [
  { name: "X", color: "var(--axis-x)" },
  { name: "Y", color: "var(--axis-y)" },
  { name: "Z", color: "var(--axis-z)" },
] as const;

/** The world's axes as the camera at `seenFrom` has them turned, the near ends over the far ones; pressing an end tells `onChosen` to look from that side. */
export function AxisWidget({ seenFrom, onChosen }: { seenFrom: CameraPlacement; onChosen: (side: ViewSide) => void }) {
  const middle = WIDGET_PIXELS / 2;
  const ends = [...VIEW_SIDES.map((side) => {
    const axisIndex = side.direction.findIndex((each) => each !== 0);
    const [right, up, near] = [dot(side.direction, normalized(seenFrom.axes[0])), dot(side.direction, normalized(seenFrom.axes[1])), dot(side.direction, normalized(seenFrom.axes[2]))];
    return { side, axis: AXES[axisIndex] ?? AXES[0], isPositive: side.direction[axisIndex] === 1, x: middle + right * AXIS_PIXELS, y: middle - up * AXIS_PIXELS, near };
  })].sort((a, b) => a.near - b.near);
  return (
    <div role="group" aria-label="Look from a side" className="absolute top-2 right-2" style={{ width: WIDGET_PIXELS, height: WIDGET_PIXELS }} onPointerDown={(event) => event.stopPropagation()} data-scene-axis-widget="">
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${WIDGET_PIXELS} ${WIDGET_PIXELS}`} aria-hidden="true">
        {ends.map((end) => end.isPositive && <line key={end.side.side} x1={middle} y1={middle} x2={end.x} y2={end.y} stroke={end.axis.color} strokeWidth={2} />)}
      </svg>
      {ends.map((end) => (
        <button
          key={end.side.side}
          type="button"
          aria-label={`Look from the ${end.side.side}`}
          title={`Look from the ${end.side.side}`}
          className={`absolute flex size-4.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[10px] leading-none font-semibold hover:brightness-125 ${end.isPositive ? "text-window" : "text-transparent"}`}
          style={{ left: end.x, top: end.y, borderColor: end.axis.color, backgroundColor: end.isPositive ? end.axis.color : `color-mix(in srgb, ${end.axis.color} 25%, var(--studio-viewer))` }}
          onClick={() => onChosen(end.side)}
          data-scene-look-from={end.side.side}
        >
          {end.axis.name}
        </button>
      ))}
    </div>
  );
}
