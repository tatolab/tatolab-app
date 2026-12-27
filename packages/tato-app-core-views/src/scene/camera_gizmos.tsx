import type { PointerEvent as ReactPointerEvent } from "react";
import { cameraOutlineDrawn, pictureInTheView } from "./camera_outline";
import type { CameraSeen, EditorViewReported, PointInTheView } from "./editor_view_report";

const pointsText = (line: readonly PointInTheView[]) => line.map((point) => `${point.x},${point.y}`).join(" ");

/** Every camera of the scene drawn, each as the outline of what it sees, the mark over its top filled for the one the node's own picture is seen through, the one at `selectedPath` marked; a press on one is told to `onPressed`. */
export function CameraGizmos({ reported, cameras, selectedPath, onPressed }: { reported: EditorViewReported; cameras: readonly CameraSeen[]; selectedPath: string | null; onPressed: (camera: CameraSeen, event: ReactPointerEvent<SVGElement>) => void }) {
  return (
    <g data-scene-cameras={cameras.length}>
      {cameras.map((camera) => {
        const outline = cameraOutlineDrawn(reported, camera);
        if (outline === null) return null;
        const isSelected = camera.path === selectedPath;
        const drawn = [...outline.lines, [...outline.picture, ...outline.picture.slice(0, 1)], [...outline.top_mark, ...outline.top_mark.slice(0, 1)]];
        return (
          <g
            key={camera.path}
            data-scene-camera={camera.path}
            data-scene-camera-selected={isSelected ? "" : undefined}
            data-scene-camera-looked-through={camera.looked_through ? "" : undefined}
            className={`cursor-pointer ${isSelected ? "fill-brand stroke-brand" : "fill-fg stroke-fg"}`}
            onPointerDown={(event) => onPressed(camera, event)}
          >
            <polygon points={pointsText(outline.picture)} fillOpacity={0} strokeOpacity={0} strokeWidth={14} vectorEffect="non-scaling-stroke" pointerEvents="all" />
            <circle cx={outline.at.x} cy={outline.at.y} r={12} fillOpacity={0} stroke="none" pointerEvents="all" />
            {drawn.map((line, index) => (
              <polyline key={`halo-${index}`} points={pointsText(line)} fill="none" stroke="var(--studio-viewer)" strokeOpacity={0.7} strokeWidth={isSelected ? 5 : 4} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ))}
            {drawn.map((line, index) => (
              <polyline key={index} points={pointsText(line)} fill="none" strokeWidth={isSelected ? 2 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ))}
            {camera.looked_through && <polygon points={pointsText(outline.top_mark)} pointerEvents="none" />}
          </g>
        );
      })}
    </g>
  );
}

/** The edges of the picture of `camera`, which the editor view `reported` looks through, what lies outside it dimmed. */
export function PictureEdges({ reported, camera }: { reported: EditorViewReported; camera: CameraSeen }) {
  const { x, y, width, height } = pictureInTheView(reported, camera.sees);
  return (
    <g data-scene-picture-edges={camera.path} pointerEvents="none">
      <path d={`M0 0H${reported.width}V${reported.height}H0Z M${x} ${y}h${width}v${height}h${-width}Z`} fillRule="evenodd" fill="var(--studio-viewer)" fillOpacity={0.55} />
      <rect x={x} y={y} width={width} height={height} fill="none" className="stroke-fg" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </g>
  );
}
