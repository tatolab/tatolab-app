// A canvas as large as it is shown, painted again each time its painting or its size changes.

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/** The colors performance is drawn in, read off the design system's tokens. */
const COLOR_TOKENS = {
  runs: "--studio-recording-runs",
  steps: "--studio-recording-steps",
  graphics: "--studio-recording-graphics",
  notes: "--studio-recording-notes",
  eventsLost: "--studio-recording-events-lost",
  waitedForACore: "--studio-recording-waited-for-a-core",
  picture: "--studio-recording-picture",
  numbers: "--studio-recording-numbers",
  onTime: "--studio-recording-pictures-on-time",
  wrong: "--danger",
  read: "--studio-wire-read",
  passedOver: "--studio-wire-passed-over",
  dropped: "--warn",
  words: "--fg",
  quietWords: "--fg-2",
  line: "--studio-area-outline",
  tickLine: "--fg-4",
  heading: "--studio-tree-section",
  chosen: "--fg",
} as const;

export type PerformanceColors = Record<keyof typeof COLOR_TOKENS, string>;

/** A canvas as it is shown: its size in points, whatever the display's scale, and what it is drawn with. */
export interface CanvasMeasured {
  width: number;
  height: number;
  colors: PerformanceColors;
  fontFamily: string;
}

export interface CanvasToPaint extends CanvasMeasured {
  drawing: CanvasRenderingContext2D;
}

function measured(canvas: HTMLCanvasElement): CanvasMeasured {
  const style = getComputedStyle(canvas);
  const color = (key: keyof typeof COLOR_TOKENS): string => style.getPropertyValue(COLOR_TOKENS[key]).trim() || style.color;
  return {
    width: canvas.clientWidth,
    height: canvas.clientHeight,
    fontFamily: style.fontFamily,
    colors: {
      runs: color("runs"),
      steps: color("steps"),
      graphics: color("graphics"),
      notes: color("notes"),
      eventsLost: color("eventsLost"),
      waitedForACore: color("waitedForACore"),
      picture: color("picture"),
      numbers: color("numbers"),
      onTime: color("onTime"),
      wrong: color("wrong"),
      read: color("read"),
      passedOver: color("passedOver"),
      dropped: color("dropped"),
      words: color("words"),
      quietWords: color("quietWords"),
      line: color("line"),
      tickLine: color("tickLine"),
      heading: color("heading"),
      chosen: color("chosen"),
    },
  };
}

/** How large the canvas of `canvasRef` is shown, and what it is drawn with; `null` before it shows. */
export function useCanvasMeasured(canvasRef: RefObject<HTMLCanvasElement | null>): CanvasMeasured | null {
  const [canvasMeasured, setCanvasMeasured] = useState<CanvasMeasured | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const observer = new ResizeObserver(() => setCanvasMeasured(measured(canvas)));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasRef]);
  return canvasMeasured;
}

/** Paints the canvas of `canvasRef`, of the size `canvasMeasured`, with `paint` each time either changes. */
export function useCanvasPainting(canvasRef: RefObject<HTMLCanvasElement | null>, canvasMeasured: CanvasMeasured | null, paint: (canvas: CanvasToPaint) => void): void {
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const drawing = canvas?.getContext("2d") ?? null;
    if (canvas === null || drawing === null || canvasMeasured === null) return;
    const pixelsPerPoint = window.devicePixelRatio || 1;
    const [width, height] = [Math.round(canvasMeasured.width * pixelsPerPoint), Math.round(canvasMeasured.height * pixelsPerPoint)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    drawing.setTransform(pixelsPerPoint, 0, 0, pixelsPerPoint, 0, 0);
    drawing.clearRect(0, 0, canvasMeasured.width, canvasMeasured.height);
    paint({ drawing, ...canvasMeasured });
  }, [canvasRef, canvasMeasured, paint]);
}
