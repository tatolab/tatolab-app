import { cn } from "cn";
import type { PerformanceRecordingMeshes, PerformanceRecordingShaderNumbers, TotalOfARecordedMesh, TotalOfARecordedShaderNumber } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ArrowDown } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { countWords } from "./recorded_words";

/** What one row of a table of counts says of itself: what was counted, in which pass of which node. */
interface WhatWasCounted {
  name: string;
  pass: string;
  node: string;
}

/** A column of figures, the highest first once its heading is pressed. */
interface ColumnOfCounts<Row> {
  heading: string;
  /** What the heading leaves unsaid. */
  explanation: string;
  figure: (row: Row) => number;
  /** `figure` in words; a whole number as it is when absent. */
  words?: (figure: number) => string;
}

const upToTwoDecimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** `figure` to two decimals, one too small for them told from none. */
function smallFigureWords(figure: number): string {
  return figure > 0 && figure < 0.005 ? "under 0.01" : upToTwoDecimals.format(figure);
}

/** How many triangles were drawn of `total` for each run of the pixel shader: endless for one drawn whose pixels never ran it. */
function trianglesForEachRun({ triangles, pixel_shader_runs: runs }: TotalOfARecordedMesh): number {
  if (triangles === 0) return 0;
  return runs === 0 ? Number.POSITIVE_INFINITY : triangles / runs;
}

const COLUMNS_OF_MESHES: readonly ColumnOfCounts<TotalOfARecordedMesh>[] = [
  { heading: "Triangles per run", explanation: "How many triangles were drawn of it for each run of the pixel shader", figure: trianglesForEachRun, words: (figure) => (Number.isFinite(figure) ? smallFigureWords(figure) : "no runs") },
  { heading: "Triangles", explanation: "How many triangles were drawn of it in all", figure: (mesh) => mesh.triangles },
  { heading: "After clipping", explanation: "How many triangles were left once those outside the picture were dropped and those across its edge cut, which can make several of one", figure: (mesh) => mesh.triangles_after_clipping },
  { heading: "Pixel runs", explanation: "How many times the pixel shader ran for it in all", figure: (mesh) => mesh.pixel_shader_runs },
  { heading: "Instances", explanation: "The most instances of it the pass drew at once", figure: (mesh) => mesh.instances },
  { heading: "Passes", explanation: "How many times the pass ran and was counted", figure: (mesh) => mesh.counted_in_passes },
];

const COLUMNS_OF_SHADER_NUMBERS: readonly ColumnOfCounts<TotalOfARecordedShaderNumber>[] = [
  { heading: "Average", explanation: "The average of it over every time it was told", figure: (number) => number.average, words: smallFigureWords },
  { heading: "Most", explanation: "The most that was told at once", figure: (number) => number.most },
  { heading: "Times told", explanation: "How many times a run of the pixel shader told it in all", figure: (number) => number.told },
  { heading: "Passes", explanation: "How many times the pass ran and told it", figure: (number) => number.counted_in_passes },
];

