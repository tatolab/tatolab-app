import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { PropertyRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { materialFromTheObjectEdits, objectWithAMaterialAt, objectWithAMaterialDrivenBy, type ObjectWithAMaterial } from "../scene/material_from_an_object";
import { editedCompGraphOf } from "../shared/comp_graph_edits";
import { MATERIAL_ROW_PATH, materialWiredInto, nodesDrawnWith } from "../shared/material_node";
import { nodeTitle } from "../shared/node_words";
import { selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import type { GraphEditsOfTheNode, PlaceOfAnEdit } from "./graph_edits_in_the_open_project";
import { primPropertiesListed, primPropertyValueWords, type PrimPropertyListed } from "./prim_properties_listed";

const PLACE_OF_THE_MAKING: PlaceOfAnEdit = "contents:make_a_material_node";
const NODES_IN_WORDS = new Intl.ListFormat("en-US", { type: "conjunction" });

type NodesPanel = { connection: TatoAppViewConnection; comp: string; graph: CompGraph; graphEdits: GraphEditsOfTheNode };

/** The button "Make a Material node from Glass" for the object at `path` of the scene `holder` holds; nothing for one with no material of its own. */
export function MakeAMaterialNode({ holder, path, ...panel }: NodesPanel & { holder: CompGraphNode; path: string }) {
  const object = objectWithAMaterialAt(panel.graph, holder, path);
  return object === null ? null : <MakeItFromTheObject {...panel} object={object} />;
}

function MakeItFromTheObject({ connection, comp: compId, graph, graphEdits, object }: NodesPanel & { object: ObjectWithAMaterial }) {
  const refusal = graphEdits.refusalsByPlace.get(PLACE_OF_THE_MAKING);
  const make = async () => {
    const edited = editedCompGraphOf(graph);
    const made = "because" in edited ? null : materialFromTheObjectEdits(edited, compId, object);
    if (made === null) return;
    const selection = selectionOfTheNodes(compId, [made.name]);
    if ((await graphEdits.commit(PLACE_OF_THE_MAKING, made.operations)) && selection !== null) void connection.select(selection);
  };
  return (
    <div className="flex flex-col items-start gap-1.5 border-b px-3 py-2">
      <ActionButton onPressed={() => void make()} data-properties-make-a-material={object.material_name}>
        Make a Material node from {object.material_name}
      </ActionButton>
      <span className="text-xs text-fg-3">The object looks the same, and other objects can then share its material.</span>
      {refusal !== undefined && <RefusalLine words={refusal} />}
    </div>
  );
}

function valueWords(listed: PrimPropertyListed): string {
  const driver = listed.wire?.driven_by[0];
  return driver === undefined ? primPropertyValueWords(listed.value) : `Driven by ${nodeTitle(driver.node.name, driver.node.type)} › ${driver.port}`;
}

/**
 * The material the selected Model or Instances node is drawn with. Where a Material node is wired into it: that material's inputs as
 * they are now, read here and edited on the Material node, which the section names along with every other node sharing it. Where a
 * Model drives an object that has a material of its own: the button that makes a Material node of it. Nothing for any other node.
 */
export function MaterialSection({ node, ...panel }: NodesPanel & { node: CompGraphNode }) {
  const { connection, comp: compId, graph } = panel;
  const material = materialWiredInto(graph, node);
  if (material === undefined) {
    const object = objectWithAMaterialDrivenBy(graph, node);
    return object === null ? null : <MakeItFromTheObject {...panel} object={object} />;
  }
  const title = nodeTitle(material.name, material.type);
  const others = nodesDrawnWith(graph, material).filter((each) => each !== node).map((each) => nodeTitle(each.name, each.type));
  const selection = selectionOfTheNodes(compId, [material.name]);
  return (
    <PropertySection title="Material" data-properties-section="material_of_the_node">
      <p className="px-3 py-1.5 text-xs text-fg-2" data-properties-material-shared-with={others.length}>
        Shown here, edited on the{" "}
        <button
          type="button"
          className="rounded-[3px] font-medium text-fg underline decoration-fg-3 underline-offset-2 outline-none hover:decoration-fg focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => selection !== null && void connection.select(selection)}
          data-properties-material-node-jump={material.name}
        >
          {title}
        </button>{" "}
        node.{others.length > 0 && ` Also used by ${NODES_IN_WORDS.format(others)}.`}
      </p>
      {primPropertiesListed(graph, material, MATERIAL_ROW_PATH).map((listed) => (
        <PropertyRow key={listed.name} label={listed.words} data-properties-material-input={listed.name}>
          {() => (
            <span className="min-w-0 truncate text-xs text-fg-2" title={valueWords(listed)}>
              {valueWords(listed)}
            </span>
          )}
        </PropertyRow>
      ))}
    </PropertySection>
  );
}
