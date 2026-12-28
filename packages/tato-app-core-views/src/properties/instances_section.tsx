import { PropertyRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { copyPickedOfTheNode, copyPickedWords, copyPlaceWords, copySizeWords } from "../scene/copy_picked";
import { instancesCountRuleWords, instancesCountWords, instancesReportedBy } from "../shared/instances_node";

/**
 * How many copies the selected Instances node draws now and what decides it, with the copy last picked in the Scene view: which one it
 * is, where and how large, each following the frame drawn. Nothing for a node that reports no copies.
 */
export function InstancesSection({ graph, node }: { graph: CompGraph; node: CompGraphNode }) {
  const reported = instancesReportedBy(node);
  if (reported === null) return null;
  const picked = copyPickedOfTheNode(graph, node);
  return (
    <PropertySection title="Instances" hasColumnRules data-properties-section="instances">
      <PropertyRow label="Drawn" data-properties-instances-drawn={reported.count}>
        {() => (
          <span className="flex min-w-0 flex-col gap-0.5 py-1 text-xs">
            <span className="tabular-nums">{instancesCountWords(graph, node, reported)}</span>
            <span className="text-fg-3" data-properties-instances-count-rule="">{instancesCountRuleWords(graph, node, reported)}</span>
          </span>
        )}
      </PropertyRow>
      {picked === "left" && (
        <PropertyRow label="Picked" data-properties-instance-picked="left">
          {() => <span className="text-xs text-fg-3">The instance picked has left.</span>}
        </PropertyRow>
      )}
      {picked !== null && picked !== "left" && (
        <>
          <PropertyRow label="Picked" data-properties-instance-picked={picked.index}>
            {() => <span className="text-xs tabular-nums">{copyPickedWords(node, picked)}</span>}
          </PropertyRow>
          {picked.label !== "" && (
            <PropertyRow label="Its label" data-properties-instance-label="">
              {() => <span className="min-w-0 truncate text-xs" title={picked.label}>{picked.label}</span>}
            </PropertyRow>
          )}
          <PropertyRow label="Its place" data-properties-instance-place="">
            {() => <span className="font-mono text-xs tabular-nums">{copyPlaceWords(picked)}</span>}
          </PropertyRow>
          <PropertyRow label="Its size" data-properties-instance-size="">
            {() => <span className="font-mono text-xs tabular-nums">{copySizeWords(picked)}</span>}
          </PropertyRow>
        </>
      )}
    </PropertySection>
  );
}
