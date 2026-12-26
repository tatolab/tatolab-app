import type { PointerEvent as ReactPointerEvent } from "react";
import type { EditorViewReported, LightSeen, PointInTheView } from "./editor_view_report";
import { LIGHT_GLYPH_PIXELS, lightGlyphDrawn } from "./light_glyph";

const pointsText = (line: readonly PointInTheView[]) => line.map((point) => `${point.x},${point.y}`).join(" ");

/** Every light of the scene drawn, each as the shape of its kind with a line the way it shines, the one at `selectedPath` marked; a press on one is told to `onPressed`. */
export function LightGizmos({ reported, lights, selectedPath, onPressed }: { reported: EditorViewReported; lights: readonly LightSeen[]; selectedPath: string | null; onPressed: (light: LightSeen, event: ReactPointerEvent<SVGElement>) => void }) {
  return (
    <g data-scene-lights={lights.length}>
      {lights.map((light) => {
        const glyph = lightGlyphDrawn(reported, light);
        if (glyph === null) return null;
        const isSelected = light.path === selectedPath;
        return (
          <g key={light.path} data-scene-light={light.path} data-scene-light-kind={light.kind} data-scene-light-selected={isSelected ? "" : undefined} className="cursor-pointer" onPointerDown={(event) => onPressed(light, event)}>
            <circle cx={glyph.at.x} cy={glyph.at.y} r={LIGHT_GLYPH_PIXELS * 1.4} fillOpacity={0} pointerEvents="all" />
            {glyph.lines.map((line, index) => (
              <polyline key={`halo-${index}`} points={pointsText(line)} fill="none" stroke="var(--studio-viewer)" strokeOpacity={0.7} strokeWidth={isSelected ? 5 : 4} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ))}
            {glyph.lines.map((line, index) => (
              <polyline key={index} points={pointsText(line)} fill="none" className={isSelected ? "stroke-brand" : "stroke-fg"} strokeWidth={isSelected ? 2 : 1.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ))}
          </g>
        );
      })}
    </g>
  );
}