/** What was counted over the whole recording, a row each, in the order of `rows` until a heading is pressed. */
function CountsTable<Row>({ rows, whatOf, columns, nameHeading, more, moreWords }: { rows: readonly Row[]; whatOf: (row: Row) => WhatWasCounted; columns: readonly ColumnOfCounts<Row>[]; nameHeading: string; more: boolean; moreWords: string }) {
  const [sortedBy, setSortedBy] = useState<ColumnOfCounts<Row> | null>(null);
  const sorted = useMemo(() => {
    const placed = rows.map((row, place) => ({ row, place }));
    if (sortedBy === null) return placed;
    return placed.sort((one, other) => {
      const [figure, otherFigure] = [sortedBy.figure(one.row), sortedBy.figure(other.row)];
      // Two that are endless are equal, which their difference does not say.
      return figure === otherFigure ? 0 : otherFigure - figure;
    });
  }, [rows, sortedBy]);
  return (
    <>
      <p className="sticky left-0 w-fit px-3 py-1.5 text-2xs text-fg-3">Counted over the whole recording.</p>
      <table className="w-full table-fixed border-collapse text-2xs" data-recording-counted="">
        <thead className="sticky top-0 z-1 bg-studio-area-header text-fg-3">
          <tr>
            <th scope="col" className="sticky left-0 w-48 bg-studio-area-header py-1 pl-3 text-left font-normal @2xl/recording-timeline:w-64">
              {nameHeading}
            </th>
            <th scope="col" className="w-28 py-1 text-left font-normal">
              Pass
            </th>
            <th scope="col" className="hidden w-28 py-1 text-left font-normal @2xl/recording-timeline:table-cell">
              Node
            </th>
            {columns.map((column) => {
              const isSortedBy = column === sortedBy;
              return (
                <th key={column.heading} scope="col" aria-sort={isSortedBy ? "descending" : undefined} className="w-26 py-1 text-right font-normal last:pr-3">
                  <button type="button" title={column.explanation} onClick={() => setSortedBy(column)} className={cn("inline-flex items-center gap-0.5 rounded-sm outline-none hover:text-fg focus-visible:ring-1 focus-visible:ring-ring", isSortedBy && "text-fg")}>
                    {isSortedBy && <ArrowDown className="size-3" strokeWidth={1.75} aria-hidden />}
                    {column.heading}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ row, place }) => {
            const { name, pass, node } = whatOf(row);
            return (
              <tr key={place} className="group/counted border-t border-line text-fg-2 hover:bg-hover">
                <td className="sticky left-0 truncate bg-studio-area bg-linear-0 py-1 pr-2 pl-3 text-fg group-hover/counted:from-hover group-hover/counted:to-hover" title={name}>
                  {name}
                </td>
                <td className="truncate py-1 pr-2" title={`${pass}, ${node}`}>
                  {pass}
                </td>
                <td className="hidden truncate py-1 pr-2 @2xl/recording-timeline:table-cell" title={node}>
                  {node}
                </td>
                {columns.map((column) => (
                  <td key={column.heading} className={cn("py-1 text-right tabular-nums last:pr-3", column === sortedBy && "text-fg")}>
                    {(column.words ?? countWords)(column.figure(row))}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {more && <p className="px-3 py-1.5 text-2xs text-fg-3">{moreWords}</p>}
    </>
  );
}

/** What the graphics card counted of each mesh in each pass that drew it, those with the most triangles for each run of the pixel shader first. */
export const MeshesTable = memo(function MeshesTable({ meshes: { meshes, more } }: { meshes: PerformanceRecordingMeshes }) {
  if (meshes.length === 0) return <p className="px-3 py-2.5 text-2xs text-fg-3">No mesh was drawn.</p>;
  return <CountsTable rows={meshes} whatOf={({ mesh, pass, node }) => ({ name: mesh ?? "All without a name", pass, node })} columns={COLUMNS_OF_MESHES} nameHeading="Mesh" more={more} moreWords={`The ${countWords(meshes.length)} with the most triangles for each run are shown.`} />;
});

/** What the pixel shader of each pass told of each of its numbers, by node, pass and name. */
export const ShaderNumbersTable = memo(function ShaderNumbersTable({ numbers: { numbers, more } }: { numbers: PerformanceRecordingShaderNumbers }) {
  if (numbers.length === 0) return <p className="px-3 py-2.5 text-2xs text-fg-3">No shader told a number. The first recording that counts them has shaders built for it as the project runs, which can take a minute or more: record again.</p>;
  return <CountsTable rows={numbers} whatOf={({ number, pass, node }) => ({ name: number, pass, node })} columns={COLUMNS_OF_SHADER_NUMBERS} nameHeading="Number" more={more} moreWords={`The first ${countWords(numbers.length)} are shown.`} />;
});
